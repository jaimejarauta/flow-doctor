import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Strong, Select, Heading, Stack, Inline, Lozenge, Link, DynamicTable, Spinner, SectionMessage, Button, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';

const tone = (s) => (s >= 75 ? 'success' : s >= 50 ? 'inprogress' : 'removed');
const msg = (e) => String(e?.message ?? e);

// Loads one resolver call; each section owns its loading/error state so one failure never blanks the page.
const useCall = (name, payload, key) => {
  const [s, setS] = useState({ loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!payload.projectKey) return;
    setS({ loading: true });
    invoke(name, payload).then((data) => setS({ data })).catch((error) => setS({ error: msg(error) }));
  }, [key, n]);
  return [s, () => setN(n + 1)];
};

const Section = ({ title, state, retry, children }) => (
  <Stack space="space.100">
    <Heading size="medium">{title}</Heading>
    {state.loading ? <Spinner label={`Loading ${title}`} />
      : state.error ? <SectionMessage appearance="error" title={`${title} unavailable`}><Text>{state.error}</Text><Button onClick={retry}>Retry</Button></SectionMessage>
      : children(state.data)}
  </Stack>
);

const Partial = ({ search, trace, order }) => (search || trace) ? (
  <SectionMessage appearance="warning" title="Partial data">
    {search ? <Text>The search hit its limit of 500 issues, so some issues were not read ({order}). Counts are lower bounds.</Text> : null}
    {trace ? <Text>Blocker tracing hit its depth, node or time budget: some blocker chains are incomplete.</Text> : null}
  </SectionMessage>
) : null;

const Onboarding = ({ appId }) => (
  <SectionMessage appearance="discovery" title="New site or no history yet?">
    <Stack space="space.100">
      <Text>Flow Doctor reads issue changelogs. A new project has no history, so stuck counts and forecasts stay empty until issues age and get resolved. Set the stuck threshold to 0d to see the report now.</Text>
      <Text><Strong>Use the same tools from an AI agent (MCP):</Strong></Text>
      <Text>AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/{appId ?? '<APP_UUID>'}</Text>
      <Text>Then run /mcp, authorize, and ask "what is stuck in {'<PROJECT>'}?". An admin must first enable the tools under Atlassian Administration, Apps, Connected apps, Flow Doctor.</Text>
    </Stack>
  </SectionMessage>
);

const day = (d, horizon) => d ?? `beyond ${horizon} weeks`;

const App = () => {
  const ctx = useProductContext();
  const projectKey = ctx?.extension?.project?.key;
  const [days, setDays] = useState(7);
  const [h, retryH] = useCall('health', { projectKey, days }, `${projectKey}-${days}`);
  const [fl, retryF] = useCall('flow', { projectKey }, projectKey);
  const [info] = useCall('info', { projectKey }, projectKey);
  const empty = h.data && h.data.openCount === 0 && fl.data && fl.data.sample === 0;
  const emptyish = (h.data && !h.data.stuck.length) || (fl.data && !fl.data.sample);

  return (
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center">
        <Heading size="large">Flow health</Heading>
        {h.data && <><Lozenge appearance={tone(h.data.score)} isBold>{h.data.score}/100</Lozenge><Text>{h.data.openCount} open issues</Text></>}
      </Inline>
      {(empty || emptyish) && <Onboarding appId={info.data?.appId} />}
      <Select appearance="default" spacing="compact" value={{ label: `Stuck threshold: ${days}d`, value: days }} options={[0, 3, 7, 14].map((d) => ({ label: `Stuck threshold: ${d}d`, value: d }))} onChange={(o) => setDays(o.value)} />

      <Section title="Health" state={h} retry={retryH}>{(data) => (
        <Stack space="space.150">
          <Partial search={data.partial} trace={data.traceTruncated} order="oldest-updated first" />
          <Heading size="small">Stuck issues{data.stuckTruncated ? ` (showing ${data.stuckReturned} of ${data.stuckCount})` : ''}</Heading>
          {data.stuck.length ? (
            <DynamicTable
              head={{ cells: ['Issue', 'Status', 'Days', 'Next step'].map((content) => ({ content })) }}
              rows={data.stuck.map((s) => ({ key: s.key, cells: [{ content: <Link href={`/browse/${s.key}`}>{s.key}</Link> }, { content: s.status }, { content: s.estimated ? `~${s.days} (est.)` : String(s.days) }, { content: s.nudge }] }))}
            />
          ) : <Text>Nothing stuck at this threshold.</Text>}
          <Heading size="small">Root blockers</Heading>
          {data.rootBlockers.length ? data.rootBlockers.map((r) => (
            <Text key={r.key}><Link href={`/browse/${r.key}`}><Strong>{r.key}</Strong></Link> blocks {r.blocks.join(', ')}</Text>
          )) : <Text>No unresolved blocker chains.</Text>}
          {data.restrictedBlockers?.length ? <Text>{data.restrictedBlockers.length} blocker(s) hidden by your permissions: {data.restrictedBlockers.join(', ')}</Text> : null}
          <Heading size="small">Duplicate suspects</Heading>
          {data.duplicates.length ? data.duplicates.map((d) => (
            <Text key={d.a + d.b}>{d.a} ~ {d.b} ({Math.round(d.score * 100)}%): {d.summaryA}</Text>
          )) : <Text>No likely duplicates.</Text>}
        </Stack>
      )}</Section>

      <Section title="Flow metrics" state={fl} retry={retryF}>{(f) => (
        <Stack space="space.150">
          <Partial search={f.partial?.done || f.partial?.open} order="finished: newest first; open: oldest first" />
          {f.sample ? (
            <Text>Cycle time p50/p85/p95: {f.cycleDays.p50}/{f.cycleDays.p85}/{f.cycleDays.p95} days over {f.sample} finished issues. Flow efficiency {f.flowEfficiencyPct}%. Time piles up in: <Strong>{f.bottleneck ?? 'n/a'}</Strong>.</Text>
          ) : <Text>No finished issues with a known work start in the last 12 weeks: cycle-time stats unavailable.</Text>}
          <Heading size="small">Aging WIP{f.agingTruncated ? ` (showing ${f.agingReturned} of ${f.agingTotal})` : ''}</Heading>
          {f.aging.length ? f.aging.map((a) => (
            <Text key={a.key}><Lozenge appearance={a.alert === 'overdue' ? 'removed' : 'inprogress'}>{a.alert}</Lozenge> <Link href={`/browse/${a.key}`}>{a.key}</Link> {a.note}</Text>
          )) : <Text>No in-progress issue is older than the historical median.</Text>}
        </Stack>
      )}</Section>

      <Section title="Delivery forecast (Monte Carlo)" state={fl} retry={retryF}>{(f) => (
        f.forecast.error ? <Text>{f.forecast.error}</Text> : (
          <Stack space="space.100">
            <Text>{f.forecast.remaining} open issues done by (UTC dates):</Text>
            <Inline space="space.100">
              <Lozenge appearance="success">50%: {day(f.forecast.confidence.p50, f.forecast.horizonWeeks)}</Lozenge>
              <Lozenge appearance="inprogress">85%: {day(f.forecast.confidence.p85, f.forecast.horizonWeeks)}</Lozenge>
              <Lozenge appearance="removed">95%: {day(f.forecast.confidence.p95, f.forecast.horizonWeeks)}</Lozenge>
            </Inline>
          </Stack>
        )
      )}</Section>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
