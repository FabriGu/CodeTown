"""Tail Cursor/Claude transcripts and match subagents to worktrees."""

import glob
import json
import os
import re

import session
from events import Agent


class WorktreePaths:
    """Realpath cache for repo and worktree roots; refreshed on worktree list changes."""

    def __init__(self, repo_root, worktrees):
        self.repo_root = os.path.realpath(repo_root)
        self.wt_roots = {w.name: os.path.realpath(w.path) for w in worktrees}
        self._path_cache: dict[str, str] = {}

    def realpath(self, path):
        if path not in self._path_cache:
            if os.path.isabs(path):
                full = path
            else:
                full = os.path.join(self.repo_root, path)
            self._path_cache[path] = os.path.realpath(full)
        return self._path_cache[path]

    def _inside(self, full, root):
        return full == root or full.startswith(root + os.sep)

    def worktree_for_path(self, path):
        full = self.realpath(path)
        for name, wt_path in self.wt_roots.items():
            if wt_path != self.repo_root and self._inside(full, wt_path) and full != wt_path:
                return name
        return None

    def in_repo_or_worktree(self, path):
        full = self.realpath(path)
        if self._inside(full, self.repo_root):
            return True
        for wt_path in self.wt_roots.values():
            if self._inside(full, wt_path):
                return True
        return False

    def rel_for_worktree(self, path):
        if path is None:
            return None
        full = self.realpath(path)
        for name, wt_path in self.wt_roots.items():
            if wt_path != self.repo_root and self._inside(full, wt_path) and full != wt_path:
                return os.path.relpath(full, wt_path)
        if self._inside(full, self.repo_root):
            return os.path.relpath(full, self.repo_root)
        return path

    def match_subagent(self, paths):
        counts = {}
        for p in paths:
            if not p:
                continue
            wt_name = self.worktree_for_path(p)
            if wt_name:
                counts[wt_name] = counts.get(wt_name, 0) + 1
        if not counts:
            return None
        return max(counts, key=counts.get)


def discover_transcripts(home, now, active_seconds):
    found = []
    cutoff = now - active_seconds
    for pattern in (
        os.path.join(home, ".cursor", "projects", "*", "agent-transcripts", "*", "*.jsonl"),
        os.path.join(home, ".claude", "projects", "*", "*.jsonl"),
    ):
        for path in glob.glob(pattern):
            try:
                if os.path.getmtime(path) >= cutoff:
                    found.append(path)
            except OSError:
                continue
    return sorted(found, key=os.path.getmtime)


def _entry(line):
    try:
        entry = json.loads(line)
    except ValueError:
        return {}
    return entry if isinstance(entry, dict) else {}


def _blocks(entry, kind):
    message = entry.get("message")
    content = message.get("content") if isinstance(message, dict) else None
    return [b for b in (content if isinstance(content, list) else ())
            if isinstance(b, dict) and b.get("type") == kind]


def _tool_uses(entry):
    if entry.get("type") not in (None, "assistant"):
        return []   # Claude also logs each API request, which repeats the calls already made
    return [(b.get("name"), b["input"] if isinstance(b.get("input"), dict) else {})
            for b in _blocks(entry, "tool_use")]


# The tools that start subagents: Claude renamed Task to Agent.
SPAWNS = ("Task", "Agent", "Workflow")


def turn_state(entry):
    """True if this entry shows the session mid-turn, False if it ends the turn, None if it
    says nothing. Between turns a session is waiting for its user and changes no file."""
    kind = entry.get("type")
    if kind == "system":
        by_hand = (entry.get("compactMetadata") or {}).get("trigger") == "manual"
        return False if entry.get("subtype") == "turn_duration" or by_hand else None
    message = entry.get("message")
    if kind not in (None, "assistant", "user") or not isinstance(message, dict):
        return None
    if kind == "user":
        content = message.get("content")
        texts = ([content] if isinstance(content, str)
                 else [str(b.get("text", "")) for b in _blocks(entry, "text")])
        if any(t.startswith("[Request interrupted") for t in texts):
            return False
        # "<command-name>" and the like: /model and friends run no turn. One that does is
        # followed by an assistant entry.
        # A compacted conversation's summary is not the user speaking either.
        if entry.get("isMeta") or entry.get("isCompactSummary") or any(t.startswith("<") for t in texts):
            return None
        return True
    return message.get("stop_reason") in (None, "tool_use", "pause_turn")


