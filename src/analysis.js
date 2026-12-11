// Turns a task graph into schedule evidence: critical chain, risks, owners.
// Everything here is deterministic computation over the input graph; the
// Rovo agent only narrates what this module returns.
import { computeCpm, criticalChain, simulateSlip } from './cpm.js';
import { addWorkingDays, calendarDaysBetween, taskDates } from './calendar.js';

export function analyse(tasks, meta = {}) {
  const { durationDays, tasks: computed } = computeCpm(tasks);
  const chain = criticalChain(computed);
  const byId = new Map(computed.map((t) => [t.id, t]));
  const today = meta.today || null; // ISO date string, for overdue checks

  const risks = [];
  for (const t of computed) {
    if (t.isCritical && t.status !== 'done') {
      risks.push({
        type: 'zero-float', severity: 'high',
        taskId: t.id,
        message: `${t.id} ${t.name} has zero float: any slip moves the finish date day-for-day.`,
      });
    }
    if (today && t.dueDate && t.dueDate < today && t.status !== 'done') {
      const blockers = (t.successors || []).length;
      risks.push({
        type: 'overdue', severity: 'critical',
        taskId: t.id,
        message: `${t.id} ${t.name} was due ${t.dueDate} and is not done; it blocks ${blockers} task(s).`,
      });
    }
    if ((t.successors || []).length >= 3 && t.float <= 2 && t.status !== 'done') {
      risks.push({
        type: 'fan-out', severity: 'medium',
        taskId: t.id,
        message: `${t.id} ${t.name} feeds ${t.successors.length} successors with only ${t.float} day(s) of float.`,
      });
    }
    if (!t.assignee && t.isCritical && t.status !== 'done') {
      risks.push({
        type: 'unowned-critical', severity: 'high',
        taskId: t.id,
        message: `${t.id} ${t.name} is on the critical path but has no owner.`,
      });
    }
  }

  const owners = {};
  for (const t of computed) {
    if (!t.assignee) continue;
    owners[t.assignee] = owners[t.assignee] || { critical: 0, total: 0, criticalDays: 0 };
    owners[t.assignee].total += 1;
    if (t.isCritical) {
      owners[t.assignee].critical += 1;
      owners[t.assignee].criticalDays += t.dur;
    }
  }

  // Durations are working days (Mon-Fri). Anchor day 0 at the project
  // start (or today when unknown) and project real calendar dates.
  const anchor = meta.startDate || today || null;
  const finishDate = anchor && durationDays > 0
    ? addWorkingDays(anchor, durationDays - 1) : null;
  const sevRank = { critical: 0, high: 1, medium: 2 };
  risks.sort((a, b) => (sevRank[a.severity] ?? 3) - (sevRank[b.severity] ?? 3));

  return {
    source: meta.source || 'unknown',
    projectKey: meta.projectKey || null,
    projectName: meta.projectName || null,
    startDate: anchor,
    durationDays,
    durationBasis: 'working days (Mon-Fri calendar)',
    finishDay: durationDays,
    finishDate,
    calendarSpanDays: anchor && finishDate
      ? calendarDaysBetween(anchor, finishDate) + 1 : null,
    taskCount: computed.length,
    dependencyCount: computed.reduce((n, t) => n + t.preds.length, 0),
    criticalChain: chain.map((id) => {
      const t = byId.get(id);
      return {
        id: t.id, name: t.name, dur: t.dur, es: t.es, ef: t.ef,
        ...taskDates(anchor, t.es, t.ef),
        status: t.status || null, assignee: t.assignee || null,
      };
    }),
    criticalTaskCount: computed.filter((t) => t.isCritical).length,
    tasks: computed
      .map((t) => ({
        id: t.id, name: t.name, dur: t.dur, preds: t.preds,
        successors: t.successors, es: t.es, ef: t.ef, ls: t.ls, lf: t.lf,
        float: t.float, isCritical: t.isCritical,
        ...taskDates(anchor, t.es, t.ef),
        status: t.status || null, assignee: t.assignee || null,
        dueDate: t.dueDate || null, durationBasis: t.durationBasis || null,
        phase: t.phase || null, crew: t.crew || null,
      }))
      .sort((a, b) => a.es - b.es || (a.id < b.id ? -1 : 1)),
    risks,
    owners,
    notes: meta.notes || [],
  };
}

export function explainEvidence(analysis) {
  const chainText = analysis.criticalChain.map((t) => t.id).join(' -> ');
  const delayedOnChain = analysis.criticalChain.filter(
    (t) => t.status === 'delayed' || t.status === 'overdue'
  );
  return {
    headline: `Project duration is ${analysis.durationDays} working days across ${analysis.taskCount} tasks and ${analysis.dependencyCount} dependencies.`,
    durationDays: analysis.durationDays,
    durationBasis: analysis.durationBasis,
    startDate: analysis.startDate,
    finishDate: analysis.finishDate,
    calendarSpanDays: analysis.calendarSpanDays,
    // Structured evidence for agent/MCP consumers: cite these, not prose.
    chain: analysis.criticalChain.map((t) => t.id),
    criticalChain: chainText,
    criticalChainTasks: analysis.criticalChain,
    floatTable: analysis.tasks.map((t) => ({
      id: t.id, name: t.name, dur: t.dur, float: t.float,
      isCritical: t.isCritical, es: t.es, ef: t.ef,
      startDate: t.startDate, finishDate: t.finishDate,
      assignee: t.assignee, status: t.status,
    })),
    delayedOnCriticalChain: delayedOnChain,
    topRisks: analysis.risks.slice(0, 8),
    ownersOfCriticalWork: analysis.owners,
    baseline: analysis.baseline || null,
    notes: analysis.notes,
  };
}

export { simulateSlip };
