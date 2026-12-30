# Repeat visits

A returning player's start downloads almost nothing: a service worker keeps the hashed files (the
map, its tiles, the scripts and styles) in Cache Storage and answers them from there, whatever the
browser's HTTP cache has dropped (issue #181; the 8 MB start came over the wire again once Cloudflare's
`max-age=14400` lapsed, and every tile streamed during play on each visit).

## Built with the page

`vite.config.ts` adds the plugin in `src/tools/vite-sw.ts`, which after a production build bundles
`src/cache/sw.ts` into `dist/sw.js`, beside `index.html`: a worker controls only the folder it sits
in, so under the project path of GitHub Pages (`pnpm build --base=./`) it must not go in `assets/`.
The build's hashed files (everything under `assets/`) are written into it, each beside the SHA-256
of the bytes the build wrote (base64, read back from `dist/`), so any deploy that changes a file
changes `sw.js`, which is how the browser finds the new worker. The dev server has no worker, and
`boot.ts` registers none there.

## The rules

**The rules** (`src/cache/assets.ts`, tested in Node with a fake storage). A plain GET, with no
query and no `Range`, of a file this deploy lists is answered cache-first: from the cache when it
holds the file and the file's bytes match their digest, else from the network, stored behind the
answer when it is a 200 whose bytes match. Everything else (`index.html`, `sw.js`, other origins,
a file the deploy does not list) goes to the network as it does without a worker. A full or
refused storage (`QuotaExceededError`, a private window, a failed `caches.open`) falls back to
the network for that request, so the game loads as it does without the worker; so does a browser
that cannot register one (`keepAssets` in `src/cache/register.ts` logs a warning and goes on).

## A new deploy

