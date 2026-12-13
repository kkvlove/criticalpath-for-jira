import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Heading, Lozenge, SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    view.getContext().then(async (ctx) => {
      try {
        const res = await invoke('getIssueContext', {
          issueKey: ctx?.extension?.issue?.key,
          projectKey: ctx?.extension?.project?.key,
        });
        setData(res);
      } catch (e) {
        setError(String(e.message || e));
      }
    });
  }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Checking critical path" />;
  if (data.error) return <Text>{data.error}</Text>;

  return (
    <Stack space="space.100">
      <Heading size="small">CriticalPath</Heading>
      <Lozenge appearance={data.isCritical ? 'removed' : 'success'}>
        {data.isCritical ? 'On critical path' : `${data.float} day(s) float`}
      </Lozenge>
      <Text>{data.verdict}</Text>
      <Text>Duration {data.dur}d · early start day {data.es} · early finish day {data.ef}</Text>
      <Text>Blocked by: {data.blockedBy.join('; ') || 'nothing'}</Text>
      <Text>Blocking: {data.blocking.join('; ') || 'nothing'}</Text>
      <Text>Project duration {data.projectDurationDays} working days{data.scopeLabel ? ` (${data.scopeLabel})` : ''}. Chain: {data.criticalChain}</Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
