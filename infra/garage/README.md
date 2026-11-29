# Garage: the audio store

Talk keeps voice clips, uploads waiting for "Which voice is yours?" and spoken example sentences in
[Garage](https://garagehq.deuxfleurs.fr/), a small self-hosted S3-compatible store, running as the `garage` service in
`infra/compose.yml` (image `dxflrs/garage:v2.5.0`, the production stack). The app talks to it over the S3 standard (`src/lib/storage/`), so it could move to any S3 service by
changing the `S3_*` settings.

## Layout in the bucket

| Key | What | Kept |
| --- | --- | --- |
| `users/<userId>/clips/<sessionId>/<n>.mp3` | the person's voice around moment n | until the person or recording is deleted |
| `users/<userId>/clips/<sessionId>/w<n>.mp3` | single words for the accent check | same |
| `users/<userId>/uploads/<sessionId>.pcm` | an upload waiting for a voice choice | deleted after analysis, or after 24 hours |
| `shared/tts/<hash>.mp3` | spoken example sentences (same for everyone) | always (regenerating costs money) |
| `cache/<namespace>/<hash>.json` | development cache, `ANALYSIS_CACHE=1` only | never in production |

Everything a person owns is under `users/<userId>/`: `listUserAudio`, `userAudioBytes` and `deleteUserAudio` in
`src/lib/storage/index.ts` work on that one prefix (export, limits, account deletion). User ids are Better Auth's text
ids; until accounts exist the built-in user is `owner` (`src/lib/user.ts`).

## Privacy

The bucket is private. Browsers get audio only from signed-in routes (`/api/sessions/<id>/clips/<n>`, `word-clips`,
`/api/speech`), which answer with a redirect to a link signed for 5 minutes when `S3_PUBLIC_ENDPOINT` is set, or stream
the bytes themselves when it isn't. An unsigned or expired link gets 403. CORS on the bucket allows GET from any origin
(needed because the waveform view fetches the audio after the redirect); without a valid signature that opens nothing.

## Setting up a node

1. Secrets (save on the server with `sudo talk-secret set NAME`, never in the repo):
   `GARAGE_RPC_SECRET` (`openssl rand -hex 32`), `GARAGE_ADMIN_TOKEN` (`openssl rand -hex 32`),
   `S3_ACCESS_KEY_ID` (`echo GK$(openssl rand -hex 12)`), `S3_SECRET_ACCESS_KEY` (`openssl rand -hex 32`).
   Plus `S3_ENDPOINT=http://garage:3900`, `S3_BUCKET=talk-audio`, `S3_REGION=garage` for the app.
2. `docker compose -f infra/compose.yml up -d garage`
3. `COMPOSE_FILE=infra/compose.yml infra/garage/init.sh` (or `infra/garage/init.sh <container>`) with the `S3_*` values in the environment (and `S3_ENDPOINT=http://127.0.0.1:3900` so it can
   set CORS from the host). It assigns the node, imports the app key, creates the bucket and sets CORS. Safe to re-run.
4. For direct playback links, route a host name to Garage's port 3900 (e.g. `audio.talk.estifanos.dev` in Caddy) and set
   `S3_PUBLIC_ENDPOINT` to it. Without that, audio streams through the app, which also works.
5. Existing audio from the old folders: `node scripts/move-audio-to-store.mjs` (copies only; `--dry-run` first).

Data lives in the `garage-meta` and `garage-data` volumes. Back up both (metadata snapshots every 6 hours land in
`garage-meta/snapshots`). The 26 MB voice model is not in the store: it stays a file in the data dir or image.

## Tests

`npm run test:storage` runs the store tests against a folder, and against S3 too when `S3_ENDPOINT` is set. CI runs them
against a fresh Garage node in `.github/workflows/storage.yml`. Locally:

```bash
export GARAGE_RPC_SECRET=$(openssl rand -hex 32) GARAGE_ADMIN_TOKEN=$(openssl rand -hex 32)
docker run -d --name garage-dev -p 127.0.0.1:3900:3900 -e GARAGE_RPC_SECRET -e GARAGE_ADMIN_TOKEN \
  -v "$PWD/infra/garage/garage.toml:/etc/garage.toml:ro" dxflrs/garage:v2.5.0
export S3_ENDPOINT=http://127.0.0.1:3900 S3_PUBLIC_ENDPOINT=http://127.0.0.1:3900 S3_BUCKET=talk-audio-dev \
  S3_ACCESS_KEY_ID=GK$(openssl rand -hex 12) S3_SECRET_ACCESS_KEY=$(openssl rand -hex 32)
infra/garage/init.sh garage-dev && npm run test:storage
```
