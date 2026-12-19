"""Record the v10 MCP scene: one real next-issue-for-agent call to the deployed app on project CHK, laid out as a terminal video.
Outputs docs/video/assets/mcp-next.mp4 and the raw answer mcp-chk-next.json. Needs a token from an earlier `npx mcp-remote <url>` login
(~/.mcp-auth/mcp-remote-v1/*_tokens.json): the inspector CLI path of record.py fails now with "Protocol or method header mismatch".
Run from the repo root: uv run --with playwright python tools/mcp_demo/record_next.py"""
import json, subprocess, pathlib, urllib.request
H = pathlib.Path(__file__).parent; A = H.parents[1] / "docs/video/assets"; W, HT, FPS = 1920, 1080, 30
URL = "https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f"
TOKEN = json.loads(next(pathlib.Path.home().glob(".mcp-auth/mcp-remote-v1/*_tokens.json")).read_text())["access_token"]
sid = None
def rpc(method, params, i=None):
    global sid
    body = {"jsonrpc": "2.0", "method": method, "params": params, **({"id": i} if i is not None else {})}
    h = {"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18", **({"Mcp-Session-Id": sid} if sid else {})}
    r = urllib.request.urlopen(urllib.request.Request(URL, json.dumps(body).encode(), h), timeout=60); sid = r.headers.get("Mcp-Session-Id") or sid
    return json.loads(r.read().decode() or "null")
rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "demo", "version": "1"}}, 0)
try: rpc("notifications/initialized", {})
except Exception: pass
j = json.loads(rpc("tools/call", {"name": "next-issue-for-agent", "arguments": {"projectKey": "CHK"}}, 1)["result"]["content"][0]["text"])
(A / "mcp-chk-next.json").write_text(json.dumps(j, indent=1))
p, i = j["pick"], j["insteadOf"]
out = [f'pick:     {p["issue"]}  {p["summary"]}', f'frees:    {", ".join(p["frees"])}', f'why:      {p["why"].split(". Clearing")[0]}.', f'not:      {i["issue"]}  {i["summary"]} ({"blocked" if i["blocked"] else "free to start"})']
steps = [("# A coding agent asks the deployed Flow Doctor app which issue to take", None, None),
         ("next-issue-for-agent projectKey=CHK", out, 5.0)]
CSS = "body{margin:0;background:#0d1117}#t{padding:80px 90px;font:34px/1.5 Menlo,monospace;color:#d4dbe4;white-space:pre-wrap}.p{color:#56d364}.m{color:#8b949e}.o{color:#e6edf3}"
esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;")
html = lambda lines: f"<html><style>{CSS}</style><body><div id=t>{''.join(lines)}</div></body></html>"
frames, done = [], []
for cmd, o, hold in steps:
    if cmd.startswith("#"): done.append(f"<div class=m>{esc(cmd)}</div>"); frames.append((html(done), 1.3)); continue
    for n in range(0, len(cmd) + 1, 2): frames.append((html(done + [f"<div><span class=p>$ </span>{esc(cmd[:n])}</div>"]), 0.05))
    done.append(f"<div><span class=p>$ </span>{esc(cmd)}</div>"); frames.append((html(done), 0.6))
    done += [f"<div class=o>  {esc(l)}</div>" for l in o]; frames.append((html(done), hold))
from playwright.sync_api import sync_playwright
tmp = H / "frames"; tmp.mkdir(exist_ok=True); lst = []
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={"width": W, "height": HT})
    for n, (h, d) in enumerate(frames):
        pg.set_content(h); f = tmp / f"{n:04d}.png"; pg.screenshot(path=str(f)); lst.append(f"file '{f}'\nduration {d}")
    b.close()
(tmp / "list.txt").write_text("\n".join(lst) + f"\nfile '{tmp / f'{len(frames)-1:04d}.png'}'\n")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(tmp / "list.txt"), "-vf", f"fps={FPS},format=yuv420p", "-c:v", "libx264", "-crf", "18", str(A / "mcp-next.mp4")], check=True)
for f in tmp.iterdir(): f.unlink()
tmp.rmdir(); print(out)
