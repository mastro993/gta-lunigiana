// Where the rail and the roads meet in height: a road under a rail bridge (or in a tunnel under the
// rail) keeps its clearance under it, a road bridge over the rail clears a train, and a rail bridge
// stays over the river it crosses. The profiles pin these as bounds. At a level crossing the rail
// keeps its own grade and the road, profiled after it, meets it there (a rail pinned to the road's
// level made a V of up to 5% in its grade).
import { UNDERPASS } from "../sim/map/kinds.ts"
import type { Linear } from "./chains.ts"
import type { RailF, RoadF, WaterF } from "./features.ts"
import { along, arcLengths, boxesMeet, crossings, lineBox, type V } from "./geometry.ts"
import type { Limit } from "./junction-reach.ts"
import type { Profile } from "./profile-fit.ts"
import { type Bound, ROAD_PASSES } from "./profiles.ts"
import { DECK, naturalAt } from "./road-levels.ts"

/** What the bounds are read from: the rail, the roads, the water with its surface profiles, the uncarved ground, and each profiled line's z at arc length s. */
interface LevelsInput {
  readonly allRail: ReadonlyArray<RailF>
  readonly roads: ReadonlyArray<RoadF>
  readonly water: ReadonlyArray<WaterF>
  readonly wp: ReadonlyArray<Profile>
  readonly ground: (x: number, y: number) => number
  readonly zAt: (l: Linear, s: number) => number
}

