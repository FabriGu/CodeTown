import json
import os
import shutil
import tempfile
import time
import unittest

import fixture
import transcripts
import watch
from test_watch import add_worktree, temp_survey, temp_wts


def write_lines(path, entries):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.writelines(json.dumps(e) + "\n" for e in entries)


def use(name, **args):
    return {"type": "tool_use", "name": name, "input": args}


class WatchTranscriptsTest(unittest.TestCase):
    def setUp(self):
        self.main = fixture.make_repo(self, {"hub/a.py": "x = 1\n", "hub/b.py": "y = 2\n"})
        self.wts = os.path.join(os.path.dirname(self.main), "wts")
        self.wt = add_worktree(self, self.main, os.path.join(self.wts, "w1"), "team/world/demo")
        self.home = tempfile.mkdtemp(prefix="watch-home-")
        self.addCleanup(shutil.rmtree, self.home)
        self.survey = temp_survey(self)
        self.clock = watch.FakeClock(start=1_000_000.0)
        slug = os.path.realpath(self.main).replace("/", "-").replace(".", "-").replace("_", "-")
        self.main_transcript = os.path.join(
            self.home, ".cursor", "projects", slug.lstrip("-"),
            "agent-transcripts", "chat-1", "chat-1.jsonl")

    def _claude_session(self):
        """From here on the session is Claude's: <project>/<id>.jsonl, and its subagents in
        <project>/<id>/subagents/, a workflow's one level deeper. Returns that folder."""
        project = os.path.join(self.home, ".claude", "projects", "-elsewhere")
        self.main_transcript = os.path.join(project, "chat-1.jsonl")
        write_lines(self.main_transcript, [{"type": "assistant", "message": {"content": [
            use("Agent", description="look", prompt="look")]}}])
        self._touch(self.main_transcript)
        return os.path.join(project, "chat-1", "subagents")

    def _watch(self):
        return watch.Watch(self.main, home=self.home, clock=self.clock, survey_dir=self.survey)

    def _touch(self, path):
        os.utime(path, (self.clock.time(), self.clock.time()))

    def _append_read(self, path, file_path):
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps({"role": "assistant", "message": {"content": [
                use("Read", path=file_path)]}}) + "\n")
        self._touch(path)

    def test_cursor_reads_become_relative_paths(self):
        os.makedirs(os.path.dirname(self.main_transcript), exist_ok=True)
        open(self.main_transcript, "w").close()
        self._touch(self.main_transcript)
        w = self._watch()
        w.poll()
        self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
        self.clock.advance(1)
        reads = [e for e in w.poll() if e.kind == "read"]
        self.assertEqual(reads[0].path, "hub/a.py")
        self.assertEqual(reads[0].agent.role, "implementer")
        self.assertEqual(reads[0].agent.id, "agent:chat-1")

    def test_partial_last_line_waits_for_newline(self):
        read_path = os.path.join(self.main, "hub/a.py")
        line = json.dumps({"role": "assistant", "message": {"content": [
            use("Read", path=read_path)]}})
        os.makedirs(os.path.dirname(self.main_transcript), exist_ok=True)
        with open(self.main_transcript, "w", encoding="utf-8") as f:
            f.write(line)
        self._touch(self.main_transcript)
        w = self._watch()
        w.poll()
        self.assertEqual([], [e for e in w.poll() if e.kind == "read"])
        with open(self.main_transcript, "a", encoding="utf-8") as f:
            f.write("\n")
        self._touch(self.main_transcript)
        self.clock.advance(1)
        self.assertEqual(1, len([e for e in w.poll() if e.kind == "read"]))

    def test_touch_at_eof_emits_no_reads(self):
        os.makedirs(os.path.dirname(self.main_transcript), exist_ok=True)
        open(self.main_transcript, "w").close()
        self._touch(self.main_transcript)
        w = self._watch()
        w.poll()
        self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
        self.clock.advance(1)
        self.assertEqual(1, len([e for e in w.poll() if e.kind == "read"]))
        self._touch(self.main_transcript)
        self.clock.advance(1)
        self.assertEqual([], [e for e in w.poll() if e.kind == "read"])

    def test_replaced_transcript_is_reread_from_start(self):
        os.makedirs(os.path.dirname(self.main_transcript), exist_ok=True)
        open(self.main_transcript, "w").close()
        self._touch(self.main_transcript)
        w = self._watch()
        w.poll()
        self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
        self.clock.advance(1)
        w.poll()
        replacement = self.main_transcript + ".new"
        write_lines(replacement, [
            {"role": "assistant", "message": {"content": [
                use("Read", path=os.path.join(self.main, "hub/b.py"))]}}])
        os.replace(replacement, self.main_transcript)
        self._touch(self.main_transcript)
        self.clock.advance(1)
        paths = [e.path for e in w.poll() if e.kind == "read"]
        self.assertIn("hub/b.py", paths)
        self.assertNotIn("hub/a.py", paths)

    def test_shrinking_transcript_is_reread_from_start(self):
        os.makedirs(os.path.dirname(self.main_transcript), exist_ok=True)
        open(self.main_transcript, "w").close()
        self._touch(self.main_transcript)
        w = self._watch()
        w.poll()
        self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
        with open(self.main_transcript, "a", encoding="utf-8") as f:
            f.write(" " * 5000 + "\n")
        self._touch(self.main_transcript)
        self.clock.advance(1)
        w.poll()
        write_lines(self.main_transcript, [
            {"role": "assistant", "message": {"content": [
                use("Read", path=os.path.join(self.main, "hub/b.py"))]}}])
        self._touch(self.main_transcript)
        self.clock.advance(1)
        paths = [e.path for e in w.poll() if e.kind == "read"]
        self.assertIn("hub/b.py", paths)

    def test_unrelated_transcript_becomes_agent_on_repo_read(self):
        os.makedirs(os.path.dirname(self.main_transcript), exist_ok=True)
        with open(self.main_transcript, "w", encoding="utf-8") as f:
            f.write(json.dumps({"role": "assistant", "message": {"content": [
                use("Read", path="/tmp/unrelated.txt")]}}) + "\n")
        self._touch(self.main_transcript)
        w = self._watch()
        w.poll()
        self.clock.advance(1)
        self.assertEqual([], [e for e in w.poll() if e.kind == "read"])
        self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
        self.clock.advance(1)
        reads = [e for e in w.poll() if e.kind == "read"]
        self.assertEqual(1, len(reads))
        self.assertEqual("hub/a.py", reads[0].path)

    def _subagent(self, path, *uses):
        write_lines(path, [{"type": "assistant", "isSidechain": True,
                            "message": {"content": [u]}} for u in uses])
        self._touch(path)

    def test_subagent_in_a_worktree_makes_orchestrator(self):
        for where in ("agent-x.jsonl", os.path.join("workflows", "wf_1", "agent-x.jsonl")):
            with self.subTest(where):
                folder = self._claude_session()
                self._subagent(os.path.join(folder, where),
                               use("Read", file_path=os.path.join(self.wt, "hub/a.py")))
                w = self._watch()
                w.poll()
                self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
                self.clock.advance(1)
                self.assertEqual(["orchestrator"],
                                 [e.agent.role for e in w.poll() if e.kind == "read"])
                self.assertEqual(1, sum(a.agent.role == "orchestrator" for a in w.state().agents))
                self.clock.advance(watch.MAIN_LIVE + 1)
                self.assertFalse(any(a.agent.role == "orchestrator" for a in w.state().agents),
                                 "gone when it and its subagents are quiet")
                shutil.rmtree(folder)

    def test_subagent_outside_worktrees_stays_main_implementer(self):
        folder = self._claude_session()
        self._subagent(os.path.join(folder, "agent-x.jsonl"),
                       use("Read", file_path="/tmp/nowhere.txt"))
        w = self._watch()
        w.poll()
        self._append_read(self.main_transcript, os.path.join(self.main, "hub/a.py"))
        self.clock.advance(1)
        reads = [e for e in w.poll() if e.kind == "read"]
        self.assertEqual([("implementer", "agent:chat-1")],
                         [(e.agent.role, e.agent.id) for e in reads])

    def test_new_subagent_is_followed_as_it_grows(self):
        folder = self._claude_session()
        w = self._watch()
        w.poll()
        sub = os.path.join(folder, "agent-x.jsonl")
        # First seen with only its prompt in it, which names no file yet.
        write_lines(sub, [{"type": "user", "message": {"content": "look around"}}])
        self._touch(sub)
        self.clock.advance(1)
        w.poll()
        for _ in range(2):
            self._append_read(sub, os.path.join(self.wt, "hub/a.py"))
            self.clock.advance(1)
            w.poll()
        self.assertEqual(w.finish_read_count("w1"), 2)
        self.assertIn("read 2", w.finish_summary("w1"))

    def test_match_subagent_picks_worktree_with_most_paths(self):
        w2 = add_worktree(self, self.main, os.path.join(self.wts, "w2"), "team/other/demo")
        w = self._watch()
        paths = [
            os.path.join(self.wt, "hub/a.py"),
            os.path.join(self.wt, "hub/a.py"),
            os.path.join(w2, "other/x.py"),
        ]
        self.assertEqual(transcripts.match_subagent(paths, w.worktrees()), "w1")
        self.assertIsNone(transcripts.match_subagent(
            [os.path.join(self.main, "hub/a.py")], w.worktrees(), repo_root=self.main))


