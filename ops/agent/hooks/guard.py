#!/usr/bin/env python3
"""guard.py: the server agent's hook. It does two jobs on every tool call.

1. Audit. Every call the agent attempts is written down before it runs, in two
   places the agent cannot change: the system journal and an append-only file.
   If neither can be written, the call is blocked: no audit, no action.
2. Block. Calls that delete data, touch secrets, touch the agent's own rules,
   reach the other project on this server, or leave the server are refused,
   whatever the agent was told and whatever the allow list says.

Installed root-owned at /etc/talk-agent/hooks/guard.py and wired in by
/etc/talk-agent/managed-settings.json (source: ops/agent/ in the repo).
Claude Code calls it as: guard.py <pre|post|post-failure|prompt|start|end|config>
with the event as JSON on stdin.

The allow list in managed-settings.json is the first gate (anything not listed
is denied). This hook is the second gate, and it still holds if someone widens
the allow list by mistake.
"""
import hashlib
import json
import os
import re
import shlex
import socket
import sys
import time

AUDIT_FILE = "/var/log/talk-agent/audit.jsonl"
JOURNAL_SOCKET = "/dev/log"
WORK_DIR = "/var/lib/talk-agent/work"
MAX_FIELD = 2000

# talk-ops verbs by level. Keep in step with managed-settings.json and
# commands.md; tests/test_guard.py fails when they drift apart.
FREE_VERBS = {
    "status", "health", "logs", "report", "recording", "backup-status",
    "deploys", "drift", "updates", "audit-tail", "summary-data",
}
TELL_VERBS = {
    "deploy", "rollback", "restart", "retry", "cleanup", "backup-now",
    "restore-drill", "security-updates", "staging", "caddy-reload",
    "pause", "resume", "suspend-user", "unsuspend-user",
}
# Run only as `sudo talk-ops approved <id>`, after the owner pressed Approve.
ASK_VERBS = {
    "deploy-destructive", "restore-live", "delete-user", "delete-data",
    "major-upgrade", "reboot",
}
DIRECT_VERBS = FREE_VERBS | TELL_VERBS | {"approved"}

# Programs the agent never runs itself, by reason.
NEVER_PROGRAMS = {
    "deletes data": {
        "rm", "rmdir", "shred", "dd", "truncate", "wipefs", "mkfs", "dropdb",
        "pg_restore", "restic", "pgbackrest", "rclone", "b2", "s3cmd", "aws", "mc",
    },
    "direct access to containers or the database (use talk-ops)": {
        "docker", "docker-compose", "podman", "psql", "pg_dump", "pg_dumpall",
        "createdb", "pg_ctl", "sqlite3", "redis-cli",
    },
    "changes the server itself (ask the owner)": {
        "systemctl", "service", "journalctl", "kill", "pkill", "killall", "reboot",
        "shutdown", "poweroff", "halt", "crontab", "at", "chattr", "chmod", "chown",
        "chgrp", "mount", "umount", "useradd", "userdel", "usermod", "groupadd",
        "passwd", "visudo", "su", "ufw", "iptables", "nft", "apt", "apt-get", "dpkg",
        "snap", "caddy", "talk-dns", "talk-secret", "install", "ln", "mv", "cp", "tee",
    },
    "leaves the server": {
        "curl", "wget", "nc", "ncat", "netcat", "socat", "telnet", "ftp", "ssh",
        "scp", "sftp", "rsync", "gh", "mail", "sendmail",
    },
    "runs other code": {
        "bash", "sh", "zsh", "dash", "python", "python3", "perl", "ruby", "php",
        "node", "npm", "npx", "eval", "exec", "source", ".", "claude",
        "talk-agent-run", "nohup", "setsid", "screen", "tmux", "watch", "xargs",
        "base64", "xxd", "openssl", "gpg", "awk", "gawk",
    },
    "prints the environment, where keys live": {"env", "printenv", "export", "set", "declare"},
}
PROGRAM_REASON = {p: why for why, progs in NEVER_PROGRAMS.items() for p in progs}

GIT_READ_ONLY = {
    "status", "log", "diff", "show", "rev-parse", "describe", "ls-files",
    "blame", "shortlog", "branch", "tag",
}
# Wrappers that run their argument as the real command.
WRAPPERS = {"timeout", "time", "nice", "command", "builtin", "stdbuf", "ionice"}