/** The rail's crossings with the roads (`railRoad`: rail over road, `roadRail`: road bridge over rail, `levels`: level crossings) and the bounds they put on road and rail profiles. */
export const railLevels = ({ allRail, roads, water, wp, ground, zAt }: LevelsInput) => {
  // Rail bed to the surface of a road bridge over it, m: the rail head 0.12, the ATR 220's 4.185 m,
  // 0.3 m of clearance and the 0.9 m deck the render draws under a road bridge.
  const UNDER_ROAD = 5.5
  const RAIL_OVER_WATER = 3 // minimum rail height over the river it bridges, m (more fights the station level crossing 25 m away)
  // Water wider than this (m) is a river the rail bridges high; under the CTR's short bridges over
  // the rest the line keeps its level (the water dips under the deck, water.ts). The named streams'
  // 4 m is the build's guess where it measured none (`waterSize` in features.ts): the Canale di
  // Campiglia's channel, open under a 6.7 m bridge by Gassano 1.5 m under the line, lifted it 1.9 m.
  const RIVER = 4
  /** A level crossing: rail and road share a vertex where they cross. */
  const level = (rl: RailF, rd: RoadF, c: V) =>
    rl.pts.some(
      (v) =>
        v.id !== undefined &&
        Math.hypot(v.x - c.x, v.y - c.y) < 0.1 &&
        rd.pts.some((u) => u.id === v.id),
    )
  /** Rail over road without a shared node (rail bridge or road tunnel): the road keeps the clearance under the rail. A rail tunnel passes under. */
  const railBox = allRail.map((rl) => lineBox(rl.pts)),
    roadBox = roads.map((rd) => lineBox(rd.pts))
  const railRoad = allRail.flatMap((rl, li) =>
    roads.flatMap((rd, ri) => {
      if ((rl.bridge !== true && rd.tunnel !== true) || !boxesMeet(railBox[li]!, roadBox[ri]!))
        return []
      return crossings(rl.pts, rd.pts)
        .filter((c) => !level(rl, rd, c))
        .map((c) => ({
          rl,
          rd,
          c,
          clear: (rd.maxheight ?? UNDERPASS) + DECK,
          tagged: rd.maxheight !== undefined,
        }))
    }),
  )
  /** A road bridge over at-grade rail (the one by Equi Terme): the train passes under its deck. */
  const roadRail = allRail.flatMap((rl, li) =>
    rl.bridge === true || rl.tunnel === true
      ? []
      : roads.flatMap((rd, ri) =>
          rd.bridge === true && boxesMeet(railBox[li]!, roadBox[ri]!)
            ? crossings(rl.pts, rd.pts)
                .filter((c) => !level(rl, rd, c))
                .map((c) => {
                  // The deck before the roads are profiled: the line between the uncarved ground at its ends, but at least
                  // a train's clearance over the ground at the crossing, where the track runs (the bare-earth model has no
                  // deck): lower, the line says nothing of the deck, and the road, profiled after the rail, rises over it.
                  const a = rd.pts[0]!,
                    b = rd.pts.at(-1)!,
                    t = c.sb / (arcLengths(rd.pts).at(-1)! || 1)
                  const line = ground(a.x, a.y) * (1 - t) + ground(b.x, b.y) * t
                  return { rl, rd, c, deck: Math.max(line, ground(c.x, c.y) + UNDER_ROAD) }
                })
            : [],
        ),
  )
  type Chain = ReadonlyArray<{ readonly item: Linear }>
  /** Roads under the rail stay at least that far below it, and a road bridge over it UNDER_ROAD above. */
  const roadBounds = (chain: Chain): Array<Bound> => [
    ...railRoad
      .filter((x) => chain.some((m) => m.item === x.rd))
      .map((x) => ({ x: x.c.x, y: x.c.y, z: zAt(x.rl, x.c.sa) - x.clear, kind: "max" as const })),
    ...roadRail
      .filter((x) => chain.some((m) => m.item === x.rd))
      .map((x) => ({
        x: x.c.x,
        y: x.c.y,
        z: zAt(x.rl, x.c.sa) + UNDER_ROAD,
        kind: "min" as const,
      })),
  ]
  /** Level crossings: a rail node shared with a road, by rail piece, then road, then the road's vertex. */
  const levels = (() => {
    const piecesAt = new Map<string, Set<number>>()
    allRail.forEach((rl, li) => {
      for (const u of rl.pts)
        if (u.id !== undefined) piecesAt.set(u.id, (piecesAt.get(u.id) ?? new Set()).add(li))
    })
    const byPiece = allRail.map((): Array<{ rl: RailF; rd: RoadF; v: V }> => [])
    for (const rd of roads)
      for (const v of rd.pts)
        for (const li of (v.id === undefined ? undefined : piecesAt.get(v.id)) ?? [])
          byPiece[li]!.push({ rl: allRail[li]!, rd, v })
    return byPiece.flat()
  })()
  /**
   * The rail stays at least maxheight + DECK over the natural level of a tagged underpass at grade
   * under a rail bridge, where the ground runs under the deck (a sign gives the least clearance:
   * the Via delle Cave deck stands 1.1–3.3 m higher, and pinning the rail to it held the line 2.7 m
   * under its bed for 1.9 km); a road's tunnel gives none, as its ground is the bank over its bore,
   * and its road dips under the rail instead (Via Termo's under Vezzano Ligure's tracks read 30.5 m
   * off their own bank, 31.4 m, and lifted them 4.5 m), UNDER_ROAD under a road bridge's
   * deck, and RAIL_OVER_WATER above the river it bridges. Under a road bridge it is never held under
   * the ground at the crossing (the deck there at least UNDER_ROAD over it): the road rises instead.
   * The line between the ends' ground of the SR445's 396 m viaduct north of Gragnola (152.6 and
   * 144.9 m, its ends down in the valley) held the line 12 m under the ground at 157.3 m, and a
   * 22 m residential bridge by Gassano, 4.7 m over the ground at the crossing, dipped it 0.8 m in a
   * V whose grade changed 4.2% over 20 m.
   */
  const railBounds = (chain: Chain): Array<Bound> => [
    ...railRoad
      .filter((x) => x.tagged && x.rd.tunnel !== true && chain.some((m) => m.item === x.rl))
      .map((x) => ({
        x: x.c.x,
        y: x.c.y,
        z: naturalAt(ground, x.rd, x.c.sb) + x.clear,
        kind: "min" as const,
      })),
    ...roadRail
      .filter((x) => chain.some((m) => m.item === x.rl))
      .map((x) => ({ x: x.c.x, y: x.c.y, z: x.deck - UNDER_ROAD, kind: "max" as const })),
    ...chain
      .filter((m) => m.item.bridge === true)
      .flatMap((m) =>
        water.flatMap((w, wi) =>
          (w.w <= RIVER ? [] : crossings(m.item.pts, w.pts)).map((c) => ({
            x: c.x,
            y: c.y,
            z: along(wp[wi]!.s, wp[wi]!.z, c.sb) + RAIL_OVER_WATER,
            kind: "min" as const,
          })),
        ),
      ),
  ]
  /**
   * The levels each road's fit keeps from the rail, by road, once the rail is profiled: what a
   * junction on a road not yet fitted keeps within reach of (`Graded.limits` in junction-reach.ts).
   * A road under a rail bridge, or in a tunnel under the rail, keeps its clearance at the crossing;
   * a road bridge over the rail, at each of its ends, UNDER_ROAD over the rail less what the deck may
   * fall from the crossing to that end at its class's grade (ROAD_PASSES), so an end rises only where
   * the deck could not clear the rail from it. Without them, a junction a road fitted before the
   * bridge set at the ground there was a pin the bridge's own fit could not raise: a oneway fitted
   * before it by Pontremoli's station set the west end of Via Ai Cappuccini's 16.9 m bridge
   * 285979342, 4.9 m from the rail, at 236.9 m on the bank of the tracks' cutting, and the deck stood
   * 3.42 m over the rail. Held at the full clearance at both ends, Cesena's Viadotto John Fitzgerald
   * Kennedy, which cleared the rail, rose 4.4 m.
   */
  const roadLimits = (): Map<Linear, Array<Limit>> => {
    const out = new Map<Linear, Array<Limit>>()
    const add = (rd: Linear, limit: Limit) => out.set(rd, [...(out.get(rd) ?? []), limit])
    for (const { rl, rd, c, clear } of railRoad)
      add(rd, { s: c.sb, z: zAt(rl, c.sa) - clear, kind: "max" })
    for (const { rl, rd, c } of roadRail) {
      const z = zAt(rl, c.sa) + UNDER_ROAD,
        grade = ROAD_PASSES.find((p) => (p.classes as ReadonlyArray<string>).includes(rd.cls))
      if (grade === undefined) continue
      for (const s of [0, arcLengths(rd.pts).at(-1)!])
        add(rd, { s, z: z - grade.grade * Math.abs(s - c.sb), kind: "min" })
    }
    return out
  }
  return { railRoad, roadRail, levels, roadBounds, railBounds, roadLimits }
}
