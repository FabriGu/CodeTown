"""Record the live town while an agent edits three files in a scratch copy of a repository.

    python3 scripts/demo.py SOURCE_REPO OUT_BASE [--editor claude|script] [--where worktree|main]
                            [--seconds N] [--lead N]

It clones SOURCE_REPO into a temporary folder (the real repository is only read by `git
clone`), adds a worktree on branch team/claude/demo, serves the clone with `watch --browser`,
and records the page while the editor changes three files in the worktree, or with
`--where main` in the clone's main checkout itself. It prints how long the figure took from the
first file changing to standing at its building. `--editor claude`
runs a real `claude -p` session there; `--editor script` appends a comment to each file itself,
for quick checks; `--editor conductor` opens a real interactive Claude tab with `conductor open`
that makes the edits and then runs `--check` (a failing test there sets its files on fire).
Recording stops a few seconds after all three files are scaffolded and the
figure is back at Town Hall, or after --seconds. The clip starts --lead seconds before the
first edit shows, so the wait for the agent to start is cut. It writes OUT_BASE.mp4,
OUT_BASE.gif, an OUT_BASE-editN.png still as each edit lands, OUT_BASE-arrived.png when the
figure first stands at a building and OUT_BASE-end.png as it stops.

Needs the playwright Python package with its Chromium, and ffmpeg. Run by hand.
"""

import argparse
import base64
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
    rest = sorted(((b["tiers"][-1]["z1"], b["path"]) for b in doc["buildings"]
                   if b["path"] not in picked), reverse=True)
    picked += [path for _, path in rest[:count - len(picked)]]   # few districts: next tallest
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


TAB_PROMPT = ("In this repository, add a single comment line near the top of each of these "
              "three files saying what the file is for, one Edit call per file, in this order: "
              "{files}. Then run `{check}` once and tell me in one line what failed. Do not fix "
              "anything, do not create files, and do not commit.")


def conductor_tab(worktree, files, check):
    """A real interactive Claude tab in the Maestro window, started in the worktree: `conductor
    open` from an orchestrator tab, else a visible delegated child (`conductor delegate`)."""
    task = TAB_PROMPT.format(files=", ".join(files), check=check)
    for cmd in (["conductor", "open", "--agent", "claude", worktree, task],
                ["conductor", "delegate", "--agent", "claude", "--cwd", worktree, task]):
        run = subprocess.run(cmd, capture_output=True, text=True)
        said = (run.stdout + run.stderr).strip()
        if run.returncode == 0 and "not an orchestrator" not in said:
            print(f"opened tab ({cmd[1]}):", said, flush=True)
            return said
    raise SystemExit(f"conductor could not open a tab: {said}")


class Screencast:
    """The page's own frames as JPEGs with their times. Playwright's built-in video is a
    low-bitrate WebM that turns the town to mush."""

    def __init__(self, page, folder):
        self.folder, self.frames, self.t0, self.count = folder, [], None, 0
        self.cdp = page.context.new_cdp_session(page)
        self.cdp.on("Page.screencastFrame", self._frame)
        self.cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92,
                                                "everyNthFrame": 2})

    def _frame(self, event):
        path = os.path.join(self.folder, f"{self.count:06d}.jpg")
        self.count += 1
        with open(path, "wb") as f:
            f.write(base64.b64decode(event["data"]))
        stamp = event["metadata"]["timestamp"]
        self.t0 = stamp if self.t0 is None else self.t0
        self.frames.append((stamp, path))
        self.cdp.send("Page.screencastFrameAck", {"sessionId": event["sessionId"]})

    def stop(self):
        self.cdp.send("Page.stopScreencast")

    def prune(self, keep):
        """Drop frames more than keep seconds old, while waiting for a tab to start."""
        if not self.frames:
            return
        cut = self.frames[-1][0] - keep
        while self.frames and self.frames[0][0] < cut:
            os.remove(self.frames.pop(0)[1])

    def encode(self, base, start, end):
        """Frames from start to end seconds after the first one, as BASE.mp4 and BASE.gif."""
        t0 = self.t0
        kept = [(t - t0, path) for t, path in self.frames if start <= t - t0 <= end]
        listing = os.path.join(self.folder, "frames.txt")
        with open(listing, "w", encoding="utf-8") as f:
            for (t, path), (after, _) in zip(kept, kept[1:] + [(kept[-1][0] + 0.04, "")]):
                f.write(f"file '{path}'\nduration {max(0.001, after - t):.4f}\n")
        quiet = ["ffmpeg", "-y", "-loglevel", "error"]
        subprocess.run([*quiet, "-f", "concat", "-safe", "0", "-i", listing, "-vf", "fps=30",
                        "-movflags", "+faststart", "-pix_fmt", "yuv420p", "-crf", "31", "-preset", "slow",
                        base + ".mp4"], check=True)
        subprocess.run([*quiet, "-i", base + ".mp4", "-vf",
                        "fps=6,scale=420:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64"
                        "[p];[b][p]paletteuse=dither=none", base + ".gif"], check=True)
        return len(kept) / max(0.001, kept[-1][0] - kept[0][0])


