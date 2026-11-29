@AGENTS.md

# Talk: project guide

A speaking coach that learns from how you actually speak: meetings (via a desktop app), dictation and practice sessions.
The web app always shows the user's current level, goals, focus areas, lessons and practice, updated after every recording.

## Product decisions (from the owner)

- **Capture**: a desktop app (menu bar / tray) the user installs once. It records two separate tracks during calls:
  - `mic`: the user's own voice. This is what gets scored.
  - `others`: the call audio. Only transcribed, for context ("did you answer the question / explain it well?").
  Separate tracks mean no speaker identification is needed for meetings.
- **AI provider**: OpenAI (`LLM_PROVIDER=openai`, `OPENAI_MODEL=gpt-6.2-sol`). Anthropic code stays as an option.
- **Speech**: Azure Speech (pronunciation assessment + transcription), region `eastus`.
- **UI**: bright, with its own colour (not black, not white), engaging and interactive rather than lists of facts.
  Use the `frontend-design` skill in `.claude/skills/` for UI work.
- **Owner prefers short replies**: one-line outcome + a few bullets; details on request.

## Roadmap

The owner's living roadmap is a Claude Doc: https://claude.ai/artifact/XXEaewyuh8AvPU2duYJd8m
Update it (decisions, now/next, done) whenever a direction is decided or work lands.

## Running

```bash
npm run dev -- -H 127.0.0.1          # web app on :3000 (bind to localhost: there is no login)
npm run voice-model                  # once: download the voice-recognition model (~26 MB)
npm run fixtures                     # generate test meeting audio (cached in test/fixtures/.cache)
npm run test:e2e                     # upload fixtures to a running server and check results
```

Keys live in `.env.local` (git-ignored). Never print them.

## Branches, checks and merging

- `main` is the trunk. Branch from it, open pull requests against it, keep them small.
- The `CI` workflow (`.github/workflows/ci.yml`) runs on every pull request: `checks` (lint, `next typegen` + `tsc`,
  `db:migrate` if present, vitest with a PostgreSQL 18 service at `DATABASE_URL`, production build), `admin` (same for
  `admin/`) and `docker` (image builds, compose file is valid). Run the same locally before pushing:
  `npm run lint && npx next typegen && npx tsc --noEmit && npm test && npm run build`.
  The type check needs `next typegen` first, or `PageProps` is missing.
- Merge your own pull request once every check is green. Never skip or disable a test to get green.
- Tests that need PostgreSQL read `DATABASE_URL` and skip when it is unset.

## Containers

- `Dockerfile` builds one image for web, worker and migrations (Node 22 on Debian trixie: sherpa-onnx needs its newer
  libstdc++). Data lives in `/data` (`TALK_DATA_DIR`).
- Every merge to `main` pushes `ghcr.io/estifanos-neway/talk:main` and `:sha-<short sha>` (`image.yml`), plus
  `talk-postgres` from `infra/postgres/Dockerfile` when that exists. Images are built in GitHub Actions, never on a server.
- `compose.yml` (repo root) is the whole stack for a clean machine: `cp .env.example .env && docker compose --profile
  caddy up -d`, then open http://localhost. Services: `migrate` (one-off `npm run db:migrate`), `web`, `worker`,
  `postgres` and `caddy` (profile); audio falls back to `/data/store`. `TALK_ENV_FILE` picks the env file and
  `TALK_IMAGE` the image tag. The production stack, with Garage, is `infra/compose.yml`.
- The image keeps production dependencies only, so anything a runtime script needs must be in `dependencies`.

## Deployment

- Live at https://talk.estifanos.dev: Caddy (`/etc/caddy/Caddyfile`) proxies to `next start` on 127.0.0.1:3000, run by
  the `talk` systemd service. After code changes: `npx next build && sudo systemctl restart talk`.
- Sign-in: single password (`TALK_PASSWORD`); the desktop app uses `TALK_API_TOKEN`. Real data is in `~/.talk`.
- Admin dashboard: a separate app in `admin/` (own package.json, port 3300, own sign-in `TALK_ADMIN_PASSWORD`), meant
  for its own subdomain. It reads `~/.talk` read-only and shares no code with the site. See `admin/README.md`.
- Talk will move off `talk.estifanos.dev` to its own domain after release. Before touching DNS, addresses or redirects
  for that, follow `.claude/domain-move.md` (owner's steps vs Claude's steps; Linear TAL-40 and TAL-41).

## Audio storage

- All audio (voice clips, uploads waiting for a voice choice, spoken examples) goes through `src/lib/storage/`, never
  straight to disk. Production uses Garage (S3) in `infra/compose.yml`; with no `S3_ENDPOINT` it falls back to
  `<data dir>/store`. Keys live under `users/<userId>/...` so one prefix lists or deletes a person's audio.
  Setup, layout and tests: `infra/garage/README.md`. `npm run test:storage` (add `S3_*` to test against Garage).

## Keys on the server

- Production and staging keys live in `/etc/talk/talk.env` and `/etc/talk/staging.env` (root only). Never read them.
- To save a key you were given: `printf '%s' "$VALUE" | sudo talk-secret set NAME [--file staging]`. Check with
  `sudo talk-secret list` (names only) and, for Stripe, `sudo talk-secret check-stripe` (200 = works). It cannot read a
  value back and refuses live Stripe keys, which the owner places himself. Set up by `infra/server-secrets.sh`.

## Privacy policy, terms and consent

- The pages are `/privacy` and `/terms` (public, no sign-in). Their facts live in `src/lib/legal/`: retention numbers,
  the list of outside companies, the consent wording and the policy version. `docs/legal.md` explains how to use them.
- If your change sends personal data to a new outside service, keeps something longer, or collects something new,
  update `src/lib/legal/` and the pages in the same pull request and bump `POLICY_VERSION`.

## When something blocks you

Do not stop the run. If a permission check, a missing key or an account step blocks a task, file a Linear issue in team
Talkapp with the label "Needs Estifanos" (what is needed, the exact command or page, why), link it from your task, and
carry on with work that does not depend on it. Never work around a safety check.

## Testing on this VPS

- Headless Chromium + Playwright for the web UI; fake mic from a WAV file:
  `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<file.wav>`.
- Desktop app: Electron under `xvfb-run`, with PulseAudio null sinks as virtual mic / call audio.
- Runtime data lives in `~/.talk` (real) and `~/.talk-test` (tests), outside the project. Test server:
  `TALK_PASSWORD= TALK_DATA_DIR=~/.talk-test ANALYSIS_CACHE=1 npx next dev -H 127.0.0.1 -p 3100` (empty password = no
  sign-in, for screenshots). Only one `next dev` per project.
- Dev-server quirk: for ~10 seconds after `next dev` starts, the first page opened reloads repeatedly (Turbopack
  sends "restart" for a chunk while warming up). Wait it out before screenshots; production builds are unaffected.
- `ANALYSIS_CACHE=1` caches Azure and model results by audio hash in `<data dir>/cache/`, so repeated test runs cost nothing.
- Each real analysis costs a few cents (OpenAI) and uses Azure free-tier minutes (5 h/month). Keep test audio short.
