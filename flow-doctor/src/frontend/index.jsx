import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Strong, Select, Heading, Stack, Inline, Lozenge, Link, DynamicTable, Spinner, SectionMessage, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';

const tone = (s) => (s >= 75 ? 'success' : s >= 50 ? 'inprogress' : 'removed');

const App = () => {
  const ctx = useProductContext();
  const [data, setData] = useState();
  const [err, setErr] = useState();
  const [days, setDays] = useState(7);
  const projectKey = ctx?.extension?.project?.key;
  useEffect(() => {
    if (projectKey) invoke('health', { projectKey, days }).then(setData).catch((e) => setErr(String(e)));
  }, [projectKey, days]);

  if (err) return <SectionMessage appearance="error" title="Flow Doctor failed"><Text>{err}</Text></SectionMessage>;
  if (!data) return <Spinner label="Diagnosing flow" />;
  return (
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center">
        <Heading size="large">Flow health</Heading>
        <Lozenge appearance={tone(data.score)} isBold>{data.score}/100</Lozenge>
        <Text>{data.openCount} open issues</Text>
      </Inline>
      <Select appearance="default" spacing="compact" value={{ label: `Stuck threshold: ${days}d`, value: days }} options={[0, 3, 7, 14].map((d) => ({ label: `Stuck threshold: ${d}d`, value: d }))} onChange={(o) => { setData(undefined); setDays(o.value); }} />
      <Heading size="medium">Stuck issues</Heading>
      {data.stuck.length ? (
        <DynamicTable
          head={{ cells: ['Issue', 'Status', 'Days', 'Next step'].map((content) => ({ content })) }}
          rows={data.stuck.map((s) => ({ key: s.key, cells: [{ content: <Link href={`/browse/${s.key}`}>{s.key}</Link> }, { content: s.status }, { content: String(s.days) }, { content: s.nudge }] }))}
        />
      ) : <Text>Nothing stuck. Nice.</Text>}
      <Heading size="medium">Root blockers</Heading>
      {data.rootBlockers.length ? data.rootBlockers.map((r) => (
        <Text key={r.key}><Link href={`/browse/${r.key}`}><Strong>{r.key}</Strong></Link> blocks {r.blocks.join(', ')}</Text>
      )) : <Text>No unresolved blocker chains.</Text>}
      <Heading size="medium">Duplicate suspects</Heading>
      {data.duplicates.length ? data.duplicates.map((d) => (
        <Text key={d.a + d.b}>{d.a} ~ {d.b} ({Math.round(d.score * 100)}%): {d.summaryA}</Text>
      )) : <Text>No likely duplicates.</Text>}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
