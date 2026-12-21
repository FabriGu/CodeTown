"""Close-up PNGs of a town's ports (warehouses), the same camera every run, for before/after.

    python3 scripts/portshot.py REPO OUT_DIR [--count 3] [--index 0,5] [--distance 9] [--wait 2]

--index shoots the ports at those positions instead of the first --count. Every port is listed
with its facing and whether it is wet (has a slip) or dry. Writes OUT_DIR/<repo>-port<i>-<package>.png and OUT_DIR/<repo>-ports-wide.png. Needs playwright,
like shoot.py; only reads REPO.
"""

import argparse
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shoot import launch, open_town, serve  # noqa: E402


def main(argv=None):
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("repo")
    parser.add_argument("out_dir")
    parser.add_argument("--count", type=int, default=3)
    parser.add_argument("--index", default="", help="comma-separated port positions to shoot")
    parser.add_argument("--distance", type=float, default=9.0)
    parser.add_argument("--wait", type=float, default=2.0)
    args = parser.parse_args(argv)
    repo = os.path.abspath(args.repo)
    name = os.path.basename(repo)
    os.makedirs(args.out_dir, exist_ok=True)
    written = []
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(os.environ, TOWNCODE_SURVEY_DIR=os.path.join(tmp, "survey"))
        server, url = serve(repo, env)
        try:
            with sync_playwright() as p:
                browser = launch(p)
                page = open_town(browser, url)
                page.wait_for_timeout(int(args.wait * 1000))
                lots = page.evaluate("window.town3d.warehouseLots()")
                if not lots:
                    raise SystemExit(f"{name} has no ports to shoot")
                for i, w in enumerate(lots):
                    print(f"port{i} {w['package']} lot={w['lot']} facing={w['facing']} "
                          f"{'wet' if w['wet'] else 'dry'}")
                picks = ([int(i) for i in args.index.split(",")] if args.index
                         else range(min(args.count, len(lots))))
                for i in picks:
                    w = lots[i]
                    x, z, size = w["lot"]
                    page.evaluate(f"window.town3d.aim({x + size / 2}, {z + size / 2}, "
                                  f"{args.distance})")
                    page.wait_for_timeout(800)
                    safe = "".join(c if c.isalnum() else "_" for c in w["package"])[:30]
                    out = os.path.join(args.out_dir, f"{name}-port{i}-{safe}.png")
                    page.screenshot(path=out)
                    written.append(out)
                x, z, size = lots[0]["lot"]
                page.evaluate(f"window.town3d.aim({x + size / 2}, {z + size / 2}, "
                              f"{args.distance * 2.5})")
                page.wait_for_timeout(800)
                out = os.path.join(args.out_dir, f"{name}-ports-wide.png")
                page.screenshot(path=out)
                written.append(out)
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)
    print("\n".join(f"wrote {w}" for w in written))
    return 0


if __name__ == "__main__":
    sys.exit(main())
