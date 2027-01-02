/**
 * The earth section: while the player is in a tunnel, the hill over it is not drawn above a level
 * that follows the tunnel's floor, ROOF m over it, and the cut earth shows there (render/underground/
 * earth), the tunnel an open trench in it. What the lit programs need to tell where they stand is a
 * field round the player, a texture of half floats: how far the terrain stands over the section, how
 * far the place lies outside the tunnel's walls, and how high the section stands there. It is worked
 * out again only when the player has gone MOVE m or is in another tunnel, so it follows any bend and
 * grade at the cost of a few texture reads.
 *
 * @module render/underground/section
 */
import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGBAFormat,
  Vector2,
  Vector4,
} from "three"

import { farTerrainY, yOf } from "../ground.ts"
import { SIDE_BY_SIDE } from "../mouths/shapes.ts"
import { PALETTE } from "../palette.ts"
import { glslFloat as num } from "../sky/uniforms.ts"
import type { BoreLine } from "./line.ts"

/** The section's height over a tunnel's floor, m: where its walls end (render/bores) and its arch springs, over a train's roof and a lorry's. */
export const ROOF = 4.6
/** The field's side, texels, and a texel's, m: 96 m each way of the player, past the ground the widest view shows. */
const SIDE = 128
const TEXEL = 1.5
/** The field is worked out in squares of this many texels a side. */
const BLOCK = 8
/** How far the field reaches from its middle, m. */
export const REACH = (SIDE * TEXEL) / 2
/** A portal reaches this far outside the tunnel's walls, m (its throat's lining and its face wall: `portalRound`, render/mouths/shapes). */
const PORTAL = 3.6
/** What stands this much over the tunnel's floor or less is never before the trench, m: the road, the rails, and the near wall's foot. */
const KERB = 0.15
/** Heights and distances in the field are kept within this of 0, m: a half float still tells 3 cm apart there. */
const MOST = 60

/** The section's uniform cells, held by reference by every lit program and the earth's own: write `.value`, never replace the objects. */
export const SECTION_UNIFORMS = {
  /** The field: terrain over the section, distance outside the tunnel's walls, the section over `uSectionAt.z`, m, and 1 where the nearest of its line is in the tunnel. */
  uSection: {
    value: Object.assign(
      new DataTexture(new Uint16Array(4 * SIDE * SIDE), SIDE, SIDE, RGBAFormat, HalfFloatType),
      {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: ClampToEdgeWrapping,
        wrapT: ClampToEdgeWrapping,
      },
    ),
  },
  /** The field's corner, three x and z, the render height its sections are measured from, and 1 over its side, 1/m. */
  uSectionAt: { value: new Vector4(0, 0, 0, 1 / (SIDE * TEXEL)) },
  /** How far over its level the section still stands as it comes down, m (below 0: there is none), and how far outside its walls the trench reaches, m (below 0 while it opens). */
  uSectionOpen: { value: new Vector2(-1, 0) },
  /** The tunnel's lining. */
  uSectionWall: { value: new Color(PALETTE.tunnelLining) },
}

