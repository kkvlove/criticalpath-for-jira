import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCpm, criticalChain, simulateSlip } from '../src/cpm.js';
import { analyse } from '../src/analysis.js';
import { DEMO_TASKS } from '../src/seed.js';

const demo = () =>
  DEMO_TASKS.map((t) => ({ id: t.id, name: t.name, dur: t.dur, preds: t.depends_on, status: t.status, assignee: t.crew }));

test('demo dataset: 188-day programme, known critical chain', () => {
  const { durationDays, tasks } = computeCpm(demo());
  assert.equal(durationDays, 188);
  assert.deepEqual(criticalChain(tasks), [
    'T01','T02','T03','T04','T17','T18','T19','T20','T29','T30','T31','T32','T33',
  ]);
});

test('float: critical tasks have zero float, others non-negative', () => {
  const { tasks } = computeCpm(demo());
  for (const t of tasks) {
    assert.ok(t.float >= 0, `${t.id} float ${t.float}`);
    assert.equal(t.isCritical, t.float === 0);
  }
});

test('slip on critical task moves finish day-for-day', () => {
  const r = simulateSlip(demo(), 'T19', 5);
  assert.equal(r.wasCritical, true);
  assert.equal(r.finishMovesDays, 5);
  assert.equal(r.durationAfter, 193);
});

test('slip within float is absorbed', () => {
  const { tasks } = computeCpm(demo());
  const floated = tasks.find((t) => t.float >= 2);
  assert.ok(floated, 'expected a task with >=2 days float');
  const r = simulateSlip(demo(), floated.id, 2);
  assert.equal(r.finishMovesDays, 0);
  assert.equal(r.absorbedByFloatDays, 2);
});

test('cycle detection', () => {
  assert.throws(
    () => computeCpm([
      { id: 'A', dur: 1, preds: ['B'] },
      { id: 'B', dur: 1, preds: ['A'] },
    ]),
    /cycle/
  );
});

test('analysis risks and owners', () => {
  const a = analyse(demo(), { source: 'test' });
  assert.equal(a.taskCount, 33);
  assert.ok(a.risks.some((r) => r.type === 'zero-float'));
  assert.ok(Object.keys(a.owners).length > 0);
});

import { issuesToTasks, demoTasks } from '../src/jira.js';

test('empty project: zero duration, no chain, no crash', () => {
  const a = analyse([], { source: 'test' });
  assert.equal(a.durationDays, 0);
  assert.equal(a.taskCount, 0);
  assert.deepEqual(a.criticalChain, []);
});

test('no Blocks links: all start day 0, note explains', () => {
  const issues = [1, 2, 3].map((n) => ({
    key: `X-${n}`,
    fields: { summary: `t${n}`, status: { statusCategory: { key: 'new' } }, issuelinks: [], timetracking: { originalEstimateSeconds: 28800 * n } },
  }));
  const { tasks, notes } = issuesToTasks(issues);
  assert.ok(notes.some((n) => n.includes('No Blocks links')));
  const { tasks: computed, durationDays } = computeCpm(tasks);
  assert.ok(computed.every((t) => t.es === 0));
  assert.equal(durationDays, 3);
});

test('no estimates: 5-day default with note; estimate precedence', () => {
  const { tasks, notes } = issuesToTasks([
    { key: 'X-1', fields: { summary: 'a', status: {}, issuelinks: [] } },
    { key: 'X-2', fields: { summary: 'b', status: {}, issuelinks: [], timetracking: { originalEstimateSeconds: 28800 * 7 }, customfield_10016: 3 } },
    { key: 'X-3', fields: { summary: 'c', status: {}, issuelinks: [], customfield_10016: 4 } },
  ]);
  assert.equal(tasks[0].dur, 5);
  assert.equal(tasks[1].dur, 7);
  assert.equal(tasks[2].dur, 4);
  assert.ok(notes.some((n) => n.includes('counted as 5 days')));
});

test('Blocks links: inward is predecessor, external keys ignored', () => {
  const mk = (key, links) => ({ key, fields: { summary: key, status: {}, issuelinks: links, timetracking: { originalEstimateSeconds: 28800 } } });
  const { tasks } = issuesToTasks([
    mk('X-1', []),
    mk('X-2', [
      { type: { name: 'Blocks' }, inwardIssue: { key: 'X-1' } },
      { type: { name: 'Blocks' }, inwardIssue: { key: 'OTHER-9' } },
      { type: { name: 'Relates' }, inwardIssue: { key: 'X-1' } },
    ]),
  ]);
  assert.deepEqual(tasks[1].preds, ['X-1']);
  assert.equal(computeCpm(tasks).durationDays, 2);
});

