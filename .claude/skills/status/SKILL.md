---
name: status
description: Server agent only (runs as talk-agent on the live server). Answer the owner's question about the live server, or write the 9 AM morning summary. Read-only. Started by talk-agent-run as "/status ..." or "/status summary".
---

# Status

Outline for thread K to complete and rehearse. The limits are in `ops/agent/README.md`; this skill cannot widen them.

**Started by**: a message from the owner in Slack (his words arrive in a marked block, checked by the bridge against
his Slack user id), or the 09:00 Addis timer with `summary`. **Model**: Haiku. **Level**: free.

## A question

1. Work out what he is asking. Pick the fewest commands that answer it:

   | He asks about | Use |
   | :- | :- |
   | Is it up, how is the server | `sudo talk-ops status` |
   | Errors | `sudo talk-ops report errors`, then `logs` for the top one |
   | People, sign-ups, recordings, waits | `sudo talk-ops report counts`, `signups`, `waits` |
   | Spending | `sudo talk-ops report spend` |
   | Backups | `sudo talk-ops backup-status` |
   | What shipped | `sudo talk-ops deploys`, `git log` |
   | What you did | `sudo talk-ops audit-tail` |

2. Answer with `talk-say answer`: the answer in the first sentence, then the numbers behind it, then anything he
   should know that he did not ask. Say what you checked. If you do not know, say so.
3. If he asks you to do something at level 2 (restart, roll back, pause), do it by the matching skill's steps and
   report. If it is level 3, ask with `talk-ask` so he gets the button; his message alone is not the yes. If it is on
   the never list, say so in one line and say who can do it.

Never answer with a learner's words or email address. Accounts by id.

## The morning summary

1. `sudo talk-ops summary-data`.
2. Write at most twelve lines in the order given in `ops/agent/messages.md`, first line "All well" or what is not.
   Leave out sections with nothing to say.
3. `talk-say summary`.

## Done when

He has his answer in the thread where he asked, or the summary is posted.
