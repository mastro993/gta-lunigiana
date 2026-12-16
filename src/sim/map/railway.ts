/**
 * The railway's part of the map (`MAP.railway`): its lines over the running track, the stations they
 * call at, the level crossings and the platforms, as `src/tools/railway.ts` and `platforms.ts` build
 * them. Types only; the rail pieces themselves are `Rail` in ./index.ts.
 *
 * @module map/railway
 */

/** A running piece of a line: `MAP.rail[rail]`, walked from its last vertex to its first when `rev`. */
export interface LinePiece {
  readonly rail: number
  readonly rev: boolean
}

/** A stretch of a line's run-out, walked away from its terminal: flat x, y and the bed's z per vertex (the first the terminal's, or the last of the stretch before), on a bridge or in a tunnel. */
export interface RunOutPiece {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly bridge?: true
  readonly tunnel?: true
}

/**
 * A line: running track from one terminal (a dead end on the play area's outline, where the track
 * runs on beyond it) to another, or to a terminus inside the map, on the straightest way through
 * junctions. Consecutive pieces share their end vertex bit-identically; its arc length s counts
 * metres from the first piece's start.
 */
export interface RailLine {
  readonly pieces: ReadonlyArray<LinePiece>
  /** OSM's speed limits, `[from s, to s, km/h]` in s order; a stretch with no tag has none. */
  readonly maxspeed: ReadonlyArray<readonly [number, number, number]>
  /**
   * Its track on beyond the play area past its first terminal and past its last (src/tools/rail-runouts.ts): OSM's line on
   * from where the outline cuts it, profiled over the ground as the rail in play is, as far as OSM's track beyond the play
   * area runs in the built terrain's box; none where no track runs on in the box (a terminal on its edge), nor past a terminus.
   */
  readonly runOuts: readonly [ReadonlyArray<RunOutPiece>, ReadonlyArray<RunOutPiece>]
  /** Its last terminal is a terminus inside the map, where OSM's train routes running it end: its trains turn round there. */
  readonly terminus?: true
}

/** Where a line calls at a station: the extent along it of the station's platforms beside it, and their side. */
export interface Station {
  readonly name: string
  /** Index into `MAP.railway.lines`. */
  readonly line: number
  /** From and to s along the line, m (s0 <= s1). */
  readonly s0: number
  readonly s1: number
  /** 1: the platform stands right of the line's direction (increasing s), -1: left of it. */
  readonly side: 1 | -1
}

/**
 * Where a road crosses track at grade: its crossing nodes on one road within 10 m of each other
 * (Via Castel dell'Aquila's over Gragnola's two tracks are one).
 */
export interface LevelCrossing {
  /** Index into `MAP.roads`. */
  readonly road: number
  /** Indices of the road graph's nodes: each a vertex both the road and a rail piece have. */
  readonly nodes: ReadonlyArray<number>
  /** The nodes' mean, m. */
  readonly x: number
  readonly y: number
  /** Index into `MAP.railway.lines` of the line crossed, or -1 where only a loop or siding is. */
  readonly line: number
  /** The line's s at its node, m, or -1. */
  readonly s: number
}

/**
 * A station platform, or a rail-level walkway (a strip between two tracks, or one narrower than
 * 1.2 m): its rings are those of the whole map's area `area` (kind "platform", or "paved" for a
 * walkway), copied in `MAP.derived.platforms` so they read anywhere. Its top
 * follows the rail head of the running track beside it (`platformTop` in `./ground.ts`).
 */
export interface Platform {
  readonly area: number
  readonly walkway?: boolean
  /** The station's name (of the nearest station or stop node), when one is near. */
  readonly name?: string
  /** Flat x, y of the centreline of the running track beside it, over the platform's extent along it. */
  readonly axis: ReadonlyArray<number>
  /** The top per axis vertex, m a.s.l.: that track's rail head plus 0.25 m (a walkway's plus 0.02 m). */
  readonly top: ReadonlyArray<number>
}

/** The railway as trains, crossings and people on platforms read it (built by `src/tools/railway.ts` and `platforms.ts`). */
export interface Railway {
  readonly lines: ReadonlyArray<RailLine>
  /** By line, then s0. */
  readonly stations: ReadonlyArray<Station>
  readonly crossings: ReadonlyArray<LevelCrossing>
  readonly platforms: ReadonlyArray<Platform>
}
