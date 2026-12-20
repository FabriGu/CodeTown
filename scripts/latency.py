"""How long from an agent's first edit to watch seeing it, and what watching costs in CPU.

    python3 scripts/latency.py REPO [--code DIR] [--trials 5]

Clones REPO into a scratch folder, adds a worktree there, and fakes a Claude session in each
place: one transcript line in a scratch HOME (the Edit call), then the edit itself. Polls like
`watch --browser` does, once a second, and prints seconds from edit to event for the main
checkout and the worktree, and CPU % of this process plus its git children. --code imports
watch.py from another checkout (round 1: `git archive b5aba95 | tar -x -C DIR`). The real
repo is only read by `git clone`.
"""

import argparse
import json
import os
import random
import re
import resource
import shutil
import subprocess
import sys
import tempfile
import time


def git(root, *args):
    subprocess.run(["git", "-C", root, *args], check=True, capture_output=True)


def session_line(home, cwd, path):
    folder = os.path.join(home, ".claude", "projects", re.sub(r"[^A-Za-z0-9]", "-", cwd))
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, f"s{random.randrange(10**9)}.jsonl"), "a") as f:
        f.write(json.dumps({"type": "assistant", "cwd": cwd, "message": {"content": [
            {"type": "tool_use", "name": "Edit", "input": {"file_path": path}}]}}) + "\n")


def first_edit(w, rel, start, limit=15.0):
    while time.monotonic() - start < limit:
        if any(e.kind in ("edit", "create") and e.path == rel for e in w.poll()):
            return time.monotonic() - start
        time.sleep(1.0)
    return None


def cpu():
    me, kids = resource.getrusage(resource.RUSAGE_SELF), resource.getrusage(resource.RUSAGE_CHILDREN)
    return me.ru_utime + me.ru_stime + kids.ru_utime + kids.ru_stime


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("repo")
    ap.add_argument("--code", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--trials", type=int, default=5)
    ap.add_argument("--file", default="README.md")
    args = ap.parse_args()
    sys.path.insert(0, os.path.abspath(args.code))
    import watch

    scratch = os.path.realpath(tempfile.mkdtemp(prefix="codetown-latency-"))
    try:
        main_root, wt_root = os.path.join(scratch, "repo"), os.path.join(scratch, "wt")
        home, survey = os.path.join(scratch, "home"), os.path.join(scratch, "survey")
        subprocess.run(["git", "clone", "-q", os.path.abspath(args.repo), main_root], check=True)
        git(main_root, "worktree", "add", "-q", "-b", "latency", wt_root)
        w = watch.Watch(main_root, home=home, survey_dir=survey)
        w.poll()
        results = {"main": [], "worktree": []}
        for trial in range(args.trials):
            for place, root in (("main", main_root), ("worktree", wt_root)):
                # Quiet, so the worktree is hidden again, then a random point in its poll cycle.
                # Polling on once a second all the while, as watch --browser does.
                w._recent.clear()
                quiet_until = time.monotonic() + watch.HIDDEN_POLL + random.uniform(0, watch.HIDDEN_POLL)
                while time.monotonic() < quiet_until:
                    w.poll()
                    time.sleep(min(1.0, max(0.0, quiet_until - time.monotonic())))
                path = os.path.join(root, args.file)
                start = time.monotonic()
                session_line(home, root, path)
                with open(path, "a") as f:
                    f.write(f"\n<!-- latency {trial} -->\n")
                results[place].append(first_edit(w, args.file, start))
                print(place, trial, results[place][-1], flush=True)
        c0, t0 = cpu(), time.monotonic()
        while time.monotonic() - t0 < 30:
            w.poll()
            time.sleep(1.0)
        idle_cpu = 100 * (cpu() - c0) / (time.monotonic() - t0)
        w.close()
        for place, got in results.items():
            seen = [g for g in got if g is not None]
            worst = f"{max(seen):.1f}" if seen else "-"
            print(f"{place}: seen {len(seen)}/{len(got)}, worst {worst} s, "
                  f"mean {sum(seen) / len(seen):.1f} s" if seen else f"{place}: never seen")
        print(f"cpu while watching, idle: {idle_cpu:.1f}%")
    finally:
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    main()