# How a failing command points at the code that failed. A file merely mentioned (a listing, a
# grep, a refused command, a "file not found") matches none of these.
_FILE = r"[^\s:\"'()\[\],;]+\.[A-Za-z]\w{0,5}"
FAILURES = re.compile("|".join((
    r"File \"([^\"\n]+)\", line \d+",                                  # Python traceback
    rf"\bat (?:[^\n(]*\()?(?:file://)?({_FILE}):\d+:\d+",             # JavaScript stack
    rf"^(?:file://)?(/{_FILE}):\d+$",                                  # Node syntax error
    rf"^[ \t]*({_FILE})(?::\d+(?::\d+)?|\(\d+,\d+\))(?:: | - )"          # tsc, gcc, mypy, pytest
    r"(?:(?:fatal )?error(?: TS\d+|\[[\w-]+\])?:|\w*(?:Error|Exception)\b)",
    r"^[ \t]*([^\s:]+\.go):\d+:\d+: ",                                   # go build, go vet
    rf"^error[^\n]*\n[ \t]*--> ({_FILE}):\d+:\d+",                       # rustc
    rf"^({_FILE})\n(?:[ \t]+\d+:\d+[ \t]+warning\b[^\n]*\n)*[ \t]+\d+:\d+[ \t]+error\b",   # eslint
    rf"^[ \t]*(?:FAILED|FAIL|ERROR) ({_FILE})(?=::|\s|$)",                # pytest, jest
    rf"^({_FILE}): line \d+: ",                                        # a shell script
)), re.M)
LIBRARY = re.compile(r"/(?:site-packages|node_modules)/")   # in the repo's folder, not its code
# Leading space above is [ \t]*, never \s*: that runs on over blank lines, for minutes.
ANSI = re.compile(r"\x1b\[[0-9;]*m")


def _failure_texts(entry):
    """The output of every command in an entry that ran and failed. Claude starts those with
    "Exit code N"; a refused, blocked or misused tool is an error too, but no code failed."""
    if entry.get("type") not in (None, "user"):
        return []
    found = []
    for block in _blocks(entry, "tool_result"):
        body = block.get("content")
        if isinstance(body, list):
            body = "\n".join(str(b.get("text", "")) for b in body if isinstance(b, dict))
        if block.get("is_error") and isinstance(body, str) and body.startswith("Exit code"):
            found.append(ANSI.sub("", body))
    return found


# "AssertionError: 1 != 2", which a traceback or a stack gives apart from the file.
RAISED = re.compile(r"^(?:Uncaught )?[\w.]*(?:Error|Exception|Interrupt|Exit)\b[^\n]*", re.M)
WHY_CHARS = 160


def failure_paths(text, cwd, inside, max_paths=8):
    """Files that failing output blames, as {absolute path: what the failure said}, first seen
    first. Relative ones are under cwd; inside(path) says whether a file is one of ours."""
    out = {}
    for match in FAILURES.finditer(text):
        word = next(g for g in match.groups() if g)
        full = os.path.normpath(os.path.join(cwd, word))
        if ("\0" not in full and full not in out and not LIBRARY.search(full) and inside(full)
                and os.path.isfile(full)):
            # The line the match ends on, unless that only says where: Python names the error
            # after its frames, a JavaScript stack before them.
            start = text.rfind("\n", 0, match.end()) + 1
            line = text[start:].split("\n", 1)[0].strip()
            raised = None
            if match.group(1) or match.group(3):
                raised = RAISED.search(text, match.end())
            elif match.group(2):
                raised = next(reversed(list(RAISED.finditer(text, 0, match.start()))), None)
            out[full] = (raised.group(0) if raised else line)[:WHY_CHARS]
            if len(out) >= max_paths:
                break
    return out