/** GLSL for either stage: `inSection()`, `sectionAt(xz)`, `overSection(p)`, `overTrench(p, back)`, `sectionTakes(p, back)` and `sectionTakesGround(p, back)` (`back`: toward the camera), `linedBySection(colour, p)`, `underSection(p)`. */
export const SECTION_GLSL = /* glsl */ `
uniform sampler2D uSection;
uniform vec4 uSectionAt;
uniform vec2 uSectionOpen;
uniform vec3 uSectionWall;
bool inSection() { return uSectionOpen.x >= 0.0; }
// At three x and z: how far the terrain stands over the section, how far the place lies outside the
// tunnel's walls, the section's render height at rest, and whether the nearest of its line is in the tunnel (1) or past its mouth (0).
vec4 sectionAt(vec2 xz) {
  return textureLod(uSection, (xz - uSectionAt.xy) * uSectionAt.w, 0.0) + vec4(0.0, 0.0, uSectionAt.z, 0.0);
}
// Whether p stands between the camera and the inside of the tunnel: the view is followed on from p, down from the section to the floor.
bool overTrench(vec3 p, vec3 back) {
  if (!inSection()) return false;
  vec3 q = p;
  for (int i = 0; i < 2; i++) q = p - back * max(0.0, (p.y - sectionAt(q.xz).z) / back.y);
  float drop = q.y - sectionAt(q.xz).z + ${num(ROOF)};
  if (drop < ${num(KERB)}) return false;
  vec3 stride = back * (drop / back.y / 4.0);
  for (int i = 0; i < 4; i++) {
    q -= stride;
    if (sectionAt(q.xz).y < uSectionOpen.y) return true;
  }
  return false;
}
// Whether p is on the hill over the section.
bool overSection(vec3 p) {
  if (!inSection()) return false;
  vec3 s = sectionAt(p.xz).xyz;
  return p.y > s.z + uSectionOpen.x && s.x > uSectionOpen.x;
}
// Whether the section takes p, of what is built: it is on the hill over it, on the tunnel's portal over it, or before the trench.
bool sectionTakes(vec3 p, vec3 back) {
  if (!inSection()) return false;
  vec4 s = sectionAt(p.xz);
  return (p.y > s.z + uSectionOpen.x && (s.x > uSectionOpen.x || s.y < ${num(PORTAL)})) || overTrench(p, back);
}
// Whether the section takes p, of the terrain: as of what is built, and where it lies on the tunnel's floor.
bool sectionTakesGround(vec3 p, vec3 back) {
  if (!inSection()) return false;
  vec4 s = sectionAt(p.xz);
  return (s.w > 0.5 && s.y < 0.0 && p.y < s.z) || overSection(p) || overTrench(p, back);
}
// The colour of the tunnel's wall at p, as lined: the section shows by the sky's light what is near black from its mouth.
vec3 linedBySection(vec3 colour, vec3 p) {
  if (!inSection()) return colour;
  vec4 s = sectionAt(p.xz);
  if (abs(s.y) > 0.7 || p.y > s.z || (s.x < 0.0 && s.w < 0.5)) return colour;
  float up = p.y - s.z + ${num(ROOF)};
  return uSectionWall * (up < 1.1 ? 0.55 : up > ${num(ROOF - 0.35)} ? 0.7 : 1.0);
}
// How much of the sun the hill over p takes: all of it under the section, 1 m in from the slope.
float underSection(vec3 p) {
  if (!inSection()) return 0.0;
  vec4 s = sectionAt(p.xz);
  return p.y < s.z + 0.3 ? smoothstep(0.0, 1.0, s.x) : 0.0;
}
`

/** Where a point lies of the nearest of some lines: how far outside its walls, m, the floor there, m a.s.l., and whether it lies in the tunnel. */
interface Place {
  out: number
  floor: number
  inside: boolean
}

/** A line with those of its segments, each by its first point's index in `pts`, that can be the nearest to somewhere. */
interface Near {
  readonly line: BoreLine
  readonly segments: ReadonlyArray<number>
}

/** The point of the segment of `pts` from index k nearest to (x, y), t of the way along it, 0 … 1. */
const along = (pts: BoreLine["pts"], k: number, x: number, y: number): number => {
  const dx = pts[k + 3]! - pts[k]!,
    dy = pts[k + 4]! - pts[k + 1]!,
    l2 = dx * dx + dy * dy
  return l2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - pts[k]!) * dx + (y - pts[k + 1]!) * dy) / l2))
}

/** How far off (x, y) the segment of `pts` from index k runs, squared, m², at t of the way along it. */
const far2 = (pts: BoreLine["pts"], k: number, t: number, x: number, y: number): number =>
  (x - pts[k]! - (pts[k + 3]! - pts[k]!) * t) ** 2 +
  (y - pts[k + 1]! - (pts[k + 4]! - pts[k + 1]!) * t) ** 2

