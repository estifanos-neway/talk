# Moving Talk to a new domain

Checklist for when Talk leaves `talk.estifanos.dev` for its own domain (owner's decision, 2026-11-29). The owner's page is the
"Talk Domain Move" artifact (https://claude.ai/artifact/9q8d1BcJJ6oGgRaoUTDrbk); Linear TAL-41 (owner's steps) and TAL-40 (Claude's steps). Regenerate this file and the
page from `build.py` in the project files folder `domain-move/` rather than editing both by hand.

Rules: the owner's steps wait for the owner. Never ask for or handle keys in chat; secrets go on the server with sudoedit.
Deleting DNS records or the old domain waits for the owner. The old address keeps redirecting for at least a year.

## Owner's steps (in order)

### Before
- [ ] Choose and buy the new domain, with auto-renew on (15 min). Then tell Claude the name in the project chat. Everything else waits for this.
- [ ] Add the domain to Cloudflare and change the nameservers at the registrar (15 min + wait). Free plan. The nameserver change can take up to a day to spread, so do it a few days ahead.
- [ ] Give the server a Cloudflare token for the new domain (5 min). DNS edit only, for the new domain and estifanos.dev, saved to the token file on the server. Claude never sees it.

### Prepare
- [ ] Google sign-in: add the new addresses to the Talk sign-in client (10 min). New origins and redirect addresses for the site and staging, the domain under authorized domains, new home, privacy and terms links. Keep the old ones for now.
- [ ] Resend: add the new sending domain (10 min). Paste the DNS records it shows in the project chat (they are not secret), then click Verify once Claude has added them.
- [ ] Pick the support address and turn on Cloudflare Email Routing (10 min). For example hello@ the new domain, forwarded to your inbox. Used on the legal pages and as the reply-to on emails.
- [ ] Stripe: add a webhook on the new address and update the links in settings (15 min). Same events as the old one. Put its new signing secret on the server with sudoedit. Update website, support and privacy links.

### Switch day
- [ ] Pick the switch day (1 min). A quiet day. Claude does the switch itself and tells you when it is done.
- [ ] UptimeRobot: point the monitor at the new address (5 min). Keep a second monitor on the old address for a month, so a broken redirect is noticed.

### After
- [ ] Google Search Console: add the new domain and use Change of address (15 min). Only if the site is open to search engines by then. Today every page says do not index. Claude adds the TXT record.
- [ ] Approve the new app builds, if the apps are published by then (10 min). The signed desktop app and phone apps need a new build with the new address.
- [ ] After 30 quiet days, remove the old Google addresses and the old Stripe webhook (10 min). Claude tells you when traffic on the old address has dropped to almost nothing.
- [ ] Keep estifanos.dev renewing and its Talk records in place for at least a year (0 min). Old links, emails and installed apps still point there. Removing it is a delete, so it waits for you anyway.

## Claude on the server

- [ ] **Domain and DNS:** Widen the DNS helper to the new domain. talk-dns only accepts names under talk.estifanos.dev today.
- [ ] **Domain and DNS:** Add the records: the domain, www, admin and staging. Same setup as the current ones, pointing at this server.
- [ ] **Web server and addresses:** New Caddy sites for the domain, www, admin and staging. Certificates come automatically once DNS points here. www goes to the plain domain.
- [ ] **Web server and addresses:** Set the site address setting to the new domain and restart. One setting feeds sign-in, email links, Stripe return links and the admin dashboard's link to the site.
- [ ] **Web server and addresses:** Allow the new address in the audio store's browser rules. So voice clips keep playing on the new address.
- [ ] **Sign-in and guests:** Accept both addresses for sign-in during the switch. Old address listed as trusted for a few weeks, then removed.
- [ ] **Email:** Add the email records from Resend. SPF, DKIM, DMARC and the return path, so mail lands in the inbox and not spam.
- [ ] **Monitoring and search:** Update the server agent's checks and rulebook. Health checks, alerts and the permission note all name the domain.
- [ ] **Monitoring and search:** Run the smoke test on switch day. Email sign-up, Google sign-in, a password reset email, a Stripe payment and its webhook, a desktop upload, the admin dashboard.
- [ ] **Monitoring and search:** Watch the logs for 48 hours, then weekly for a month. Sign-in errors, failed webhooks, and how much still arrives on the old address.

## Claude in the code

- [ ] **Web server and addresses:** One setting for the address, no hardcoded domain. Today the old name is written into the desktop app, the phone app, the admin setup files and the docs.
- [ ] **Web server and addresses:** A check that fails if the old name appears anywhere else. Only the redirect rules may mention it.
- [ ] **Sign-in and guests:** Carry guests and signed-in people across. The first visit to the old address hands the browser over to the new one, so nobody loses guest data or gets signed out.
- [ ] **Email:** Build every link in emails from the setting. Sign-up check, password reset, daily reminder.
- [ ] **Payments:** Build Stripe return links from the setting. After payment, after cancel, and back from the billing page.
- [ ] **Desktop and phone apps:** Desktop app: new default address, and old installs move themselves. When an installed app is told the address moved, it saves the new one.
- [ ] **Desktop and phone apps:** Phone app shell: new address and offline page. Only needs a new build if the phone apps are published.
- [ ] **Monitoring and search:** Canonical address, sitemap and search settings on the new domain. Pages name the new address as their own, so search moves cleanly.
- [ ] **Docs and legal pages:** Privacy policy and terms: new domain and support address.
- [ ] **Docs and legal pages:** Repo docs, ops instructions and project memory. CLAUDE.md, admin setup, server agent rulebook and this checklist.

## Old address keeps working

- [ ] **Domain and DNS:** Kept for at least a year. It costs nothing extra, since estifanos.dev is yours anyway.
- [ ] **Web server and addresses:** Pages send people to the same page on the new address. Permanent redirect, keeping the path and query. Bookmarks, shared links and home-screen icons keep working.
- [ ] **Web server and addresses:** admin and staging on the old name redirect too.
- [ ] **Sign-in and guests:** Links in emails already sent keep working. Sign-up checks and password resets open on the new address.
- [ ] **Payments:** The old Stripe webhook stays on for 30 days. Catches anything Stripe retries against the old address.
- [ ] **Desktop and phone apps:** Uploads and the app's connections keep working. Passed through with the method and body kept (not a plain redirect, which turns an upload into an empty request).

## Where the old name is hardcoded today (branch phase-1-web-practice)

- `desktop/src/settings.js` (`DEFAULT_SERVER`); installed copies also saved it in their own settings
- `mobile/capacitor.config.js` (`server.url`), `mobile/www/index.html`, `mobile/www/offline.html`
- `admin/deploy/Caddyfile.snippet`, `admin/deploy/talk-admin.service` (`TALK_SITE_URL`), `admin/README.md`
- `CLAUDE.md` and docs; `talk-dns` (`ZONE`, `ROOT`) and the autoMode environment note from `infra/server-permissions.sh`
- Planned in the run: Better Auth base URL and trusted origins, Google OAuth origins and redirects
  (`/api/auth/callback/google`), Resend sending domain, Stripe webhook and return URLs, UptimeRobot monitor, staging name

## Technical notes

- Old pages: 301 to the same path and query on the new domain. Old `/api/*`: 308 or a straight proxy, never 301/302,
  so uploads and webhooks keep their method and body.
- Cookies belong to a host, so guests and sessions are lost unless handed over: on the first old-address visit, issue a
  short-lived signed one-time link to the new address that re-creates the session or guest identity there. Guest data
  must never be stranded (product rule: guests are normal users whose data is kept).
- `SITE_URL` in `src/lib/legal/site.ts` is the address of the link preview picture, every canonical address, the sitemap and
  robots.txt: change it with the domain (docs/search.md).
- Keep the old origin trusted for sign-in during the switch, then remove it after 30 days.
- Smoke test: email sign-up, Google sign-in, password reset mail, Stripe payment and webhook, desktop upload via old and
  new address, admin opens, clips play.