MAIN_TEAM = "main"
WATCHED = (session.READ,) + session.CHANGES
SUBAGENT_AGE = 2 * 3600   # a subagent quiet this long before its session's last word is history


def _steps(entry, root):
    steps = []
    for name, args in _tool_uses(entry):
        kind = session.TOOLS.get(name)
        if kind not in WATCHED:
            continue
        raw = next((args[k] for k in session.PATH_KEYS if args.get(k)), None)
        if raw is None:
            continue
        steps.append(session.Step(kind, name, path=session._relative(raw, root)))
    return steps


def match_subagent(paths, worktrees, *, repo_root=None, worktree_paths=None):
    if worktree_paths is not None:
        return worktree_paths.match_subagent(paths)
    wt_paths = WorktreePaths(repo_root or "", worktrees)
    return wt_paths.match_subagent(paths)


class _Subagent:
    """How far one subagent's transcript has been read, and what it touched."""

    def __init__(self):
        self.offset = 0
        self.paths: list[str] = []
        self.reads = 0

    def new_entries(self, path):
        try:
            if os.path.getsize(path) <= self.offset:
                return []
            with open(path, "rb") as f:
                f.seek(self.offset)
                data = f.read()
        except OSError:
            return []
        data = data[:data.rfind(b"\n") + 1]   # a half-written last line waits
        self.offset += len(data)
        # Most lines are bulk with neither, and these files run to megabytes.
        return [_entry(line.decode("utf-8", errors="replace")) for line in data.split(b"\n")
                if b"tool_use" in line or b"tool_result" in line]


def _transcript_stem_id(path):
    return f"agent:{os.path.splitext(os.path.basename(path))[0][:8]}"


