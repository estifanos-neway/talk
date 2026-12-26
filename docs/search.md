# Being found through search

What search engines may show, and how a page gets there.

- **Hidden by default.** `src/app/layout.tsx` says noindex, so personal and sign-in pages stay out.
- **A page opts in** with `searchable({ path, title, description })` and a line in `SEARCH_PAGES`
  (both `src/lib/public-pages.ts`). A page people can open without a cookie also needs its path in `src/proxy.ts` (two places).
  `test/unit/search.test.ts` and `e2e/journeys/search.spec.ts` check that these agree.
- **Site address:** `SITE_URL` in `src/lib/legal/site.ts` feeds canonical addresses, `/sitemap.xml` and `/robots.txt`.
- **Caddy must not send `X-Robots-Tag`** for the live site (`infra/caddy/talk.caddy`); it overrides every page. Staging and
  the admin dashboard keep it. Site files are copied by `infra/bin/install-server`, **not** by `talk-deploy`.

Check the live site: `curl -sI https://talk.estifanos.dev/welcome | grep -i x-robots` prints nothing, and
`curl -s https://talk.estifanos.dev/sitemap.xml` lists the pages.

## Speaking guides

`/guides`, written in `src/lib/guides.ts`. A few useful pages, not many thin ones. They are reading that leads into the
normal start, never a second way to learn. Say only what Talk does today; no promised results, reviews or numbers. Change
`updated` when the words change. The button's label (`guides / <guide>`) shows on the admin dashboard who started from one.
