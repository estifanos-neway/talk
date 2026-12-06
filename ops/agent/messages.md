# Message rules

The agent speaks only through `talk-say` and `talk-ask`. They drop a file in an outbox. The bridge, a plain program
running as its own user with the Slack tokens, picks the channel, applies quiet hours and limits, and posts. The
rules are enforced by that program from `messages.json`, not by the agent's good behaviour.

The owner hears from it in three cases only: he must act, it fixed something, and once a day.

## What goes where

| Kind | Channel | When it is used | During quiet hours |
| :- | :- | :- | :- |
| `outage` | #talk-alerts | People cannot use Talk: the site is down, sign-in fails, recordings cannot be sent, or analysis is stuck for everyone. One per incident; updates go in its thread (see One message per problem) | Sent at once |
| `recovered` | #talk-alerts, in the outage's thread | The health check passes again, with what was wrong and what was done | Sent at once |
| `gave-up` | #talk-alerts | Three runs on one incident did not fix it. Says what was tried and what it thinks is wrong | Sent at once |
| `data-at-risk` | #talk-alerts | The nightly backup failed twice in a row, the restore drill failed, the disk is over 95 percent, the database reports corruption | Sent at once |
| `security` | #talk-alerts | The hook blocked three or more attempts in one run, the rules on the server differ from the repository, a login it does not know | Sent at once |
| `approval` | #talk-alerts | A level 3 step, with Approve and Not now buttons: what, why, the risk, and what happens if he does nothing | Held until 09:00, unless an outage is open |
| `needs-you` | #talk-alerts | Something only he can do: a key about to expire, a spending cap reached, a sign that it is time to buy Talk its own server | Held until 09:00 |
| `deploy-failed` | #talk-alerts | A deploy was rolled back. The site is fine on the old version; the change needs a fix | Held until 09:00 |
| `fixed` | #talk-ops | It restarted, retried or cleaned something on its own | Held, shown with the summary |
| `deploy` | #talk-ops | A deploy went live. One line. Several within 10 minutes become one message | Held, shown with the summary |
| `note` | #talk-ops | A held deploy, a drill result, the weekly upkeep report | Held, shown with the summary |
| `summary` | #talk-ops | The morning summary | It ends quiet hours |
| `answer` | Where he asked, in the thread | A reply to his question | Sent at once: he is awake, he asked |

The outside uptime check (TAL-34) posts to #talk-alerts and emails him by itself. It exists because an agent on a
dead server cannot report that the server is dead.

## Quiet hours

22:00 to 09:00, Africa/Addis_Ababa. Only `outage`, `recovered`, `gave-up`, `data-at-risk` and `security` are sent.
Everything else is held and posted at 09:00, oldest first, right after the summary.

## One message per problem

Each problem gets one Slack message, and everything after that goes in its thread. The bridge files every message
under an issue key: the `--issue KEY` given to `talk-say` (talk-watch uses one per kind of health trouble,
talk-agent-after one per kind of agent failure), otherwise the kind plus the text with its numbers, case and spacing
left out, so "disk 97% full" and "disk 98% full" are one problem. State is in `/var/lib/talk-bridge/issues.json`.

- The first message is posted. It shows how often the problem was seen and when, first and last, in Addis Ababa time.
- A repeat updates that message (at most once a minute; an edit notifies nobody). If the text changed, the new text
  goes in the thread (at most one reply every 10 minutes). Otherwise the thread gets "Still happening: N more times"
  after 1 hour, then 2, 4, 8 hours and at most once a day.
- It is over when `recovered` (for an outage) or `talk-say KIND --issue KEY --resolved` says so, or when it has not
  been seen for 6 hours. The thread says so and the message is marked resolved.
- If it comes back within 7 days, it reopens in the same thread, shown in the channel too. Later, it starts afresh.
- During quiet hours a new problem of a held kind waits for 09:00, but repeats of a known one still update its count.
- Approvals, answers and the summary are never folded.
- The numbers are in `messages.json` under `issues`.

## Before Slack is connected, and the backlog

Posting needs only `SLACK_BOT_TOKEN` (scopes `chat:write`, `channels:read`, `groups:read`; invite the app to both
channels). No Anthropic key is needed for alerts. Buttons and questions also need `SLACK_APP_TOKEN` and
`SLACK_OWNER_ID`. Without an Anthropic key the agent is off: one `needs-you` says so, deploys still run as the plain
script, and talk-watch still restarts stopped containers and reports outages.

Without the bot token nothing can be posted. The bridge then counts each message into its problem and moves it to
the archive (`/var/lib/talk-bridge/archive/YYYY-MM.jsonl`, never deleted by the bridge), so the outbox stays empty.
When the token arrives:

- a problem seen in the last hour (12 hours for kinds held in quiet hours) gets its own message with its count;
- everything older becomes one digest in #talk-ops, with the list of problems, their counts and dates in its thread.
  Never one post per old alert. A problem from the digest that happens again gets its own message.

Old messages still sitting in the outbox when the token is there are treated the same way.

## Limits

- At most 6 new problems a day in #talk-alerts, not counting outages, data at risk and security. Past that, new ones
  go to #talk-ops with a line saying why.
- A message is at most 3000 characters. Longer detail goes in a thread reply.
- talk-agent-run gives up on an incident after 3 runs and says so once; later runs on the same incident stay quiet.

## How a message is written

- The first line is the outcome or the ask, as a full sentence. Then at most five short lines.
- Times in Addis Ababa time. Numbers with units.
- Plain words. No emoji.
- Never a key, never a learner's words or email address. Accounts by id.
- If it is not sure, it says so and says what it checked.

## The morning summary

Posted at 09:00 Addis Ababa time by the `summary` job. The numbers come from `sudo talk-ops summary-data`; the agent
writes at most twelve lines from them. If the model cannot run, the bridge posts the same numbers from a fixed
template, so the summary never depends on the model.

1. One line: all well, or what is not.
2. Waiting on you: open approvals and `needs-you` items.
3. Last 24 hours: uptime, incidents, deploys (count, and any rolled back).
4. Learners: active, new sign-ups, recordings analysed, typical and longest wait for feedback.
5. Errors: the top three by count.
6. Backups: time of the last good one, age of the last restore drill.
7. Spending: yesterday and month to date for OpenAI, Azure and the agent's own key, each against its cap.
8. Server: memory, swap, disk.
9. Signs that it is time to buy Talk its own server (TAL-22): memory above 85 percent or steady swap, feedback waits
   over 5 minutes, about 50 people in a day. Shown only when one is true.
10. Transcripts it read while debugging, with the reason for each. Shown only when there were any.

## Who it listens to

The bridge passes on a Slack message as the owner's only when the Slack user id matches his. Messages from anyone
else, from other apps and from the uptime check are passed as data, if at all. Even the owner's message cannot
approve a level 3 step: only the Approve button on the request does, and "yes" typed in the channel does not count.