class MainCheckoutSessionTest(unittest.TestCase):
    """A Claude session in the main checkout is drawn: its transcript says it is at work, the
    main checkout's files say what it changed, as it lands. Worktrees unchanged."""

    def setUp(self):
        self.main = fixture.make_repo(self, {"hub/a.py": "x = 1\n", "hub/b.py": "y = 2\n"})
        self.wts = temp_wts(self, self.main)
        self.wt = add_worktree(self, self.main, os.path.join(self.wts, "w1"), "team/world/demo")
        self.home = tempfile.mkdtemp(prefix="watch-home-")
        self.addCleanup(shutil.rmtree, self.home)
        self.survey = temp_survey(self)
        self.clock = watch.FakeClock(start=time.time())
        self.w = watch.Watch(self.main, home=self.home, clock=self.clock, survey_dir=self.survey)
        self.addCleanup(self.w.close)
        self.w.poll()

    def _session(self, name, *uses):
        """A transcript that appears after watch started, as `claude` run in the main checkout."""
        path = os.path.join(self.w._own_project_dir, f"{name}.jsonl")
        write_lines(path, [{"type": "assistant", "cwd": os.path.realpath(self.main),
                            "message": {"content": [u]}} for u in uses])
        self.clock.advance(1)
        self.w.poll()
        return path

    def _write(self, root, rel, later):
        path = os.path.join(root, rel)
        with open(path, "a", encoding="utf-8") as f:
            f.write("# changed\n")
        os.utime(path, (time.time() + later, time.time() + later))

    def _changes(self):
        self.clock.advance(watch.SHOWN_POLL)
        got = [e for e in self.w.poll() if e.kind in ("edit", "create", "delete")]
        self.clock.advance(watch.HIDDEN_POLL)
        return got + [e for e in self.w.poll() if e.kind in ("edit", "create", "delete")]

    def test_main_only(self):
        self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._write(self.main, "hub/new.py", 2)
        self._write(self.main, "hub/b.py", 1)
        changes = self._changes()
        self.assertEqual([("edit", "hub/b.py"), ("create", "hub/new.py")],
                         [(e.kind, e.path) for e in changes])
        agent = changes[0].agent
        self.assertEqual(("agent:s1", "implementer", "main", None),
                         (agent.id, agent.role, agent.team, agent.worktree))
        working = [a for a in self.w.state().agents if a.agent.id == agent.id]
        self.assertEqual(["working"], [a.status for a in working])
        self.assertIn("main", self.w.state().team_colours)

    def test_the_edit_shows_on_the_next_poll_not_with_the_transcript(self):
        self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._write(self.main, "hub/b.py", 0)
        self.clock.advance(watch.SHOWN_POLL)
        self.assertEqual(["hub/b.py"], [e.path for e in self.w.poll() if e.kind == "edit"])

    def test_a_file_an_error_names_burns_until_it_is_edited(self):
        path = self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        error = {"type": "user", "message": {"content": [{
            "type": "tool_result", "is_error": True,
            "content": "Exit code 1\nTraceback:\n  File \"" + os.path.join(self.main, "hub/b.py")
                       + "\", line 1\nValueError: bad\nhub/a.py:3: error: no.txt"}]}}
        fine = {"type": "user", "message": {"content": [{
            "type": "tool_result", "content": "hub/a.py all good"}]}}
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(fine) + "\n" + json.dumps(error) + "\n")
        self.clock.advance(1)
        self.w.poll()
        self.assertEqual({"hub/a.py": "hub/a.py:3: error: no.txt",
                          "hub/b.py": "ValueError: bad"}, self.w.state().broken)
        self._write(self.main, "hub/b.py", 1)
        self._changes()
        self.assertEqual(["hub/a.py"], list(self.w.state().broken), "the edit puts b out")
        self.clock.advance(watch.BROKEN_FOR)
        self.w.poll()
        self.assertEqual({}, self.w.state().broken, "and nothing burns forever")

    def test_an_editor_with_no_session_is_not_drawn(self):
        self._write(self.main, "hub/b.py", 0)
        self.assertEqual([], self._changes())

    def _say(self, path, *entries):
        with open(path, "a", encoding="utf-8") as f:
            f.writelines(json.dumps(e) + "\n" for e in entries)

    def test_between_turns_a_change_is_not_the_sessions(self):
        path = self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._say(path, {"type": "assistant", "message": {
            "stop_reason": "end_turn", "content": [{"type": "text", "text": "Done."}]}})
        self.clock.advance(1)
        self.w.poll()
        self._write(self.main, "hub/b.py", 0)
        self.assertEqual([], self._changes(), "the user saved it, not the waiting session")
        self._say(path, {"type": "user", "message": {"content": "carry on"}})
        self.clock.advance(1)
        self.w.poll()
        self._write(self.main, "hub/a.py", 1)
        self.assertEqual(["hub/a.py"], [e.path for e in self._changes()], "at work again")

    def test_the_last_edit_of_a_turn_is_still_the_sessions(self):
        path = self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._write(self.main, "hub/b.py", 0)
        self._say(path, {"type": "assistant", "message": {"content": [
                      use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}},
                  {"type": "assistant", "message": {
                      "stop_reason": "end_turn", "content": [{"type": "text", "text": "Done."}]}})
        self.assertEqual(["hub/b.py"], [e.path for e in self._changes()])

    def test_of_two_sessions_the_one_that_names_the_file_has_it(self):
        a = self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._session("s2", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        os.utime(a, (time.time() - 60, time.time() - 60))
        self._say(a, {"type": "assistant", "message": {"content": [
            use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}})
        os.utime(a, (time.time() - 60, time.time() - 60))
        self._write(self.main, "hub/b.py", 0)
        self.assertEqual(["agent:s1"], [e.agent.id for e in self._changes()])

    def test_a_tab_that_moved_on_does_not_claim_by_guess(self):
        self._tab("tab4", use("Edit", file_path=os.path.join(self.main, "hub/b.py")))
        self.clock.advance(watch.CLAIM_KEEP + 1)
        self.w.poll()
        self._write(self.main, "hub/a.py", 0)
        self.assertEqual([], self._changes())

    def test_a_background_subagents_edit_is_its_sessions(self):
        path = self._session("s1", use("Agent", prompt="fix b"))
        self._say(path, {"type": "assistant", "message": {
            "stop_reason": "end_turn", "content": [{"type": "text", "text": "Started."}]}})
        self.clock.advance(1)
        self.w.poll()
        write_lines(os.path.join(os.path.splitext(path)[0], "subagents", "agent-x.jsonl"),
                    [{"type": "assistant", "message": {"content": [
                        use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}}])
        self._write(self.main, "hub/b.py", 0)
        self.assertEqual([("hub/b.py", "agent:s1")],
                         [(e.path, e.agent.id) for e in self._changes()])

    def test_a_save_by_hand_then_the_sessions_edit_is_one_edit(self):
        path = self._session("s1", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._say(path, {"type": "system", "subtype": "turn_duration"})
        self.clock.advance(1)
        self.w.poll()
        self._write(self.main, "hub/b.py", 0)
        self.assertEqual([], self._changes())
        self._say(path, {"type": "assistant", "message": {"content": [
            use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}})
        self._write(self.main, "hub/b.py", 1)
        self.assertEqual(["hub/b.py"], [e.path for e in self._changes()])

    def test_a_new_tabs_subagent_that_already_edited_is_seen(self):
        self._write(self.main, "hub/b.py", 0)
        self.clock.advance(watch.HIDDEN_POLL)
        self.w.poll()
        write_lines(os.path.join(self.home, ".claude", "projects", "-elsewhere", "tab5",
                                 "subagents", "agent-x.jsonl"),
                    [{"type": "assistant", "message": {"content": [
                        use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}}])
        self.assertEqual([("hub/b.py", "agent:tab5")], [(e.path, e.agent.id) for e in
                         self._tab("tab5", use("Agent", prompt="fix b"))])

    def test_a_resumed_subagent_does_not_replay_its_past(self):
        path = self._session("s1", use("Agent", prompt="fix b"))
        sub = os.path.join(os.path.splitext(path)[0], "subagents", "agent-x.jsonl")
        edit = {"type": "assistant", "message": {"content": [
            use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}}
        write_lines(sub, [edit])
        old = time.time() - transcripts.SUBAGENT_AGE - 60
        os.utime(sub, (old, old))
        tail = self.w._transcripts[path]
        self.assertEqual([], tail.poll())
        self._say(sub, edit)
        self.assertEqual(1, len(tail.poll()), "only what it did since")

    def test_a_tab_started_in_another_folder_is_drawn(self):
        # A Maestro tab: launched in another project, so Claude logs it under that folder's
        # slug, and it edits this repo. The file changes first; the transcript names it later.
        self._write(self.main, "hub/b.py", 0)
        self.clock.advance(watch.HIDDEN_POLL)
        self.assertEqual([], [e for e in self.w.poll() if e.kind == "edit"])
        tab = os.path.join(self.home, ".claude", "projects", "-elsewhere", "tab1.jsonl")
        write_lines(tab, [{"type": "assistant", "cwd": "/elsewhere", "message": {"content": [
            use("Edit", file_path=os.path.join(self.main, "hub/b.py"))]}}])
        self.clock.advance(watch.TRANSCRIPT_RESCAN)
        first = [e for e in self.w.poll() if e.kind == "edit"]
        self.assertEqual([("hub/b.py", "agent:tab1", "implementer", "main")],
                         [(e.path, e.agent.id, e.agent.role, e.agent.team) for e in first])
        # Known now: its next edit shows on the next poll, before its transcript says so.
        self._write(self.main, "hub/a.py", 0)
        self.clock.advance(watch.SHOWN_POLL)
        self.assertEqual([("hub/a.py", "agent:tab1")],
                         [(e.path, e.agent.id) for e in self.w.poll() if e.kind == "edit"])

    def _tab(self, name, *uses):
        tab = os.path.join(self.home, ".claude", "projects", "-elsewhere", f"{name}.jsonl")
        write_lines(tab, [{"type": "assistant", "message": {"content": [u]}} for u in uses])
        self.clock.advance(watch.TRANSCRIPT_RESCAN)
        return [e for e in self.w.poll() if e.kind == "edit"]

    def test_a_tab_that_also_read_a_worktree_still_claims_main_edits(self):
        self._write(self.main, "hub/b.py", 0)
        self.clock.advance(watch.HIDDEN_POLL)
        self.w.poll()
        got = self._tab("tab2", use("Read", file_path=os.path.join(self.wt, "hub/a.py")),
                        use("Read", file_path=os.path.join(self.wt, "hub/b.py")),
                        use("Edit", file_path=os.path.join(self.main, "hub/b.py")))
        self.assertEqual([("hub/b.py", "agent:tab2")], [(e.path, e.agent.id) for e in got])

    def test_a_held_change_expires(self):
        self._write(self.main, "hub/b.py", 0)
        self.clock.advance(watch.HIDDEN_POLL)
        self.w.poll()
        self.clock.advance(watch.UNCLAIMED_KEEP)
        self.assertEqual([], self._tab("tab3", use(
            "Edit", file_path=os.path.join(self.main, "hub/b.py"))))

    def test_worktree_only(self):
        self._write(self.wt, "hub/a.py", 0)
        changes = self._changes()
        self.assertEqual([("edit", "hub/a.py", "w1")],
                         [(e.kind, e.path, e.agent.worktree) for e in changes])
        self.assertFalse(any(a.agent.team == "main" for a in self.w.state().agents))

    def test_work_left_in_a_worktree_is_not_going_on(self):
        self._write(self.wt, "hub/a.py", -watch.QUIET_AFTER - 60)
        w = watch.Watch(self.main, home=self.home, clock=self.clock, survey_dir=self.survey)
        self.addCleanup(w.close)
        self.assertEqual([("w1", "quiet")],
                         [(a.agent.worktree, a.status) for a in w.state().agents])
        w.poll()
        self._write(self.wt, "hub/a.py", 0)
        self.clock.advance(watch.HIDDEN_POLL)
        w.poll()
        self.assertEqual(["working"], [a.status for a in w.state().agents])
        self._write(self.wt, "hub/a.py", -watch.ACTIVE_SECONDS - 60)
        w = watch.Watch(self.main, home=self.home, clock=self.clock, survey_dir=self.survey)
        self.addCleanup(w.close)
        self.assertEqual([], w.state().agents, "and after two hours nobody stands there")

    def test_both(self):
        self._session("s3", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._write(self.wt, "hub/a.py", 0)
        self._write(self.main, "hub/b.py", 0)
        changes = self._changes()
        by_place = {e.agent.worktree or e.agent.team: (e.agent.role, e.path) for e in changes}
        self.assertEqual({"w1": ("implementer", "hub/a.py"), "main": ("implementer", "hub/b.py")},
                         by_place)

    def test_a_session_that_read_a_worktree_still_counts_a_main_edit_once(self):
        self._session("s5", use("Read", file_path=os.path.join(self.wt, "hub/a.py")),
                      use("Edit", file_path=os.path.join(self.main, "hub/b.py")))
        self._write(self.main, "hub/b.py", 0)
        self.assertEqual(["hub/b.py"], [e.path for e in self._changes()])

    def test_a_finished_session_leaves(self):
        path = self._session("s6", use("Read", file_path=os.path.join(self.main, "hub/a.py")))
        self._write(self.main, "hub/b.py", 0)
        agent = self._changes()[0].agent
        old = time.time() - watch.MAIN_LIVE - 1
        os.utime(path, (old, old))
        self.clock.advance(watch.MAIN_LIVE)
        leaves = [e for e in self.w.poll() if e.kind == "leave"]
        self.assertEqual([agent.id], [e.agent.id for e in leaves])
        self.assertFalse(any(a.agent.id == agent.id for a in self.w.state().agents))

    def test_request_log_lines_do_not_repeat_calls(self):
        read = use("Read", file_path=os.path.join(self.main, "hub/a.py"))
        path = os.path.join(self.w._own_project_dir, "s4.jsonl")
        write_lines(path, [{"type": "assistant", "message": {"content": [read]}},
                           {"type": "api-request-blob", "message": {"content": [read]}}])
        self.clock.advance(1)
        self.assertEqual(["hub/a.py"], [e.path for e in self.w.poll() if e.kind == "read"])

    def test_old_transcript_is_not_replayed(self):
        path = self._session("old", use("Read", file_path=os.path.join(self.main, "hub/b.py")))
        w = watch.Watch(self.main, home=self.home, clock=self.clock, survey_dir=self.survey)
        self.addCleanup(w.close)
        w.poll()
        self.clock.advance(watch.HIDDEN_POLL)
        self.assertEqual([], [e for e in w.poll() if e.kind == "read"])


class TurnStateTest(unittest.TestCase):
    def test_who_is_waiting_for_whom(self):
        def said(stop):
            return {"type": "assistant", "message": {"stop_reason": stop, "content": []}}
        for want, entry in (
                (True, said("tool_use")), (False, said("end_turn")),
                (True, {"type": "user", "message": {"content": "fix it"}}),
                (True, {"type": "user", "message": {"content": [{"type": "tool_result"}]}}),
                (False, {"type": "user", "message": {"content": [
                    {"type": "text", "text": "[Request interrupted by user]"}]}}),
                (None, {"type": "user", "message": {"content": "<command-name>/model"}}),
                (False, {"type": "system", "subtype": "turn_duration"}),
                (False, {"type": "system", "subtype": "compact_boundary",
                         "compactMetadata": {"trigger": "manual"}}),
                (None, {"type": "system", "subtype": "compact_boundary",
                        "compactMetadata": {"trigger": "auto"}}),
                (None, {"type": "user", "isCompactSummary": True, "message": {"content": "So"}}),
                (None, {"type": "cost-state"}), (None, {"message": "text"})):
            self.assertIs(want, transcripts.turn_state(entry), entry)


class FailurePathsTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="failures-")
        self.addCleanup(shutil.rmtree, self.root)
        os.makedirs(os.path.join(self.root, "hub"))
        for name in ("hub/a.py", "hub/b.ts", ".hidden.py"):
            open(os.path.join(self.root, name), "w").close()

    def _named(self, text, cwd=None):
        got = transcripts.failure_paths(text, cwd or self.root,
                                        lambda p: p.startswith(self.root + os.sep))
        return [os.path.relpath(p, self.root) for p in got]

    def test_code_that_failed(self):
        for text, want in (
                (f'  File "{self.root}/hub/a.py", line 3, in f', "hub/a.py"),
                ('  File "./.hidden.py", line 3', ".hidden.py"),
                ("hub/b.ts(3,5): error TS2322: no", "hub/b.ts"),
                ("hub/b.ts:3:5 - error TS2322: no", "hub/b.ts"),
                ("hub/a.py:3: error: Incompatible types", "hub/a.py"),
                ("hub/a.py:3: AssertionError", "hub/a.py"),
                (f"    at run (file://{self.root}/hub/b.ts:3:5)", "hub/b.ts"),
                (f"    at {self.root}/hub/b.ts:3:5", "hub/b.ts"),
                (f"{self.root}/hub/b.ts:3\nlet = ;", "hub/b.ts"),
                ("FAILED hub/a.py::test_x - boom", "hub/a.py"),
                ("FAIL hub/b.ts", "hub/b.ts"),
                ("error[E0308]: mismatched\n --> hub/b.ts:3:5", "hub/b.ts"),
                ("hub/b.ts\n  1:1  warning  x\n  3:5  error  y", "hub/b.ts")):
            self.assertEqual([want], self._named(text), text)

    def test_why_is_the_error_not_the_place(self):
        at = f"    at run ({self.root}/hub/b.ts:3:5)"
        for text, why in (
                ('  File "hub/a.py", line 3\n    f()\nValueError: hot', "ValueError: hot"),
                (f"Error: old\n\nTypeError: x is not a function\n{at}\nRangeError: later",
                 "TypeError: x is not a function"),
                (at, at.strip()),
                ("hub/b.ts\n  1:1  warning  x\n  3:5  error  y is unused", "3:5  error  y is unused"),
                ("error[E0308]: mismatched\n --> hub/b.ts:3:5", "--> hub/b.ts:3:5"),
                ("hub/a.py:3: error: no", "hub/a.py:3: error: no")):
            got = transcripts.failure_paths(text, self.root, lambda p: p.startswith(self.root))
            self.assertEqual([why], list(got.values()), text)

    def test_files_only_mentioned(self):
        for text in ("hub/a.py\nhub/b.ts", " M hub/a.py", "hub/a.py:3:    error = 1",
                     "hub/a.py:3: raise error", "ls: hub/a.py: No such file or directory",
                     "warning: unused\n --> hub/b.ts:3:5", "12 hub/a.py"):
            self.assertEqual([], self._named(text), text)

    def test_a_page_of_blank_lines_is_quick(self):
        began = time.time()
        self._named("Exit code 1" + " \n" * 20000 + "\n" * 20000 + 'File "a\0.py", line 1')
        self.assertLess(time.time() - began, 2)

    def test_relative_to_where_the_command_ran(self):
        self.assertEqual([], self._named("hub/a.py:3: error: x", cwd="/elsewhere"))
        self.assertEqual(["hub/a.py"], self._named("a.py:3: error: x",
                                                   cwd=os.path.join(self.root, "hub")))

    def test_only_a_command_that_ran_and_failed(self):
        def result(text, **more):
            return {"type": "user", "message": {"content": [
                {"type": "tool_result", "content": text, **more}]}}
        frame = '  File "hub/a.py", line 3'
        ran = transcripts._failure_texts(result("Exit code 1\n\x1b[31m" + frame, is_error=True))
        self.assertEqual(["Exit code 1\n" + frame], ran)
        for entry in (result("Permission to use Bash with command " + frame, is_error=True),
                      result("<tool_use_error>String to replace not found\n" + frame,
                             is_error=True),
                      result("Exit code 1\n" + frame)):
            self.assertEqual([], transcripts._failure_texts(entry))


if __name__ == "__main__":
    unittest.main()
