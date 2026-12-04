"""Shared bits for the Nova Checkout demo scripts: auth, HTTP, small helpers. Stdlib only."""
import base64, json, os, sys, time, urllib.error, urllib.request

PROJECT = "NOVA"
SEED_LABEL = "nova-seed"
PIN_LABEL = "nova-pinned"  # daily.py never touches pinned issues (they carry the demo story)
RUNGS = ["To Do", "In Progress", "In Review", "Done"]  # workflow ladder; rungs missing in the project are skipped


def die(msg):
    sys.exit(f"error: {msg}")


class Jira:
    def __init__(self):
        env = {k: os.environ.get(k, "").strip() for k in ("JIRA_SITE", "JIRA_EMAIL", "JIRA_TOKEN")}
        missing = [k for k, v in env.items() if not v]
        if missing:
            die(f"missing environment variable(s): {', '.join(missing)}. "
                "Set JIRA_SITE (e.g. yourteam.atlassian.net), JIRA_EMAIL and JIRA_TOKEN (an Atlassian API token).")
        site = env["JIRA_SITE"].removeprefix("https://").rstrip("/")
        self.base = f"https://{site}"
        self._auth = "Basic " + base64.b64encode(f"{env['JIRA_EMAIL']}:{env['JIRA_TOKEN']}".encode()).decode()

    def call(self, method, path, body=None, ok=(200, 201, 204), retries=4):
        data = None if body is None else json.dumps(body).encode()
        for attempt in range(retries + 1):
            req = urllib.request.Request(self.base + path, data=data, method=method, headers={
                "Authorization": self._auth, "Accept": "application/json", "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    raw = r.read()
                    return r.status, (json.loads(raw) if raw else None)
            except urllib.error.HTTPError as e:
                raw = e.read().decode("utf-8", "replace")[:600]
                if e.code in (429, 502, 503) and attempt < retries:
                    time.sleep(float(e.headers.get("Retry-After") or 2 ** attempt))
                    continue
                if e.code in ok:
                    return e.code, None
                raise RuntimeError(f"{method} {path} -> HTTP {e.code}: {raw}") from None

    def get(self, path):
        return self.call("GET", path)[1]

    def search(self, jql, fields):
        out, token = [], None
        while True:
            body = {"jql": jql, "fields": fields, "maxResults": 100}
            if token:
                body["nextPageToken"] = token
            r = self.call("POST", "/rest/api/3/search/jql", body)[1]
            out += r.get("issues", [])
            token = r.get("nextPageToken")
            if not token or r.get("isLast"):
                return out


def adf(text):
    """Plain text (blank line = new paragraph) to Atlassian Document Format."""
    paras = [p.strip() for p in text.split("\n\n") if p.strip()]
    return {"type": "doc", "version": 1, "content": [
        {"type": "paragraph", "content": [{"type": "text", "text": p}]} for p in paras]}


def project_statuses(jira):
    """Status names in the project's workflow, in RUNGS order (only those that exist)."""
    names = {s["name"] for t in jira.get(f"/rest/api/3/project/{PROJECT}/statuses") for s in t["statuses"]}
    return [r for r in RUNGS if r in names]


def transition(jira, key, target_name):
    """Move an issue to the status called target_name; False if no such transition is offered."""
    ts = jira.get(f"/rest/api/3/issue/{key}/transitions")["transitions"]
    t = next((t for t in ts if t["to"]["name"] == target_name), None)
    if not t:
        return False
    jira.call("POST", f"/rest/api/3/issue/{key}/transitions", {"transition": {"id": t["id"]}})
    return True


def link_blocks(jira, blocker, blocked, flipped=False):
    """Create 'blocker blocks blocked'. Jira reads the blocked issue as 'is blocked by blocker' (inwardIssue = blocker in GET)."""
    a, b = (blocked, blocker) if flipped else (blocker, blocked)
    jira.call("POST", "/rest/api/3/issueLink", {"type": {"name": "Blocks"}, "inwardIssue": {"key": a}, "outwardIssue": {"key": b}})


def has_block(jira, blocker, blocked):
    """True when the blocked issue lists the blocker as inwardIssue of a Blocks link (what Flow Doctor reads)."""
    links = jira.get(f"/rest/api/3/issue/{blocked}?fields=issuelinks")["fields"]["issuelinks"]
    return any(l["type"]["name"] == "Blocks" and l.get("inwardIssue", {}).get("key") == blocker for l in links)
