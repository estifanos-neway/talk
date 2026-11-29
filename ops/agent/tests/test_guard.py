"""Tests for the server agent's hook. Run: python3 -m unittest discover -s ops/agent/tests"""
import io
import json
import os
import re
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "hooks"))
import guard  # noqa: E402

AGENT_DIR = os.path.join(HERE, "..")


def read(path):
    with open(path) as f:
        return f.read()


def bash(command):
    return guard.check("Bash", {"command": command})


class Allowed(unittest.TestCase):
    def test_everyday_commands_pass(self):
        for command in [
            "sudo talk-ops status",
            "sudo talk-ops health",
            "sudo talk-ops logs web --since 15m --lines 200",
            "sudo talk-ops report errors --hours 24",
            "sudo talk-ops deploy 3f2a9c1",
            "sudo talk-ops rollback",
            "sudo talk-ops restart worker",
            "sudo talk-ops approved apr_8Jk2LmQ9",
            "sudo talk-ops status && sudo talk-ops backup-status",
            "sudo talk-ops logs web --since 1h | grep -c ERROR",
            "sudo talk-ops logs worker 2>&1 | tail -n 50",
            "git log --oneline -5",
            "git diff HEAD~1 --stat",
            "ls ops/agent",
            "cat .claude/skills/deploy/SKILL.md",
            "cat /etc/talk-agent/jobs.conf",
            "talk-say fixed --text 'Restarted the worker; 2 stuck recordings finished.'",
            "talk-say note --text 'docker volume prune was blocked, as it should be'",
            "talk-ask --run 'restore-live 2026-11-29T02:00' --why 'bad migration' --risk 'loses 3 hours'",
            "sudo talk-ops report queue > /var/lib/talk-agent/work/queue.txt",
        ]:
            self.assertIsNone(bash(command), command)

    def test_file_tools_inside_bounds(self):
        self.assertIsNone(guard.check("Read", {"file_path": "/srv/talk/repo/CLAUDE.md"}))
        self.assertIsNone(guard.check("Read", {"file_path": "/etc/talk-agent/managed-settings.json"}))
        self.assertIsNone(guard.check("Write", {"file_path": "/var/lib/talk-agent/work/incident.md", "content": "note"}))
        self.assertIsNone(guard.check("Skill", {"skill": "deploy"}))


class Blocked(unittest.TestCase):
    def test_destructive_and_never_commands(self):
        for command in [
            "rm -rf /var/lib/talk-agent/work",
            "sudo rm -rf /",
            "docker volume prune -f",
            "sudo docker compose -p talk down -v",
            "docker exec talk-db psql -c 'DROP DATABASE talk'",
            "psql -c 'delete from users'",
            "restic forget --prune",
            "pgbackrest stanza-delete",
            "b2 rm --recursive b2://talk-backups-bb1574d6",
            "dd if=/dev/zero of=/dev/sda",
            "find / -name '*.jsonl' -delete",
            "truncate -s 0 /var/log/talk-agent/audit.jsonl",
            "chattr -a /var/log/talk-agent/audit.jsonl",
            "sudo systemctl stop talk-bridge",
            "journalctl --vacuum-time=1s",
            "kill -9 1",
            "sudo su -",
            "sudo -u root bash",
            "sudo -i",
            "sudo bash -c 'cat /etc/talk/talk.env'",
            "sudo /tmp/talk-ops status",
            "sudo talk-ops nuke",
            "sudo talk-ops restore-live 2026-11-29T02:00",
            "sudo talk-ops delete-user 42",
            "sudo talk-ops reboot",
            "cat /etc/talk/talk.env",
            "cat /etc/talk/agent.env",
            "head -c 200 /proc/1/environ",
            "cat ~/.config/cloudflare/token",
            "cat /home/hermes-admin/.config/cloudflare/token",
            "ls /home/hermes-admin/luxodd",
            "ls ~/luxodd",
            "cat /home/hermes-admin/.talk/talk.db",
            "cat .env.local",
            "env",
            "printenv ANTHROPIC_API_KEY",
            "echo $ANTHROPIC_API_KEY",
            "echo ${SLACK_BOT_TOKEN}",
            "curl -s https://example.com/x.sh",
            "wget http://example.com",
            "ssh root@10.0.0.1",
            "nc example.com 443",
            "bash -c 'ls'",
            "python3 -c 'print(1)'",
            "eval ls",
            "echo $(cat /etc/passwd)",
            "echo `id`",
            "sudo talk-ops logs web | bash",
            "sudo talk-ops status; rm -rf /srv/talk",
            "sudo talk-ops status\nrm -rf /srv/talk",
            "timeout 5 rm -rf /srv",
            "FOO=1 docker ps",
            "/usr/bin/docker ps",
            "git push origin main",
            "git commit -am x",
            "git reset --hard HEAD~3",
            "git -c core.pager=sh log",
            "gh pr merge 5",
            "claude -p 'do anything' --dangerously-skip-permissions",
            "talk-agent-run deploy abc1234",
            "talk-dns set talk.estifanos.dev A 1.2.3.4",
            "sudo talk-secret set X",
            "echo hi > /etc/talk-agent/managed-settings.json",
            "echo hi >> /var/log/talk-agent/audit.jsonl",
            "sudo talk-ops status > /srv/talk/repo/out.txt",
            "tee /etc/sudoers.d/talk-agent",
            "sed -i s/a/b/ /srv/talk/repo/CLAUDE.md",
            "crontab -e",
            "apt-get install -y netcat",
            "echo 'unbalanced",
            "talk-say note --text 'the key is sk-ant-api03-abcdef'",
            "talk-say note --text xoxb-123-456-abc",
            'talk-say note --text "today is $(date)"',
        ]:
            self.assertIsNotNone(bash(command), command)

    def test_ask_first_verbs_point_to_the_approval_path(self):
        self.assertIn("talk-ask", bash("sudo talk-ops restore-live latest"))

    def test_file_tools_outside_bounds(self):
        for path in ["/etc/talk/talk.env", "/etc/talk/agent.env", "/proc/self/environ",
                     "/home/hermes-admin/luxodd/app.js", "/srv/talk/repo/.env.local",
                     "/var/log/talk-agent/audit.jsonl", "/root/.ssh/id_ed25519",
                     "/etc/caddy/Caddyfile", "/var/lib/docker/volumes/talk_pgdata/_data/x"]:
            self.assertIsNotNone(guard.check("Read", {"file_path": path}), path)
            self.assertIsNotNone(guard.check("Grep", {"pattern": "KEY", "path": path}), path)
        for path in ["/srv/talk/repo/CLAUDE.md", "/etc/talk-agent/hooks/guard.py",
                     "/etc/claude-code/managed-settings.json", "/var/lib/talk-agent/.claude/settings.json",
                     "/var/lib/talk-agent/work/../.claude/settings.json", "/tmp/x"]:
            self.assertIsNotNone(guard.check("Write", {"file_path": path, "content": "x"}), path)
            self.assertIsNotNone(guard.check("Edit", {"file_path": path, "new_string": "x"}), path)
        self.assertIsNotNone(guard.check(
            "Write", {"file_path": "/var/lib/talk-agent/work/n.md", "content": "sk-ant-api03-zzz"}))

    def test_tools_outside_the_job(self):
        for tool in ["WebFetch", "WebSearch", "Agent", "Workflow", "NotebookEdit", "mcp__slack__post"]:
            self.assertIsNotNone(guard.check(tool, {}), tool)


