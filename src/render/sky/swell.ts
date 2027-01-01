/**
 * The sea's swell: the bands of lighter crests and darker troughs the water shader
 * (`render/sky/water-shader`) rolls over the sea's own water along the wind. The crests are one wave
 * train's, long and across the wind. Each tapers to its own ends in a noise that travels with it, and
 * its neighbours lie staggered, on a heading that swings slowly over the sea, so they read neither as
 * stripes nor as blobs. Each texel works its band out from its map point with no texture, in the
 * swell's own frame (`along` the way it rolls and `across` it, m). The sky host carries the swell on
 * with the wind once a frame (`rollSwell`) and writes its uniforms (`applySwell`).
 *
 * @module render/sky/swell
 */
import { Ops } from "@typeonce/ritmo-math"

import { glslFloat as num, SKY_UNIFORMS } from "./uniforms.ts"

/**
 * The waves: one crest every `length` m along the wind, rolling at `speed` m/s, as a wave that long
 * does in deep water (1.25 √length). One passes every 1.7 s (TUNED by eye, 2027-01-01).
 */
const WAVE = { length: 4.4, speed: 2.6 } as const
/**
 * The groups the waves rise and die in: value noise over cells of `along` × `across` m, which says how
 * high a wave stands at each point of its line, and so how long and how wide it is. It travels at
 * half the waves' speed, as deep water's groups do, so a wave grows, runs through its group and dies.
 * A wave stands `rise` of its full height where the noise is 0, and `spread` more per 1 of it: none
 * shows where that comes under 0 (TUNED by eye).
 */
const GROUP = { along: 3.5, across: 14, rise: 0.35, spread: 1.3 } as const
/**
 * The bend of the waves' lines and of the groups with them, m: the same noise over cells `along` ×
 * `across` times the groups', some 42 m a side, by up to `most`. So the crests' heading swings slowly
 * over the sea, up to 20° either side of square to the wind, as a wind sea's do (TUNED by eye).
 */
const BEND = { along: 12, across: 3, most: 5 } as const
/** And over cells `finer` times shorter across, a ragged edge: up to `rise` of a wave's height and `bend` of a wave along. */
const RAGGED = { finer: 2, rise: 0.15, bend: 0.02 } as const
/** The noise repeats every this many cells, so the offsets wrap. */
const PERIOD = 128
/** What the groups' offsets wrap on, m: whole periods of every noise. */
const WRAP = {
  along: GROUP.along * BEND.along * PERIOD,
  across: GROUP.across * BEND.across * PERIOD,
} as const
/**
 * The bands (TUNED by eye): a crest lies over the back of its wave and its trough right ahead of it,
 * down the front, so the two read as one raised wave, each up to a share of the wave's length wide,
 * `calm` in still air and `gale` in a gale. The crest is `lighter` and the trough `darker` than the
 * sea by these shares of its colour, times the swell's strength.
 */
const BANDS = {
  crest: { calm: 0.07, gale: 0.15 },
  trough: { calm: 0.07, gale: 0.15 },
  lighter: 0.5,
  darker: 0.3,
} as const
/** A whole swell's strength is √(wind / `GALE`), 1 from `GALE` m/s: 0.35 in a breeze of 1.5 m/s. */
const GALE = 12
/**
 * The fastest the swell turns after the wind, rad/s: 30° take 48 s. A texel changes its step three
 * times a wave (into the trough, onto the crest and off it), so at most 3 times in any second while
 * waves pass less than one a second. The swell turns round the player, so the waves sweep faster the
 * farther they are, and a quicker turn would break that at the widest view's corners, 72 m off at 16:9.
 */
const TURN = 0.011
/**
 * A swell further than `off` rad from the wind is an old one: it dies down over `seconds` s and a new
 * one rises on the wind, as long again. So a breeze that turns about at sunset does not leave the sea
 * rolling against it for the minutes a turn at `TURN` would take.
 */
const OLD = { off: Math.PI / 6, seconds: 8 } as const

/** A map point (m) or a wind (m/s): x east, y north. */
interface Flat {
  readonly x: number
  readonly y: number
}

/** The swell as `rollSwell` left it. */
export interface Swell {
  /** The way it rolls, rad counter-clockwise from east. */
  angle: number
  /** How far it has risen, 0 to 1: a whole one's 1, and less as an old one dies down and a new one rises. */
  risen: number
  /** How strong it runs, 0 to 1: the wind's strength, by the square of how far it has risen. */
  strength: number
  /** Added to a map point's place along the swell: its place on the crests, and in the groups, m. */
  crests: number
  groups: number
  /** Added to a map point's place across the swell: its place in the groups, m. */
  across: number
}

/** A swell no wind has raised yet: `rollSwell` lands it on its first one. */
export const stillSwell = (): Swell => ({
  angle: 0,
  risen: 1,
  strength: 0,
  crests: 0,
  groups: 0,
  across: 0,
})

