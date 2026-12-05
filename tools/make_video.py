#!/usr/bin/env python3
"""Build docs/video/flow-doctor-demo-<ver>.mp4 (+ .srt, narration-<ver>.txt), ver = v4 by default: the real Flow health page (a screenshot of the test site, panned and zoomed) and
animated diagrams drawn in tools/video_<ver>.html, narrated by the script in tools/narration_<ver>.py.

From the repo root:
 1. voice (Kokoro-82M, local): see tools/tts_kokoro.py, argument <ver>     -> one wav per sentence in build/cache/tts
 2. uv run --with playwright python tools/make_video.py [v2] [--stills]    (--stills: one PNG per beat in build/<ver>/stills)
The build is incremental: sentences and rendered scenes are cached under build/cache by a hash of their inputs, and the
scenes are joined without re-encoding.

The Jira page in v2 is docs/video/assets/flow-health-ft.png: a screenshot of the live page on the test site, cropped to
2140 px wide, with the band that held a second "Flow health" heading cut out (the app has since dropped that heading).
The callouts in tools/video_v2.html are placed by hand on that picture. v1 instead shows build/jira/health.png from
tools/record_jira.py, or a frame marked PLACEHOLDER when that file is missing.

What is on screen and where it comes from:
 - the chain and "unblock today" card: the seed project (flow-doctor/fixtures/demo-issues.json) run through the app's own
   healthReport and traceBlockers at build time. The fixture has no owner names, so the name on the card is made up.
 - the score and the tool result: docs/video/assets/project-health-ft.json is the raw output of one real call of the deployed
   app's project-health tool on the test site (made with an MCP client, read-only). The build replays that project (3 open
   issues, 2 blocked by the third, which has no owner) through healthReport and fails if the score, the points lost, the
   action or the freed issues differ from the capture. Its `why` text may differ: it is the deployed app's wording. The
   screenshot shows the same project.
 - the "built on" scene: flow-doctor/manifest.yml. The build fails if the app gains a scope beyond read:jira-work,
   storage, a remote or external egress, or loses the project page or the MCP module.
No logos, no third-party media, voice only. Frames are HTML rendered by Chromium with CSS animations seeked to the frame
time, so the result is deterministic.
"""
import hashlib, importlib, json, os, re, shutil, struct, subprocess, sys, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent; os.chdir(ROOT); sys.path.insert(0, str(ROOT / "tools"))
VER = next((a for a in sys.argv[1:] if not a.startswith("-")), "v4"); N = importlib.import_module(f"narration_{VER}"); NARR = N.NARR

B = ROOT / "build" / VER; CACHE = ROOT / "build" / "cache"; OUT = ROOT / "docs" / "video"; SHOT = ROOT / "build" / "jira" / "health.png"
PAGE = ROOT / "tools" / f"video_{VER}.html"; FFMPEG = shutil.which("ffmpeg")
W, H, FPS, SR = 1920, 1080, 30, 24000
LEAD, GAP, TAIL = N.PAUSES
MAX_SECONDS = 180  # our own cap (docs/VIDEO_SCRIPT.md); the rules allow just under 5:00
REAL = ROOT / "docs" / "video" / "assets" / "project-health-ft.json"
PROMPT = "Use the Flow Doctor project-health tool on project FT and print only the raw JSON result"  # what was asked in that call
LABELS = {"D-4": ("Billing migration", "billing"), "D-5": ("New servers", "cluster"), "D-6": ("Security review", "security review")}  # short card title, word its real summary must contain
OWNER = "Ana"
NODE = r'''
import { readFileSync } from 'node:fs';
import { healthReport, traceBlockers } from './flow-doctor/src/core.js';
const issue = (key, summary, status, cat, owner) => ({ key, fields: { summary, created: new Date().toISOString(), status: { name: status, statusCategory: { key: cat } }, assignee: owner ? { displayName: owner } : undefined, issuelinks: [] } });
const block = (db, a, b) => db[a].fields.issuelinks.push({ type: { inward: 'is blocked by' }, inwardIssue: { key: b } });
const fx = JSON.parse(readFileSync('./flow-doctor/fixtures/demo-issues.json')), seed = {};
for (const i of fx.issues) seed[`D-${i.id}`] = issue(`D-${i.id}`, i.summary, ['To Do', 'In Progress', 'Done'][i.status], ['new', 'indeterminate', 'done'][i.status], i.assigned && process.argv[1]);
for (const [a, b] of fx.links) block(seed, `D-${a}`, `D-${b}`);
const ft = { 'FT-1': issue('FT-1', 'A', 'Por hacer', 'new'), 'FT-2': issue('FT-2', 'B', 'Por hacer', 'new'), 'FT-3': issue('FT-3', 'C', 'Por hacer', 'new') };
block(ft, 'FT-1', 'FT-3'); block(ft, 'FT-2', 'FT-3');
const run = (db) => healthReport(Object.values(db), async (k) => db[k]);
console.log(JSON.stringify({ seed: await run(seed), trace: await traceBlockers('D-4', async (k) => seed[k]), ft: await run(ft), summary: Object.fromEntries(Object.values(seed).map((i) => [i.key, i.fields.summary])) }));
'''


