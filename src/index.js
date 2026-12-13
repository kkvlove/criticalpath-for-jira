// CriticalPath for Jira — backend entry points.
// - Resolver functions back the project page and issue panel (UI Kit).
// - Action handlers back the Rovo agent and the MCP tools; both return
//   deterministic evidence computed by src/analysis.js, never guesses.
import ResolverImport from '@forge/resolver';
// Webpack CJS/ESM interop: default may be nested under .default.
const Resolver = ResolverImport?.default ?? ResolverImport;
import { analyse, explainEvidence, simulateSlip as simulateSlipCalc } from './analysis.js';
import {
  fetchProjectIssues,
  issuesToTasks,
  demoTasks,
  seedDemoProject,
  DEMO_PROJECT,
} from './jira.js';
import { ownerGraphContext } from './twg.js';
import { makeSnapshot, diffBaseline } from './baseline.js';
import apiImport, { storage as storageImport } from '@forge/api';
const forgeApi = apiImport?.default ?? apiImport;
const storage = storageImport ?? forgeApi?.storage;

const todayIso = () => new Date().toISOString().slice(0, 10);

// One dataset scope everywhere (project page, issue panel, Rovo, MCP):
// 'auto' (the default) uses the seeded demo dataset when the project has
// criticalpath-demo issues, otherwise all project issues. Explicit
// 'demo'/'all' from the Dataset selector still win. This keeps the
// headline duration identical on every surface during a demo.
export async function resolveScope(projectKey, mode) {
  if (mode === 'demo' || mode === 'all') {
    return { effectiveMode: mode, ...(await fetchProjectIssues(projectKey, mode)) };
  }
  const demo = await fetchProjectIssues(projectKey, 'demo');
  if (demo.issues.length) return { effectiveMode: 'demo', ...demo };
  return { effectiveMode: 'all', ...(await fetchProjectIssues(projectKey, 'all')) };
}

const SCOPE_LABELS = {
  demo: 'Demo dataset issues only',
  all: 'All issues in this project',
  builtin: 'Built-in demo dataset',
};

async function analyseProject(projectKey, mode) {
  if (!projectKey) {
    const a = analyse(demoTasks(), {
      source: 'demo-dataset',
      projectName: DEMO_PROJECT.name,
      startDate: DEMO_PROJECT.start_date,
      today: todayIso(),
      notes: ['Built-in demo dataset (33-task viaduct programme). Pass a projectKey to analyse a real Jira project.'],
    });
    a.effectiveMode = 'builtin';
    a.scopeLabel = SCOPE_LABELS.builtin;
    return a;
  }
  const { issues, truncated, cap, effectiveMode } = await resolveScope(projectKey, mode);
  mode = effectiveMode;
  if (!issues.length && mode === 'demo') {
    const a = analyse(demoTasks(), {
      source: 'demo-dataset',
      projectKey,
      projectName: DEMO_PROJECT.name,
      today: todayIso(),
      notes: ['Demo issues not seeded in this project yet; showing the built-in dataset. Use "Load demo dataset" on the CriticalPath project page to create them.'],
    });
    a.effectiveMode = 'builtin';
    a.scopeLabel = SCOPE_LABELS.builtin;
    return a;
  }
  const { tasks, notes, earliestCreated } = issuesToTasks(issues);
  if (truncated) {
    notes.push(`Project has more than ${cap} issues; analysis covers the first ${cap} by creation date. Narrow the project or split it for full coverage.`);
  }
  notes.push('Durations are working days on a Mon-Fri calendar; dates project from the earliest issue creation in scope.');
  if (!tasks.length) notes.push('No issues found in this project yet. Load the demo dataset or create issues with Blocks links.');
  let analysis;
  try {
    analysis = analyse(tasks, {
      source: mode === 'demo' ? 'jira-demo-issues' : 'jira-project',
      projectKey,
      startDate: earliestCreated || undefined,
      today: todayIso(),
      notes,
    });
  } catch (e) {
    // Cyclic Blocks links: report, never crash the page/agent.
    analysis = analyse([], {
      source: 'jira-project', projectKey, today: todayIso(),
      notes: [...notes, `Dependency cycle detected (${e.message}). Remove the circular Blocks link and refresh; no schedule was computed.`],
    });
  }
  const critIds = new Set(analysis.tasks.filter((x) => x.isCritical).map((x) => x.id));
  analysis.assigneeAccountIds = tasks
    .filter((t) => critIds.has(t.id))
    .map((t) => t.assigneeAccountId)
    .filter(Boolean);
  analysis.assigneeNames = Object.fromEntries(
    tasks.filter((t) => t.assigneeAccountId)
      .map((t) => [t.assigneeAccountId, t.assignee])
  );
  analysis.effectiveMode = mode;
  analysis.scopeLabel = SCOPE_LABELS[mode];
  analysis.notes.unshift(`Dataset scope: ${SCOPE_LABELS[mode]} (${analysis.taskCount} tasks). Project page, issue panel and Rovo all use this same scope by default.`);
  await attachBaseline(analysis, projectKey, mode);
  return analysis;
}

