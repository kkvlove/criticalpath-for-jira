import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Lozenge, SectionMessage,
  Select, Spinner, Stack, Strong, Text, Textfield, xcss,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';

// UI Kit xcss size props only accept '100%' and size.* tokens; arbitrary
// percentages/px are silently dropped (bars collapsed to nothing).
// Proportional flexGrow segments are the supported way to draw a Gantt:
// spacer : bar : float tail : remainder = es : dur : float : rest.
const segment = (grow, backgroundColor) => xcss({
  flexGrow: Math.max(grow, 0.001),
  backgroundColor,
  borderRadius: 'border.radius.100',
});
const SEG = {
  spacer: 'color.background.neutral.subtle',
  critical: 'color.background.danger.bold',
  normal: 'color.background.accent.blue.subtle',
  done: 'color.background.success.bold',
  float: 'color.background.accent.gray.subtle',
};

function GanttRow({ task, duration }) {
  const total = Math.max(duration || 1, 1);
  const rest = Math.max(0, total - task.ef - Math.max(0, task.float || 0));
  const barColor = task.status === 'done' ? SEG.done
    : task.isCritical ? SEG.critical : SEG.normal;
  const seg = (grow, color, key) => (
    <Box key={key} xcss={segment(grow, color)}><Text>{'\u00a0'}</Text></Box>
  );
  return (
    <Stack space="space.025">
      <Text>
        {task.isCritical ? '🔴 ' : ''}{task.id} {task.name}
        {task.startDate ? ` (${task.startDate} → ${task.finishDate})` : ''}
        {task.float > 0 ? ` · float ${task.float}d` : ''}
      </Text>
      <Inline>
        {task.es > 0 && seg(task.es, SEG.spacer, 'spacer')}
        {seg(Math.max(task.dur, 1), barColor, 'bar')}
        {task.float > 0 && seg(task.float, SEG.float, 'float')}
        {rest > 0 && seg(rest, SEG.spacer, 'rest')}
      </Inline>
    </Stack>
  );
}

// UI Kit Select value must be the option object, not the raw string,
// otherwise the closed control renders blank with no label.
const DATASET_OPTIONS = [
  { label: 'Auto (demo dataset if loaded, else all issues)', value: 'auto' },
  { label: 'All issues in this project', value: 'all' },
  { label: 'Demo dataset issues only', value: 'demo' },
];

const SEVERITY_GROUPS = [
  { key: 'critical', label: 'Critical risks', appearance: 'removed' },
  { key: 'high', label: 'High risks', appearance: 'moved' },
  { key: 'medium', label: 'Medium risks', appearance: 'inprogress' },
];

