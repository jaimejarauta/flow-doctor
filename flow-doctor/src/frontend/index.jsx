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
  const error = state.error || (state.data?.unavailable && (state.data.message || 'Could not read the issues in time. Try again.'));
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
const PartialNote = ({ show }) => (show ? <SectionMessage appearance="warning"><Text>We could not read every issue, so some counts may be low. Open How we count for details.</Text></SectionMessage> : null);
const partialDetails = ({ search, trace, subset }) => [
  search,
  subset && `We followed the blocker chains of ${subset.traced} of the ${subset.total} blocked issues to the end, starting with the blockers that free the most. The actions and root blockers come from those chains. The Frees column counts every issue we read.`,
  trace && 'Some blocker chains could not be followed to the end, because a limit was reached or a lookup failed.',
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
    ? `${plural(h.unverifiedBlockedCount, 'issue')} ${h.unverifiedBlockedCount === 1 ? 'waits' : 'wait'} on blockers that you cannot see, or that we could not look up. We suggest no action for ${h.unverifiedBlockedCount === 1 ? 'it' : 'them'}.`
    : '';
  if (!h.blockedCount && hidden) return <EmptyState header="Blockers we could not check" description={hidden} />;
  if (!h.blockedCount && h.partial) return <EmptyState header="Nothing blocked in the issues we read" description={`The search stopped after ${plural(h.fetched, 'open issue')}. Issues we did not read may be blocked.`} />;
  if (!h.blockedCount && h.unknownAgeCount > 0) return <EmptyState header="Nothing to unblock in what we could read" description={`No open issue is blocked, and none has sat in one status past the Stuck after limit. For ${plural(h.unknownAgeCount, 'issue')} we cannot tell, because ${h.unknownAgeCount === 1 ? 'its' : 'their'} status history is incomplete.`} />;
  if (!h.blockedCount) return <EmptyState header="Nothing to unblock" description="No open issue is blocked, and no started work has sat in one status past the Stuck after limit." />;
  const why = h.cycle
    ? 'Some wait on each other in a loop, so none of them is the root blocker. Remove one "is blocked by" link to break the loop.'
    : 'Their blockers are hidden from you, or sit further along the chain than we could follow, so we found no root blocker.';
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
          {first.deliveryImpactDays > 0 && <Text>Clearing it brings the delivery date about {plural(Math.round(first.deliveryImpactDays / 7), 'week')} closer in this scenario.</Text>}
          {first.deliveryImpactDays === 0 && <Text>{first.deliveryImpactCaveat}</Text>}
        </Stack>
      </Box>
      {rest.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">After that</Heading>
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

const FACTORS = { stuck: 'Stuck issues', blocked: 'Blocked issues', duplicates: 'Possible duplicates' };
const reason = (parts) => {
  const lost = Object.entries(parts).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!lost.length) return 'No points lost.';
  return lost.map(([k, v]) => `${FACTORS[k]} cost ${v} ${v === 1 ? 'point' : 'points'}.`).join(' ');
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
    ) : <Text>{cut ? 'No blocker found in the part we could follow.' : 'No open blocker chains.'}</Text>}
    {hidden.length > 0 && <Text>{plural(hidden.length, 'blocker')} {hidden.length === 1 ? 'is' : 'are'} hidden from you by Jira permissions: {hidden.join(', ')}.</Text>}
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
      <Stat label="Cycle time, median" value={`${f.cycleDays.p50}d`} hint={`85% within ${f.cycleDays.p85}d, 95% within ${f.cycleDays.p95}d`} />
      <Stat label="Flow efficiency, estimated" value={f.flowEfficiencyPct == null ? 'Unavailable' : `${f.flowEfficiencyPct}%`} />
      <Stat label="Finished issues used" value={String(f.sample)} hint={f.excludedUnknownStart + f.excludedNoCompletion ? `${f.excludedUnknownStart + f.excludedNoCompletion} skipped: start or finish unknown` : 'last 12 weeks'} />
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
    {f.sample > 0 && <Text>Cycle time: the days from when work starts on an issue to when it is done.</Text>}
    {f.sample > 0 && <Text>Flow efficiency: the share of that time spent in work statuses rather than waiting ones. We tell them apart by status name, so it is an estimate, not measured working time. {f.waitingStatuses?.length ? `Counted as waiting here: ${f.waitingStatuses.join(', ')}.` : 'No status here was counted as waiting.'} Every other status counts as work, even an approval step where people wait. A review status counts as waiting, even while someone reviews.</Text>}
    {f.sample > 0 && <Text>A status counts as waiting if its name contains blocked, wait, hold, pending, review or queue (or the common Spanish words, such as pendiente), or if Jira puts it in the To Do category.</Text>}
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
    ) : <Text>{f.cycleDays.p50 == null ? 'We need some finished work before we can tell which open work is getting old.' : 'Nothing in progress has taken longer than a typical finished issue (the median).'}</Text>}
  </Stack>
);