The worker calls `skipWaiting` and `claim`, so the first visit after a deploy already runs on the
new rules, and on activating it deletes the stored files of its scope that its own list lacks: the
old map, the old scripts, tiles whose bytes changed. Files the two deploys share stay (a tile no
build changed keeps its hash). The cache is one for every deploy (`CACHE`), and another path on the
same origin is left alone (only URLs under the worker's scope go). `index.html` is never stored, so
a visit finds the new deploy's file names.

## The first visit

The page is not controlled by a worker yet, so the worker sees none of what it downloaded. After the
first frame (a cold start does not wait on any of this) `keepAssets` registers `sw.js` and, once it
is active, posts the URLs the page loaded (Resource Timing; `keepMessage` and `urlsToKeep` in
`src/cache/keep.ts`); the worker stores each of those it
lists that its cache lacks, fetching with `cache: "force-cache"`, which the HTTP cache answers when
it holds the file (it has just downloaded it): in the common case no byte is downloaded twice. Where
it does not (a browser that keeps nothing in its HTTP cache), the files come over the wire once more
after the first frame.

## A bad stored file: the bytes are checked

A hashed name repeats only for the same bytes, but a stored copy can still be damaged: cut short (at
a statement, so a script still parses), a captive portal's page, a garbled disk, a script that
throws when it runs. Each of those once left a start stuck on "Loading" with no Retry, and a fix
that notices a failure after it happened cannot tell them all. So the worker checks the bytes
themselves, with `crypto.subtle.digest` against the digest the build baked in beside the name
(`checked` in `src/cache/assets.ts`):
- before it stores a file (a network answer, or a first-visit file `keep` fetches): a file whose
  digest differs is not stored;
- before it serves a stored file: a copy whose digest differs is deleted, and the network
  answers (stored behind the answer if that matches). A network answer that does not match is
  passed on unstored, as the browser would without the worker, and the entry stays deleted.
A stored copy must also have status 200, and what is stored and served is rebuilt from the
checked bytes with status 200 and the type the file's name gives (`typeOf`: `.js`, `.css`, `.png`,
`.bin`), never the status or headers stored with them: a CDN's one answer with the right bytes and
a wrong `Content-Type` once unstyled every visit, and a stored 404 or 500 once kept a tile from
ever arriving. A copy that cannot be read counts as a mismatch. No bad copy reaches the page,
whatever damaged it, so a bad stored file costs nothing, not even a failed start; it is fetched
again once. For a failure outside the cache (a bug, a broken deploy) the failed start
deletes the worker's whole cache with `dropAssets` (`src/cache/drop.ts`: `caches.delete`, never
throwing where the storage is missing, blocked or refuses) once the card shows the error, and so
does the inline script in `index.html` when a script does not load, so the reload (Retry, or the
player's own) no longer reads the worker's copies and stores the files again. That drop is a last
resort and has a cost: the files come over the wire once more, unless the browser's HTTP cache still
holds them. The drop does not clear that cache, so a bad 200 answer kept there can come back until
its `max-age` ends (a year, by the Cloudflare rule below) or the player does a hard reload, which
skips it. A network that answers with other bytes for a file
(a proxy that rewrites it) gets the file passed on and never stored: the game loads as without the
worker, and starts cold.

## A lost connection keeps the files

A start that failed because a map file's download got no answer, or its body broke off
(`ConnectionError` in `src/stream.ts`), drops nothing: the retry needs every stored file. With one
0.49 MB start tile missing (evicted, or changed by a deploy) and the connection lost as the start
asked for it, the retry downloaded 0.491 MB and was ready in 4.3 and 4.7 s, where the drop made it
4.999 MB and 7.8 and 8.4 s (production builds, headless Chrome with software WebGL on a 4-core
container, 1.5 MB/s and 100 ms, the server sending `no-store`, 2026-12-25, two runs each,
alternating). Within the `max-age` of the first download the browser's own HTTP cache still answers
and the drop costs less. Every other failure drops as before: an HTTP error; bytes that arrive whole
and are wrong (cut short, garbled, a captive portal's page), whose gunzip fails with a `TypeError`
like a lost connection's, so `gunzipped` notes the body's own error; and a script that does not
load, for a lost connection too, as a browser says the same of a script it refuses. No stored file
can be behind a `ConnectionError`: the worker answers from the network whatever the storage holds or
refuses to do, so the page's request fails only when the network's does
(`src/cache/__tests__/assets.test.ts` tries each kind of bad copy; `src/__tests__/stream.test.ts`
that bytes which arrive whole and are wrong never read as one). Should that ever prove wrong, the
files are still not kept for good: only the first failure in a row keeps them. A failed start leaves
a mark in `localStorage` (`gta-lunigiana/start-failed`), which a retry in another tab finds too; the
first frame clears it (`started`), and a start that fails while it is there, or where the browser
blocks its storage, drops the files whatever the error. In a long outage Retry does not count as a
second failure: `index.html` is never stored, so the browser shows its own no-connection page and
the game does not start.

## What it does not do

It stores only what the player loads: the whole of Lunigiana's tiles and the overview pictures (4.8
and 7.4 MB) come to about 150 MB if a player visits every part, and a browser's quota may stop the
storing sooner (silently: the game then downloads as before). Safari deletes a site's
script-writable storage, Cache Storage included, after 7 days without a visit, so there a returning
player after a longer pause downloads again. No offline play, no install.

`pnpm perf <url> --warm` measures it: it clears the origin's storage, loads the page once, waits
until Cache Storage holds every hashed file that load fetched, loads it again (the browser's HTTP
cache stays off, so only the worker can answer) and reports the second load. Resource Timing
reports 0 bytes for a file the worker fetched on the page's behalf, so the bot attaches to the
worker and adds its own requests that ended before the first frame; it fails when the worker does
not control the second load. The warm budget is under 0.5 MB before the first frame (the document
and nothing else, on 2026-12-11: 0.003 MB, against 8.0 MB cold); the cold start's first frame
is not held on a warm one, and the frames and the heap are.

The byte check costs a warm start nothing it can be told from: the worker reads each stored file
once and digests it (SHA-256, `crypto.subtle`) before answering. On 2026-12-11 the 6.1 MB global
map took 1.8 ms to read and 2.4 ms to digest on a Mac, and the 16 start files (9.2 MB) 3.8 and 3.3
ms; with the page's CPU slowed 4× (the worker's thread cannot be slowed through CDP, so this reads
the same files from the page) 21.7 and 13.9 ms. Three alternating `pnpm perf --warm` runs of this
build and of the one before the check read the phone's first frame 3.42 s against 3.42 s (3.36–3.45
against 3.38–3.42, at a load average of 5), and 0.01 MB downloaded; two earlier sets of three, at a
load average of 4–8, differed by −0.01 to +0.13 s with the order of the pair, which is the
machine's noise. The worker serves the stored response itself (the digest reads a clone of it),
so DevTools still reports a hit as answered from Cache Storage.
`node src/tools/cache-deploy.ts <old-dist> <new-dist>` checks a deploy: it serves the first build,
visits it until the worker keeps its files, swaps the served folder for the second (a build whose
map has other bytes, so another hash) and visits again, and fails unless the new map was loaded,
the old deploy's files left the cache and the files the two share stayed.

**The Cloudflare rule.** The hashed files never change, so the browser may keep them for a year without
asking. The site's Cloudflare zone, `fedemas.dev`, has a Response Header Transform Rule (Rules,
Overview) that says so since 2026-12-30: when
`http.host eq "gta-lunigiana.fedemas.dev" and starts_with(http.request.uri.path, "/assets/") and http.response.code eq 200`,
Set static the header `Cache-Control` to `public, max-age=31536000, immutable`. The host is in the
expression because a rule covers every site of the zone, and the status because a browser would
else keep a 404 for a year too (a file asked for in the middle of a deploy). Set static replaces the header, where Add
static leaves Cloudflare's `max-age=14400` beside the new one. The rule changes what the browser is
told, not Cloudflare's own caching (which it does not influence), and that is what is wanted here. It
must never match `index.html` or `sw.js`: the page must find the new deploy's names, and the browser
must find a new worker. `curl -sI https://gta-lunigiana.fedemas.dev/assets/<any hashed file>` shows one
`cache-control` line, the year's, and a name that does not exist shows a 404 without it.
