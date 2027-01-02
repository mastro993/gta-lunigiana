# Pinned inputs and CI

`data/raw` is gitignored. `data/raw.lock.json` pins it (`src/tools/raw-lock.ts`), and CI builds the
maps from it. [Where the inputs are stored](inputs.md#where-the-inputs-are-stored) gives the reasons
(git cannot delta the deflated inputs; Git LFS's free tier has a bandwidth cap), and [Changing the
inputs](inputs.md#changing-the-inputs) the steps to change an input.

## The lock

**The lock** holds one entry per file in `data/raw`, by its `/`-separated path, sorted. A pinned
entry holds `sha256`, `bytes`, `asset` (`raw-YYYYMMDD/<path with / as .>`, or `raw-YYYYMMDD-2/…`
past the first release of a day), `from` when it was pinned to a contributor's fork (`owner/repo`,
by GitHub's rules for their names, so neither part can read as a flag or a path; see `pin-raw` and
`mirror-raw` below) and `source`. `mirror-raw` never writes the lock, so `from` stays once the
asset is mirrored, and `fetch-raw` asks `REPO` for the file before the fork. The
asset is named after the path the file was pinned at: a file moved since keeps its entry's fields
under its new path, and `fetch-raw` downloads it by the asset's name to that path, so a move
uploads nothing. The OSM extracts moved into `osm/`, one a part, that way: `osm/lucido.osm.gz` is
still `raw-20261030/lunigiana.osm.gz` and `osm/cesena.osm.gz` `raw-20261030/cesena.osm.gz`. A
fetched one, written by a fetch tool and not uploaded yet, holds the same without `asset` or `from`: its digest is of the
bytes the tool wrote, so `pin-raw` uploads those bytes and no others. `readLock` (Valibot) rejects
any other shape, a path with a part that starts with a dot (`..`, `.DS_Store`), an asset outside a
`raw-` release, a fork that is not `owner/repo` and an index its file does not hold. On disk the
lock is not one object of entries: the file holds four blocks, each item on a line, so that it
stays under the 1 MB a tracked file may take as the parts keep coming (one object of entries
passed it). `segments` holds
the steps of the sources, each cut before its `; then` (a DTM tile's source is the chain of every
fetch that gave it cells, and the tiles share most of their steps), `sources` each
distinct source as the indices of its steps, `tags` the releases, each a tag in `REPO` or
`owner/repo/` and the tag in a contributor's fork (two forks can pin on the same fresh tag, so the
fork goes with the release rather than with the tag alone), and `files`, sorted by path, each file
as `[sha256, bytes, source]`, the hash in base64url (43 characters where hex takes 64), with the release's index for a pinned one and, for an asset not
named after its path (the OSM extract of lucido), the asset's name after it. `writeLock` fills the
tables in the order of the files, so a re-pin's diff shows the files that changed and the indices
that follow a new source or release; a part adds its files and the steps of its tiles' new chains.
A release no entry names any more (a part's grown box fetched its files again, or a test region
went) stays published, and only an older lock fetches it.

## Sources

