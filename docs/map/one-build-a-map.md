# One build a map

A map is built once for its inputs, on whichever machine first needs it.

## The key

A map's **key** (`mapKeys` in `src/tools/map-key.ts`) hashes what decides its bytes: the code of the
build's programs, the raw lock's paths and SHA-256s, any file `data/raw` holds past the lock, what the
parts' manifests say (`data/parts`, which the build reads for the 1:10 000 sections' reach), the region
and V8's version. A program's code is the bundle Rolldown makes of it (`src/tools/code-key.ts`),
tree-shaken and minified, with the npm code it runs, so a comment, a type, a formatting, a script in
`package.json` or an export the build never reads leaves the key as it is, and a file the build only
imports for one constant moves it with that constant alone. Rolldown keeps every statement it cannot
prove free of effects, so a key can move when the map does not, never the other way round; the tests
refuse an import
it cannot follow (`map-key.test.ts`). What a bake imports holds neither the game's state nor
anything that draws ([What a bake reads](../standards/map.md#every-map-change)): a shader or a state
field in a bake's program would rebuild every map, here and twice in CI, for the same bytes.

## Where a map comes from

`pnpm map` and `pnpm maps` bring `data/raw` to its lock ([Pinned inputs and CI](raw-inputs.md)), then
for each map take the first of:

1. the one in the checkout, when its stamp carries the key;
2. the **store**'s (`src/tools/store.ts`): `~/.cache/gta-lunigiana`, or where `GTA_LUNIGIANA_STORE`
   says (set empty, there is none), which every checkout of the machine shares and outlives. A copy
   costs no disk where the file system clones (APFS, btrfs, XFS), and writing it leaves the store's as
   it is;
3. CI's, when the GitHub CLI is signed in (`downloadMap` in `src/tools/ci-map.ts`);
4. a build, which the store then keeps. `--force` goes straight here.

The store keeps the entries used last (`KEPT`); any of it can be deleted.

## A build's kept pieces

A build is itself in kept pieces: the cut under a key of its own, of its programs and the inputs, and
each baked table under its module's code, the code that carries it from the cut to the store
(`BAKE_CARRIERS`), V8's version and what the cut holds (`cutHash`: its global file and tiles, not
the whole vectors' own file, whose bytes V8 writes differently from one build of a cut to the next).
So a change to the lamps'
code bakes the lamps again on the kept cut, and a change to the terrain's, or to another region's
inputs, that leaves what the cut holds as it was bakes nothing. A map is put in place whole once its
build has ended, so a build that
fails leaves the checkout's map as it was. The code and the inputs are read as the build runs, so it
works the key out again at its end and refuses a map whose inputs changed under it.