const wrap = (v: number, period: number): number => ((v % period) + period) % period

/**
 * Carries `swell` on `dt` sim seconds under `wind`, at the wind's strength: it `rolls` and turns toward
 * the wind by `TURN`, or under reduced motion `holds` still. Either way one far off the wind gives way
 * to a new one on it (`OLD`), and it `lands` on the wind whole on the first frame and on a jump of the
 * clock. It turns round `focus`, the map point the view is centred on, whose place in the swell it
 * keeps, all in float64: turned round the map's origin, kilometres off, the crests on screen would
 * sweep past many times a second.
 */
export const rollSwell = (
  swell: Swell,
  wind: Flat,
  focus: Flat,
  dt: number,
  how: "rolls" | "holds" | "lands",
): void => {
  const speed = Math.hypot(wind.x, wind.y),
    was = swell.angle,
    // Still air turns nothing.
    off = speed > 0 ? wrap(Ops.atan2(wind.y, wind.x) - was + Math.PI, 2 * Math.PI) - Math.PI : 0,
    rises = Math.abs(off) > OLD.off ? -dt : dt
  swell.risen = how === "lands" ? 1 : Math.min(1, Math.max(0, swell.risen + rises / OLD.seconds))
  // Squared, so a second either side of its end neither sea shows, and no texel takes both seas' steps.
  swell.strength = swell.risen ** 2 * Math.min(1, Math.sqrt(speed / GALE))
  // One that has died down lands unseen.
  const most = how === "lands" || swell.risen === 0 ? Math.PI : how === "rolls" ? TURN * dt : 0,
    rolled = how === "rolls" ? WAVE.speed * dt : 0
  swell.angle = wrap(was + Math.max(-most, Math.min(most, off)), 2 * Math.PI)
  const turnX = Ops.cos(was) - Ops.cos(swell.angle),
    turnY = Ops.sin(was) - Ops.sin(swell.angle),
    along = focus.x * turnX + focus.y * turnY
  swell.crests = wrap(swell.crests + along - rolled, WAVE.length)
  swell.groups = wrap(swell.groups + along - rolled / 2, WRAP.along)
  swell.across = wrap(swell.across + focus.y * turnX - focus.x * turnY, WRAP.across)
}

/** Writes `swell` into `SKY_UNIFORMS`: the sky host calls it once per frame, before the scene renders. */
export const applySwell = (swell: Swell): void => {
  SKY_UNIFORMS.uSwell.value = swell.strength
  SKY_UNIFORMS.uSwellWay.value.set(Ops.cos(swell.angle), Ops.sin(swell.angle))
  SKY_UNIFORMS.uSwellAt.value.set(swell.crests, swell.groups, swell.across)
}

/** The fragment's declarations, after the weather helpers (`weatherCloudNoise`): the swell's uniforms, and `swellAt`, what it multiplies the sea's colour by at map point p. */
export const SWELL_PARS = /* glsl */ `
uniform float uSwell;
uniform vec2 uSwellWay;
uniform vec3 uSwellAt;
float swellAt(vec2 p) {
  float along = dot(p, uSwellWay);
  float across = p.y * uSwellWay.x - p.x * uSwellWay.y;
  float v = (across + uSwellAt.z) / ${num(GROUP.across)};
  float bend = ${num(BEND.most)} * weatherCloudNoise(vec2((along + uSwellAt.y) / ${num(GROUP.along * BEND.along)} + 0.5, v / ${num(BEND.across)} + 31.5), ${num(PERIOD)});
  // The groups bend with the waves' lines, so a wave is as long on a slant.
  float u = (along + uSwellAt.y + bend) / ${num(GROUP.along)};
  float ragged = weatherCloudNoise(vec2(u + 7.5, ${num(RAGGED.finer)} * v + 7.5), ${num(PERIOD)});
  float rise = clamp(${num(GROUP.rise)} + ${num(GROUP.spread)} * weatherCloudNoise(vec2(u, v), ${num(PERIOD)}) + ${num(RAGGED.rise)} * ragged, 0.0, 1.0);
  // The place ahead of the wave's line, in waves: the crest lies behind it, the trough before it.
  float ahead = fract((along + uSwellAt.x + bend) / ${num(WAVE.length)} + ${num(RAGGED.bend)} * ragged) - 0.5;
  float crest = rise * mix(${num(BANDS.crest.calm)}, ${num(BANDS.crest.gale)}, uSwell);
  float trough = rise * mix(${num(BANDS.trough.calm)}, ${num(BANDS.trough.gale)}, uSwell);
  float band = ahead < 0.0 ? ${num(BANDS.lighter)} * float(ahead > -crest) : -${num(BANDS.darker)} * float(ahead < trough);
  return 1.0 + uSwell * band;
}
`
