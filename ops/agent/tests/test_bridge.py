"""Tests for bridge/talk-bridge: one Slack message per problem, repeats in its thread, the backlog as one digest.

Slack is a stand-in that records calls; the clock is moved by hand. Run: python3 -m unittest ops/agent/tests/test_bridge.py
"""
import importlib.machinery
import importlib.util
import json
import os
import shutil
import tempfile
import time
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
AGENT = os.path.dirname(HERE)


def load_bridge(tmp):
    os.environ.update(TALK_AGENT_OUTBOX=os.path.join(tmp, "outbox"), TALK_AGENT_INBOX=os.path.join(tmp, "inbox"),
                      TALK_BRIDGE_STATE=os.path.join(tmp, "state"),
                      TALK_AGENT_MESSAGES=os.path.join(AGENT, "messages.json"))
    loader = importlib.machinery.SourceFileLoader("talk_bridge", os.path.join(AGENT, "bridge", "talk-bridge"))
    spec = importlib.util.spec_from_loader("talk_bridge", loader)
    module = importlib.util.module_from_spec(spec)
    loader.exec_module(module)
    return module


class Bridge(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        for d in ("outbox", "inbox", "state/rejected", "state/requests", "state/asks", "state/approvals"):
            os.makedirs(os.path.join(self.tmp, d))
        self.b = load_bridge(self.tmp)
        self.clock = 1_765_000_000.0                       # a fixed moment; tests move it forward
        self.calls = []
        self.n = 0
        real_time = time.time
        self.patches = [mock.patch.object(self.b.time, "time", lambda: self.clock),
                        mock.patch.object(self.b, "slack", self.fake_slack),
                        mock.patch.object(self.b, "channel_id", lambda name: "C-" + name.lstrip("#")),
                        mock.patch.object(self.b, "quiet_now", lambda now=None: False)]
        for p in self.patches:
            p.start()
        self.real_time = real_time
        self.b.BOT = "xoxb-test"

    def tearDown(self):
        for p in self.patches:
            p.stop()
        shutil.rmtree(self.tmp)

    def fake_slack(self, method, token=None, **params):
        self.n += 1
        self.calls.append((method, params))
        return {"ok": True, "ts": "ts%d" % self.n}

    def say(self, kind, text, issue="", resolved=False, age=0):
        self.n += 1
        msg = {"kind": kind, "text": text, "thread": "", "issue": issue, "resolved": resolved, "id": "msg_%06d" % self.n,
               "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(self.clock - age))}
        with open(os.path.join(self.tmp, "outbox", msg["id"] + ".json"), "w") as f:
            json.dump(msg, f)

    def run_bridge(self, minutes=0):
        self.clock += minutes * 60
        return self.b.outbox_once()

    def top_level(self):
        return [p for m, p in self.calls if m == "chat.postMessage" and "thread_ts" not in p]

    def replies(self):
        return [p for m, p in self.calls if m == "chat.postMessage" and "thread_ts" in p]

    def updates(self):
        return [p for m, p in self.calls if m == "chat.update"]

    def outbox(self):
        return [n for n in os.listdir(os.path.join(self.tmp, "outbox")) if n.endswith(".json")]

    def issues(self):
        with open(os.path.join(self.tmp, "state", "issues.json")) as f:
            return json.load(f)

    # ----------------------------------------------------------------------------------------------------------

    def test_one_problem_is_one_message_and_repeats_update_it(self):
        self.say("needs-you", "The agent could not run the summary job (exit 1).")
        self.run_bridge()
        self.assertEqual(len(self.top_level()), 1)
        self.assertIn("Needs you", self.top_level()[0]["text"])
        for minute in range(1, 51):
            self.say("needs-you", "The agent could not run the summary job (exit %d)." % (minute % 3 + 1))
            self.run_bridge(minutes=1)
        self.assertEqual(len(self.top_level()), 1, "repeats never make a new top-level message")
        self.assertTrue(self.updates(), "the first message is updated")
        self.assertIn("Seen 51 times", self.updates()[-1]["text"])
        self.assertEqual(self.replies(), [], "no reply for plain repeats within the first hour")
        self.run_bridge(minutes=15)
        still = [r for r in self.replies() if r["text"].startswith("Still happening")]
        self.assertEqual(len(still), 1)
        self.assertIn("50 more", still[0]["text"])
        self.assertEqual(still[0]["thread_ts"], "ts2", "in the thread of the first message")

    def test_still_happening_replies_back_off(self):
        self.say("outage", "Talk is not healthy: disk 97% full.", issue="health-x")
        self.run_bridge()
        for _ in range(60 * 8):                          # one repeat a minute for 8 hours
            self.say("outage", "Talk is not healthy: disk 97% full.", issue="health-x")
            self.run_bridge(minutes=1)
        still = [r for r in self.replies() if r["text"].startswith("Still happening")]
        self.assertEqual(len(still), 3, "after 1 h, then 2 h more, then 4 h more")
        self.assertEqual(len(self.top_level()), 1)

    def test_a_changed_text_goes_in_the_thread(self):
        self.say("data-at-risk", "The nightly backup failed twice.", issue="backup")
        self.run_bridge()
        self.say("data-at-risk", "The nightly backup failed three times; the disk is full.", issue="backup")
        self.run_bridge(minutes=11)
        self.assertEqual(len(self.top_level()), 1)
        self.assertEqual([r["text"] for r in self.replies()], ["The nightly backup failed three times; the disk is full."])

    def test_recovered_closes_the_issue_in_its_thread(self):
        self.say("outage", "Talk is not healthy: container web is not running.", issue="health-web")
        self.run_bridge()
        parent_ts = "ts2"
        self.say("recovered", "Talk is healthy again after 4 min.", issue="health-web")
        self.run_bridge(minutes=4)
        self.assertEqual(len(self.top_level()), 1)
        self.assertEqual(self.replies()[-1]["thread_ts"], parent_ts)
        self.assertIn("Recovered", self.replies()[-1]["text"])
        self.assertTrue(self.updates()[-1]["text"].startswith("*Resolved.*"))
        self.assertFalse(self.b.outage_open())

    def test_a_problem_that_comes_back_reopens_its_thread(self):
        self.say("gave-up", "I tried three times and could not fix it.", issue="agent-gave-up")
        self.run_bridge()
        self.say("gave-up", "done", issue="agent-gave-up", resolved=True)
        self.run_bridge(minutes=30)
        self.clock += 24 * 3600
        self.say("gave-up", "I tried three times and could not fix it.", issue="agent-gave-up")
        self.run_bridge()
        self.assertEqual(len(self.top_level()), 1)
        back = self.replies()[-1]
        self.assertTrue(back["text"].startswith("*Back again.*"))
        self.assertTrue(back.get("reply_broadcast"), "a reopened problem shows in the channel too")

    def test_quiet_problems_resolve_themselves(self):
        self.say("needs-you", "The nightly check failed on sha-abc1234.")
        self.run_bridge()
        self.run_bridge(minutes=6 * 60 + 1)
        self.assertIn("marked it resolved", self.replies()[-1]["text"])
        self.assertTrue(self.updates()[-1]["text"].startswith("*Resolved.*"))

    def test_without_a_token_nothing_piles_up_and_the_backlog_becomes_one_digest(self):
        self.b.BOT = ""
        for i in range(2688):
            self.say("gave-up", "I tried three times and could not fix it. See talk-ops status.", age=3 * 86400 - i * 60)
        self.say("needs-you", "The agent could not run the summary job (exit 1).", age=86400)
        self.say("outage", "Talk is not healthy: disk 97% full.", age=4 * 86400)
        self.say("recovered", "Talk is healthy again after 2 min. Was: disk 97% full.", age=2 * 86400)
        self.run_bridge()
        self.assertEqual(self.outbox(), [], "counted and archived, not left in the outbox")
        self.assertEqual(self.calls, [], "nothing is posted without a token")
        archive_dir = os.path.join(self.tmp, "state", "archive")
        with open(os.path.join(archive_dir, os.listdir(archive_dir)[0])) as f:
            archived = sum(1 for _ in f)
        self.assertEqual(archived, 2691, "every message is kept in the archive")
        self.assertEqual(sum(i["count"] for i in self.issues().values()), 2690)

        self.b.BOT = "xoxb-now"                          # the owner adds the token
        self.run_bridge(minutes=1)
        self.assertEqual(len(self.top_level()), 1, "one digest, never one post per old alert")
        self.assertIn("2,690 alerts came in about 3 problems", self.top_level()[0]["text"])
        self.assertEqual(self.top_level()[0]["channel"], "C-talk-ops")
        listing = "\n".join(r["text"] for r in self.replies())
        self.assertIn("2,688 times", listing)
        self.assertIn("resolved", listing)
        self.assertEqual(self.issues(), {})

        self.say("needs-you", "The agent could not run the summary job (exit 1).")
        self.run_bridge(minutes=1)
        self.assertEqual(len(self.top_level()), 2, "a problem from the digest that happens again gets its own message")

    def test_a_backlog_problem_still_happening_gets_its_own_message(self):
        self.b.BOT = ""
        for i in range(30):
            self.say("needs-you", "The AI agent is off.", issue="agent-off", age=(30 - i) * 60)
        self.run_bridge()
        self.b.BOT = "xoxb-now"
        self.run_bridge()
        self.assertEqual(len(self.top_level()), 1)
        self.assertIn("Seen 30 times", self.top_level()[0]["text"])
        self.assertEqual(self.top_level()[0]["channel"], "C-talk-alerts")

    def test_old_messages_already_in_the_outbox_go_to_the_digest_when_the_token_is_there(self):
        for i in range(100):
            self.say("gave-up", "I tried three times and could not fix it.", age=2 * 86400 + i)
        self.run_bridge()
        self.assertEqual(len(self.top_level()), 1)
        self.assertIn("100 alerts came in about 1 problem", self.top_level()[0]["text"])

    def test_approvals_are_never_folded(self):
        for _ in range(2):
            self.n += 1
            msg = {"kind": "approval", "run": "reboot", "why": "kernel", "risk": "a minute down", "id": "apr_%08d" % self.n,
                   "text": "", "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(self.clock))}
            with open(os.path.join(self.tmp, "outbox", msg["id"] + ".json"), "w") as f:
                json.dump(msg, f)
        self.run_bridge()
        self.assertEqual(len(self.top_level()), 2)

    def test_quiet_hours_hold_new_problems_but_count_known_ones(self):
        self.say("needs-you", "A key expires in 5 days.", issue="key-expiry")
        self.run_bridge()
        with mock.patch.object(self.b, "quiet_now", lambda now=None: True):
            self.say("needs-you", "A key expires in 4 days.", issue="key-expiry")
            self.say("needs-you", "Spending cap reached.", issue="cap")
            waiting = self.run_bridge(minutes=120)
        self.assertEqual(waiting, 1, "the new problem waits for 09:00")
        self.assertEqual(len(self.top_level()), 1)
        self.assertEqual(self.replies(), [], "no thread replies for held kinds at night")
        self.assertIn("Seen 2 times", self.updates()[-1]["text"])

    def test_key_from_text_ignores_numbers(self):
        a = self.b.issue_key({"kind": "outage", "text": "Talk is not healthy: disk 97% full."})
        b = self.b.issue_key({"kind": "outage", "text": "talk is not healthy:  disk 98% full"})
        c = self.b.issue_key({"kind": "outage", "text": "Talk is not healthy: container web is not running."})
        self.assertEqual(a, b)
        self.assertNotEqual(a, c)


if __name__ == "__main__":
    unittest.main()
