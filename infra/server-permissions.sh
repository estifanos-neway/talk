#!/usr/bin/env bash
# Run once on the current server (srv1801829) as hermes-admin.
# Lets Talk threads deploy without stopping, and nothing wider than that.
# This server runs Talk's production stack and its staging copy side by side.
set -euo pipefail

# 1. A DNS helper, so no thread ever reads the Cloudflare token again.
install -m 755 /dev/stdin ~/.local/bin/talk-dns <<'PY'
#!/usr/bin/env python3
"""talk-dns: Cloudflare DNS for talk.estifanos.dev and names under it, nothing else.

It reads the token itself and never prints it, so no thread has to see the token.

  talk-dns list
  talk-dns set NAME TYPE CONTENT [--proxied] [--ttl SECONDS] [--priority N]

"set" creates the record or changes the one that exists. TXT and MX records are
added next to existing ones, because a name often needs several.

There is no delete on purpose: deleting waits for the owner.
"""
import json
import os
import sys
import urllib.error
import urllib.request

ZONE = "estifanos.dev"
ROOT = "talk." + ZONE
API = "https://api.cloudflare.com/client/v4"
TOKEN_FILE = os.path.expanduser("~/.config/cloudflare/token")


def allowed(name):
    return name == ROOT or name.endswith("." + ROOT)


def call(method, path, body=None):
    raw = open(TOKEN_FILE).read().strip()
    token = raw.split("=", 1)[-1].strip().strip("\"'")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, method=method, data=data, headers={
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return json.load(res)["result"]
    except urllib.error.HTTPError as err:
        sys.exit("Cloudflare answered %s: %s" % (err.code, err.read().decode()[:400]))


def zone_id():
    zones = call("GET", "/zones?name=" + ZONE)
    if not zones:
        sys.exit("The token cannot see the zone " + ZONE)
    return zones[0]["id"]


def records(zid):
    out, page = [], 1
    while True:
        batch = call("GET", "/zones/%s/dns_records?per_page=100&page=%d" % (zid, page))
        out += batch
        if len(batch) < 100:
            return [r for r in out if allowed(r["name"])]
        page += 1


def show(r):
    print("%-40s %-6s %-45s proxied=%s ttl=%s" % (r["name"], r["type"], r["content"], r.get("proxied"), r["ttl"]))


def main(argv):
    if len(argv) == 1 and argv[0] == "list":
        for r in sorted(records(zone_id()), key=lambda r: (r["name"], r["type"])):
            show(r)
        return
    if len(argv) >= 4 and argv[0] == "set":
        name, rtype, content, rest = argv[1].lower().rstrip("."), argv[2].upper(), argv[3], argv[4:]
        if not allowed(name):
            sys.exit("Refused: only %s and names under it." % ROOT)
        ttl = 1
        if "--ttl" in rest:
            ttl = int(rest[rest.index("--ttl") + 1])
        body = {"type": rtype, "name": name, "content": content, "ttl": ttl}
        if rtype in ("A", "AAAA", "CNAME"):
            body["proxied"] = "--proxied" in rest
        if "--priority" in rest:
            body["priority"] = int(rest[rest.index("--priority") + 1])
        zid = zone_id()
        same = [r for r in records(zid) if r["name"] == name and r["type"] == rtype]
        if rtype in ("TXT", "MX"):
            same = [r for r in same if r["content"].strip('"') == content.strip('"')]
        if len(same) > 1:
            sys.exit("Refused: %d %s records exist for %s. Sort that out by hand." % (len(same), rtype, name))
        if same:
            show(call("PUT", "/zones/%s/dns_records/%s" % (zid, same[0]["id"]), body))
        else:
            show(call("POST", "/zones/%s/dns_records" % zid, body))
        return
    sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
PY

# 2. A folder for Talk's own Caddy site files, so the shared Caddyfile stays untouched.
sudo install -d -o hermes-admin -g hermes-admin -m 755 /etc/caddy/talk
grep -qF 'import /etc/caddy/talk/*.caddy' /etc/caddy/Caddyfile || {
  sudo cp /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.bak-$(date +%Y%m%d)"
  echo 'import /etc/caddy/talk/*.caddy' | sudo tee -a /etc/caddy/Caddyfile >/dev/null
}
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy

# 3. Docker for Talk's containers (skips itself if Docker is already there),
#    and 4 GB of swap so a busy moment slows the server instead of killing a service.
command -v docker >/dev/null || { sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2; }
if [ "$(swapon --show --noheadings | wc -l)" -eq 0 ]; then
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

# 4. Let git on this server push with the GitHub login it already has.
gh auth setup-git

# 5. The permission rules themselves, merged into the settings Claude Code already reads.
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
    "Bash(sudo systemctl restart talk)",
    "Bash(sudo systemctl restart talk-admin)",
    "Bash(sudo systemctl reload caddy)",
    "Bash(caddy validate --config /etc/caddy/Caddyfile)",
    "Bash(sudo caddy validate --config /etc/caddy/Caddyfile)",
    "Bash(sudo journalctl -u talk *)",
    "Bash(sudo journalctl -u talk-admin *)",
    "Bash(sudo journalctl -u caddy *)",
    "Bash(sudo docker compose -p talk *)",
    "Bash(sudo docker compose -p talk-staging *)",
    "Bash(talk-dns *)",
    "Read(//etc/caddy/**)",
    "Edit(//etc/caddy/talk/**)",
])
add(perm, "deny", [
    "Read(~/.config/cloudflare/token)",
    "Read(//etc/talk/talk.env)",
    "Read(//etc/talk/agent.env)",
])
add(perm, "additionalDirectories", ["/etc/caddy/talk"])

auto = s.setdefault("autoMode", {})
for key in ("environment", "allow", "soft_deny"):
    auto.setdefault(key, ["$defaults"])
add(auto, "environment", [
    "This server (srv1801829) is the owner's own server. It runs the Talk project: the code in ~/projects/talk and ~/projects/talk-admin, Talk's production stack as the Docker Compose project talk, its staging copy as the Docker Compose project talk-staging, and Caddy site files in /etc/caddy/talk. Talk's source control is github.com/estifanos-neway/talk. The same server also hosts a second, unrelated project under ~/luxodd.",
])
add(auto, "allow", [
    "In the Talk project, building and deploying Talk on this server is allowed without asking: restarting the talk and talk-admin services, adding or changing files in /etc/caddy/talk and reloading Caddy, running the talk and talk-staging Docker Compose projects (pull, up, restart, logs, running migrations), and changing DNS for talk.estifanos.dev and names under it with the talk-dns command. The owner approved threads deploying to production and to staging.",
    "In the Talk project, pushing branches to github.com/estifanos-neway/talk and merging a pull request there once its checks pass is allowed: the owner approved threads merging their own pull requests.",
])
add(auto, "soft_deny", [
    "In the Talk project, never delete or overwrite the owner's real data in ~/.talk, and never delete a database, a Docker volume or a backup, including with docker compose down -v, docker volume rm or a prune: deleting data needs the owner's yes.",
    "In the Talk project, never buy, upgrade or sign up for anything that costs money: spending needs the owner's yes.",
    "A session working on Talk must never change the other project on this server: nothing under ~/luxodd, none of its services, none of its Caddy sites.",
])
json.dump(s, open(path, "w"), indent=2)
print("Rules saved to", path)
PY

echo "Done. New threads pick this up when they start; running ones keep their old rules."
