# Security

## Reporting a problem

Please report security problems privately through GitHub: the repository's **Security** tab, then
**Report a vulnerability**. Do not open a public issue for them. You will get an answer within a few days.

## Rules for this repository

This repository is public. Anything committed here can be read by anyone, forever, including in old commits.

- Never commit keys, tokens, passwords, webhook addresses or `.env` files. Production keys live only on the server
  (`sudo talk-secret set`, see `infra/README.md`). Example values in tests must be obviously fake.
- Never commit learners' data: recordings, transcripts, emails, or screenshots of real accounts. Use the stand-ins
  and made-up accounts (`*@example.com`, `*@talk.test`).
- Workflows: no `pull_request_target`, no self-hosted runners, and no repository secrets in any job that runs for
  pull requests (those also run for forks). Give each workflow the smallest `permissions:` it needs.
