// Moves a road at grade off the running track beside it (stub: the rule is written next).
import type { V } from "./geometry.ts"

/** A road the rule reads and moves. */
interface MovableRoad {
  readonly id: number
  readonly cls: string
  readonly w: number
  readonly oneway?: true
  readonly bridge?: true
  readonly tunnel?: true
  readonly pts: ReadonlyArray<V>
}

/** One road the rule moved: its OSM id and how far its farthest vertex went, m. */
export interface RoadMoved {
  readonly road: number
  readonly moved: number
}

/** Moves roads off the track (not yet written). */
export const moveOffTrack = (
  _roads: Array<MovableRoad>,
  _track: ReadonlyArray<{ readonly pts: ReadonlyArray<V> }>,
  _platforms: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>,
): Array<RoadMoved> => {
  throw new Error("not written")
}
