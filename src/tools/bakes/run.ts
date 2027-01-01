import type { Area, Building, Road, Water } from "../../sim/map/index.ts"
import type { Bakes } from "../bake-landings.ts"

/** The whole map's vectors, in its order: what the bakes that read them all are given (the sim holds them only near the player). */
export interface WholeVectors {
  readonly roads: ReadonlyArray<Road>
  readonly buildings: ReadonlyArray<Building>
  readonly areas: ReadonlyArray<Area>
  readonly water: ReadonlyArray<Omit<Water, "floor">>
}

/**
 * How bake `K` runs on the map the process has loaded, in pieces that each stand alone, so any
 * process can run any of them: `piece` of `of` (one piece with none said), given the whole map's
 * vectors when it asks, and `join`, the bake from every piece in order.
 */
export interface BakeRun<K extends keyof Bakes, Piece = Bakes[K]> {
  readonly piece: (whole: () => WholeVectors, piece: number, of: number) => Piece
  readonly join: (pieces: ReadonlyArray<Piece>) => Bakes[K]
}

/** A bake not worth cutting into pieces: `run` makes it whole. */
export const inOne = <K extends keyof Bakes>(
  run: (whole: () => WholeVectors) => Bakes[K],
): BakeRun<K> => ({ piece: run, join: ([only]) => only! })
