# A part that grows the region's box

A part that grows the region's box makes the earlier parts' tiles there longer, so their ground is fetched again before the part's own ([Adding a part](../../../docs/map/adding-a-part.md) gives the reason). Run these steps for each earlier part whose tiles the grown box reaches, `<earlier>` its key in `PARTS`:

1. Run `pnpm rt-index <earlier>`. Done when it writes `.research/<earlier>/index.json`.
2. Run `pnpm pick-lidar <earlier> --lots <lots> --write`, with the lots its manifest was picked from. `--write` keeps that part's manifest and appends only the tiles the grown box needs, so leave the manifest as it writes it. Done when it reports the holes left for the terrain chain.
3. If the tiles the box adds to the earlier part cross into Liguria, run `pnpm fetch-lig <earlier>` and, once for all the earlier parts, `pnpm fetch-istat --region lunigiana`. Then run `pnpm fetch-rt <earlier>`. Done when each fetch you ran has exited 0.
4. Run `pnpm pick-canopy <earlier> --write`, then `pnpm fetch-rt <earlier> canopy`, as the canopy's steps in [Adding a part](../../../docs/map/adding-a-part.md) say. Done when each has exited 0. Then take the next earlier part in `PARTS` order.

Run `pnpm fetch-osm` for the new part alone. Each earlier part's extract stays as pinned, and the new part's extract holds the ground the box adds to their tiles (`partGround`).