def digest(*parts): return hashlib.sha1(json.dumps(parts, sort_keys=True).encode()).hexdigest()[:16]


def clip(spoken):  # the same key tools/tts_kokoro.py writes
    return CACHE / "tts" / f"{digest(spoken, N.VOICE, N.SPEED, N.TRIM)}.wav"


def collect():
    """Run the app's own logic, check everything the video shows or says against it, and return the data for the page."""
    r = json.loads(subprocess.run(["node", "--input-type=module", "-e", NODE, OWNER], capture_output=True, text=True, check=True).stdout)
    t, ft = r["trace"]["tree"], r["ft"]
    walk = [t["key"], t["blockedBy"][0]["key"], t["blockedBy"][0]["blockedBy"][0]["key"]]
    assert walk == list(LABELS) and [x["key"] for x in r["trace"]["rootBlockers"]] == [walk[-1]], walk
    # finishing the review frees only the issue that waits on it directly; the billing migration still waits on the servers
    # (the card shows this one chain: the seed project ranks another root first, which the video does not claim)
    top = next(x for x in r["seed"]["rootBlockers"] if x["key"] == walk[-1])
    assert top["frees"] == walk[1:2] and top["assignee"] == OWNER and set(top["blocks"]) == set(walk[:2]), top
    assert all(word in r["summary"][k].lower() for k, (_, word) in LABELS.items()), r["summary"]
    lost = ft["scoreBreakdown"]
    assert (ft["score"], lost["blocked"], lost["stuck"], lost["duplicates"], ft["openCount"], ft["blockedCount"]) == (80, 20, 0, 0, 3, 2), ft
    assert ft["today"][0]["action"] == "Assign an owner to FT-3" and ft["today"][0]["unblocks"] == ["FT-1", "FT-2"], ft["today"]
    page = PAGE.read_text(); real = json.loads(REAL.read_text()); rt = real["today"][0]
    assert (real["score"], real["scoreBreakdown"]) == (ft["score"], lost), real  # the capture and the replay agree
    assert (rt["issue"], rt["assignee"], rt["action"], rt["unblocks"]) == ("FT-3", "UNASSIGNED", ft["today"][0]["action"], ft["today"][0]["unblocks"]), rt
    said = set(re.findall(r"\d+", " ".join(cap for beats in NARR.values() for _, cap in beats)))
    assert said <= {"100", str(ft["score"]), str(lost["blocked"]), str(len(top["frees"])), str(ft["blockedCount"])}, said
    manifest = (ROOT / "flow-doctor" / "manifest.yml").read_text()
    assert re.search(r"scopes:\n\s+- read:jira-work\n(?!\s+- )", manifest) and "jira:projectPage" in manifest and "rovo:mcp" in manifest, "manifest"
    assert not re.search(r"\b(external|remotes?|storage|sql|kvs)\b", manifest), "the app is no longer read-only, storage-free and egress-free"
    assets = {a: hashlib.sha1((PAGE.parent / a).read_bytes()).hexdigest() for a in re.findall(r'<img src="([^"]+)"', page)}
    shot = None
    if SHOT.exists():
        w, h = struct.unpack(">II", SHOT.read_bytes()[16:24]); shot = {"src": SHOT.as_uri(), "w": w, "h": h, "sha": hashlib.sha1(SHOT.read_bytes()).hexdigest()}
    return {"chain": [{"key": k, "label": LABELS[k][0]} for k in walk], "top": {"owner": top["assignee"], "frees": len(top["frees"])},
            "ft": {"score": ft["score"], "lost": lost["blocked"]}, "real": {**real, "prompt": PROMPT}, "shot": shot, "assets": assets}


def timeline():
    """scene -> start, dur and beats (t0, t1 inside the scene, caption), from the length of each spoken sentence."""
    tl, start = {}, 0.0
    for name, beats in NARR.items():
        t, bs = LEAD, []
        for spoken, cap in beats:
            if not clip(spoken).exists(): sys.exit(f"no voice clip for {spoken!r}: run tools/tts_kokoro.py {VER} first")
            with wave.open(str(clip(spoken))) as w: d = w.getnframes() / SR
            bs.append({"t0": round(t, 3), "t1": round(t + d, 3), "cap": cap}); t += d + GAP
        d = round((t - GAP + TAIL + N.EXTRA.get(name, 0)) * FPS) / FPS
        tl[name] = {"start": start, "dur": d, "beats": bs}; start += d
    return tl, start