// Baseline snapshot in Forge app storage, one per project+dataset.
// First analysis captures it; later ones diff against it. Storage
// failures degrade to a note, never break the analysis.
async function attachBaseline(analysis, projectKey, mode) {
  if (!projectKey || !analysis.taskCount || !storage) return;
  const key = `baseline:${projectKey}:${mode}`;
  try {
    const existing = await storage.get(key);
    if (!existing) {
      const snap = makeSnapshot(analysis, todayIso());
      await storage.set(key, snap);
      analysis.baseline = {
        isNew: true,
        baselineCapturedAt: snap.capturedAt,
        verdict: `Baseline captured today (${snap.capturedAt}) at ${snap.durationDays} working days. Future visits will show float eaten and finish drift against it. Use "Reset baseline" to re-baseline.`,
      };
    } else {
      analysis.baseline = { isNew: false, ...diffBaseline(existing, analysis) };
    }
  } catch (e) {
    analysis.notes.push(`Baseline storage unavailable (${String(e.message || e).slice(0, 120)}); delay attribution skipped.`);
  }
}

function inputsOf(payload) {
  // Rovo/MCP action payloads arrive as the inputs object; some runtimes
  // wrap them. Normalise defensively.
  if (!payload) return {};
  return payload.inputs || payload.payload || payload;
}

export async function explainDelay(payload) {
  const { projectKey } = inputsOf(payload);
  const analysis = await analyseProject(projectKey, undefined);
  const evidence = explainEvidence(analysis);
  let graph = null;
  if (analysis.assigneeAccountIds?.length) {
    graph = await ownerGraphContext(analysis.assigneeAccountIds, analysis.assigneeNames);
  }
  return { ...evidence, source: analysis.source, scopeLabel: analysis.scopeLabel, projectKey: analysis.projectKey, teamworkGraph: graph };
}

export async function criticalPath(payload) {
  const { projectKey } = inputsOf(payload);
  const analysis = await analyseProject(projectKey, undefined);
  return {
    source: analysis.source,
    scopeLabel: analysis.scopeLabel,
    projectKey: analysis.projectKey,
    durationDays: analysis.durationDays,
    durationBasis: analysis.durationBasis,
    startDate: analysis.startDate,
    finishDate: analysis.finishDate,
    calendarSpanDays: analysis.calendarSpanDays,
    chain: analysis.criticalChain.map((t) => t.id),
    criticalChain: analysis.criticalChain.map((t) => t.id).join(' -> '),
    criticalChainTasks: analysis.criticalChain,
    floatTable: analysis.tasks.map((t) => ({
      id: t.id, name: t.name, dur: t.dur, float: t.float,
      isCritical: t.isCritical, es: t.es, ef: t.ef,
      startDate: t.startDate, finishDate: t.finishDate,
      assignee: t.assignee, status: t.status,
    })),
    baseline: analysis.baseline || null,
    notes: analysis.notes,
  };
}

export async function simulateSlip(payload) {
  const { projectKey, taskKey, extraDays } = inputsOf(payload);
  const days = Number(extraDays) || 0;
  let tasks;
  let idMap = null;
  if (projectKey) {
    const { issues } = await resolveScope(projectKey, undefined);
    tasks = issuesToTasks(issues).tasks;
    // Allow demo ids (T19) to resolve to seeded issue keys.
    const byDemoId = new Map(tasks.filter((t) => t.demoId).map((t) => [t.demoId, t.id]));
    idMap = byDemoId.get(taskKey) || taskKey;
  } else {
    tasks = demoTasks();
    idMap = taskKey;
  }
  let result;
  try { result = simulateSlipCalc(tasks, idMap, days); }
  catch (e) { return { error: String(e.message || e), verdict: `Cannot simulate: ${e.message || e}` }; }
  return {
    ...result,
    verdict:
      result.finishMovesDays > 0
        ? `Delaying ${taskKey} by ${days} day(s) moves the project finish by ${result.finishMovesDays} day(s) (${result.durationBefore} -> ${result.durationAfter} days).`
        : `Delaying ${taskKey} by ${days} day(s) is fully absorbed by its ${result.taskFloatBefore} day(s) of float; finish stays at ${result.durationAfter} days.`,
  };
}

