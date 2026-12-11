// Jira data layer: reads a project's issues + Blocks links and converts
// them into the task graph the CPM engine consumes. Also creates the
// one-click demo dataset inside any project (labelled issues + links).
import apiImport, { route } from '@forge/api';
const api = apiImport?.default ?? apiImport;
import { DEMO_TASKS, DEMO_PROJECT } from './seed.js';
import { addWorkingDays, workingDaysBetween } from './calendar.js';

export const DEMO_LABEL = 'criticalpath-demo';

// Forge product-fetch requires route`` templates with a literal path
// prefix; interpolating a whole path string is rejected as path
// manipulation. Call sites build the route, helpers just execute it.
async function jiraGet(routeObj) {
  const res = await api.asUser().requestJira(routeObj);
  if (!res.ok) throw new Error(`Jira GET failed: ${res.status}`);
  return res.json();
}

async function jiraPost(routeObj, body) {
  const res = await api.asUser().requestJira(routeObj, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Jira POST failed: ${res.status} ${text.slice(0, 300)}`);
  }
  return res.json();
}

export const ISSUE_CAP = 1000; // 10 pages x 100; surfaced in UI when hit

// Fetch issues for a project (paginated, capped). mode 'demo' restricts
// to seeded demo issues. Returns { issues, truncated, cap }.
export async function fetchProjectIssues(projectKey, mode = 'all') {
  const labelClause = mode === 'demo' ? ` AND labels = "${DEMO_LABEL}"` : '';
  const jql = `project = "${projectKey}"${labelClause} ORDER BY created ASC`;
  const fields =
    'summary,status,duedate,assignee,issuelinks,timetracking,created,labels,customfield_10016';
  const issues = [];
  let nextPageToken = null;
  // route`` encodes each interpolated value; query params must be
  // separate interpolations, never one pre-joined query string.
  const searchRoute = (f) => (nextPageToken
    ? route`/rest/api/3/search/jql?jql=${jql}&maxResults=${100}&fields=${f}&nextPageToken=${nextPageToken}`
    : route`/rest/api/3/search/jql?jql=${jql}&maxResults=${100}&fields=${f}`);
  for (let page = 0; page < 10; page += 1) {
    let data;
    try {
      data = await jiraGet(searchRoute(fields));
    } catch (e) {
      // Some sites lack the story-points field; retry without it.
      data = await jiraGet(searchRoute(fields.replace(',customfield_10016', '')));
    }
    issues.push(...(data.issues || []));
    nextPageToken = data.nextPageToken || null;
    if (!nextPageToken || data.isLast) break;
  }
  return { issues, truncated: Boolean(nextPageToken), cap: ISSUE_CAP };
}

function durationOf(fields) {
  const est = fields.timetracking?.originalEstimateSeconds;
  if (est) return { dur: Math.max(1, Math.ceil(est / 28800)), basis: 'original estimate' };
  const points = fields.customfield_10016;
  if (points) return { dur: Math.max(1, Math.round(points)), basis: 'story points as days' };
  if (fields.duedate && fields.created) {
    const days = workingDaysBetween(fields.created, fields.duedate);
    if (days > 0) return { dur: days, basis: 'created-to-due window (working days)' };
  }
  return { dur: 5, basis: 'default 5 days (no estimate found)' };
}

function statusOf(fields) {
  const cat = fields.status?.statusCategory?.key;
  if (cat === 'done') return 'done';
  if (cat === 'indeterminate') return 'in-progress';
  return 'to-do';
}

// Convert Jira issues to CPM tasks. Only Blocks links count as dependencies.
export function issuesToTasks(issues) {
  const keys = new Set(issues.map((i) => i.key));
  const notes = [];
  let defaulted = 0;
  const tasks = issues.map((issue) => {
    const f = issue.fields;
    const { dur, basis } = durationOf(f);
    if (basis.startsWith('default')) defaulted += 1;
    const preds = [];
    for (const link of f.issuelinks || []) {
      if (link.type?.name !== 'Blocks') continue;
      // inwardIssue blocks this issue.
      if (link.inwardIssue && keys.has(link.inwardIssue.key)) {
        preds.push(link.inwardIssue.key);
      }
    }
    // Demo issues carry their original task id in the summary prefix [T19].
    const m = /^\[(T\d+)\]\s*/.exec(f.summary || '');
    return {
      id: issue.key,
      demoId: m ? m[1] : null,
      name: (f.summary || issue.key).replace(/^\[T\d+\]\s*/, ''),
      dur,
      durationBasis: basis,
      preds: [...new Set(preds)],
      status: statusOf(f),
      assignee: f.assignee?.displayName || null,
      assigneeAccountId: f.assignee?.accountId || null,
      dueDate: f.duedate || null,
    };
  });
  if (defaulted) {
    notes.push(
      `${defaulted} issue(s) had no estimate, story points or due window; counted as 5 days each. Add original estimates for sharper results.`
    );
  }
  const linked = tasks.filter((t) => t.preds.length).length;
  if (tasks.length > 1 && linked === 0) {
    notes.push(
      'No Blocks links found in this project, so every task starts at day 0. Link issues with "blocks / is blocked by" to build a real dependency chain, or load the demo dataset.'
    );
  }
  const createdDates = issues
    .map((i) => i.fields.created?.slice(0, 10)).filter(Boolean).sort();
  return { tasks, notes, earliestCreated: createdDates[0] || null };
}

// In-memory demo graph (used by the agent before anything is seeded).
export function demoTasks() {
  return DEMO_TASKS.map((t) => ({
    id: t.id,
    name: t.name,
    dur: t.dur,
    preds: t.depends_on,
    status: t.status,
    assignee: t.crew || null,
    phase: t.phase || null,
    crew: t.crew || null,
    durationBasis: 'planned duration',
  }));
}

export { DEMO_PROJECT };

// Run async jobs with bounded concurrency (Forge functions cap at 25s;
// serial issue/link creation blew through it on first seed).
async function inBatches(items, size, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...await Promise.all(items.slice(i, i + size).map(fn)));
  }
  return out;
}

// One-click seed: create the 33 demo issues in the current project with
// estimates, due dates and Blocks links. Idempotent via the demo label:
// existing issues are reused and only missing links are added, so a
// partial earlier run is completed rather than duplicated. Issues are
// created with the bulk endpoint (one call) and links in parallel
// batches, keeping a fresh seed well under the 25s function limit.
export async function seedDemoProject(projectKey) {
  const { issues: existing } = await fetchProjectIssues(projectKey, 'demo');
  const existingByDemoId = new Map();
  const existingLinks = new Set(); // "inwardKey>outwardKey"
  for (const issue of existing) {
    const m = /^\[(T\d+)\]/.exec(issue.fields.summary || '');
    if (m) existingByDemoId.set(m[1], issue.key);
    for (const link of issue.fields.issuelinks || []) {
      if (link.type?.name !== 'Blocks') continue;
      if (link.inwardIssue) existingLinks.add(`${link.inwardIssue.key}>${issue.key}`);
      if (link.outwardIssue) existingLinks.add(`${issue.key}>${link.outwardIssue.key}`);
    }
  }

  const keyByDemoId = new Map(existingByDemoId);
  const missing = DEMO_TASKS.filter((t) => !keyByDemoId.has(t.id));
  let created = 0;

  if (missing.length) {
    // Pick a creatable issue type (prefer Task).
    let issueTypeName = 'Task';
    try {
      const meta = await jiraGet(
        route`/rest/api/3/issue/createmeta?projectKeys=${projectKey}&expand=projects.issuetypes`
      );
      const types = meta.projects?.[0]?.issuetypes || [];
      const task = types.find((t) => t.name === 'Task' && !t.subtask) ||
        types.find((t) => !t.subtask);
      if (task) issueTypeName = task.name;
    } catch (e) { /* fall through with Task */ }

    const start = new Date();
    start.setDate(start.getDate() - 60); // programme already under way
    const { computeCpm } = await import('./cpm.js');
    const { tasks: computed } = computeCpm(demoTasks());
    const efById = new Map(computed.map((t) => [t.id, t.ef]));
    const fieldsFor = (t) => ({
      fields: {
        project: { key: projectKey },
        summary: `[${t.id}] ${t.name}`,
        issuetype: { name: issueTypeName },
        labels: [DEMO_LABEL],
        duedate: addWorkingDays(
          start.toISOString().slice(0, 10), Math.max(0, efById.get(t.id) - 1)),
        timetracking: { originalEstimate: `${t.dur}d` },
        description: {
          type: 'doc', version: 1,
          content: [{ type: 'paragraph', content: [{ type: 'text',
            text: `CriticalPath demo dataset (${DEMO_PROJECT.name}). Phase: ${t.phase}. Crew: ${t.crew}. Planned duration: ${t.dur} days. Depends on: ${t.depends_on.join(', ') || 'nothing'}.` }] }],
        },
      },
    });

    // Bulk create (max 50 per call; we have at most 33). Fall back to
    // parallel single creates if bulk is unavailable on the site.
    try {
      const res = await jiraPost(route`/rest/api/3/issue/bulk`, {
        issueUpdates: missing.map(fieldsFor),
      });
      const made = res.issues || [];
      // Bulk results come back in request order; verify via summary ids
      // when present, else pair by position.
      made.forEach((issue, i) => {
        const m = /^\[(T\d+)\]/.exec(issue.fields?.summary || '');
        keyByDemoId.set(m ? m[1] : missing[i].id, issue.key);
      });
      created = made.length;
      if (created < missing.length) throw new Error('bulk create incomplete');
    } catch (e) {
      const still = missing.filter((t) => !keyByDemoId.has(t.id));
      const made = await inBatches(still, 8, async (t) => {
        const issue = await jiraPost(route`/rest/api/3/issue`, fieldsFor(t));
        return { id: t.id, key: issue.key };
      });
      for (const r of made) keyByDemoId.set(r.id, r.key);
      created += made.length;
    }
  }

  // Add only the Blocks links that do not exist yet, in parallel.
  const wanted = [];
  for (const t of DEMO_TASKS) {
    for (const pred of t.depends_on) {
      const inward = keyByDemoId.get(pred);
      const outward = keyByDemoId.get(t.id);
      if (inward && outward && !existingLinks.has(`${inward}>${outward}`)) {
        wanted.push({ inward, outward });
      }
    }
  }
  const linkResults = await inBatches(wanted, 8, async ({ inward, outward }) => {
    try {
      await jiraPost(route`/rest/api/3/issueLink`, {
        type: { name: 'Blocks' },
        inwardIssue: { key: inward },
        outwardIssue: { key: outward },
      });
      return 1;
    } catch (e) { return 0; } // duplicate/race: already there
  });
  const links = linkResults.reduce((a, b) => a + b, 0);
  return {
    created,
    existing: existing.length,
    links,
    message: created || links
      ? `Demo dataset ready: ${created} issue(s) created, ${links} Blocks link(s) added.`
      : 'Demo dataset already loaded.',
  };
}
