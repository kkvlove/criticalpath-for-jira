// Deterministic Critical Path Method engine.
// Pure functions, no I/O: ported from the SiteGraph Python implementation
// (forward pass, backward pass, total float, representative critical chain).
// A task is { id, name, dur (days), preds: [ids], status, assignee }.

export function topoOrder(tasks) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const order = [];
  const state = new Map(); // 1 visiting, 2 done
  const visit = (id) => {
    const s = state.get(id) || 0;
    if (s === 2) return;
    if (s === 1) throw new Error(`cycle in dependencies at ${id}`);
    state.set(id, 1);
    const task = byId.get(id);
    for (const p of task.preds || []) {
      if (!byId.has(p)) throw new Error(`task ${id} depends on unknown task ${p}`);
      visit(p);
    }
    state.set(id, 2);
    order.push(id);
  };
  for (const t of tasks) visit(t.id);
  return order;
}

// Runs CPM. Returns { durationDays, tasks: [...] } with es/ef/ls/lf/float
// (days from project start) and isCritical on every task. Input not mutated.
export function computeCpm(inputTasks) {
  const tasks = inputTasks.map((t) => ({ ...t, preds: [...(t.preds || [])] }));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const order = topoOrder(tasks);
  const succs = new Map(tasks.map((t) => [t.id, []]));
  for (const t of tasks) for (const p of t.preds) succs.get(p).push(t.id);

  for (const id of order) {
    const t = byId.get(id);
    t.es = t.preds.length ? Math.max(...t.preds.map((p) => byId.get(p).ef)) : 0;
    t.ef = t.es + t.dur;
  }
  const durationDays = tasks.length ? Math.max(...tasks.map((t) => t.ef)) : 0;

  for (const id of [...order].reverse()) {
    const t = byId.get(id);
    const s = succs.get(id);
    t.lf = s.length ? Math.min(...s.map((x) => byId.get(x).ls)) : durationDays;
    t.ls = t.lf - t.dur;
    t.float = t.ls - t.es;
    t.isCritical = t.float === 0;
    t.successors = s;
  }
  return { durationDays, tasks };
}

// One representative longest chain, deterministic tie-breaking:
// driving predecessor (ef == es) first, then delayed/in-progress, then id.
export function criticalChain(tasks) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const critical = tasks.filter((t) => t.isCritical);
  if (!critical.length) return [];
  let cur = [...critical].sort((a, b) => b.ef - a.ef || (a.id < b.id ? -1 : 1))[0];
  const chain = [cur.id];
  while (cur.preds.length) {
    const critPreds = cur.preds.map((p) => byId.get(p)).filter((p) => p && p.isCritical);
    if (!critPreds.length) break;
    const driving = critPreds.filter((p) => p.ef === cur.es);
    const pool = driving.length ? driving : critPreds;
    cur = [...pool].sort((a, b) => {
      if (b.ef !== a.ef) return b.ef - a.ef;
      const rank = (t) => (t.status === 'delayed' || t.status === 'in-progress' ? 0 : 1);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return a.id < b.id ? -1 : 1;
    })[0];
    chain.push(cur.id);
  }
  return chain.reverse();
}

// Slip simulation: add extraDays to one task, recompute, report movement.
export function simulateSlip(tasks, taskId, extraDays) {
  extraDays = Math.max(0, Number(extraDays) || 0);
  const before = computeCpm(tasks);
  const target = before.tasks.find((t) => t.id === taskId);
  if (!target) throw new Error(`unknown task ${taskId}`);
  const modified = tasks.map((t) =>
    t.id === taskId ? { ...t, dur: t.dur + extraDays } : t
  );
  const after = computeCpm(modified);
  return {
    taskId,
    extraDays,
    taskFloatBefore: target.float,
    wasCritical: target.isCritical,
    durationBefore: before.durationDays,
    durationAfter: after.durationDays,
    finishMovesDays: after.durationDays - before.durationDays,
    absorbedByFloatDays: extraDays - (after.durationDays - before.durationDays),
    criticalChainAfter: criticalChain(after.tasks),
  };
}