const resolver = new Resolver();

resolver.define('getAnalysis', async ({ payload }) => {
  const { projectKey, mode } = payload || {};
  const analysis = await analyseProject(projectKey, mode);
  // Teamwork Graph owner context, shown on the project page. Best-effort:
  // empty/error degrades to an honest note inside the result.
  analysis.teamworkGraph = analysis.assigneeAccountIds?.length
    ? await ownerGraphContext(analysis.assigneeAccountIds, analysis.assigneeNames)
    : {
        owners: [],
        note: analysis.source === 'demo-dataset'
          ? 'Built-in demo dataset has crews, not Jira users, so Teamwork Graph lookup does not apply. Load the demo dataset into this project and assign owners to see graph context.'
          : 'No assignees on critical tasks to look up in Teamwork Graph.',
      };
  delete analysis.assigneeAccountIds;
  delete analysis.assigneeNames;
  return analysis;
});

resolver.define('resetBaseline', async ({ payload }) => {
  const { projectKey, mode } = payload || {};
  if (!projectKey) throw new Error('projectKey is required');
  const analysis = await analyseProject(projectKey, mode);
  const snap = makeSnapshot(analysis, todayIso());
  await storage.set(`baseline:${projectKey}:${analysis.effectiveMode}`, snap);
  return {
    message: `Baseline reset today (${snap.capturedAt}) at ${snap.durationDays} working days.`,
  };
});

resolver.define('seedDemo', async ({ payload }) => {
  const { projectKey } = payload || {};
  if (!projectKey) throw new Error('projectKey is required');
  const result = await seedDemoProject(projectKey);
  // A (re)seed changes the dataset wholesale; any baseline captured
  // against a partial seed would report phantom drift. Clear baselines
  // so the next analysis re-captures against the complete dataset.
  try {
    await storage.delete(`baseline:${projectKey}:demo`);
    await storage.delete(`baseline:${projectKey}:all`);
  } catch (e) { /* storage unavailable: baseline note covers it */ }
  return result;
});

resolver.define('simulate', async ({ payload }) => {
  const { projectKey, mode, taskId, extraDays } = payload || {};
  let tasks;
  if (mode === 'demo-builtin' || !projectKey) {
    tasks = demoTasks();
  } else {
    const { issues } = await resolveScope(projectKey, mode);
    tasks = issuesToTasks(issues).tasks;
  }
  try { return simulateSlipCalc(tasks, taskId, Number(extraDays) || 0); }
  catch (e) { return { error: String(e.message || e), verdict: `Cannot simulate: ${e.message || e}` }; }
});

resolver.define('getIssueContext', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!issueKey || !projectKey) return { error: 'issue or project context missing' };
  // Same default scope as the project page and Rovo (auto: demo dataset
  // when seeded, else all issues) so durations match on every surface.
  const analysis = await analyseProject(projectKey, undefined);
  const task = analysis.tasks.find((t) => t.id === issueKey);
  if (!task) {
    return {
      error: `This issue is outside the current CriticalPath dataset scope (${analysis.scopeLabel}, ${analysis.durationDays} working days). Switch the Dataset selector on the CriticalPath project page to analyse it.`,
      scopeLabel: analysis.scopeLabel,
      projectDurationDays: analysis.durationDays,
    };
  }
  const byId = new Map(analysis.tasks.map((t) => [t.id, t]));
  const name = (id) => `${id} ${byId.get(id)?.name || ''}`.trim();
  return {
    issueKey,
    isCritical: task.isCritical,
    float: task.float,
    dur: task.dur,
    es: task.es,
    ef: task.ef,
    blockedBy: task.preds.map(name),
    blocking: task.successors.map(name),
    projectDurationDays: analysis.durationDays,
    scopeLabel: analysis.scopeLabel,
    criticalChain: analysis.criticalChain.map((t) => t.id).join(' -> '),
    verdict: task.isCritical
      ? 'On the critical path: any slip here moves the project finish day-for-day.'
      : `Not critical: ${task.float} day(s) of float before it affects the finish date.`,
  };
});

export const handler = resolver.getDefinitions();