def main(argv=None):
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("source")
    parser.add_argument("out_base")
    parser.add_argument("--editor", choices=("claude", "script", "conductor", "external"),
                        default="claude",
                        help="external: print the worktree and the task, and wait for a tab "
                             "someone else opens there (conductor open from an orchestrator)")
    parser.add_argument("--check", default="pytest -x -q",
                        help="with --editor conductor: the command the tab runs after its edits")
    parser.add_argument("--where", choices=("worktree", "main"), default="worktree",
                        help="where the editor works: a worktree, or the main checkout")
    parser.add_argument("--seconds", type=float, default=150.0, help="give up after this long")
    parser.add_argument("--tmp", default=None,
                        help="make the scratch clone in this folder (conductor delegates only into "
                             "folders it knows)")
    parser.add_argument("--lead", type=float, default=3.0, help="seconds kept before the first edit")
    parser.add_argument("--tail", type=float, default=3.0, help="seconds kept after it is home")
    args = parser.parse_args(argv)
    base = os.path.abspath(args.out_base)
    os.makedirs(os.path.dirname(base), exist_ok=True)
    if args.tmp:
        os.makedirs(args.tmp, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="codetown-demo-", dir=args.tmp)
    name = os.path.basename(os.path.abspath(args.source))
    town, worktree = os.path.join(tmp, name), os.path.join(tmp, "claude")
    server = claude = None
    try:
        subprocess.run(["git", "clone", "-q", os.path.abspath(args.source), town], check=True)
        git(town, "worktree", "add", "-q", "-b", "team/claude/demo", worktree)
        env = dict(os.environ, TOWNCODE_SURVEY_DIR=os.path.join(tmp, "survey"))
        server, url = shoot.serve(town, env)
        files = pick_files(url)
        place = town if args.where == "main" else worktree
        print(f"editing in the {args.where}:", ", ".join(files), flush=True)
        stamps = {rel: os.stat(os.path.join(place, rel)).st_mtime_ns for rel in files}
        with sync_playwright() as p:
            browser = shoot.launch(p)
            page = shoot.open_town(browser, url)
            frames_dir = os.path.join(tmp, "frames")
            os.makedirs(frames_dir)
            cast = Screencast(page, frames_dir)
            began = time.monotonic()
            if args.editor == "claude":
                claude = claude_edits(place, files)
            elif args.editor == "conductor":
                conductor_tab(place, files, args.check)
            elif args.editor == "external":
                task = TAB_PROMPT.format(files=", ".join(files), check=args.check)
                with open(os.path.join(os.path.dirname(base), "demo-task.txt"), "w") as f:
                    f.write(f"{place}\n{task}\n")
                print(f"READY worktree={place}\nTASK {task}", flush=True)
            edited = seen = 0
            burning = page.evaluate("window.town3d.report()").get("burning", 0)
            first = home = changed_at = arrived_at = None
            while time.monotonic() - began < args.seconds:
                elapsed = time.monotonic() - began
                if args.editor == "script" and edited < len(files) and elapsed >= 3 + 9 * edited:
                    script_edits(place, files[edited:edited + 1], 0)
                    edited += 1
                if changed_at is None and any(
                        os.stat(os.path.join(place, rel)).st_mtime_ns != ns
                        for rel, ns in stamps.items()):
                    changed_at = elapsed
                now = page.evaluate("window.town3d.report()")
                if changed_at is not None and arrived_at is None and "hammer" in now["poses"].values():
                    arrived_at = elapsed
                    page.screenshot(path=f"{base}-arrived.png")
                if now["scaffolded"] > seen:
                    seen = now["scaffolded"]
                    first = elapsed if first is None else first
                    page.screenshot(path=f"{base}-edit{seen}.png")
                if now.get("burning", 0) > burning:
                    burning = now["burning"]
                    page.screenshot(path=f"{base}-fire.png")
                burnt = args.editor not in ("conductor", "external") or burning > 0
                if seen >= len(files) and burnt and now["clawds"] and now["at_hall"] == now["clawds"]:
                    home = elapsed if home is None else home
                    if elapsed - home >= args.tail:
                        break
                else:
                    home = None
                if first is None:
                    cast.prune(args.lead + 30)
                page.wait_for_timeout(100)
            ended = time.monotonic() - began
            report = page.evaluate("window.town3d.report()")
            page.screenshot(path=f"{base}-end.png")
            cast.stop()
            browser.close()
        if claude:
            print("claude said:", (claude.communicate(timeout=120)[0] or "").strip()[-400:])
        changed = subprocess.run(["git", "-C", place, "status", "--short"], check=True,
                                 capture_output=True, text=True).stdout.split("\n")
        if changed_at is not None and arrived_at is not None:
            print(f"first file changed at {changed_at:.1f}s, figure at its building at "
                  f"{arrived_at:.1f}s: {arrived_at - changed_at:.1f}s")
        else:
            print(f"first file changed at {changed_at}, figure never reached a building")
        print(f"{len([c for c in changed if c])} files changed in the {args.where}; "
              f"{report['fps']} fps; status: {report['line1']} | {report['line2']}")
        if first is None:
            raise SystemExit("no edit ever showed in the town; nothing to record")
        start = max(0.0, first - args.lead)
        fps = cast.encode(base, start, ended)
        print(f"first edit shown at {first:.1f}s, {'home at %.1fs' % home if home else 'never got home'}; "
              f"wrote {base}.mp4 and {base}.gif, {ended - start:.1f}s from {fps:.0f} frames a second")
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
