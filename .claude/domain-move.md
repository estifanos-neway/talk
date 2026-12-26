# Moving Talk to a new domain

Checklist for when Talk leaves `talk.estifanos.dev` for its own domain (owner's decision, 2026-11-29). The owner's page is the
"Talk Domain Move" artifact (https://claude.ai/artifact/9q8d1BcJJ6oGgRaoUTDrbk); Linear TAL-41 (owner's steps) and TAL-40 (Claude's steps). Regenerate this file and the
page from `build.py` in the project files folder `domain-move/` rather than editing both by hand.

Rules: the owner's steps wait for the owner. Never ask for or handle keys in chat; secrets go on the server with sudoedit.
Deleting DNS records or the old domain waits for the owner. The old address keeps redirecting for at least a year.

## Owner's steps (in order)

### Before
- [ ] Choose and buy the new domain, with auto-renew on (15 min). Then tell Claude the name in the project chat. Everything else waits for this.
- [ ] Add the domain to Cloudflare and change the nameservers at the registrar (15 min + wait). Not needed when the domain is bought at Cloudflare. Otherwise: free plan, and the change can take up to a day to spread.
- [ ] Give the server a Cloudflare token for the new domain (5 min). DNS edit only, for the new domain and estifanos.dev, saved to the token file on the server. Claude never sees it.

### Prepare
- [ ] Google sign-in: add the new addresses to the Talk sign-in client (10 min). New origins and redirect addresses for the site and staging, the domain under authorized domains, new home, privacy and terms links. Keep the old ones for now. Then press Publish app: until then only the owner can sign in with Google.
- [ ] Resend: add the new sending domain (10 min). Paste the DNS records it shows in the project chat (they are not secret), then click Verify once Claude has added them.
- [ ] Pick the support address and turn on Cloudflare Email Routing (10 min). For example hello@ the new domain, forwarded to your inbox. Used on the legal pages and as the reply-to on emails.
- [ ] Turnstile: add the new domain and staging to the widget's hostnames (2 min). In the Cloudflare dashboard, Turnstile, the Talk widget. Without it the bot check refuses every sign-up on the new address. Keep the old names.
- [ ] Stripe: update the website, support and privacy links (5 min). The webhook is made by the worker. Only if STRIPE_WEBHOOK_SECRET is set on the server: replace it with the new endpoint's signing secret.

### Switch day
- [ ] Pick the switch day (1 min). A quiet day. Claude does the switch itself and tells you when it is done.
- [ ] UptimeRobot: point the monitor at the new address (5 min). Keep a second monitor on the old address for a month, so a broken redirect is noticed.

### After
- [ ] Google Search Console: add the new domain and use Change of address (15 min). The old address is already there; keep it, Change of address needs it. Claude adds the TXT record. Submit the sitemap.
- [ ] Approve the new app builds, if the apps are published by then (10 min). The signed desktop app and phone apps need a new build with the new address.
- [ ] After 30 quiet days, remove the old Google addresses and the old Stripe webhook (10 min). Claude tells you when traffic on the old address has dropped to almost nothing.
- [ ] Keep estifanos.dev renewing and its Talk records in place for at least a year (0 min). Old links, emails and installed apps still point there. Removing it is a delete, so it waits for you anyway.

## Claude on the server

- [ ] **Domain and DNS:** Widen the DNS helper to the new domain. talk-dns only accepts names under talk.estifanos.dev today.
- [ ] **Domain and DNS:** Add the records: the domain, www, admin and staging. Same setup as the current ones, pointing at this server.
- [ ] **Web server and addresses:** New Caddy sites for the domain, www, admin and staging. Certificates come automatically once DNS points here. www goes to the plain domain.
- [ ] **Web server and addresses:** Set BETTER_AUTH_URL to the new domain (site, then staging) and restart. talk-secret set BETTER_AUTH_URL --replace. It feeds sign-in, email links, Stripe return links and the admin dashboard's link to the site.
- [ ] **Sign-in and guests:** Accept both addresses for sign-in during the switch. Old address listed as trusted for a few weeks, then removed.
- [ ] **Email:** Add the email records from Resend. SPF, DKIM, DMARC and the return path, so mail lands in the inbox and not spam.
- [ ] **Monitoring and search:** Update the server agent's checks and rulebook. Health checks, alerts and the permission note all name the domain.
- [ ] **Monitoring and search:** Run the smoke test on switch day. Email sign-up, Google sign-in, a password reset email, a Stripe payment and its webhook, a desktop upload, the admin dashboard.
- [ ] **Monitoring and search:** Watch the logs for 48 hours, then weekly for a month. Sign-in errors, failed webhooks, and how much still arrives on the old address.

## Claude in the code

- [ ] **Web server and addresses:** Run scripts/move-domain.mjs with the new name and merge the result. Writes the name into the site, apps, web server files and docs. Built and tested before the name was chosen. Merge and deploy it together with the setting.
- [ ] **Desktop and phone apps:** New desktop release and phone builds. Installed ones keep working on the old address; new ones keep their sign-in.
- [ ] **Docs and legal pages:** Read the changed privacy policy, terms and docs once. The contact address becomes hello@ the new domain.
- [ ] **Docs and legal pages:** Update project memory and the marketing links in planned posts.

## Old address keeps working

- [ ] **Domain and DNS:** Kept for at least a year. It costs nothing extra, since estifanos.dev is yours anyway.
- [ ] **Web server and addresses:** Pages send people to the same page on the new address. Permanent redirect, keeping the path and query. Bookmarks, shared links and home-screen icons keep working.
- [ ] **Web server and addresses:** admin and staging on the old name redirect too.
- [ ] **Sign-in and guests:** Links in emails already sent keep working. Sign-up checks and password resets open on the new address.
- [ ] **Payments:** The old Stripe webhook stays on for 30 days. Catches anything Stripe retries against the old address.
- [ ] **Desktop and phone apps:** Uploads and the app's connections keep working. Passed through with the method and body kept (not a plain redirect, which turns an upload into an empty request).

## How the move works (built 2026-12-26)

- `src/lib/site-address.ts` lists the addresses Talk had before. They do nothing while `BETTER_AUTH_URL` names the old
  address; the moment it names a new one, pages on the old address hand people over. Going back is the same setting.
- Pages on the old address: 301 to the same path for visitors. Someone with a session (guests too) goes through
  `/api/moved`, which carries the session over with a one-time token. `/api/*` keeps answering there, so uploads,
  webhooks and email links already sent work. Caddy must therefore keep proxying the old name, not redirect it.
- Phone apps already installed stay on the old address. A build for the new one fetches its sign-in from the old one once.
- `SITE_URL` in `src/lib/legal/site.ts` is built into the pages (canonical addresses, sitemap, previews);
  `scripts/move-domain.mjs <domain>` changes it and every other place.
- Tests: `test/unit/site-address.test.ts`, `test/unit/move-domain.test.ts`, `e2e/journeys/moved.spec.ts`.

## Order on switch day

1. DNS for the domain, www, admin and staging; email records verified in Resend; Google and Turnstile know the new names.
2. Run the script, merge, copy the Caddy files (`infra/bin/install-server`; `talk-deploy` does not) and check certificates.
3. Staging first: its `BETTER_AUTH_URL`, deploy, sign in on it.
4. Production: `BETTER_AUTH_URL`, `EMAIL_FROM` if it is set, `BETTER_AUTH_TRUSTED_ORIGINS` and `TALK_PUBLIC_URL` if set, deploy.
5. Smoke test: email sign-up, Google sign-in, password reset mail, Stripe payment and webhook, desktop upload via old and
   new address, admin opens, clips play, an old link opens the same page.
