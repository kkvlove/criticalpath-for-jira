// Delay-attribution baseline: snapshot the first analysis of a project,
// then diff later analyses against it — whose float got eaten, how far
// the finish drifted, which tasks turned critical since the baseline.
// Pure functions; persistence (Forge storage) lives in index.js.

export function makeSnapshot(analysis, capturedAtIso) {
  return {
    capturedAt: capturedAtIso,
    durationDays: analysis.durationDays,
    finishDate: analysis.finishDate || null,
    criticalChain: analysis.criticalChain.map((t) => t.id),
    tasks: Object.fromEntries(
      analysis.tasks.map((t) => [
        t.id,
        { float: t.float, es: t.es, ef: t.ef, dur: t.dur, isCritical: t.isCritical },
      ])
    ),
  };
}

export function diffBaseline(snapshot, analysis) {
  if (!snapshot) return null;
  const floatEaten = [];
  const newlyCritical = [];
  const recoveredFloat = [];
  for (const t of analysis.tasks) {
    const base = snapshot.tasks?.[t.id];
    if (!base) continue;
    const eaten = base.float - t.float;
    if (eaten > 0) {
      floatEaten.push({
        id: t.id, name: t.name,
        baselineFloat: base.float, currentFloat: t.float, eatenDays: eaten,
        isCriticalNow: t.isCritical,
      });
    } else if (eaten < 0) {
      recoveredFloat.push({ id: t.id, name: t.name, gainedDays: -eaten });
    }
    if (t.isCritical && !base.isCritical) newlyCritical.push(t.id);
  }
  floatEaten.sort((a, b) => b.eatenDays - a.eatenDays);
  const chainNow = analysis.criticalChain.map((t) => t.id);
  return {
    baselineCapturedAt: snapshot.capturedAt,
    baselineDurationDays: snapshot.durationDays,
    currentDurationDays: analysis.durationDays,
    finishDriftDays: analysis.durationDays - snapshot.durationDays,
    baselineFinishDate: snapshot.finishDate || null,
    currentFinishDate: analysis.finishDate || null,
    floatEaten: floatEaten.slice(0, 10),
    recoveredFloat: recoveredFloat.slice(0, 5),
    newlyCritical,
    criticalChainChanged:
      JSON.stringify(chainNow) !== JSON.stringify(snapshot.criticalChain || []),
    verdict:
      analysis.durationDays > snapshot.durationDays
        ? `Finish has drifted ${analysis.durationDays - snapshot.durationDays} working day(s) later than the baseline captured ${snapshot.capturedAt}.`
        : analysis.durationDays < snapshot.durationDays
          ? `Finish is ${snapshot.durationDays - analysis.durationDays} working day(s) earlier than the baseline captured ${snapshot.capturedAt}.`
          : `Finish is unchanged versus the baseline captured ${snapshot.capturedAt}.`,
  };
}