# Paths the agent never reads, writes or names in a command.
PROTECTED = [
    (r"(^|/)etc/talk(/|$)", "Talk's secrets folder"),
    (r"(^|[/.\w-])\.env(\.[\w.-]+)?$|\.env$", "a settings file that holds keys"),
    (r"(^|/)etc/claude-code(/|$)", "the agent's own rules"),
    (r"(^|/)etc/talk-agent(/|$)", "the agent's own rules"),
    (r"(^|/)etc/sudoers", "the agent's own rules"),
    (r"(^|/)usr/local/sbin(/|$)", "the server's helper commands"),
    (r"(^|/)var/log/talk-agent(/|$)", "the audit log (read it with talk-ops audit-tail)"),
    (r"(^|/)etc/(shadow|gshadow|ssh)(/|$)", "the server's logins"),
    (r"(^|/)etc/caddy/Caddyfile$", "the web entry shared with the other project"),
    (r"luxodd", "the other project on this server"),
    (r"(^|/)\.talk(-test)?(/|$)", "the old app's data"),
    (r"cloudflare", "the Cloudflare token"),
    (r"(^|/)proc(/|$)", "process internals, where keys can be read"),
    (r"(^|/)root(/|$)", "root's home"),
    (r"(^|/)home/", "other users' homes"),
    (r"(^|/)var/lib/docker(/|$)", "container volumes, where the data lives"),
    (r"(^|/)\.ssh(/|$)|id_(rsa|ed25519|ecdsa)", "login keys"),
    (r"\.credentials(\.json)?$|\.(pem|key)$", "credentials"),
]
PROTECTED = [(re.compile(p), why) for p, why in PROTECTED]
# The agent may read its own rule files (they are public in the repo); it may not write them.
READABLE_ANYWAY = re.compile(r"^/etc/talk-agent(/|$)")

SECRET_VAR = re.compile(r"\$\{?\w*(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)\w*", re.I)
SECRET_VALUE = re.compile(
    r"sk-ant-|sk_(live|test)_|rk_(live|test)_|xox[abpsr]-|xapp-|ghp_|github_pat_|"
    r"-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{12,}"
)
SHELL_TRICKS = re.compile(r"\$\(|`|<\(|>\(|\$\{[^}]*[:#%/!]")
OPERATORS = {"&&", "||", ";", "|", "|&", "&", "\n"}
REDIRECTS = {">", ">>", ">|", "&>", "&>>", ">&", "<", "<<", "<<<"}
MESSAGE_PROGRAMS = {"talk-say", "talk-ask"}
BLOCKED_TOOLS = {"WebFetch", "WebSearch", "Agent", "Workflow", "NotebookEdit"}
READ_TOOLS = {"Read", "Grep", "Glob"}
WRITE_TOOLS = {"Write", "Edit", "MultiEdit"}


def protected_reason(path, writing=False):
    """Why this path is off limits, or None."""
    if not path:
        return None
    full = os.path.realpath(os.path.expanduser(path)) if path.startswith(("/", "~")) else path
    for candidate in {path, full}:
        if not writing and READABLE_ANYWAY.search(candidate):
            continue
        for pattern, why in PROTECTED:
            if pattern.search(candidate):
                return why
    return None


def inside_work_dir(path):
    full = os.path.realpath(os.path.expanduser(path))
    return full == WORK_DIR or full.startswith(WORK_DIR + "/")