const App = () => {
  const [projectKey, setProjectKey] = useState(null);
  const [mode, setMode] = useState('auto');
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState(null);
  const [simTask, setSimTask] = useState('');
  const [simDays, setSimDays] = useState('5');
  const [simResult, setSimResult] = useState(null);

  const load = async (key, m) => {
    setLoading(true);
    setError(null);
    try {
      const data = await invoke('getAnalysis', { projectKey: key, mode: m });
      setAnalysis(data);
      const firstCritical = data.criticalChain?.[Math.floor(data.criticalChain.length / 2)];
      if (firstCritical) setSimTask(firstCritical.id);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    view.getContext().then((ctx) => {
      const key = ctx?.extension?.project?.key;
      setProjectKey(key);
      load(key, 'auto');
    });
  }, []);

  const seed = async () => {
    setSeeding(true);
    setSeedMessage(null);
    try {
      const res = await invoke('seedDemo', { projectKey });
      setSeedMessage(res.message);
      setMode('demo');
      await load(projectKey, 'demo');
    } catch (e) {
      setSeedMessage(`Seeding failed: ${e.message || e}`);
    } finally {
      setSeeding(false);
    }
  };

  const resetBaseline = async () => {
    try {
      const res = await invoke('resetBaseline', { projectKey, mode });
      setSeedMessage(res.message);
      await load(projectKey, mode);
    } catch (e) {
      setSeedMessage(`Reset baseline failed: ${e.message || e}`);
    }
  };

  const simulate = async () => {
    try {
      const res = await invoke('simulate', {
        projectKey,
        mode: analysis?.source === 'demo-dataset' ? 'demo-builtin' : mode,
        taskId: simTask,
        extraDays: Number(simDays) || 0,
      });
      setSimResult(res);
    } catch (e) {
      setSimResult({ verdict: `Simulation failed: ${e.message || e}` });
    }
  };

  if (loading && !analysis) return <Spinner label="Computing critical path" />;

  const floatRows = analysis
    ? [...analysis.tasks].sort((a, b) => a.float - b.float || a.es - b.es).slice(0, 25)
    : [];
  const twg = analysis?.teamworkGraph;
  const baseline = analysis?.baseline;

  return (
    <Stack space="space.200">
      <Heading size="large">CriticalPath — why is this project late?</Heading>
      <Text>
        Deterministic critical-path analysis from Blocks links and estimates.
        Durations are working days on a Mon–Fri calendar. Red bars are
        zero-float: slip there moves the finish date day-for-day. Pale tails
        show float — how far a task can slip for free.
      </Text>

      <Inline space="space.100" alignBlock="center">
        <Select
          label="Dataset"
          value={DATASET_OPTIONS.find((o) => o.value === mode) || DATASET_OPTIONS[0]}
          options={DATASET_OPTIONS}
          onChange={(e) => {
            setMode(e.value);
            load(projectKey, e.value);
          }}
        />
        <Button onClick={seed} isDisabled={seeding}>
          {seeding ? 'Loading demo dataset…' : 'Load demo dataset (33 tasks)'}
        </Button>
        <Button appearance="subtle" onClick={() => load(projectKey, mode)}>
          Refresh
        </Button>
      </Inline>
      {seedMessage && <SectionMessage appearance="success"><Text>{seedMessage}</Text></SectionMessage>}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}

      {analysis && (
        <Stack space="space.200">
          <Inline space="space.200">
            <Lozenge appearance="inprogress">{analysis.durationDays} working days</Lozenge>
            {analysis.scopeLabel && <Lozenge appearance="success">{analysis.scopeLabel}</Lozenge>}
            {analysis.finishDate && (
              <Lozenge appearance="moved">
                {analysis.startDate} → {analysis.finishDate}
                {analysis.calendarSpanDays ? ` (${analysis.calendarSpanDays} calendar days)` : ''}
              </Lozenge>
            )}
            <Lozenge>{analysis.taskCount} tasks</Lozenge>
            <Lozenge>{analysis.dependencyCount} dependencies</Lozenge>
            <Lozenge appearance="removed">{analysis.criticalTaskCount} critical</Lozenge>
          </Inline>
          <Text>
            <Strong>Critical chain:</Strong>{' '}
            {analysis.criticalChain.map((t) => t.id).join(' → ') || 'none'}
          </Text>
          {analysis.notes?.map((n, i) => (
            <SectionMessage key={i} appearance="warning"><Text>{n}</Text></SectionMessage>
          ))}

          <Heading size="medium">
            Schedule{analysis.startDate ? ` (${analysis.startDate} → ${analysis.finishDate || ''})` : ''}
          </Heading>
          <Stack space="space.050">
            {analysis.tasks.slice(0, 60).map((t) => (
              <GanttRow key={t.id} task={t} duration={analysis.durationDays} />
            ))}
          </Stack>
          {analysis.tasks.length > 60 && (
            <Text>Showing first 60 of {analysis.tasks.length} tasks by early start.</Text>
          )}

          <Heading size="medium">Float table (least float first)</Heading>
          <DynamicTable
            head={{
              cells: [
                { key: 'task', content: 'Task' },
                { key: 'dur', content: 'Duration' },
                { key: 'float', content: 'Float' },
                { key: 'dates', content: 'Dates' },
                { key: 'owner', content: 'Owner' },
                { key: 'basis', content: 'Basis' },
              ],
            }}
            rows={floatRows.map((t) => ({
              key: t.id,
              isHighlighted: t.isCritical,
              cells: [
                {
                  key: 'task',
                  content: (
                    <Inline space="space.050">
                      <Text>{t.id} {t.name}</Text>
                      {t.isCritical && <Lozenge appearance="removed">critical</Lozenge>}
                    </Inline>
                  ),
                },
                { key: 'dur', content: `${t.dur}d` },
                { key: 'float', content: `${t.float}d` },
                { key: 'dates', content: t.startDate ? `${t.startDate} → ${t.finishDate}` : '—' },
                { key: 'owner', content: t.assignee || 'no owner' },
                { key: 'basis', content: t.durationBasis || '—' },
              ],
            }))}
            rowsPerPage={10}
          />

          <Heading size="medium">Risks by severity</Heading>
          {analysis.risks.length === 0 && <Text>No schedule risks detected.</Text>}
          {SEVERITY_GROUPS.map((g) => {
            const items = analysis.risks.filter((r) => r.severity === g.key);
            if (!items.length) return null;
            return (
              <Stack key={g.key} space="space.050">
                <Inline space="space.050">
                  <Lozenge appearance={g.appearance}>{g.label}</Lozenge>
                  <Text>{items.length}</Text>
                </Inline>
                {items.slice(0, 8).map((r, i) => (
                  <Text key={i}>⚠️ {r.message}</Text>
                ))}
                {items.length > 8 && <Text>…and {items.length - 8} more.</Text>}
              </Stack>
            );
          })}

          <Heading size="medium">Critical task owners — Teamwork Graph</Heading>
          {twg?.owners?.some((o) => o.assignedWorkItemsInGraph > 0 || o.teams?.length) ? (
            <Stack space="space.050">
              {twg.owners.map((o, i) => (
                <Text key={i}>
                  {o.name || o.accountId}
                  {o.teams?.length ? ` · teams: ${o.teams.join(', ')}` : ''}
                  {typeof o.assignedWorkItemsInGraph === 'number'
                    ? ` · ${o.assignedWorkItemsInGraph} assigned work item(s) in graph`
                    : ''}
                  {o.sampleTitles?.length ? ` (${o.sampleTitles.join('; ')})` : ''}
                  {o.error ? ' · graph context unavailable for this owner' : ''}
                </Text>
              ))}
              {twg.note && <Text>{twg.note}</Text>}
            </Stack>
          ) : (
            <Text>{twg?.note || 'No Teamwork Graph context available.'}</Text>
          )}

          <Heading size="medium">Delay attribution vs baseline</Heading>
          {baseline ? (
            <Stack space="space.050">
              <Text>{baseline.verdict}</Text>
              <Text>
                Baseline basis: first analysis of this dataset, captured{' '}
                {baseline.baselineCapturedAt}
                {baseline.baselineDurationDays != null
                  ? ` at ${baseline.baselineDurationDays} working days`
                  : ''}
                {baseline.baselineFinishDate
                  ? ` (finish ${baseline.baselineFinishDate})`
                  : ''}
                . Drift and float eaten are measured against that snapshot,
                not against due dates.
              </Text>
              {baseline.floatEaten?.length > 0 && (
                <Stack space="space.050">
                  <Text><Strong>Float eaten since baseline:</Strong></Text>
                  {baseline.floatEaten.map((f) => (
                    <Text key={f.id}>
                      {f.id} {f.name} — float {f.baselineFloat}d → {f.currentFloat}d
                      {' '}(−{f.eatenDays}d){f.isCriticalNow ? ' — now critical' : ''}
                    </Text>
                  ))}
                </Stack>
              )}
              {baseline.newlyCritical?.length > 0 && (
                <Text>Newly critical since baseline: {baseline.newlyCritical.join(', ')}</Text>
              )}
              <Button appearance="subtle" onClick={resetBaseline}>
                Reset baseline to today
              </Button>
            </Stack>
          ) : (
            <Text>
              No baseline yet for this dataset. Baselines are captured on the
              first analysis of a real project dataset and stored in app storage.
            </Text>
          )}

          <Heading size="medium">Slip simulation</Heading>
          <Inline space="space.100" alignBlock="end">
            <Textfield
              label="Task key"
              value={simTask}
              onChange={(e) => setSimTask(e.target.value)}
            />
            <Textfield
              label="Extra days"
              value={simDays}
              onChange={(e) => setSimDays(e.target.value)}
            />
            <Button appearance="primary" onClick={simulate}>Simulate</Button>
          </Inline>
          {simResult && (
            <SectionMessage appearance={simResult.finishMovesDays > 0 ? 'warning' : 'success'}>
              <Text>
                {simResult.verdict ||
                  `Finish moves ${simResult.finishMovesDays} day(s): ${simResult.durationBefore} → ${simResult.durationAfter} days.`}
              </Text>
            </SectionMessage>
          )}

          <Text>
            Ask Rovo: open the CriticalPath agent and ask “Why is this project
            late?” — it answers only from this computed evidence. The same
            tools are exposed over MCP for Rovo Studio agents.
          </Text>
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
