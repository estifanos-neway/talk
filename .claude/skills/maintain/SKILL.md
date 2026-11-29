---
name: maintain
description: Server agent only (runs as talk-agent on the live server). Weekly upkeep of the live server: security updates, cleanup, certificates, drift between the repository and the server, capacity. Started by talk-agent-run as "/maintain".
---

# Maintain

Outline for thread K to complete and rehearse. The limits are in `ops/agent/README.md`; this skill cannot widen them.

**Started by**: a weekly timer at a quiet hour, never during an incident. **Model**: Sonnet. **Level**: 2, with
anything bigger handed to the owner.

## Steps

1. Start healthy: `sudo talk-ops health`. If it fails, stop; that is an incident, not upkeep.
2. Updates: `sudo talk-ops updates`, then `sudo talk-ops security-updates`. If a reboot is wanted, ask
   (`talk-ask --run "reboot" ...`) and name a quiet time; the server is shared. Major versions are never applied here:
   list them under "needs you".
3. Space: `sudo talk-ops cleanup`, then `sudo talk-ops status` for disk. Over 80 percent after cleanup goes in the
   report with what is using it.
4. Certificates: from `status`. Under 14 days left with renewal not working goes to `talk-say needs-you`.
5. Drift: `sudo talk-ops drift`. The server should match the repository. Report every difference. A difference in the
   agent's own rules (`ops/agent/` against what is installed) is a `talk-say security` message, not a note.
6. Capacity, from `sudo talk-ops report waits` and `status`: memory above 85 percent or steady swap, feedback waits
   over 5 minutes, about 50 people in a day. If one is true, `talk-say needs-you`: it is time to buy Talk its own
   server (TAL-22), with the numbers.
7. Check again: `sudo talk-ops health`.
8. Report once: `talk-say note` with what was updated, space freed, and anything left for him.

## Never

Fix drift by editing the server. Changes go into the repository and arrive by a deploy; tell the owner what differs.
Upgrade a major version, reboot, or touch the firewall, SSH or users.

## Done when

The server is patched, tidy and healthy, and the owner has one short report.
