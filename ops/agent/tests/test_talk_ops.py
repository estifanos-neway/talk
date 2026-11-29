"""talk-ops refuses what it must, before touching anything. Runs without root (TALK_OPS_TEST=1)."""
import importlib.machinery
import importlib.util
import json
import os
import pathlib
import tempfile
import time
import unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
os.environ["TALK_OPS_TEST"] = "1"


def load(name, path):
    loader = importlib.machinery.SourceFileLoader(name, str(path))
    spec = importlib.util.spec_from_loader(name, loader)
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    return mod


ops = load("talk_ops", HERE / "bin" / "talk-ops")
ops.journal = lambda *a: None


class Refusals(unittest.TestCase):
    def code(self, *argv):
        return ops.main(list(argv))

    def test_unknown_words_and_options(self):
        self.assertEqual(self.code("bash"), 2)
        self.assertEqual(self.code(""), 2)
        self.assertEqual(self.code("logs", "web", "--follow"), 2)
        self.assertEqual(self.code("logs", "luxodd"), 2)
        self.assertEqual(self.code("logs", "web", "--grep", "a;rm -rf /"), 2)
        self.assertEqual(self.code("report", "everything"), 2)

    def test_bad_arguments(self):
        self.assertEqual(self.code("deploy", "main; reboot"), 2)
        self.assertEqual(self.code("deploy", "HEAD"), 2)
        self.assertEqual(self.code("restart", "postgres"), 2)
        self.assertEqual(self.code("restart", "db"), 2)          # only with --stuck
        self.assertEqual(self.code("staging", "delete"), 2)
        self.assertEqual(self.code("audit-tail", "x"), 2)
        self.assertEqual(self.code("recording", "1' or '1'='1"), 2)

    def test_ask_first_words_need_a_yes(self):
        for word in ops.APPROVAL_WORDS:
            self.assertEqual(self.code(word, "x"), 3, word)

    def test_approvals(self):
        with tempfile.TemporaryDirectory() as d:
            ops.APPROVALS, ops.OPS_STATE = d + "/approvals", d + "/ops"
            os.makedirs(ops.APPROVALS)
            self.assertEqual(self.code("approved", "apr_madeUp123"), 4)
            self.assertEqual(self.code("approved", "../../etc/x"), 4)
            rec = {"id": "apr_abcdef12", "run": "reboot", "decision": "approve", "approved_by": "U1",
                   "approved_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - 3700))}
            with open(ops.APPROVALS + "/apr_abcdef12.json", "w") as f:
                json.dump(rec, f)
            ops.pwd_name = lambda uid: "talk-bridge"
            self.assertEqual(self.code("approved", "apr_abcdef12"), 4)   # expired
            rec.update(approved_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), run="delete-data talk_pgdata",
                       decision="decline")
            with open(ops.APPROVALS + "/apr_abcdef12.json", "w") as f:
                json.dump(rec, f)
            self.assertEqual(self.code("approved", "apr_abcdef12"), 4)   # declined
            rec.update(decision="approve")
            with open(ops.APPROVALS + "/apr_abcdef12.json", "w") as f:
                json.dump(rec, f)
            self.assertEqual(self.code("approved", "apr_abcdef12"), 1)   # runs (delete-data is not built: fails)
            self.assertEqual(self.code("approved", "apr_abcdef12"), 4)   # used once only

    def test_keys_are_masked(self):
        self.assertNotIn("sk-ant-api03", ops.mask("key sk-ant-api03-abcdef and xoxb-1-2-3"))
        self.assertNotIn("xoxb-1", ops.mask("xoxb-1-2-3"))
        self.assertIn("[hidden]", ops.mask("PASSWORD=hunter2"))

    def test_words_match_the_contract(self):
        contract = (HERE / "commands.md").read_text()
        for word in ops.WORDS:
            self.assertIn("`%s" % word, contract, word)


if __name__ == "__main__":
    unittest.main()
