import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, EmptyState, Heading, Inline, Link, Lozenge, ProgressBar, SectionMessage,
  Select, Spinner, Stack, Strong, Tab, TabList, TabPanel, Tabs, Text, xcss, useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { thenText } from './then.js';

const THRESHOLDS = [0, 3, 7, 14];
const scoreAppearance = (s) => (s >= 75 ? 'success' : s >= 50 ? 'inprogress' : 'removed');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const browse = (key) => `/browse/${key}`;

const tile = xcss({ borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'border.radius', padding: 'space.150', minWidth: '140px' });
const answer = xcss({ backgroundColor: 'color.background.neutral', borderColor: 'color.border.brand', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'border.radius', padding: 'space.200' });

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
  const error = state.error || (state.data?.unavailable && (state.data.message || "Couldn't read issues in time, try again"));
  if (error) {
    return (
      <SectionMessage appearance="error" title={`${title} could not be loaded`}>
        <Text>{error}</Text>
        <Button onClick={retry}>Try again</Button>
      </SectionMessage>
    );
  }
  return children(state.data);
};

// Every caveat lives here, closed by default, so the page itself stays short.
const HowWeCount = ({ children }) => {
  const [open, setOpen] = useState(false);
  return (
    <Stack space="space.100">
      <Inline><Button appearance="subtle" onClick={() => setOpen(!open)}>{open ? 'Hide how we count' : 'How we count'}</Button></Inline>
      {open && <Stack space="space.100">{children}</Stack>}
    </Stack>
  );
};

// One short line on the page; the details, with the counts actually fetched, go in How we count.
const PartialNote = ({ show }) => (show ? <SectionMessage appearance="warning"><Text>Partial read: some counts may be low. See How we count.</Text></SectionMessage> : null);
const partialDetails = ({ search, trace, subset }) => [
  search,
  subset && `Actions and root blockers come from the ${subset.traced} of ${subset.total} blocked issues whose chains we could follow to the end; issues behind the blockers that free the most are followed first. Frees counts all fetched issues; Downstream counts only the followed ones.`,
  trace && 'Some blocker chains could not be followed to the end: a limit was reached or a lookup failed.',
].filter(Boolean).map((t) => <Text key={t}>{t}</Text>);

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
  const hidden = h.unverifiedBlockedCount > 0
    ? `${plural(h.unverifiedBlockedCount, 'issue')} ${h.unverifiedBlockedCount === 1 ? 'waits' : 'wait'} on blockers you can't see or that we could not look up. We name no action for ${h.unverifiedBlockedCount === 1 ? 'it' : 'them'}.`
    : '';
  if (!h.blockedCount && hidden) return <EmptyState header="Blockers we could not check" description={hidden} />;
  if (!h.blockedCount && h.partial) return <EmptyState header="Nothing found in the part we read" description={`We read ${plural(h.fetched, 'open issue')} before the search stopped. Others may be blocked.`} />;
  if (!h.blockedCount && h.unknownAgeCount > 0) return <EmptyState header="Nothing to unblock in what we could read" description={`No open issue is blocked, and none we could date is idle past the threshold. ${plural(h.unknownAgeCount, 'issue')} ${h.unknownAgeCount === 1 ? 'has' : 'have'} no complete status history, so ${h.unknownAgeCount === 1 ? 'its' : 'their'} idle time is unknown.`} />;
  if (!h.blockedCount) return <EmptyState header="Nothing to unblock" description="No open issue is blocked or idle past the threshold." />;
  const why = h.cycle
    ? 'Some wait on each other in a loop, so none is the root. Remove one "is blocked by" link to break it.'
    : 'Their blockers are hidden by your permissions or were past the trace limit, so we found no root blocker.';
  return <EmptyState header="No single blocker to clear" description={`${plural(h.blockedCount, 'issue')} blocked. ${why} ${hidden}`.trim()} />;
};

const owns = (t) => (t.assignee === 'UNASSIGNED' ? 'Nobody owns it.' : `${t.assignee} owns it.`);