/** The segments of each of `lines` that can be the nearest to a point within `radius` m of (x, y). */
const nearTo = (
  lines: ReadonlyArray<BoreLine>,
  x: number,
  y: number,
  radius: number,
): ReadonlyArray<Near> =>
  lines.map((line) => {
    const { pts } = line,
      off: Array<number> = []
    for (let k = 0; k + 5 < pts.length; k += 3)
      off.push(Math.sqrt(far2(pts, k, along(pts, k, x, y), x, y)))
    const reach = Math.min(...off) + 2 * radius
    return { line, segments: off.flatMap((d, i) => (d <= reach ? [3 * i] : [])) }
  })

/** Where (x, y) lies of the lines `near` it, written into `place`; between two tracks side by side it lies inside. */
const placeOn = (near: ReadonlyArray<Near>, x: number, y: number, place: Place): void => {
  place.out = Number.POSITIVE_INFINITY
  // How far off the two nearest lie.
  let first = Number.POSITIVE_INFINITY,
    second = Number.POSITIVE_INFINITY
  for (const { line, segments } of near) {
    const { pts, from, to, half } = line
    let best = Number.POSITIVE_INFINITY,
      floor = 0,
      inside = false
    for (const k of segments) {
      const t = along(pts, k, x, y),
        d2 = far2(pts, k, t, x, y)
      if (d2 >= best) continue
      best = d2
      floor = pts[k + 2]! + (pts[k + 5]! - pts[k + 2]!) * t
      inside = k / 3 >= from && k / 3 < to
    }
    const off = Math.sqrt(best)
    if (off < first) [first, second] = [off, first]
    else second = Math.min(second, off)
    if (off - half < place.out) {
      place.out = off - half
      place.floor = floor
      place.inside = inside
    }
  }
  place.out = Math.min(place.out, first + second - SIDE_BY_SIDE)
}

const kept = (v: number): number => DataUtils.toHalfFloat(Math.min(MOST, Math.max(-MOST, v)))

/** The field as it is being worked out: the texture holds the last whole one until this is done. */
const draft = new Uint16Array(4 * SIDE * SIDE)

/**
 * Works the field out round map (x, y) for the tunnel of `lines`, one a track, pausing after every
 * BLOCK rows, and shows it once it is whole; returns how far the terrain stands over the section at
 * most, m (`MOST` at most). Each BLOCK texels square looks only at the segments that can be nearest
 * to one of them.
 */
export const fillSection = function* (
  lines: ReadonlyArray<BoreLine>,
  x: number,
  y: number,
): Generator<void, number> {
  const west = x - REACH,
    north = y + REACH,
    place: Place = { out: 0, floor: 0, inside: false }
  placeOn(nearTo(lines, x, y, 0), x, y, place)
  const base = yOf(place.floor) + ROOF,
    half = (BLOCK * TEXEL) / 2
  let most = 0
  for (let j0 = 0; j0 < SIDE; j0 += BLOCK) {
    for (let i0 = 0; i0 < SIDE; i0 += BLOCK) {
      const near = nearTo(
        lines,
        west + i0 * TEXEL + half,
        north - j0 * TEXEL - half,
        half * Math.SQRT2,
      )
      for (let j = j0; j < j0 + BLOCK; j++)
        for (let i = i0; i < i0 + BLOCK; i++) {
          const px = west + (i + 0.5) * TEXEL,
            py = north - (j + 0.5) * TEXEL
          placeOn(near, px, py, place)
          const level = yOf(place.floor) + ROOF,
            cover = farTerrainY(px, py) - level,
            k = 4 * (j * SIDE + i)
          most = Math.max(most, cover)
          draft[k] = kept(cover)
          draft[k + 1] = kept(place.out)
          draft[k + 2] = kept(level - base)
          draft[k + 3] = kept(place.inside ? 1 : 0)
        }
    }
    yield
  }
  const texture = SECTION_UNIFORMS.uSection.value
  texture.image.data!.set(draft)
  texture.needsUpdate = true
  SECTION_UNIFORMS.uSectionAt.value.set(west, -north, base, 1 / (SIDE * TEXEL))
  return Math.min(MOST, most)
}