const ForecastNotes = ({ fc, weeksUsed }) => (fc.error || !fc.remaining ? null : (
  <>
    <Text>The forecast uses {plural(fc.sample.completed, 'finished issue')} in {fc.sample.nonzeroWeeks} of the last {plural(weeksUsed, 'week')}. If the team keeps this pace and adds no new work, the {plural(fc.remaining, 'open issue')} should be done by those dates. We replay those weeks in random order many times; each row says by which date that share of the replays finished.</Text>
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
        <Heading size="medium">{fc.confidence?.p85 ? `85% of simulated runs done by ${fc.confidence.p85}` : '85% of simulated runs: beyond the forecast window'}</Heading>
        {(fc.estimated || fc.sample.small) && <Lozenge appearance="moved">rough</Lozenge>}
      </Inline>
      <Table
        head={['Share of simulated runs', 'Done by (UTC)', 'Weeks']}
        rows={[['50% of runs', 'p50'], ['85% of runs', 'p85'], ['95% of runs', 'p95']].map(([label, p]) => [
          { content: <Text>{label}</Text> }, { content: <Text>{when(fc.confidence?.[p])}</Text> }, { content: <Text>{fc.weeks?.[p] ?? '-'}</Text> },
        ])}
      />
      <Text>Each row is the share of simulated runs that finished by that date. It is not a promise. On past Apache projects, the 50%, 85% and 95% dates held in 62%, 77% and 83% of checks.</Text>
    </Stack>
  );
};

// ---- Page ----

const NoHistory = () => (
  <SectionMessage appearance="discovery" title="No finished work to measure yet">
    <Text>To measure how long work takes, we need finished issues whose history shows when work started. The forecast needs only finish dates, so it may still appear. Both fill in as issues move through the workflow and get done.</Text>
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
                {h.today[0]?.deliveryImpactDays !== 0 && h.today[0]?.deliveryImpactCaveat && <Text>Delivery estimate for {h.today[0].issue}: {h.today[0].deliveryImpactCaveat}</Text>}
                {h.doneTruncated && <Text>The search for finished issues hit its limit, so the delivery estimate is withheld and finished-work counts may be low.</Text>}
                {partialDetails({ search: h.openCut && `We stopped reading after ${h.fetched} open issues, because a search limit was reached or a lookup failed. Counts may be low.`, trace: h.traceTruncated, subset: h.rankingSubset && { traced: h.blockedTraced, total: h.blockedCount } })}
                <Text>The score starts at 100 and loses points for the share of open issues that are stuck, blocked or possible duplicates. An issue whose age we cannot tell is never counted as stuck.</Text>
                <Text>Link age: for each issue waiting behind a blocker, the days since its blocker link was added, summed. It only breaks ties between blockers.</Text>
                <Text>Based on {plural(h.openCount, 'open issue')}. Status history is complete for {h.historyCoverage.complete}, cut short for {h.historyCoverage.truncated} and missing for {h.historyCoverage.missing}. Only started work with a complete history can count as stuck.{h.backlogIdleCount > 0 && ` ${plural(h.backlogIdleCount, 'issue')} currently in To Do ${h.backlogIdleCount === 1 ? 'has' : 'have'} waited past the Stuck after limit. They are worth a backlog review, but do not count as stuck.`}{h.unverifiedBlockedCount > 0 && ` ${plural(h.unverifiedBlockedCount, 'issue')} with hidden or unchecked blockers ${h.unverifiedBlockedCount === 1 ? 'is' : 'are'} not counted as blocked.`}</Text>
                <Text>For a picture of every blocker link, open Apps, then Blocker map. It shows up to 150 issues and says when it leaves some out.</Text>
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
                {(f.partial.done || f.partial.open) && <Text>A search stopped at its size or 18-second time limit, after reading {f.partial.doneFetched} finished and {f.partial.openFetched} open issues. The real counts may be higher.</Text>}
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
                <Text>First the actions for today. Then what became blocked or unblocked in the last 24 hours. Then the issues stuck longest (7 days or more). AI assistants get the same sentences from the standup-brief tool.</Text>
              </HowWeCount>
            </Stack>
          )}</Loaded>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
