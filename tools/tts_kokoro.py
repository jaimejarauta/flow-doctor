#!/usr/bin/env python3
"""Kokoro-82M narration for the demo video: one wav per sentence of tools/narration_<ver>.py in build/cache/tts, named by
a hash of (text, voice, speed, trim), which is where tools/make_video.py looks for it. Sentences already in the cache are
skipped, and the model is not loaded when nothing is missing. TRIM cuts Kokoro's silent padding from each sentence, so
the builder alone sets the pauses.
Run from the repo root (the lock keeps two local models from running at once on this Mac):
  /usr/bin/lockf -k /tmp/mac-model.lock uv run --python 3.12 --with kokoro --with soundfile --with "misaki[en]" python tools/tts_kokoro.py [v2]
"""
import hashlib, importlib, json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent)); TTS = Path(__file__).resolve().parent.parent / "build" / "cache" / "tts"
N = importlib.import_module(f"narration_{sys.argv[1] if len(sys.argv) > 1 else 'v2'}")
pipe = None


def say(text, path):
    global pipe
    import numpy as np, soundfile as sf
    if pipe is None:
        from kokoro import KPipeline
        pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    a = np.concatenate([x[2] for x in pipe(text, voice=N.VOICE, speed=N.SPEED, split_pattern=r"\n+")])
    if N.TRIM:  # keep 20 ms before the first and 40 ms after the last audible sample
        loud = np.flatnonzero(np.abs(a) > 0.01); a = a[max(loud[0] - 480, 0):loud[-1] + 960]
    path.parent.mkdir(parents=True, exist_ok=True); sf.write(path, a, 24000); return len(a) / 24000


new = 0
for spoken in (s for beats in N.NARR.values() for s, _ in beats):
    key = hashlib.sha1(json.dumps([spoken, N.VOICE, N.SPEED, N.TRIM], sort_keys=True).encode()).hexdigest()[:16]  # same as make_video.clip()
    if not (TTS / f"{key}.wav").exists():
        print(f"{say(spoken, TTS / f'{key}.wav'):5.1f}s  {spoken}", flush=True); new += 1
print(f"{new} new sentence(s), the rest cached")
