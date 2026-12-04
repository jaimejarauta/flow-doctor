import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, EmptyState, Heading, Inline, Link, Lozenge, ProgressBar, SectionMessage,
  Select, Spinner, Stack, Strong, Tab, TabList, TabPanel, Tabs, Text, xcss, useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const THRESHOLDS = [0, 3, 7, 14];
const scoreAppearance = (s) => (s >= 75 ? 'success' : s >= 50 ? 'inprogress' : 'removed');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const browse = (key) => `/browse/${key}`;

const tile = xcss({ borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'border.radius', padding: 'space.150', minWidth: '140px' });
const action = xcss({ backgroundColor: 'color.background.neutral', borderRadius: 'border.radius', padding: 'space.150' });

// One resolver call per section, so a failure in one never blanks the page.
function useCall(name, payload) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(payload);
  useEffect(() => {
    if (!payload.projectKey) return undefined; // product context arrives asynchronously
    let current = true; // drop the response if the threshold changed while it was in flight
    setState({ loading: true });
    invoke(name, payload)
      .then((data) => current && setState({ data }))
      .catch((e) => current && setState({ error: String(e?.message ?? e) }));
    return () => { current = false; };
  }, [key, attempt]);
  return [state, () => setAttempt((n) => n + 1)];
}

const Loaded = ({ title, state, retry, children }) => {
  if (state.loading) return <Spinner label={`Loading ${title}`} />;
  if (state.error) {
    return (
      <SectionMessage appearance="error" title={`${title} could not be loaded`}>
        <Text>{state.error}</Text>
        <Button onClick={retry}>Try again</Button>
      </SectionMessage>
    );
  }
  return children(state.data);
};

const Partial = ({ search, trace, subset }) => (search || trace || subset) && (
  <SectionMessage appearance="warning" title="Partial data">
    {search && <Text>The search stopped at 500 issues. Counts below are lower bounds.</Text>}
    {trace && <Text>Some blocker chains were cut at the depth, node or time limit.</Text>}
    {subset && <Text>Actions and root blockers come from the first {subset.traced} of {subset.total} blocked issues (least recently updated first). The blocked count is complete.</Text>}
  </SectionMessage>
);

const Owner = ({ name }) => (name === 'UNASSIGNED' ? <Lozenge appearance="removed">Unassigned</Lozenge> : <Text>{name}</Text>);
const Age = ({ days, estimated }) => <Text>{days == null ? 'unknown' : `${estimated ? 'at most ' : ''}${days}d`}</Text>;

const issueCell = (key, summary) => ({
  content: <Stack space="space.0"><Link href={browse(key)}>{key}</Link><Text>{summary}</Text></Stack>,
});

const Table = ({ head, rows }) => (
  <DynamicTable head={{ cells: head.map((content) => ({ content })) }} rows={rows.map((cells, i) => ({ key: String(i), cells }))} />
);

// ---- Health tab ----

const NothingToUnblock = ({ h }) => {
  if (!h.blockedCount) return <EmptyState header="Nothing to unblock" description="No open issue is blocked or has been idle past the threshold." />;
  const why = h.cycle
    ? 'Some of them wait on each other in a loop, so no single issue is the root. Remove one of the "is blocked by" links to break it.'
    : 'Their blockers are hidden by your permissions or were cut at the trace limit, so no root blocker could be named.';
  return <EmptyState header="No single blocker to clear" description={`${plural(h.blockedCount, 'issue')} blocked. ${why}`} />;
};

const UnblockToday = ({ h }) => (
  <Stack space="space.100">
    <Heading size="medium">Unblock today</Heading>
    {h.today.length ? h.today.map((t, i) => (
      <Box key={t.issue} xcss={action}>
        <Stack space="space.050">
          <Inline space="space.100" alignBlock="center">
            <Text><Strong>{i + 1}.</Strong></Text>
            <Link href={browse(t.issue)}>{t.issue}</Link>
            <Text>{t.summary}</Text>
          </Inline>
          <Text><Strong>{t.action}.</Strong> {t.why}</Text>
        </Stack>
      </Box>
    )) : <NothingToUnblock h={h} />}
  </Stack>
);

