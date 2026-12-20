"""Record the live town while an agent edits three files in a scratch copy of a repository.

    python3 scripts/demo.py SOURCE_REPO OUT_BASE [--editor claude|script] [--seconds N]

It clones SOURCE_REPO into a temporary folder (the real repository is only read by `git
clone`), adds a worktree on branch team/claude/demo, serves the clone with `watch --browser`,
and records the page while the editor changes three files in the worktree. `--editor claude`
runs a real `claude -p` session there; `--editor script` appends a comment to each file itself,
for quick checks. It writes OUT_BASE.mp4, OUT_BASE.gif, five OUT_BASE-NN.png stills and an
OUT_BASE-editN.png still as each edit lands.

Needs the playwright Python package with its Chromium, and ffmpeg. Run by hand.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shoot  # noqa: E402

PROMPT = ("In this repository, make one small, safe edit to each of these three files, in this "
          "order, one Edit call per file and nothing else: {files}. In each, add a single "
          "comment line near the top saying what the file is for. Do not create files, do not "
          "run commands, and do not commit.")


def git(cwd, *args):
    subprocess.run(["git", "-C", cwd, *args], check=True, capture_output=True)


def pick_files(url, count=3):
    """The biggest building of each of the biggest districts, so the walks cross the town."""
    doc = json.loads(urllib.request.urlopen(url + "town.json", timeout=60).read())
    best = {}
    for b in doc["buildings"]:
        height = b["tiers"][-1]["z1"]
        if height > best.get(b["district"], (0, ""))[0]:
            best[b["district"]] = (height, b["path"])
    picked = [path for _, path in sorted(best.values(), reverse=True)[:count]]
    if len(picked) < count:
        raise SystemExit(f"the town has only {len(picked)} districts; the demo wants {count}")
    return picked


def script_edits(worktree, files, gap):
    for rel in files:
        time.sleep(gap)
        with open(os.path.join(worktree, rel), "a", encoding="utf-8") as f:
            f.write("\n# demo edit\n")


def claude_edits(worktree, files):
    return subprocess.Popen(
        ["claude", "-p", PROMPT.format(files=", ".join(files)), "--permission-mode",
         "acceptEdits", "--allowedTools", "Read,Edit"],
        cwd=worktree, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)


def convert(webm, base):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", webm, "-movflags", "+faststart",
                    "-pix_fmt", "yuv420p", "-crf", "23", base + ".mp4"], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", base + ".mp4", "-vf",
                    "fps=12,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];"
                    "[b][p]paletteuse=dither=bayer:bayer_scale=4", base + ".gif"], check=True)


def main(argv=None):
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("source")
    parser.add_argument("out_base")
    parser.add_argument("--editor", choices=("claude", "script"), default="claude")
    parser.add_argument("--seconds", type=float, default=40.0)
    args = parser.parse_args(argv)
    base = os.path.abspath(args.out_base)
    os.makedirs(os.path.dirname(base), exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="codetown-demo-")
    name = os.path.basename(os.path.abspath(args.source))
    town, worktree = os.path.join(tmp, name), os.path.join(tmp, "claude")
    server = claude = None
    try:
        subprocess.run(["git", "clone", "-q", os.path.abspath(args.source), town], check=True)
        git(town, "worktree", "add", "-q", "-b", "team/claude/demo", worktree)
        env = dict(os.environ, TOWNCODE_SURVEY_DIR=os.path.join(tmp, "survey"))
        server, url = shoot.serve(town, env)
        files = pick_files(url)
        print("editing:", ", ".join(files), flush=True)
        with sync_playwright() as p:
            browser = shoot.launch(p)
            page = shoot.open_town(browser, url, record_video_dir=tmp,
                                   record_video_size=shoot.SIZE)
            began = time.monotonic()
            if args.editor == "claude":
                claude = claude_edits(worktree, files)
            stills = [args.seconds * k / 6 for k in range(1, 6)]
            edited = seen = 0
            while time.monotonic() - began < args.seconds:
                elapsed = time.monotonic() - began
                if args.editor == "script" and edited < len(files) and elapsed >= 3 + 9 * edited:
                    script_edits(worktree, files[edited:edited + 1], 0)
                    edited += 1
                scaffolded = page.evaluate("window.town3d.report().scaffolded")
                if scaffolded > seen:
                    seen = scaffolded
                    page.screenshot(path=f"{base}-edit{seen}.png")
                if stills and elapsed >= stills[0]:
                    page.screenshot(path=f"{base}-{6 - len(stills):02d}.png")
                    stills.pop(0)
                page.wait_for_timeout(200)
            report = page.evaluate("window.town3d.report()")
            video = page.video.path()
            page.context.close()
            browser.close()
        if claude:
            print("claude said:", (claude.communicate(timeout=120)[0] or "").strip()[-400:])
        changed = subprocess.run(["git", "-C", worktree, "status", "--short"], check=True,
                                 capture_output=True, text=True).stdout.split("\n")
        print(f"{len([c for c in changed if c])} files changed in the worktree; "
              f"{report['fps']} fps; status: {report['line1']} | {report['line2']}")
        convert(video, base)
        print(f"wrote {base}.mp4 and {base}.gif")
        return 0
    finally:
        if claude and claude.poll() is None:
            claude.terminate()
        if server:
            server.terminate()
            server.wait(timeout=10)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