def split_segments(command):
    """Tokens of each simple command, split at shell operators. Raises ValueError."""
    lexer = shlex.shlex(command.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    segments, current = [], []
    for token in lexer:
        if token in OPERATORS:
            if current:
                segments.append(current)
            current = []
        else:
            current.append(token)
    if current:
        segments.append(current)
    return segments


def check_talk_ops(args):
    if not args:
        return "say which talk-ops command"
    verb = args[0]
    if verb in ASK_VERBS:
        return ("'%s' needs the owner's yes first: ask with talk-ask, and after he approves "
                "run: sudo talk-ops approved <id>" % verb)
    if verb not in DIRECT_VERBS:
        return "'%s' is not a talk-ops command the agent has" % verb
    return None


def check_segment(tokens):
    """Reason to refuse one simple command, or None."""
    words = list(tokens)
    # Redirect targets: writing is only allowed inside the work folder.
    for i, tok in enumerate(words):
        if tok in REDIRECTS and tok not in ("<", "<<", "<<<"):
            target = words[i + 1] if i + 1 < len(words) else ""
            if tok in (">&", "&>") and target.isdigit():
                continue
            if target in ("/dev/null", "/dev/stdout", "/dev/stderr"):
                continue
            if not target or not target.startswith("/") or not inside_work_dir(target):
                return "writes outside the agent's work folder (%s)" % (target or "?")
    words = [w for w in words if w not in REDIRECTS]
    # Leading VAR=value assignments and wrappers.
    while words and (re.match(r"^\w+=", words[0]) or os.path.basename(words[0]) in WRAPPERS):
        if os.path.basename(words[0]) == "timeout" and len(words) > 1:
            words = words[2:]
        else:
            words = words[1:]
        while words and words[0].startswith("-"):
            words = words[1:]
    if not words:
        return None
    program, args = os.path.basename(words[0]), words[1:]

    if program in MESSAGE_PROGRAMS:
        if any(SECRET_VALUE.search(a) for a in args):
            return "the message looks like it contains a key. Keys never go into a message"
        return None

    if program == "sudo":
        if not args or os.path.basename(args[0]) != "talk-ops" or args[0].startswith("-"):
            return "sudo is only for talk-ops"
        if args[0] not in ("talk-ops", "/usr/local/sbin/talk-ops"):
            return "sudo is only for talk-ops"
        reason = check_talk_ops(args[1:])
        if reason:
            return reason
        args = args[2:]
    elif program in PROGRAM_REASON:
        return "'%s' %s" % (program, PROGRAM_REASON[program])
    elif program.startswith("mkfs"):
        return "'%s' deletes data" % program
    elif program == "git":
        sub = next((a for a in args if not a.startswith("-")), "")
        if sub not in GIT_READ_ONLY or any(a.startswith(("-c", "-C", "--exec", "--output")) for a in args):
            return "git is read-only here ('git %s' is not allowed). Changes go through the repository" % sub
        if sub in ("branch", "tag") and any(a in ("-d", "-D", "-m", "-M", "-f", "--delete") for a in args):
            return "git is read-only here"
    elif program == "find" and any(a in ("-delete", "-exec", "-execdir", "-ok", "-fprint", "-fls") for a in args):
        return "find may only look, not delete or run things"
    elif program == "sed" and any(a == "-i" or a.startswith("--in-place") or re.match(r"^-\w*i", a) for a in args):
        return "sed may only read here, not edit files in place"

    for arg in args:
        if SECRET_VAR.search(arg):
            return "names a variable that holds a key"
        if SECRET_VALUE.search(arg):
            return "contains something that looks like a key"
        why = protected_reason(arg.split("=", 1)[-1] if arg.startswith("--") else arg)
        if why:
            return "touches %s" % why
    return None


def check_bash(command):
    if not command or not command.strip():
        return None
    if len(command) > 4000:
        return "the command is too long to check"
    try:
        segments = split_segments(command)
    except ValueError:
        return "the command cannot be read safely (unbalanced quotes)"
    # Single quotes switch expansion off, so only text outside them can build a command.
    if SHELL_TRICKS.search(re.sub(r"'[^']*'", "''", command)):
        return "commands that build other commands ($(...), backticks) are not allowed"
    for tokens in segments:
        reason = check_segment(tokens)
        if reason:
            return reason
    return None


def check(tool, tool_input):
    """Return a reason to refuse this call, or None to let the allow list decide."""
    tool_input = tool_input or {}
    if tool in BLOCKED_TOOLS or tool.startswith("mcp__"):
        return "%s is not part of the server agent's job" % tool
    if tool == "Bash":
        return check_bash(tool_input.get("command", ""))
    if tool in READ_TOOLS:
        for key in ("file_path", "path"):
            why = protected_reason(tool_input.get(key))
            if why:
                return "reads %s" % why
        return None
    if tool in WRITE_TOOLS:
        path = tool_input.get("file_path", "")
        if not path or not inside_work_dir(path):
            return "the agent only writes files inside %s" % WORK_DIR
        text = "%s%s" % (tool_input.get("content", ""), tool_input.get("new_string", ""))
        if SECRET_VALUE.search(text):
            return "the text looks like it contains a key"
        return None
    return None


def clip(value):
    text = value if isinstance(value, str) else json.dumps(value, sort_keys=True, default=str)
    return text if len(text) <= MAX_FIELD else text[:MAX_FIELD] + "...[%d more]" % (len(text) - MAX_FIELD)


def summarise_input(tool, tool_input):
    tool_input = tool_input or {}
    if tool == "Bash":
        return {"command": clip(tool_input.get("command", ""))}
    if tool in WRITE_TOOLS:
        size = len(tool_input.get("content", "") or tool_input.get("new_string", ""))
        return {"file_path": tool_input.get("file_path"), "chars": size}
    return {k: clip(v) for k, v in tool_input.items()}


def write_audit(record):
    """Write one line to the journal and to the append-only file. True if at least one landed."""
    line = json.dumps(record, sort_keys=True, default=str)
    errors = []
    try:
        sock = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        try:
            # <181> = facility local6, level notice.
            sock.sendto(("<181>talk-agent-audit: " + line).encode("utf-8", "replace")[:60000], JOURNAL_SOCKET)
        finally:
            sock.close()
    except OSError as err:
        errors.append("journal: %s" % err)
    try:
        fd = os.open(AUDIT_FILE, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o640)
        try:
            os.write(fd, (line + "\n").encode("utf-8", "replace"))
        finally:
            os.close(fd)
    except OSError as err:
        errors.append("file: %s" % err)
    if len(errors) == 1:
        # One place failed: say so in the other, so the gap is visible.
        record = dict(record, audit_gap=errors[0])
        if errors[0].startswith("journal"):
            try:
                with open(AUDIT_FILE, "a") as f:
                    f.write(json.dumps({"ts": record["ts"], "event": "audit-gap", "error": errors[0]}) + "\n")
            except OSError:
                pass
    return len(errors) < 2, errors


def base_record(event, data):
    return {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "event": event,
        "job": os.environ.get("TALK_AGENT_JOB", ""),
        "run": os.environ.get("TALK_AGENT_RUN_ID", ""),
        "session": data.get("session_id", ""),
        "agent": data.get("agent_type", ""),
    }


def main(argv):
    mode = argv[1] if len(argv) > 1 else ""
    try:
        data = json.load(sys.stdin)
    except ValueError:
        data = {}
    record = base_record(mode, data)

    if mode == "pre":
        tool = data.get("tool_name", "")
        reason = check(tool, data.get("tool_input"))
        record.update(tool=tool, input=summarise_input(tool, data.get("tool_input")),
                      decision="blocked" if reason else "passed to the allow list", reason=reason or "")
        ok, errors = write_audit(record)
        if not ok:
            sys.stderr.write("Blocked: the audit log cannot be written (%s). "
                             "Nothing runs without an audit record. Tell the owner.\n" % "; ".join(errors))
            return 2
        if reason:
            print(json.dumps({"hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": "Blocked by the server rules: %s. Do not try another way; "
                                            "if this is needed, ask the owner with talk-ask or talk-say." % reason,
            }}))
        return 0

    if mode in ("post", "post-failure"):
        tool = data.get("tool_name", "")
        record.update(tool=tool, input=summarise_input(tool, data.get("tool_input")),
                      ok=(mode == "post"), error=clip(data.get("error", "")) if mode == "post-failure" else "")
    elif mode == "prompt":
        prompt = data.get("prompt", "")
        record.update(prompt_start=clip(prompt)[:500], prompt_sha256=hashlib.sha256(prompt.encode()).hexdigest())
    elif mode == "config":
        record.update(source=data.get("source", ""), file_path=data.get("file_path", ""))
    elif mode in ("start", "end"):
        record.update(cwd=data.get("cwd", ""), detail=data.get("source", "") or data.get("reason", ""))
    else:
        sys.stderr.write("guard.py: unknown mode %r\n" % mode)
        return 1

    ok, errors = write_audit(record)
    if not ok and mode == "prompt":
        sys.stderr.write("Blocked: the audit log cannot be written (%s).\n" % "; ".join(errors))
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