class TranscriptTail:
    def __init__(self, path, repo_root, worktrees, on_subagent=None, worktree_paths=None):
        self.path = path
        self.repo_root = repo_root
        self.worktrees = worktrees
        self.worktree_paths = worktree_paths or WorktreePaths(repo_root, worktrees)
        self._on_subagent = on_subagent
        self._offset = 0
        self._partial = ""
        self._agent = None
        self._has_task = False
        self._matched_subagent = False
        self._repo_paths: list[str] = []
        self._subagents: dict[str, _Subagent] = {}
        self.in_turn = False
        self._file_identity: tuple[int, int] | None = None
        self._seek_end()
        self._scan_subagents()   # what they did before now is not news

    def _record_identity(self):
        try:
            st = os.stat(self.path)
            self._file_identity = (st.st_dev, st.st_ino)
        except OSError:
            self._file_identity = None

    def _seek_end(self):
        try:
            size = os.path.getsize(self.path)
            with open(self.path, "rb") as f:
                data = f.read()
        except OSError:
            self._offset = 0
            self._partial = ""
            self._file_identity = None
            return
        if data and not data.endswith(b"\n"):
            partial = data[data.rfind(b"\n") + 1:]
            self._partial = partial.decode("utf-8", errors="replace")
        else:
            self._partial = ""
        self._offset = size
        states = (turn_state(_entry(line)) for line in reversed(data.split(b"\n")) if line)
        self.in_turn = next((s for s in states if s is not None), False)
        self._record_identity()

    def _update_agent(self):
        if (self._has_task or self._subagents) and self._matched_subagent:
            self._agent = Agent("orchestrator", "orchestrator", None, None)
            return
        if not self._repo_paths:
            self._agent = None
            return
        wt_name = self.worktree_paths.match_subagent(self._repo_paths)
        wt = next((w for w in self.worktrees if w.name == wt_name), None) if wt_name else None
        if wt is None:
            # Its files are in the main checkout: it is the one changing the repo there.
            self._agent = Agent(_transcript_stem_id(self.path), "implementer", MAIN_TEAM, None)
            return
        self._agent = Agent(_transcript_stem_id(self.path), "agent", wt.team, wt.name)

    def _scan_subagents(self):
        """Read what the subagents wrote since the last scan. Their changes and failures as
        poll() gives them; their reads only say which worktree each works in."""
        events = []
        for path in session.subagent_files(self.path):
            sub = self._subagents.get(path)
            if sub is None:
                sub = self._subagents[path] = _Subagent()
                try:
                    if os.path.getmtime(path) < os.path.getmtime(self.path) - SUBAGENT_AGE:
                        sub.offset = os.path.getsize(path)   # if it is resumed, only what is new
                except OSError:
                    pass
            entries = sub.new_entries(path)
            if not entries:
                continue
            for entry in entries:
                steps = _steps(entry, self.repo_root)
                sub.paths += [s.path for s in steps]
                sub.reads += sum(s.kind == session.READ for s in steps)
                events += [e for e in self._entry_events(entry, steps) if e[0] != session.READ]
            wt_name = self.worktree_paths.match_subagent(sub.paths)
            if wt_name:
                self._matched_subagent = True
                if self._on_subagent:
                    self._on_subagent(wt_name, sub.reads)
        self._update_agent()
        return events

    def _reset_transcript(self):
        self._offset = 0
        self._partial = ""
        self._agent = None
        self._has_task = False
        self._matched_subagent = False
        self._repo_paths = []
        self._subagents = {}
        self.in_turn = False
        self._scan_subagents()

    def _read_new(self):
        try:
            st = os.stat(self.path)
            size = st.st_size
            identity = (st.st_dev, st.st_ino)
        except OSError:
            return b""
        if self._file_identity is not None and identity != self._file_identity:
            self._reset_transcript()
        elif size < self._offset:
            self._reset_transcript()
        with open(self.path, "rb") as f:
            f.seek(self._offset)
            data = f.read()
        self._offset += len(data)
        self._file_identity = identity
        return data

    def _in_main(self, path):
        return (self.worktree_paths.in_repo_or_worktree(path)
                and self.worktree_paths.worktree_for_path(path) is None)

    def _entry_events(self, entry, steps):
        events = []
        cwd = entry.get("cwd") or self.repo_root
        for text in _failure_texts(entry):
            blamed = failure_paths(text, cwd, self.worktree_paths.in_repo_or_worktree)
            for full, why in blamed.items():
                events.append(("broken", self._agent,
                               (self.worktree_paths.rel_for_worktree(full), why)))
        for step in steps:
            if not self.worktree_paths.in_repo_or_worktree(step.path):
                continue
            if step.kind != session.READ and not self._in_main(step.path):
                # A worktree's own observer reports the change; say only where it was.
                events.append(("touch", None, self.worktree_paths.worktree_for_path(step.path)))
            else:
                events.append((step.kind, self._agent,
                               self.worktree_paths.rel_for_worktree(step.path)))
        return events

    def poll(self):
        """(kind, agent, path) in transcript order: every read in the repo or a worktree, and
        every edit, write or delete in the main checkout, ("touch", None, worktree name) for
        a change in a worktree, whose own observer reports it, and ("broken", agent, (path, why))
        for each repo file a failed command blames. A subagent's changes and failures are its
        session's."""
        chunk = self._read_new().decode("utf-8", errors="replace")
        if not chunk and not self._partial:
            return self._scan_subagents()
        text = self._partial + chunk
        lines = text.split("\n")
        self._partial = "" if text.endswith("\n") else lines.pop()
        events = []
        for line in lines:
            if not line.strip():
                continue
            entry = _entry(line)
            state = turn_state(entry)
            if state is not None:
                self.in_turn = state
            self._has_task |= any(name in SPAWNS for name, _args in _tool_uses(entry))
            steps = _steps(entry, self.repo_root)
            self._repo_paths += [s.path for s in steps
                                 if self.worktree_paths.in_repo_or_worktree(s.path)]
            self._update_agent()
            events += self._entry_events(entry, steps)
        return events + self._scan_subagents()
