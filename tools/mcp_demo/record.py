"""Record the live MCP scene: real calls to the deployed app on project CHK, laid out as a terminal video.
Runs: project-health (before), move CHK-2 to Done in Jira, project-health (after), then moves CHK-2 back to Backlog.
Outputs docs/video/assets/mcp-live.mp4 and the raw answers mcp-chk-before.json / mcp-chk-after.json.
Run from the repo root: uv run --with playwright python tools/mcp_demo/record.py"""
import json, subprocess, pathlib
from playwright.sync_api import sync_playwright
H = pathlib.Path(__file__).parent; A = H.parents[1] / "docs/video/assets"; W, HT, FPS = 1920, 1080, 30
URL = "https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f"
ENV = {"PATH": "/opt/homebrew/opt/node@24/bin:/usr/bin:/bin:/usr/sbin:/sbin"}
def health(tag):
    r = subprocess.run(["npx", "-y", "@modelcontextprotocol/inspector", "--cli", "npx", "-y", "mcp-remote", URL, "--method", "tools/call",
                        "--tool-name", "project-health", "--tool-arg", "projectKey=CHK"], capture_output=True, text=True, env=ENV, check=True)
    j = json.loads(json.loads(r.stdout)["content"][0]["text"]); (A / f"mcp-chk-{tag}.json").write_text(json.dumps(j, indent=1))
    t = j["today"]; out = [f'score: {j["score"]} / 100     blocked issues: {j["blockedCount"]}']
    out += [f'today: {t[0]["line"]}', f'why:   {t[0]["why"].split(". Backlog")[0]}.'] if t else ["today: Nothing to unblock."]
    return out
def move(to): subprocess.run(["zsh", "-ic", f"node {H}/transition.mjs CHK-2 '{to}'"], check=True, capture_output=True)
before = health("before"); move("Done"); after = health("after"); move("Backlog")
steps = [("# An MCP client calls the deployed Flow Doctor app on project CHK", None, None),
         ("project-health projectKey=CHK", before, 4.5),
         ("# Act on the answer: CHK-2 is moved to Done in Jira", None, None),
         ("jira move CHK-2 Done", ["CHK-2  Approve the security review  ->  Done"], 2.0),
         ("# Ask again", None, None),
         ("project-health projectKey=CHK", after, 5.0)]
CSS = "body{margin:0;background:#0d1117}#t{padding:80px 90px;font:34px/1.5 Menlo,monospace;color:#d4dbe4;white-space:pre-wrap}.p{color:#56d364}.m{color:#8b949e}.o{color:#e6edf3}"
esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;")
def html(lines): return f"<html><style>{CSS}</style><body><div id=t>{''.join(lines)}</div></body></html>"
frames = []  # (html, seconds)
done = []
for cmd, out, hold in steps:
    if cmd.startswith("#"): done.append(f"<div class=m>{esc(cmd)}</div>"); frames.append((html(done), 1.3)); continue
    for n in range(0, len(cmd) + 1, 2): frames.append((html(done + [f"<div><span class=p>$ </span>{esc(cmd[:n])}</div>"]), 0.05))
    done.append(f"<div><span class=p>$ </span>{esc(cmd)}</div>"); frames.append((html(done), 0.6))
    done += [f"<div class=o>  {esc(l)}</div>" for l in out] + ["<div>&nbsp;</div>"]; frames.append((html(done), hold))
A.mkdir(parents=True, exist_ok=True); tmp = H / "frames"; tmp.mkdir(exist_ok=True); lst = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": W, "height": HT})
    for i, (h, d) in enumerate(frames):
        pg.set_content(h); f = tmp / f"{i:04d}.png"; pg.screenshot(path=str(f)); lst.append(f"file '{f}'\nduration {d}")
    b.close()
(tmp / "list.txt").write_text("\n".join(lst) + f"\nfile '{tmp / f'{len(frames)-1:04d}.png'}'\n")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(tmp / "list.txt"), "-vf", f"fps={FPS},format=yuv420p",
                "-c:v", "libx264", "-crf", "18", str(A / "mcp-live.mp4")], check=True)
for f in tmp.iterdir(): f.unlink()
tmp.rmdir(); print("before:", before, "\nafter:", after)
