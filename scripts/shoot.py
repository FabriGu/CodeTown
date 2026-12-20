"""Save a `snapshot` PNG and a `watch --browser` screenshot of a repository's town.

    python3 scripts/shoot.py REPO OUT_DIR [NAME] [--wait SECONDS]

Writes OUT_DIR/NAME-snapshot.png and OUT_DIR/NAME-browser.png. Needs the playwright Python
package and its Chromium; it only reads REPO. Run by hand, like smoke_web.py. The town itself
is surveyed with .venv/bin/python when there is one, so every language is read in full.
"""

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWNCODE = os.path.join(HERE, "towncode.py")
VENV = os.path.join(HERE, ".venv", "bin", "python")
PYTHON = VENV if os.path.exists(VENV) else sys.executable
SIZE = {"width": 1280, "height": 720}


def serve(repo, env=None):
    """Start watch --browser on a free port; return (process, url)."""
    server = subprocess.Popen(
        [PYTHON, TOWNCODE, "watch", repo, "--browser", "--no-open", "--port", "0"],
        stdout=subprocess.PIPE, text=True, env=env)
    for line in server.stdout:
        found = re.search(r"http://127\.0\.0\.1:\d+/", line)
        if found:
            return server, found.group(0)
    server.wait()
    raise SystemExit(f"watch --browser stopped before serving (exit {server.returncode})")


def launch(p):
    """Chromium drawing on the GPU: headless falls back to software WebGL at about 5 fps."""
    metal = ["--use-angle=metal"] if sys.platform == "darwin" else []
    return p.chromium.launch(args=["--enable-gpu", "--ignore-gpu-blocklist", *metal])


def open_town(browser, url, **context):
    page = browser.new_context(viewport=SIZE, **context).new_page()
    page.goto(url)
    page.wait_for_function("window.town3d && (window.town3d.ready || window.town3d.error)",
                           timeout=120000)
    error = page.evaluate("window.town3d.error")
    if error:
        raise SystemExit(f"the page failed: {error}")
    return page


def main(argv=None):
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("repo")
    parser.add_argument("out_dir")
    parser.add_argument("name", nargs="?")
    parser.add_argument("--wait", type=float, default=2.0, help="seconds to let the page settle")
    args = parser.parse_args(argv)
    repo = os.path.abspath(args.repo)
    name = args.name or os.path.basename(repo)
    os.makedirs(args.out_dir, exist_ok=True)
    snap = os.path.join(args.out_dir, f"{name}-snapshot.png")
    # towncode refuses to write inside the repository it surveys, which holds OUT_DIR and
    # .survey/ when CodeTown draws itself, so the PNG and the survey go to a scratch folder.
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(os.environ, TOWNCODE_SURVEY_DIR=os.path.join(tmp, "survey"))
        subprocess.run([PYTHON, TOWNCODE, "snapshot", repo, os.path.join(tmp, "town.png")],
                       check=True, env=env)
        shutil.move(os.path.join(tmp, "town.png"), snap)
        server, url = serve(repo, env)
        try:
            with sync_playwright() as p:
                browser = launch(p)
                page = open_town(browser, url)
                page.wait_for_timeout(int(args.wait * 1000))
                shot = os.path.join(args.out_dir, f"{name}-browser.png")
                page.screenshot(path=shot)
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)
    print(f"wrote {snap} and {shot}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