test('negative / NaN slip clamped to zero; unknown task throws', () => {
  assert.equal(simulateSlip(demo(), 'T19', -5).finishMovesDays, 0);
  assert.equal(simulateSlip(demo(), 'T19', NaN).finishMovesDays, 0);
  assert.throws(() => simulateSlip(demo(), 'NOPE', 1), /unknown task/);
});

test('demo tasks round-trip: 33 tasks, deps all known', () => {
  const tasks = demoTasks();
  assert.equal(tasks.length, 33);
  const ids = new Set(tasks.map((t) => t.id));
  for (const t of tasks) for (const p of t.preds) assert.ok(ids.has(p), `${t.id}->${p}`);
});

test('self-loop is a cycle', () => {
  assert.throws(() => computeCpm([{ id: 'A', dur: 1, preds: ['A'] }]), /cycle/);
});

import { addWorkingDays, workingDaysBetween, taskDates } from '../src/calendar.js';
import { makeSnapshot, diffBaseline } from '../src/baseline.js';
import { explainEvidence } from '../src/analysis.js';

test('working-day calendar skips weekends', () => {
  // 2026-09-01 is a Tuesday; +4 working days lands Monday 2026-09-07.
  assert.equal(addWorkingDays('2026-09-01', 0), '2026-09-01');
  assert.equal(addWorkingDays('2026-09-01', 4), '2026-09-07');
  // Weekend anchor rolls to Monday.
  assert.equal(addWorkingDays('2026-09-05', 0), '2026-09-07');
  assert.equal(workingDaysBetween('2026-09-01', '2026-09-08'), 5);
  assert.deepEqual(taskDates('2026-09-01', 0, 5),
    { startDate: '2026-09-01', finishDate: '2026-09-07' });
});

test('demo: 188 working days, real finish date on Mon-Fri calendar', () => {
  const a = analyse(demo(), { source: 'test', startDate: '2026-09-01', today: '2026-12-11' });
  assert.equal(a.durationDays, 188);
  assert.equal(a.finishDate, addWorkingDays('2026-09-01', 187));
  assert.ok(a.calendarSpanDays > 188, 'weekends stretch calendar span');
  assert.ok(a.tasks.every((t) => t.startDate && t.finishDate));
});

test('risks carry severity, sorted critical first', () => {
  const a = analyse(demo(), { source: 'test', today: '2027-06-01' });
  assert.ok(a.risks.every((r) => ['critical', 'high', 'medium'].includes(r.severity)));
  const rank = { critical: 0, high: 1, medium: 2 };
  const ranks = a.risks.map((r) => rank[r.severity]);
  assert.deepEqual(ranks, [...ranks].sort((x, y) => x - y));
});

test('baseline diff: float eaten, drift, newly critical', () => {
  const before = analyse(demo(), { source: 'test', startDate: '2026-09-01' });
  const snap = makeSnapshot(before, '2026-12-11');
  const same = diffBaseline(snap, before);
  assert.equal(same.finishDriftDays, 0);
  assert.deepEqual(same.floatEaten, []);
  // Slip a floated task past its float: finish drifts, float eaten shows.
  const floated = before.tasks.find((t) => t.float >= 2 && t.float <= 10);
  const slipped = demo().map((t) =>
    t.id === floated.id ? { ...t, dur: t.dur + floated.float + 3 } : t);
  const after = analyse(slipped, { source: 'test', startDate: '2026-09-01' });
  const diff = diffBaseline(snap, after);
  assert.equal(diff.finishDriftDays, 3);
  assert.ok(diff.floatEaten.some((f) => f.id === floated.id && f.eatenDays === floated.float));
  assert.ok(diff.newlyCritical.includes(floated.id));
});

test('structured evidence: chain array + float table with dates', () => {
  const a = analyse(demo(), { source: 'test', startDate: '2026-09-01' });
  const ev = explainEvidence(a);
  assert.deepEqual(ev.chain, ['T01','T02','T03','T04','T17','T18','T19','T20','T29','T30','T31','T32','T33']);
  assert.equal(ev.floatTable.length, 33);
  assert.ok(ev.floatTable.every((t) => 'float' in t && 'startDate' in t));
  assert.equal(ev.durationBasis, 'working days (Mon-Fri calendar)');
});