const ScoreBreakdown = ({ score, parts }) => (
  <Stack space="space.100">
    <Heading size="medium">Score</Heading>
    <ProgressBar value={score / 100} appearance={score >= 75 ? 'success' : 'default'} />
    <Text>
      {score} (rounded) = 100 - {parts.stuck} (stuck) - {parts.blocked} (blocked) - {parts.duplicates} (duplicates).
      Each term is the share of open issues affected, weighted 50, 30 and 20. Issues with unknown age count as open, never as stuck.
    </Text>
  </Stack>
);

const RootBlockers = ({ roots, hidden }) => (
  <Stack space="space.100">
    <Heading size="medium">Root blockers</Heading>
    {roots.length ? (
      <Table
        head={['Blocker', 'Owner', 'In status', 'Frees', 'Downstream']}
        rows={roots.map((r) => [
          issueCell(r.key, r.summary),
          { content: <Owner name={r.assignee} /> },
          { content: <Age days={r.idleDays} estimated={r.estimated} /> },
          { content: <Text>{r.frees.join(', ') || 'none alone'}</Text> },
          { content: <Text>{r.blocks.join(', ')}</Text> },
        ])}
      />
    ) : <Text>No unresolved blocker chains.</Text>}
    {hidden.length > 0 && <Text>{plural(hidden.length, 'blocker')} hidden by your permissions: {hidden.join(', ')}.</Text>}
  </Stack>
);

const StuckIssues = ({ data }) => (
  <Stack space="space.100">
    <Heading size="medium">{data.stuckTruncated ? `Stuck issues (${data.stuckReturned} of ${data.stuckCount})` : 'Stuck issues'}</Heading>
    {data.stuck.length ? (
      <Table
        head={['Issue', 'Status', 'Days', 'Next step']}
        rows={data.stuck.map((s) => [
          issueCell(s.key, s.summary),
          { content: <Lozenge>{s.status}</Lozenge> },
          { content: <Age days={s.days} estimated={s.estimated} /> },
          { content: <Text>{s.nudge}</Text> },
        ])}
      />
    ) : <Text>Nothing has sat in one status that long.</Text>}
  </Stack>
);

const Duplicates = ({ rows }) => rows.length > 0 && (
  <Stack space="space.100">
    <Heading size="medium">Possible duplicates{rows.length >= 5 ? ' (top 5)' : ''}</Heading>
    <Table
      head={['Issues', 'Summary', 'Word overlap']}
      rows={rows.map((d) => [
        { content: <Inline space="space.050"><Link href={browse(d.a)}>{d.a}</Link><Text>and</Text><Link href={browse(d.b)}>{d.b}</Link></Inline> },
        { content: <Text>{d.summaryA}</Text> },
        { content: <Text>{Math.round(d.score * 100)}%</Text> },
      ])}
    />
  </Stack>
);

// ---- Flow tab ----

const Stat = ({ label, value, hint }) => (
  <Box xcss={tile}>
    <Stack space="space.050">
      <Text>{label}</Text>
      <Heading size="large">{value}</Heading>
      {hint && <Text>{hint}</Text>}
    </Stack>
  </Box>
);

const Metrics = ({ f }) => (f.sample ? (
  <Stack space="space.150">
    <Inline space="space.150" shouldWrap>
      <Stat label="Cycle time, median" value={`${f.cycleDays.p50}d`} hint={`p85 ${f.cycleDays.p85}d, p95 ${f.cycleDays.p95}d`} />
      <Stat label="Flow efficiency" value={`${f.flowEfficiencyPct}%`} hint="time not spent waiting" />
      <Stat label="Sample" value={String(f.sample)} hint={f.excludedUnknownStart + f.excludedNoCompletion ? `${f.excludedUnknownStart + f.excludedNoCompletion} skipped, start or completion unknown` : 'finished issues, 12 weeks'} />
    </Inline>
    <Table
      head={['Status', 'Days', 'Share']}
      rows={f.byStatus.map((s) => [
        { content: <Inline space="space.100"><Text>{s.status}</Text>{s.waiting && <Lozenge appearance="moved">waiting</Lozenge>}</Inline> },
        { content: <Text>{s.days}</Text> },
        { content: <Text>{s.pct}%</Text> },
      ])}
    />
  </Stack>
) : <NoHistory />);

