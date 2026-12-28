// Which buildings stood in 1954, by Regione Toscana's dated footprints ("Periodizzazione dei sedimi
// edilizi", data/raw/rt/sedimi/<part>, written by fetch-rt.ts, EPSG:3003): the building footprints of
// the CTR of 1987–2000, each marked with whether it stands on the flights and maps of several years
// (docs/map.md, "Sources"). They are older drawings than the footprints the map draws and share no id
// with them, so a building takes the age of the footprints over it.
import { staticGrid } from "../sim/collide.ts"
import { gaussBoagaToLatLon } from "./crs.ts"
import { polygonsOf } from "./ctr.ts"
import { type P, ringBox, TERRAIN_BOX, toLocal } from "./geometry.ts"
import { coveredShare, type Footprint, SAME } from "./overlap.ts"
import { readShp } from "./shp.ts"

/** A dated footprint, in local metres. */
interface DatedFootprint extends Footprint {
  /** Whether it stood in 1954. */
  readonly stood: boolean
}

/**
 * What `ofc1954`, a footprint's match on the GAI flight of 1954–56, says of it: 1 stands there; 0
 * matches nothing, 2 is new on the ground of a building since gone, 3 new on open ground. The others
 * say nothing: 8, of no known period, and 9, where the flight is missing or unreadable.
 */
const STOOD: Readonly<Record<string, boolean>> = { "0": false, "1": true, "2": false, "3": false }

const local = ([e, n]: readonly [number, number]): P => toLocal(...gaussBoagaToLatLon(e, n))

/** The dated footprints in `files` (`sedimiFile`) that say whether they stood, clipped to `box`, one two parts' files hold read once. */
export const readDatedFootprints = (
  files: ReadonlyArray<string>,
  box = TERRAIN_BOX,
): Array<DatedFootprint> => {
  const read = new Set<string>()
  return files.flatMap((file) =>
    readShp(file).flatMap((rec) => {
      const stood = STOOD[rec.attrs.ofc1954!],
        id = rec.attrs.pk_uid!
      if (stood === undefined || read.has(id)) return []
      read.add(id)
      return polygonsOf(rec, local, box).map(([outer, ...holes]) => ({
        stood,
        outer: outer!,
        holes,
      }))
    }),
  )
}

/**
 * Whether a building stood in 1954, by the `dated` footprints over it: as those over the greater part
 * of it did, where they cover half its ground or more together. Undefined where they cover less: the
 * layer leaves out the small minor buildings and what was built after its CTR, so no footprint is no
 * sign of a new building.
 */
export const stoodIn1954 = (
  dated: ReadonlyArray<DatedFootprint>,
): ((building: Footprint) => boolean | undefined) => {
  const grid = staticGrid(dated.length, (k) => ringBox(dated[k]!.outer), 32)
  return (building) => {
    let old = 0,
      later = 0
    grid(...ringBox(building.outer), (k) => {
      const share = coveredShare(building, dated[k]!)
      if (dated[k]!.stood) old += share
      else later += share
    })
    return old + later < SAME ? undefined : old >= later
  }
}