// The one answer first, then the rest of today's list in smaller type.
const UnblockToday = ({ h }) => {
  const [first, ...rest] = h.today;
  if (!first) return <NothingToUnblock h={h} />;
  return (
    <Stack space="space.200">
      <Box xcss={answer}>
        <Stack space="space.100">
          <Heading size="large">{first.downstream.length ? `Clear ${[first.issue, ...(first.alsoNeeded ?? [])].join(' and ')} first` : first.action}</Heading>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Link href={browse(first.issue)}>{first.issue}</Link>
            <Text>{first.summary}</Text>
            <Owner name={first.assignee} />
          </Inline>
          <Text><Strong>{first.ownerLine ?? owns(first)}</Strong></Text>
          {first.needsLine && <Text>{first.needsLine}.</Text>}
          <Text>{first.freesLine ?? first.why}</Text>
        </Stack>
      </Box>
      {rest.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Then</Heading>
          {rest.map((t) => (
            <Inline key={t.issue} space="space.100" shouldWrap>
              <Link href={browse(t.issue)}>{t.issue}</Link>
              <Text>{thenText(t)}</Text>
            </Inline>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

const FACTORS = { stuck: 'stuck issues', blocked: 'blocked issues', duplicates: 'possible duplicates' };
const reason = (parts) => {
  const lost = Object.entries(parts).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!lost.length) return 'No points lost.';
  const [[top, n], ...rest] = lost;
  return `Most points were lost to ${FACTORS[top]} (${n} of 100).${rest.length ? ` Also: ${rest.map(([k, v]) => `${FACTORS[k]} (${v})`).join(', ')}.` : ''}`;
};

const ScoreBreakdown = ({ score, parts }) => (
  <Stack space="space.100">
    <Heading size="medium">Health score</Heading>
    <ProgressBar value={score / 100} appearance={score >= 75 ? 'success' : 'default'} />
    <Text>{reason(parts)}</Text>
  </Stack>
);

const RootBlockers = ({ roots, hidden, cut }) => (
  <Stack space="space.100">
    <Heading size="medium">Root blockers, biggest first</Heading>
    {roots.length ? (
      <Table
        head={['Blocker', 'Owner', 'In status', 'Frees', 'Waiting behind it', 'Link age (issue-days)']}
        rows={roots.map((r) => [
          issueCell(r.key, r.summary),
          { content: <Owner name={r.assignee} /> },
          { content: <Age days={r.idleDays} estimated={r.estimated} /> },
          { content: <Text>{r.frees.join(', ') || 'none alone'}</Text> },
          { content: <Text>{r.blocks.join(', ')}</Text> },
          { content: <Text>{r.issueDaysWaiting}{r.blocks.length > r.issueDaysKnown ? ` (unknown for ${r.blocks.length - r.issueDaysKnown})` : ''}</Text> },
        ])}
      />
    ) : <Text>{cut ? 'No blocker found in the part we could follow.' : 'No unresolved blocker chains.'}</Text>}
    {hidden.length > 0 && <Text>{plural(hidden.length, 'blocker')} hidden by your permissions: {hidden.join(', ')}.</Text>}
  </Stack>
);

const SuggestedLinks = ({ data }) => data.suggestedLinks?.length > 0 && (
  <Stack space="space.100">
    <Heading size="medium">{data.suggestedLinksTotal > data.suggestedLinks.length ? `Possible missing links (${data.suggestedLinks.length} of ${data.suggestedLinksTotal})` : 'Possible missing links'}</Heading>
    {data.suggestedLinks.map((l) => <Text key={`${l.issue}-${l.mentions}`}>{l.message}.</Text>)}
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
    ) : <Text>{data.partial ? 'Nothing in the part we read has sat in one status that long.' : data.unknownAgeCount > 0 ? `Nothing we could date has sat in one status that long. ${plural(data.unknownAgeCount, 'issue')} ${data.unknownAgeCount === 1 ? 'has' : 'have'} no complete history, so the age is unknown.` : 'No started work has been idle that long.'}</Text>}
  </Stack>
);

const Duplicates = ({ rows, total }) => rows.length > 0 && (
  <Stack space="space.100">
    <Heading size="medium">Possible duplicates{total > rows.length ? ` (${rows.length} of ${total})` : ''}</Heading>
    <Table
      head={['Issues', 'Summary', 'Word overlap']}
      rows={rows.map((d) => [
        { content: <Inline space="space.050"><Link href={browse(d.a)}>{d.a}</Link><Text>and</Text><Link href={browse(d.b)}>{d.b}</Link></Inline> },
        { content: <Text>{d.summaryA} / {d.summaryB}</Text> },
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
    <Heading size="medium">How long work takes</Heading>
    <Inline space="space.150" shouldWrap>
      <Stat label="Cycle time, median" value={`${f.cycleDays.p50}d`} hint={`p85 ${f.cycleDays.p85}d, p95 ${f.cycleDays.p95}d`} />
      <Stat label="Flow efficiency, estimated" value={f.flowEfficiencyPct == null ? 'Unavailable' : `${f.flowEfficiencyPct}%`} />
      <Stat label="Sample" value={String(f.sample)} hint={f.excludedUnknownStart + f.excludedNoCompletion ? `${f.excludedUnknownStart + f.excludedNoCompletion} skipped: start or finish unknown` : 'finished, last 12 weeks'} />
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

const FlowNotes = ({ f }) => (
  <>
    {f.sample > 0 && <Text>Flow efficiency is an estimate from status names, not measured working time. {f.waitingStatuses?.length ? `Counted as waiting here: ${f.waitingStatuses.join(', ')}.` : 'No status here was counted as waiting.'} Every other status counts as work, even when people are waiting in it (an approval step, say), and time in a review status counts as waiting even while someone reviews.</Text>}
    {f.sample > 0 && <Text>The waiting rule: names with blocked, wait, hold, pending, review or queue, and statuses in the "To Do" category, as listed by Jira (also the common Spanish words, such as pendiente or por hacer).</Text>}
    {f.unclassifiedStatuses?.length > 0 && <Text>We could not tell whether {f.unclassifiedStatuses.join(', ')} {f.unclassifiedStatuses.length === 1 ? 'is' : 'are'} waiting or work, so {f.unclassifiedStatuses.length === 1 ? 'it counts' : 'they count'} as work. Efficiency and cycle times may be too high{f.partial?.statusesUnread ? ' because the status list could not be read' : ''}.</Text>}
  </>
);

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
    ) : <Text>{f.cycleDays.p50 == null ? 'There is no finished-work history to compare against yet.' : 'Nothing in progress is older than the historical median.'}</Text>}
  </Stack>
);

const ForecastNotes = ({ fc, weeksUsed }) => (fc.error || !fc.remaining ? null : (
  <>
    <Text>The forecast uses {plural(fc.sample.completed, 'finished issue')} in {fc.sample.nonzeroWeeks} of the last {plural(weeksUsed, 'week')}. If the team keeps this pace and adds no work, the {plural(fc.remaining, 'open issue')} should be done by those dates. Each row is the share of simulated runs that finish by then.</Text>
    {fc.estimated && <Text>The search for finished issues stopped at its limit, so the forecast uses only the most recent weeks. The dates may be too optimistic.</Text>}
    {fc.sample.small && !fc.estimated && <Text>Few finished issues or active weeks: treat the dates as rough.</Text>}
  </>
));

const Forecast = ({ fc }) => {
  if (fc.error) return <Text>{fc.error}</Text>;
  if (fc.remaining === 0) return <Text>Nothing is open, so there is nothing to forecast.</Text>;
  const when = (d) => d ?? 'beyond the forecast window';
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Heading size="medium">{fc.confidence?.p85 ? `Likely done by ${fc.confidence.p85}` : 'Likely done: beyond the forecast window'}</Heading>
        {(fc.estimated || fc.sample.small) && <Lozenge appearance="moved">rough</Lozenge>}
      </Inline>
      <Table
        head={['Share of runs', 'Done by (UTC)', 'Weeks']}
        rows={[['Half (50%)', 'p50'], ['Most (85%)', 'p85'], ['Nearly all (95%)', 'p95']].map(([label, p]) => [
          { content: <Text>{label}</Text> }, { content: <Text>{when(fc.confidence?.[p])}</Text> }, { content: <Text>{fc.weeks?.[p] ?? '-'}</Text> },
        ])}
      />
    </Stack>
  );
};

// ---- Page ----

const NoHistory = () => (
  <SectionMessage appearance="discovery" title="No usable cycle-time sample yet">
    <Text>Cycle time needs finished issues whose status history shows work starting. The forecast needs only completion dates, so it can appear without this. Both fill in as issues move through the workflow and get resolved.</Text>
  </SectionMessage>
);

const App = () => {
  const projectKey = useProductContext()?.extension?.project?.key;
  const [days, setDays] = useState(7);
  const [health, retryHealth] = useCall('health', { projectKey, days });
  const [flow, retryFlow] = useCall('flow', { projectKey });
  const [standupOpen, setStandupOpen] = useState(false); // the stand-up reads more history, so load it only when its tab is opened
  const [standup, retryStandup] = useCall('standup', { projectKey: standupOpen ? projectKey : undefined });

  return (
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center" spread="space-between">
        <Inline space="space.150" alignBlock="center">
          {health.data && !health.data.unavailable && <Lozenge appearance={scoreAppearance(health.data.score)} isBold>Health {health.data.score} of 100{health.data.partial ? ', partial read' : ''}</Lozenge>}
          {health.data && !health.data.unavailable && <Text>{plural(health.data.openCount, 'open issue')}</Text>}
        </Inline>
        <Select
          spacing="compact"
          isSearchable={false}
          value={{ label: `Stuck after ${days} days`, value: days }}
          options={THRESHOLDS.map((d) => ({ label: `Stuck after ${d} days`, value: d }))}
          onChange={(o) => setDays(o.value)}
        />
      </Inline>
      <Tabs id="flow-doctor-tabs" onChange={(i) => i === 2 && setStandupOpen(true)}>
        <TabList><Tab>Health</Tab><Tab>Flow and forecast</Tab><Tab>Stand-up</Tab></TabList>
        <TabPanel>
          <Loaded title="health" state={health} retry={retryHealth}>{(h) => (
            <Stack space="space.300">
              <UnblockToday h={h} />
              {h.cycle && h.today.length > 0 && <Text>Some blocked issues wait on each other in a loop. Break one "is blocked by" link.</Text>}
              <PartialNote show={h.partial || h.traceTruncated || h.rankingSubset} />
              <RootBlockers roots={h.rootBlockers} hidden={h.restrictedBlockers} cut={h.partial || h.traceTruncated || h.timedOut} />
              <StuckIssues data={h} />
              <SuggestedLinks data={h} />
              <Duplicates rows={h.duplicates} total={h.duplicateCount} />
              <ScoreBreakdown score={h.score} parts={h.scoreBreakdown} />
              <HowWeCount>
                {h.today[0]?.freesLine && <Text>{h.today[0].why}</Text>}
                {h.today[0]?.deliveryImpactDays > 0 && <Text>The delivery date could come about {plural(h.today[0].deliveryImpactDays, 'day')} sooner if {h.today[0].issue} is cleared. This is a scenario, not a forecast. {h.today[0].deliveryImpactCaveat}</Text>}
                {partialDetails({ search: h.partial && `The read stopped early, after ${h.fetched} open issues: a search limit was reached or a lookup failed. Counts may be low.`, trace: h.traceTruncated, subset: h.rankingSubset && { traced: h.blockedTraced, total: h.blockedCount } })}
                <Text>The score: each factor is the share of open issues affected. Issues with unknown age are never counted as stuck.</Text>
                <Text>Based on {plural(h.openCount, 'open issue')}. Status history is complete for {h.historyCoverage.complete}, cut short for {h.historyCoverage.truncated} and missing for {h.historyCoverage.missing}; only complete history of started work counts toward stuck.{h.backlogIdleCount > 0 && ` ${plural(h.backlogIdleCount, 'issue')} currently in To Do ${h.backlogIdleCount === 1 ? 'has' : 'have'} waited past the threshold: worth a backlog review, not counted as stuck.`}{h.unverifiedBlockedCount > 0 && ` ${plural(h.unverifiedBlockedCount, 'issue')} with hidden or unchecked blockers ${h.unverifiedBlockedCount === 1 ? 'is' : 'are'} not counted as blocked.`}</Text>
                <Text>To see the blocker web, open Apps, then Blocker map. It shows up to 150 issues and says when it is cut.</Text>
              </HowWeCount>
            </Stack>
          )}</Loaded>
        </TabPanel>
        <TabPanel>
          <Loaded title="flow metrics" state={flow} retry={retryFlow}>{(f) => (
            <Stack space="space.250">
              <PartialNote show={f.partial.done || f.partial.open} />
              <Forecast fc={f.forecast} />
              <Metrics f={f} />
              <Aging f={f} />
              <HowWeCount>
                {(f.partial.done || f.partial.open) && <Text>A search stopped at its page budget or 18 s time limit: {f.partial.doneFetched} finished and {f.partial.openFetched} open issues fetched. Counts are lower bounds.</Text>}
                <ForecastNotes fc={f.forecast} weeksUsed={f.partial.throughputWeeksUsed} />
                <FlowNotes f={f} />
              </HowWeCount>
            </Stack>
          )}</Loaded>
        </TabPanel>
        <TabPanel>
          <Loaded title="stand-up" state={standup} retry={retryStandup}>{(s) => (
            <Stack space="space.100">
              <Heading size="small">Read this at stand-up</Heading>
              {s.brief.map((line, i) => <Text key={i}>{line}</Text>)}
              <HowWeCount>
                <Text>Actions first, then what became blocked or unblocked in the last 24 hours, then the issues stuck longest (7 days or more). The same sentences come from the standup-brief tool.</Text>
              </HowWeCount>
            </Stack>
          )}</Loaded>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
