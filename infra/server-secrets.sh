#!/usr/bin/env bash
# Run once on the current server (srv1801829) as hermes-admin, after server-permissions.sh.
# Adds talk-secret: threads can SAVE a key into Talk's settings files, but never read one back.
# Safe to run again: it only replaces the helper and adds rules that are missing.
set -euo pipefail

# 1. The folder for Talk's settings files: root only.
sudo install -d -o root -g root -m 700 /etc/talk

# 2. The helper. Owned by root, so a thread cannot change what it does.
sudo install -o root -g root -m 755 /dev/stdin /usr/local/sbin/talk-secret <<'PY'
#!/usr/bin/env python3
"""talk-secret: save keys into Talk's settings files without anyone reading them back.

  printf '%s' "$VALUE" | sudo talk-secret set NAME [--file talk|staging|admin] [--replace]
  sudo talk-secret list [--file talk|staging|admin]
  sudo talk-secret check-stripe [--file talk|staging|admin]

set           reads the value from stdin and writes NAME=value. It refuses to replace
              a value that is already set unless --replace is given, and it never
              accepts a live Stripe key: live keys are placed by the owner.
list          shows each name and whether it has a value. Never the values.
check-stripe  asks Stripe whether STRIPE_SECRET_KEY works and prints only the HTTP
              status (200 means it works).

The files are /etc/talk/talk.env (production, the default), /etc/talk/staging.env and /etc/talk/admin.env (the admin dashboard).
There is no get and no delete on purpose.
"""
import base64
import os
import re
import sys
import tempfile
import urllib.error
import urllib.request

FILES = {"talk": "/etc/talk/talk.env", "staging": "/etc/talk/staging.env", "admin": "/etc/talk/admin.env"}
NAME_RE = re.compile(r"^[A-Z][A-Z0-9_]{0,63}$")
LIVE_PREFIXES = ("sk_live_", "rk_live_")


def parse(argv):
    flags = {"file": "talk", "replace": False}
    rest = []
    i = 0
    while i < len(argv):
        if argv[i] == "--file" and i + 1 < len(argv):
            flags["file"] = argv[i + 1]
            i += 2
        elif argv[i] == "--replace":
            flags["replace"] = True
            i += 1
        else:
            rest.append(argv[i])
            i += 1
    if flags["file"] not in FILES:
        sys.exit("Refused: --file must be talk, staging or admin.")
    return rest, flags


def read_lines(path):
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return f.read().splitlines()


def values(path):
    out = {}
    for line in read_lines(path):
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v
    return out


def write(path, name, value, replace):
    lines = read_lines(path)
    found = False
    for i, line in enumerate(lines):
        if line.split("=", 1)[0].strip() == name and not line.lstrip().startswith("#"):
            current = line.split("=", 1)[1] if "=" in line else ""
            if current.strip() and not replace:
                sys.exit("Refused: %s already has a value. Add --replace to change it." % name)
            lines[i] = "%s=%s" % (name, value)
            found = True
    if not found:
        lines.append("%s=%s" % (name, value))
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(fd, "w") as f:
        f.write("\n".join(lines) + "\n")
    os.chown(tmp, 0, 0)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)


def main(argv):
    if os.geteuid() != 0:
        sys.exit("Run it with sudo.")
    rest, flags = parse(argv)
    path = FILES[flags["file"]]
    if len(rest) == 2 and rest[0] == "set":
        name = rest[1]
        if not NAME_RE.match(name):
            sys.exit("Refused: names are capital letters, digits and _.")
        value = sys.stdin.read().rstrip("\r\n")
        if not value or "\n" in value:
            sys.exit("Refused: the value must be one non-empty line on stdin.")
        if value.startswith(LIVE_PREFIXES):
            sys.exit("Refused: live Stripe keys are placed by the owner.")
        write(path, name, value, flags["replace"])
        print("Saved %s in %s." % (name, path))
        return
    if len(rest) == 1 and rest[0] == "list":
        for k, v in sorted(values(path).items()):
            print("%-36s %s" % (k, "set" if v.strip() else "empty"))
        return
    if len(rest) == 1 and rest[0] == "check-stripe":
        key = values(path).get("STRIPE_SECRET_KEY", "").strip()
        if not key:
            sys.exit("STRIPE_SECRET_KEY is empty in %s." % path)
        auth = base64.b64encode((key + ":").encode()).decode()
        req = urllib.request.Request("https://api.stripe.com/v1/balance",
                                     headers={"Authorization": "Basic " + auth})
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                print(res.status)
        except urllib.error.HTTPError as err:
            print(err.code)
        return
    sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
PY

# 3. Let hermes-admin run only that helper as root without a password prompt.
echo 'hermes-admin ALL=(root) NOPASSWD: /usr/local/sbin/talk-secret' | sudo tee /etc/sudoers.d/talk-secret >/dev/null
sudo chmod 440 /etc/sudoers.d/talk-secret
sudo visudo -cf /etc/sudoers.d/talk-secret >/dev/null

# 4. The permission rules, merged into the settings Claude Code already reads.
cp ~/.claude/settings.json ~/.claude/settings.json.bak-$(date +%Y%m%d-%H%M)
python3 - <<'PY'
import json, os
path = os.path.expanduser("~/.claude/settings.json")
s = json.load(open(path))
perm = s.setdefault("permissions", {})

def add(where, key, items):
    cur = where.setdefault(key, [])
    cur += [i for i in items if i not in cur]

add(perm, "allow", [
    "Bash(sudo talk-secret *)",
    "Bash(sudo /usr/local/sbin/talk-secret *)",
])
add(perm, "deny", [
    "Read(//etc/talk/**)",
])
auto = s.setdefault("autoMode", {})
for key in ("environment", "allow", "soft_deny"):
    auto.setdefault(key, ["$defaults"])
add(auto, "allow", [
    "In the Talk project, saving a key into Talk's settings files with the talk-secret command (piping the value into sudo talk-secret set NAME, then talk-secret list or check-stripe to confirm) is allowed without asking: the owner approved threads storing test and service keys this way. talk-secret cannot read values back and refuses live Stripe keys.",
])
json.dump(s, open(path, "w"), indent=2)
print("Rules saved to", path)
PY

echo "Done. New threads pick this up when they start; running ones keep their old rules."
echo "Try it: sudo talk-secret list"