def voice(tl, total):
    """Place every sentence at its time on a silent track: voice only, digital silence in between."""
    pcm = bytearray(round(total * SR) * 2)
    for name, sc in tl.items():
        for (spoken, _), b in zip(NARR[name], sc["beats"]):
            with wave.open(str(clip(spoken))) as w:
                assert (w.getframerate(), w.getsampwidth(), w.getnchannels()) == (SR, 2, 1); data = w.readframes(w.getnframes())
            o = round((sc["start"] + b["t0"]) * SR) * 2; pcm[o:o + len(data)] = data
    with wave.open(str(B / "voice.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(bytes(pcm[:round(total * SR) * 2]))


def with_music(total):
    """Quiet music bed under the voice, ducked further while someone speaks. Track and licence: docs/video/music/CREDITS.txt."""
    f = ("[0:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit[v][sc];"
         "[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=-21dB,afade=t=in:d=2,afade=t=out:st=%.2f:d=3[m];"
         "[m][sc]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=500[d];"
         "[v][d]amix=inputs=2:duration=longest:normalize=0" % max(total - 3, 0))
    out = B / "mix.wav"
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(B / "voice.wav"), "-stream_loop", "-1", "-i", str(OUT / "music" / "bed.mp3"),
                    "-filter_complex", f, "-t", f"{total:.3f}", str(out)], check=True)
    return out


def render(D, tl, stills):
    """Render the scenes whose cached file is missing and return scene -> video file. A scene's key covers what can change
    its pixels: its own <section>, the shared CSS and JS, the data (with the capture's hash), its timings and captions."""
    page = PAGE.read_text(); block = r'<section class="scene" id="(\w+)">.*?</section>'
    shared = re.sub(block, "", page, flags=re.S); sect = {m[1]: m[0] for m in re.finditer(block, page, re.S)}
    seg = {n: CACHE / "scenes" / f"{VER}-{n}-{digest(shared, sect[n], D, sc['dur'], sc['beats'], W, H, FPS)}.mp4" for n, sc in tl.items()}
    todo = [n for n in tl if stills or not seg[n].exists()]
    print("render:", ", ".join(todo) or "nothing, every scene is cached", flush=True)
    if not todo: return seg
    from playwright.sync_api import sync_playwright
    (B / "stills").mkdir(exist_ok=True); (CACHE / "scenes").mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={"width": W, "height": H})
        pg.goto(PAGE.as_uri()); pg.evaluate("([d, t]) => init(d, t)", [D, tl])
        for name in todo:
            sc = tl[name]; n = round(sc["dur"] * FPS); part = seg[name].with_suffix(".part")
            frames = sorted({min(n - 1, round((b["t1"] + 0.1) * FPS)) for b in sc["beats"]} | {n - 1}) if stills else range(n)
            enc = None if stills else subprocess.Popen([FFMPEG, "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "png", "-i", "-",
                                                        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-f", "mp4", str(part)], stdin=subprocess.PIPE)
            for k in frames:
                pg.evaluate("([s, t]) => render(s, t)", [name, k / FPS]); png = pg.screenshot(type="png")
                if stills: (B / "stills" / f"{name}_{k:04d}.png").write_bytes(png)
                else: enc.stdin.write(png)
            if enc: enc.stdin.close(); assert enc.wait() == 0; part.replace(seg[name])  # only a finished scene gets its cache name
            print("scene", name, f"{sc['start']:.1f}s +{sc['dur']:.1f}s", flush=True)
        br.close()
    return seg


def main():
    stills = "--stills" in sys.argv; B.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True); D = collect(); tl, total = timeline()
    words = sum(len(s.split()) for beats in NARR.values() for s, _ in beats)
    print(f"total {total:.1f}s, {words} words, Jira scene: {'screenshot' if D['shot'] or D['assets'] else 'PLACEHOLDER'}", flush=True); assert total <= MAX_SECONDS, total
    seg = render(D, tl, stills)
    if stills: return
    voice(tl, total); (B / "scenes.txt").write_text("".join(f"file '{seg[n]}'\n" for n in tl))
    mp4 = OUT / f"flow-doctor-demo-{VER}.mp4"
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(B / "scenes.txt"), "-i", str(with_music(total)), "-map", "0:v", "-map", "1:a",
                    "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5:LRA=7", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-t", f"{total:.3f}",
                    "-movflags", "+faststart", str(mp4)], check=True)  # scenes are joined as they are; only the audio is encoded
    ts = lambda x: f"{int(x // 3600):02d}:{int(x % 3600 // 60):02d}:{int(x % 60):02d},{int(x % 1 * 1000):03d}"
    caps = [(sc["start"] + b["t0"], sc["start"] + b["t1"], b["cap"]) for sc in tl.values() for b in sc["beats"]]
    mp4.with_suffix(".srt").write_text("\n".join(f"{i + 1}\n{ts(a)} --> {ts(b)}\n{c}\n" for i, (a, b, c) in enumerate(caps)))
    (OUT / f"narration-{VER}.txt").write_text("\n\n".join(" ".join(s for s, _ in beats) for beats in NARR.values()) + "\n")
    print("done", mp4)


if __name__ == "__main__":
    main()