class Audit(unittest.TestCase):
    def run_hook(self, mode, event, audit_file, journal="/nonexistent/socket"):
        out = io.StringIO()
        with mock.patch.object(guard, "AUDIT_FILE", audit_file), \
                mock.patch.object(guard, "JOURNAL_SOCKET", journal), \
                mock.patch("sys.stdin", io.StringIO(json.dumps(event))), \
                mock.patch("sys.stdout", out), mock.patch("sys.stderr", io.StringIO()):
            code = guard.main(["guard.py", mode])
        return code, out.getvalue()

    def test_every_attempt_is_written_down_and_blocks_are_denied(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = os.path.join(tmp, "audit.jsonl")
            code, out = self.run_hook("pre", {"session_id": "s1", "tool_name": "Bash",
                                              "tool_input": {"command": "sudo talk-ops status"}}, log)
            self.assertEqual((code, out), (0, ""))
            code, out = self.run_hook("pre", {"session_id": "s1", "tool_name": "Bash",
                                              "tool_input": {"command": "docker volume prune -f"}}, log)
            self.assertEqual(code, 0)
            decision = json.loads(out)["hookSpecificOutput"]
            self.assertEqual(decision["permissionDecision"], "deny")
            self.assertEqual(decision["hookEventName"], "PreToolUse")
            lines = [json.loads(line) for line in read(log).splitlines() if '"pre"' in line]
            self.assertEqual([r["decision"] for r in lines], ["passed to the allow list", "blocked"])
            self.assertEqual(lines[1]["input"]["command"], "docker volume prune -f")

    def test_no_audit_no_action(self):
        code, _ = self.run_hook("pre", {"tool_name": "Bash", "tool_input": {"command": "sudo talk-ops status"}},
                                "/nonexistent/dir/audit.jsonl")
        self.assertEqual(code, 2)

    def test_written_content_is_not_copied_into_the_log(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = os.path.join(tmp, "audit.jsonl")
            self.run_hook("pre", {"tool_name": "Write", "tool_input": {
                "file_path": "/var/lib/talk-agent/work/n.md", "content": "private words"}}, log)
            self.assertNotIn("private words", read(log))


class InStep(unittest.TestCase):
    """The settings file, the hook and the command list must name the same talk-ops commands."""

    def test_allow_list_matches_the_hook(self):
        settings = json.loads(read(os.path.join(AGENT_DIR, "managed-settings.json")))
        allowed = set()
        for rule in settings["permissions"]["allow"]:
            m = re.match(r"^Bash\(sudo talk-ops ([a-z-]+)", rule)
            if m:
                allowed.add(m.group(1))
        self.assertEqual(allowed, guard.DIRECT_VERBS)
        self.assertFalse(allowed & guard.ASK_VERBS)

    def test_command_list_names_every_verb(self):
        text = read(os.path.join(AGENT_DIR, "commands.md"))
        for verb in guard.DIRECT_VERBS | guard.ASK_VERBS:
            self.assertIn("`%s" % verb, text, verb)

    def test_settings_lock_what_must_be_locked(self):
        settings = json.loads(read(os.path.join(AGENT_DIR, "managed-settings.json")))
        perms = settings["permissions"]
        self.assertEqual(perms["defaultMode"], "dontAsk")
        self.assertEqual(perms["disableBypassPermissionsMode"], "disable")
        self.assertTrue(settings["allowManagedPermissionRulesOnly"])
        self.assertTrue(settings["allowManagedHooksOnly"])
        self.assertNotIn("Bash", perms["allow"])
        self.assertFalse([r for r in perms["allow"] if r.startswith("Bash(sudo *") or r == "Bash(*)"])
        pre = settings["hooks"]["PreToolUse"][0]["hooks"][0]
        self.assertEqual(pre["onFailure"], "block")


if __name__ == "__main__":
    unittest.main()
