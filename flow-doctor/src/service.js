import api, { route } from '@forge/api';
import { flowReport, forecast, weeklyThroughput } from './flow.js';
import { stuckReport, traceBlockers, similarIssues, healthReport } from './core.js';

const FIELDS = 'summary,status,assignee,created,issuelinks';
const KEY = /^[A-Z][A-Z0-9_]+(-\d+)?$/; // validate before putting into JQL

async function jira(path) {
  const res = await api.asUser().requestJira(path);
  if (!res.ok) throw new Error(`Jira ${res.status}: ${await res.text()}`);
  return res.json();
}
const search = (jql, extra = '') =>
  jira(route`/rest/api/3/search/jql?jql=${jql}&fields=${FIELDS}&maxResults=100${extra}`);

export async function stuck({ projectKey, days = 7 }) {
  if (!KEY.test(projectKey)) throw new Error('Invalid project key');
  const { issues } = await search(`project = ${projectKey} AND statusCategory != Done ORDER BY updated ASC`, '&expand=changelog');
  const rows = stuckReport(issues, days);
  return { project: projectKey, thresholdDays: days, count: rows.length, issues: rows.slice(0, 25) };
}

export async function blockers({ issueKey }) {
  if (!KEY.test(issueKey)) throw new Error('Invalid issue key');
  return traceBlockers(issueKey, (k) => jira(route`/rest/api/3/issue/${k}?fields=${FIELDS}`));
}

export async function similar({ issueKey }) {
  if (!KEY.test(issueKey)) throw new Error('Invalid issue key');
  const target = await jira(route`/rest/api/3/issue/${issueKey}?fields=${FIELDS}`);
  const project = issueKey.split('-')[0];
  const { issues } = await search(`project = ${project} AND created >= -90d ORDER BY created DESC`);
  return { issueKey, matches: similarIssues(target, issues) };
}

export async function health({ projectKey, days = 7 }) {
  if (!KEY.test(projectKey)) throw new Error('Invalid project key');
  const { issues } = await search(`project = ${projectKey} AND statusCategory != Done ORDER BY updated ASC`, '&expand=changelog');
  return healthReport(issues, (k) => jira(route`/rest/api/3/issue/${k}?fields=${FIELDS}`), { minDays: days });
}

// Limits: one Jira page (<=100 done + <=100 open issues), 84-day window, ~ms CPU for 10k trials: far inside Forge's function timeout.
const F = 'summary,status,created,resolutiondate';
const q = (jql) => jira(route`/rest/api/3/search/jql?jql=${jql}&fields=${F}&maxResults=100&expand=changelog`);
const searchDone = (p) => q(`project = ${p} AND statusCategory = Done AND resolved >= -84d ORDER BY resolved DESC`);
const searchOpen = (p) => q(`project = ${p} AND statusCategory != Done ORDER BY created ASC`);

export async function flow({ projectKey }) {
  if (!KEY.test(projectKey)) throw new Error('Invalid project key');
  const [d, o] = await Promise.all([searchDone(projectKey), searchOpen(projectKey)]);
  return { project: projectKey, ...flowReport(d.issues, o.issues) };
}

export async function forecastDelivery({ projectKey, remaining }) {
  if (!KEY.test(projectKey)) throw new Error('Invalid project key');
  const d = await searchDone(projectKey);
  const n = remaining ?? (await searchOpen(projectKey)).issues.length;
  return { project: projectKey, ...forecast(weeklyThroughput(d.issues), n) };
}