Each fetch tool calls `recordSource` for every file it writes (`fetch-rt` also for each file it
finds unchanged). `fetch-rt` gives the archive URL of the CTR sheet or section a file came from, and
of a DBT layer's comune and of the dated footprints with the EPSG:3003 box their records were cut to
(`…/DBT2K_045014_PONTREMOLI_…7z, the records whose box meets EPSG:3003 1568924,…`), the terrain's
sources (each `dtm/<i>_<j>.bin`, or a test region's `dtm.bin`, `dtm.json` and `dtm-src.bin`: the
manifests' archives, the land-cover request with the date when the surface model fills, the part's
OSM extract when the sea fills, and Emilia-Romagna's WCS when it does), and the WFS request with the
date for the land cover. `fetch-osm` gives every `/map` box, one a rectangle of its ground, and the
date (and, for a test region's buildings, "buildings only"), `fetch-rer` the WCS request, the
metadata URL, the land use's first page with the date and, for the canopy, CHMv2's tiles, `fetch-istat` its two archives' URLs, and
`fetch-lig` each layer's first page and each crop's request, each with the date; `fetch-rt` names
Liguria's crops among a terrain's sources when its chain takes them. A tile's file that held cells
keeps the source its entry recorded for them, and a fetch that adds cells to it writes its own after
it (`…; then, for the 15675 cells it lacked: …`, `writeTiles`), so a file never drops the source of
a cell it still holds; a fetch that adds it no cell leaves the file as it is, rather than rewrite it
with its sources' names in today's order, which would re-pin every file a grown box reaches whenever
the chain gains a source. An entry that already holds the file's bytes, pinned or fetched, stays as
it is; any other file becomes fetched. The entries pinned on 2026-10-30 say when the file entered
git (`in git since 2026-10-20 (66ae295)`) instead of a fetch date.

## `pnpm fetch-raw`

**`pnpm fetch-raw`** (`fetch-raw.ts`) hashes `data/raw`, then takes every pinned file that is
missing or has other bytes from the machine's [store](one-build-a-map.md#where-a-map-comes-from), or
else from its release asset's own URL, 48 at a time, and leaves the store holding every file the lock
pins. A file is read once for its hash: the checkout remembers it under the file's inode, size, time
of writing and ctime, as git's index does (`digestOfFile` in `file-digest.ts`, in
`node_modules/.cache`), and reads the file again when one of them moves, since `pnpm maps` checks
`data/raw` as it starts and twice a region it builds. A file cloned from the store is not read even
once: the store's entry is, before it is cloned, and the checkout remembers the clone by the entry's
hash (`knowDigest`). On Windows the virus scanner holds each new file for a scan at its first
reading, which was most of the CPU of a new checkout's first `pnpm maps`.

The release's URLs need no sign-in and count against no API limit, where `gh release download` spends one
of an account's 5,000 calls an hour on each file, and a fresh `data/raw` is thousands of them. Every
URL is under `REPO` (`mastro993/gta-lunigiana`, in `raw-lock.ts`), so a fork's clone fetches the same
files. A pin with `from` comes from `REPO` when its release of that tag serves the pinned bytes, else
from the fork (`assetUrls`), so a contributor's pull request builds in CI and in a reviewer's
checkout before it merges, and an upload `mirror-raw` cut short never breaks `main`. What a dropped
connection, a 429 or a 5xx cuts short goes again with backoff (`request` in `net.ts`). It checks each
file against its SHA-256 and size and moves them into place only when all match, so a mismatch fails
the run with `data/raw` unchanged; a store entry whose bytes went bad is dropped and downloaded
again. It reports
the fetched files and the files the lock does not list, and leaves them, or with `--prune` (CI's
way) deletes the unlisted ones before it downloads, so `data/raw` ends as the lock lists it; a
fetched file whose bytes `data/raw` no longer holds fails the run. A second run downloads nothing.
A `data/raw` from before a move still holds the file at its old path, which `fetch-raw` reports as
unlisted after fetching it to the new one, and which `pin-raw` refuses: move it there first
(`mkdir -p data/raw/osm; mv data/raw/lunigiana.osm.gz data/raw/osm/lucido.osm.gz` and
`cesena.osm.gz` under its own name), or delete it. The fetch tools' archives (`rt-cache.ts`) are
kept in the store too: in the OS's temporary directory, where they were, macOS purged them within
days.

## `pnpm pin-raw`

**`pnpm pin-raw`** (`pin-raw.ts`) pins to `REPO` when the signed-in account can push to it
(`.permissions.push` of `gh api repos/<REPO>`), else to that account's fork,
`<login>/gta-lunigiana`, which must exist and name `REPO` as its parent (`pinRepo`); each entry it
pins there carries `from`. Its tag is free in `REPO` and in the fork, so `mirror-raw` can make it
in `REPO`. It refuses while a file has no entry, a file's bytes differ from
its entry's (pinned, or fetched and since replaced), or an entry's file is gone (`planPin`, each
with its fix). Otherwise it copies the fetched files under their asset names, checks each copy
against its digest, and makes one prerelease per 1,000 of them, not marked latest: a draft with no
files (`gh release create --draft`), the files 20 at a time with 20 s between batches
(`UPLOAD_BATCH`, `UPLOAD_PAUSE`; `gh release upload`), and the draft published last
(`gh release edit --draft=false`). A batch GitHub refuses goes again after 1, 3 and 10 minutes
(`RETRY_WAITS`); when it never goes, the draft is deleted and nothing pinned. GitHub's secondary
rate limit (HTTP
403) refuses one call for hundreds of files, which is why the files go in paced batches. It writes
the lock after each release. The release notes carry each source's credit and licence
link and say the files are changed from their sources (`NOTES`).

## `pnpm mirror-raw`

**`pnpm mirror-raw`** (`mirror-raw.ts`, run by `.github/workflows/mirror-raw.yml` on every
push to `main` that changes the lock, or by hand from `main` to retry) copies the assets the lock
pins to a fork (`from`) and `REPO` lacks into `REPO`'s release of the same tag, made a prerelease
with `NOTES` when there is none, so the inputs outlive the fork. It runs `main`'s code on
`main`'s lock, so the merge is the review, and the pull request's code never runs with its write
token. It copies a fork release at a time, once every file it downloaded from it matches its
SHA-256 and size; a release that does not is skipped and named when the run fails at the end, so
one fork never holds back another's. It never replaces an asset, so a second run copies nothing.
`releaseAssets` reads each release's `isDraft` and its assets' `digest` and `state`: an asset whose
upload was cut short (its `state` not `uploaded`, or in a draft, which only the repository's
writers can download) is deleted and copied again, and a draft it uploads into is published.
`planMirror` refuses an asset `REPO` holds finished with other bytes under the lock's tag and
name (its fix: take `asset` and `from` out of the entry and run `pnpm pin-raw` again, which picks
a tag `REPO` lacks), and a copy that would take a release past 1,000 assets. Today a pin can
share a tag with another fork's, or with one `REPO` makes later the same day, since `pin-raw` sees
only `REPO`'s tags and the contributor's fork's: the copies then share the release, which is
harmless while their names differ (one name is one path, which the lock merge settles).

## CI

**CI** (`.github/workflows/ci.yml`, its jobs in [architecture.md](../architecture/checks.md#ci)): the
`raw` job fetches the raw inputs once a run, for the map builds and the map tests that read
`data/raw`: `terrain-seams.map-test.ts` (the terrain fetch-rt wrote), `trees.map-test.ts` (the
pinned canopy fetch-rt wrote), `pontremoli.map-test.ts`
(Pontremoli's DBT and the part's OSM extract), `sarzana.map-test.ts` (Sarzana's NC5, land use
and DTM crops fetch-lig wrote, and the terrain tiles fetch-rt wrote from them),
`coast-sea.map-test.ts` (the coast's isobaths), `canopy.map-test.ts` (the canopy's tiles),
`approaches.map-test.ts` (OSM's tags) and `build-reads.map-test.ts` (all the L's build reads). It restores the cache under the lock's hash, or
else `main`'s newest, runs
`pnpm fetch-raw --prune`, which deletes what the lock no longer lists and downloads only what
it adds, and hands `data/raw` to the other jobs as an artifact. `main` alone saves the cache, on a
miss, since every run reads `main`'s and a copy for each pull request would be 0.7 GB. The `plan` job looks each map up by its [key](one-build-a-map.md#the-key) among the
artifacts of the runs before (`runsHolding` in `ci-map.ts`); for one no run holds, the `maps` job
builds it on x64 (`.github/actions/map/action.yml`, `pnpm map --region`) while the `reproducible` job
builds it on an arm64 runner (`ubuntu-24.04-arm`) beside it, from the cut when a run holds that, and
the `keep` job compares the SHA-256s of the two builds, and only when they match keeps the map and
its cut under their keys, for 90 days, so a re-run checks a new key again. The hash is taken over the
map files gunzipped, then the overview's image data inflated (`node src/tools/png.ts <file>…` writes
each PNG's IDAT chunks inflated to stdout), in path order: another zlib compresses the same bytes
differently, so the compressed files would not match. Every job reads Node's version from
`.node-version`: the runner images update their Node 24 on their own schedules, and x64 and arm64
must agree on the key. An artifact serves every branch, where a cache a pull request's run saved was
its own alone. No run takes one from a fork's run, whose code could have put any file under the name,
but `main` when it deploys what that very run tested.

## Tests

`raw-lock.test.ts` checks the lock's form (that the lock in git is written back byte for byte, which
each step, source and tag appears once in, and each way it fails to read), `recordSource`,
`writeRaw` leaving a file that unpacks to the same bytes as it is and `dropRaw`, that git ignores
`data/raw` and the built maps, and that no tracked file is over 1 MB. `fetch-raw.test.ts` runs
against assets served from memory: a second fetch downloads nothing, nor does a second checkout with
the store, whose bad entry is fetched again, a file moved since it was pinned comes by its old
asset's name to its new path (the one at the old path reported and left), a download with other bytes
fails with `data/raw` unchanged, a fetched file replaced since is refused, and a fork's pin comes
from the fork until `REPO` holds it with the pinned bytes. `pin-raw.test.ts` runs against a fake
`gh`: an upload of 1,001 files takes two releases (`pin-raw.long-test.ts`), the release notes carry
`CREDITS.md`'s credits and licence links, `pinRepo` takes the fork only without push access and a
fork's pin takes a tag neither repository has and carries `from`; and `mirror-raw.test.ts` that a
mirror copies only what `REPO` lacks (nothing the second time), refuses an asset there with other
bytes and a release past 1,000 assets, remakes an upload cut short and publishes its draft, and
copies every fork release whose files match before failing on the others. `file-digest.test.ts`
checks that a file's digest is remembered until the file is replaced or written, its time of writing
put back or not, that a file it is told the digest of is not read, that one written as it was read
is read again, and that a record cut short counts as none. `map-key.test.ts` checks
every import form `mapInputs` follows, that it throws on the ones it cannot, that a map's key moves
with the lock's hashes, the parts' manifests and the code its programs run and with nothing else (a
comment, a type, an export no program reads, a file pinned to another release), that a bake's code
moves the map's key and not the cut's, that the build starts no program the key leaves out, that
none reads the game's state or what draws it, and that
no imported file calls a `Math` function or `**` that rounds differently on arm64 and x64.
`build-reads.map-test.ts` builds the L's cut and fails on any file it reads or module it loads that
the key does not cover. `store.test.ts`, `ci-map.test.ts` and `ci-plan.test.ts` check the store, the
download from CI and what a run takes from the runs before.
