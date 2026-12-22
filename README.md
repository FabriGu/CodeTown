# CodeTown

You're the architect of your repo, but once your agents start building, it can be hard to feel at
home in it. Any piece of software can now be made in 90 minutes, so the bottleneck is how fast you
can keep up with your agents, and we've come to depend on them for everything. We missed being able
to find our way around our own repos. So we made a map.

CodeTown turns a codebase into a place you can walk around: a city built from symbols you already
know. Every part of it means something. Ports are dependencies, and roads connect them to the parts
of the city that use them. Towers are scripts: their height is their size and their footprint is
their complexity. There are neighborhoods, abandoned buildings and unused land. You can watch Claude
move around the city in real time, putting up scaffolding for changes, putting out fires and
slimming down buildings that overshadow their neighbors. When Claude is done working, it returns to
Town Hall.

A map like this lets you keep up with how fast a repo changes and still see the paths between its
parts.

## Why now?

Swarms of agents can make fundamental changes to a codebase before the whole team has pulled the
last ones. Teams need a way to stay on the same page while agents build out their designs. When
everyone shares the same picture, they can work together much more closely and focus on design
and systems instead of the details. Higher-level thinking is becoming where people who build
software do their most meaningful work, and that thinking needs a place to live.

Prompting for changes and delegating tasks makes us think like middle managers. We want to be the
architects.

We want the future of work to be fun, approachable and rewarding. CodeTown runs in the terminal, as
a playful nod to early TUIs and video games, and in 3D in the browser. Wouldn't it be cool to play
SimCity for your job instead of staring at a grey screen with an orange spinner?

## Usage