const Aging = ({ f }) => (
  <Stack space="space.100">
    <Heading size="medium">{f.agingTruncated ? `Aging work in progress (${f.agingReturned} of ${f.agingTotal})` : 'Aging work in progress'}</Heading>
    {f.aging.length ? (
      <Table
        head={['Issue', 'Alert', 'Age']}
        rows={f.aging.map((a) => [
          issueCell(a.key, a.summary),
          { content: <Lozenge appearance={a.alert === 'overdue' ? 'removed' : 'inprogress'}>{a.alert}</Lozenge> },
          { content: <Text>{a.note}</Text> },
        ])}
      />
    ) : <Text>Nothing in progress is older than the historical median.</Text>}
  </Stack>
);

const Forecast = ({ fc, weeksUsed }) => {
  if (fc.error) return <Text>{fc.error}</Text>;
  if (fc.remaining === 0) return <Text>Nothing is open, so there is nothing to forecast.</Text>;
  const when = (d) => d ?? `after ${fc.horizonWeeks} weeks`;
  return (
    <Stack space="space.100">
      <Heading size="medium">Forecast</Heading>
      <Text>If throughput stays like the last {plural(weeksUsed, 'week')} and no scope is added, {plural(fc.remaining, 'open issue')} will be done by these dates (UTC) in 50%, 85% and 95% of {fc.trials.toLocaleString('en-US')} simulated runs. Plan on 85%.</Text>
      <Table
        head={['Confidence', 'Done by', 'Weeks']}
        rows={[['50%', 'p50'], ['85%', 'p85'], ['95%', 'p95']].map(([label, p]) => [
          { content: <Text>{label}</Text> }, { content: <Text>{when(fc.confidence?.[p])}</Text> }, { content: <Text>{fc.weeks?.[p] ?? '-'}</Text> },
        ])}
      />
    </Stack>
  );
};

// ---- Page ----

const NoHistory = () => (
  <SectionMessage appearance="discovery" title="No finished work with history yet">
    <Text>Cycle time and forecasts come from status changelogs of resolved issues. They fill in as issues move through the workflow and get resolved. Set the threshold to 0 days to list everything open.</Text>
  </SectionMessage>
);

const App = () => {
  const projectKey = useProductContext()?.extension?.project?.key;
  const [days, setDays] = useState(7);
  const [health, retryHealth] = useCall('health', { projectKey, days });
  const [flow, retryFlow] = useCall('flow', { projectKey });

  return (
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center" spread="space-between">
        <Inline space="space.150" alignBlock="center">
          {health.data && <Lozenge appearance={scoreAppearance(health.data.score)} isBold>{health.data.score} / 100</Lozenge>}
          {health.data && <Text>{plural(health.data.openCount, 'open issue')}</Text>}
        </Inline>
        <Select
          spacing="compact"
          isSearchable={false}
          value={{ label: `Stuck after ${days} days`, value: days }}
          options={THRESHOLDS.map((d) => ({ label: `Stuck after ${d} days`, value: d }))}
          onChange={(o) => setDays(o.value)}
        />
      </Inline>
      <Tabs id="flow-doctor-tabs">
        <TabList><Tab>Health</Tab><Tab>Flow and forecast</Tab></TabList>
        <TabPanel>
          <Loaded title="health" state={health} retry={retryHealth}>{(h) => (
            <Stack space="space.250">
              <Partial search={h.partial} trace={h.traceTruncated} subset={h.rankingSubset && { traced: h.blockedTraced, total: h.blockedCount }} />
              {h.unknownAgeCount > 0 && <Text>{plural(h.unknownAgeCount, 'issue')} with missing or incomplete status history {h.unknownAgeCount === 1 ? 'is' : 'are'} left out of the stuck count.</Text>}
              <UnblockToday h={h} />
              <ScoreBreakdown score={h.score} parts={h.scoreBreakdown} />
              <RootBlockers roots={h.rootBlockers} hidden={h.restrictedBlockers} />
              <StuckIssues data={h} />
              <Duplicates rows={h.duplicates} />
            </Stack>
          )}</Loaded>
        </TabPanel>
        <TabPanel>
          <Loaded title="flow metrics" state={flow} retry={retryFlow}>{(f) => (
            <Stack space="space.250">
              <Partial search={f.partial.done || f.partial.open} />
              <Metrics f={f} />
              <Aging f={f} />
              <Forecast fc={f.forecast} weeksUsed={f.partial.throughputWeeksUsed} />
            </Stack>
          )}</Loaded>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