CodeTown draws any git repository as a town. It only reads the repository and never changes it.
Python 3.8+ with no dependencies is enough to start (see [Languages](#languages) for full
multi-language support).

```bash
python3 towncode.py survey PATH [--check-untouched]   # print the problems
python3 towncode.py view PATH                          # walk the town
python3 towncode.py view PATH --session                # what the newest agent session changed
python3 towncode.py watch PATH [--zoom district]       # watch agents work in the repo and its worktrees
python3 towncode.py watch PATH --browser [--port N] [--no-open]  # 3D town in the browser, live
python3 towncode.py watch PATH --events                # print the event stream
python3 towncode.py json PATH [--site FILE]...         # the town as JSON, for another program to draw
python3 towncode.py snapshot PATH out.png --zoom district --at MODULE
python3 towncode.py snapshot PATH out.png --layout roles   # laid out by role, not folder
python3 towncode.py snapshot PATH out.png --watch      # one frame of the current watch state
```

Watch only reads the repository, its worktrees and the agents' session transcripts; it writes
only `watch.json` in `.survey/`.

Folders are districts, modules are buildings, imports are roads and outside
packages are warehouses docked around the shore, nearest the files that import them; when
the shore is full the least-imported are left off rather than the land growing. Each building is a cake: one floor per
function, the biggest at the bottom, and amber for a function of 100+ lines.
Select a building in the viewer (or name one with `--at` in a snapshot) and what
it uses turns blue, what uses it pink, and the rest dims. `--session` keeps an agent session's changes in focus instead, with its
new uncommitted files as orange sites at the front of town. Problems show up in
the town: fire for code that won't parse, red loops for import cycles, towers,
boarded-up buildings and more (see `docs/superpowers/specs/`). The survey, rows
and plat are saved in `.survey/`, never inside the surveyed repository.

### In the browser

```
python3 towncode.py view PATH --browser [--port N] [--no-open] [--layout roles] [--session [TRANSCRIPT]]
python3 towncode.py watch PATH --browser [--port N] [--no-open]
```

`watch --browser` watches PATH's agents in the 3D town: each agent is a Clawd walking to the file
it's editing, with scaffolding on the buildings it is editing now, dug foundations for new files,
flags for finished tasks, and the town rebuilt after a merge. The count at the top is of agents that changed something in the last
5 minutes; quieter ones wait uncounted, and after 2 hours they leave the town. A Clawd has an orange marker over its head, visits each
building it changes in turn, hammers there, and walks back to Town Hall after 8 quiet seconds.
Districts carry their folder names and the tallest buildings their file names. The camera follows
the newest activity, keeping the Clawd and where it is heading in shot, and returns to the whole
town when everyone is home; `1`–`9` follow one Clawd, `0` goes back to automatic, and moving the
camera yourself pauses it. It serves this machine only and never changes the repository.

Watch draws agents working in the repository itself and in its worktrees. While a Claude Code
session started in PATH (the main checkout) is at work, which watch tells from its transcript in
`~/.claude/projects/` (only read), the main checkout's files are checked every second and each
change made during its turn is that session's: its figure, labelled "main checkout", leaves Town Hall about a second
after the first edit and stands at the building within about 3 s (a far building is a run). A
worktree is watched the same way through its files, and its own session's transcript wakes it.
An edit in the main checkout while no session is in a turn (your editor) isn't drawn, unless a
transcript, a subagent's included, names that file within a minute. When several edits land at once, the Clawd visits them in
the order they were made, and a building edited again while already under scaffolding gives a
short blink.

This serves the town in 3D at <http://127.0.0.1:8765> and opens it in your browser. `--port 0`
picks any free port, and `--no-open` prints the address instead of opening it. `--layout` and
`--session` work as they do in the terminal view; a session's new files are dug foundations. Drag to orbit,
right-drag to pan, and scroll to zoom.

The town floats on an island in the sky. The land reaches only as far as what is built (empty
margins drop away, so the coast is irregular), rock tapers to a point beneath it, and canals and
the river pour off its edges as waterfalls. Big patches of open grass are parks with a pond;
streets that serve no building are left as grass; townsfolk, lamps, fences, clouds and the small
floating rocks are decoration and mean nothing. What does mean something:

- **Age.** A building looks as old as the newest commit to any of its files: under 30 days fresh,
  30–180 weathered, 180–365 old (darker, cracked, mossy), a year or more crumbling (missing
  bricks, rubble). A file with uncommitted changes is fresh.
- **Fire.** A file that won't parse burns. So does a file that a failed command blames in a
  watched Claude session or its subagents (a frame of a traceback, a compiler or lint error, a
  failed test file), until it is edited again or for 10 minutes. A file only mentioned, or named
  in a refused command, doesn't.
- **Scaffolding** (poles, planks, bracing, a crane and two workers) stands only on a building a
  live edit touched in the last 5 minutes, at most 3 per team. It comes down when work moves on.

Click a building to see what the terminal inspector says about it. The roads it uses turn blue,
the roads that use it turn pink, its roof turns white, and the rest of the town dims. `Esc`
clears the selection. The inspector also says how long ago the building was last committed and,
if a failed command set it on fire, what that failure said.

`/` finds a building by file name or path, selects it and flies there; `0` hands the camera back.
`?` opens a key to what everything in the town means.

The server answers this machine only and never changes the repository. Every colour and size is
in `web/look.js`. `python3 smoke_web.py [REPO]` is a browser check you run by hand; it needs
`npx` and a playwright-cli wrapper script, and stops at once without one (set `PWCLI` to its path).

### Languages

Towncode reads Python with the standard library. JavaScript/TypeScript,
Shell, Go, Java/Kotlin, C#, Rust, Ruby, C/C++ and Swift are read with
tree-sitter, installed once into a local venv:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python towncode.py setup        # download grammars (the only network use)
.venv/bin/python towncode.py languages    # what is read in full, and what isn't
```

Use `.venv/bin/python` in place of `python3` for the other commands too.
Without the venv, everything still works: Python is read in full and other
code is read at floor depth, from its lines alone (size, notes, rough
complexity, tests found by name). Floor buildings have no roads and never
burn, and languages with no adapter at all, like Elixir or Lua, stay at
floor depth.

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | move the cursor |
| `+` / `-` | zoom: street, district, town |
| enter / space | inspector: facts and reasons |
| `N` / `P` | next or previous problem, worst first |
| `Q` | quit |

## Tests

```bash
python3 -m unittest     # the Python suite
node --test web/        # the browser's logic (web/live.js, web/transit.js)
```

### Pictures and the demo clip

Both are run by hand and need the `playwright` Python package with its Chromium; the demo also
needs `ffmpeg`, and `claude` for a real session.

```bash
python3 scripts/shoot.py REPO OUT_DIR            # a snapshot PNG and a watch --browser screenshot
python3 scripts/demo.py REPO OUT_BASE            # record a real Claude session editing 3 files
python3 scripts/demo.py REPO OUT_BASE --editor script   # the same with scripted edits
python3 scripts/demo.py REPO OUT_BASE --editor external --check "pytest -x -q" --tmp DIR
    # waits for a Claude tab someone opens in the printed worktree (conductor open), which
    # edits 3 files and runs --check; a failing check sets its files on fire
```

`demo.py` works in a temporary clone of REPO and never touches REPO itself.

## Bonus: Tokenville

The project started as a small isometric pixel-art game: you play Clawd, the orange Claude Code
mascot, wandering around the town of Tokenville.

```bash
python3 town.py
```

Python 3.8+ only. There are no dependencies. Use a big terminal window, or shrink the font
(Cmd − on macOS): each pixel is two columns wide, so more columns means more town.
Truecolor is detected from `$COLORTERM`. Use `--256` to force 256-color mode, or
`--truecolor` to force truecolor.

| Key | Action |
| --- | --- |
| `W` / `↑` | move up-right |
| `D` / `→` | move down-right |
| `S` / `↓` | move down-left |
| `A` / `←` | move up-left |
| `E` / space / enter | talk to villagers, read signs, knock on doors |
| `Q` | quit |

Walk behind a building or tree and Clawd shows through as a dithered silhouette.

### Files

- `iso.py`: isometric projection and the 12×6 diamond tile mask
- `world.py`: the map, buildings, signs, villagers and collision
- `game.py`: grid movement with tweening, wandering villagers, dialogue
- `sprites.py`: Clawd, the villagers, and generated trees and bushes
- `render.py`: draws the scene back to front into an RGB framebuffer
- `term.py`: ANSI output that redraws only changed rows, raw keyboard input
- `town.py`: the game loop
- `snapshot.py`: renders a frame to PNG without a terminal
  (`python3 snapshot.py out.png --at 11,15`)

## Credits

- [Fabrizio Guccione](https://github.com/FabriGu)
- [Michael Culleton](https://github.com/glaseagle)

