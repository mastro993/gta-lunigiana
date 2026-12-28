/**
 * How a street lamp lights a fragment: the textures that hold the lamps round the view
 * (`LAMP_UNIFORMS`, which `lamp-field.ts` fills) and the GLSL that reads them (`LAMP_PARS`,
 * `LAMP_LIGHT`), in every lit material (`surface.ts`).
 *
 * Its light goes through three's own direct-light step, so wet roads streak under a lamp and vehicles
 * glint. A wall lantern lights the street before its wall, not the houses and the yards behind it: no
 * lamp casts a shadow, and a town's lamps would otherwise shine through whole blocks. A share of the
 * light comes back off the street and the house fronts (`BOUNCE`) on the faces that look sideways or
 * down: a narrow street glows whole, and the roofs over it stay dark.
 *
 * @module render/sky/lamp-light
 */
import { Color, Vector2 } from "three"

import { PALETTE } from "../palette.ts"
import { dataTexture } from "./textures.ts"
import { glslFloat as num } from "./uniforms.ts"

/** A cell's side, m. */
export const CELL = 8
/** The window's side, cells: 256 m either way of the focus, past the ground the widest view shows. */
export const CELLS = 64
/** The lamps a cell lists at most, four to a texel (lamps.map-test.ts checks no cell of the map has more in reach). */
export const PER_CELL = 16
/** The lamps the window holds at most (lamps.map-test.ts checks no window of the map has more). */
export const MOST_LAMPS = 512
/**
 * A lamp's light: candela at full night, falling to nothing at `range` m by the distance (decay 1, a
 * softer fall-off than the inverse square) with the lantern's glass taken as `soft` m wide, so the
 * wall behind it does not blow out while the street under it is lit; from `out` m further out than
 * the lantern and `down` m under it.
 */
export const STREET = { candela: 10, range: 18, soft: 2.5, out: 0.4, down: 0.3 } as const
/** Metres behind its wall a lantern's light has died by. */
const BEHIND = 3
/** The share of a lamp's light that the street and the fronts give back to a face looking level. */
const BOUNCE = 0.25

/**
 * The lamps' cells, which the lit programs hold by reference: `uLampCells`, four texels a cell, the
 * places in `uLampList` of the lamps that reach it (−1 past the last); `uLampList`, a row a lamp, its
 * light's place (three space) and 1 on a wall or 0 on a pole, then the way out from what holds it;
 * the window's south-west corner on the map, m; and a lamp's colour × candela.
 */
export const LAMP_UNIFORMS = {
  uLampCells: { value: dataTexture((PER_CELL / 4) * CELLS, CELLS) },
  uLampList: { value: dataTexture(2, MOST_LAMPS) },
  uLampCorner: { value: new Vector2(1e9, 1e9) },
  uLampLight: { value: new Color(PALETTE.lampLight).multiplyScalar(STREET.candela) },
}

/** The fragment's declarations: the cells above, and how lit the lamps are (`uLamps`). */
export const LAMP_PARS = /* glsl */ `
uniform sampler2D uLampCells;
uniform sampler2D uLampList;
uniform vec2 uLampCorner;
uniform vec3 uLampLight;
uniform float uLamps;
`

/**
 * After `IncidentLight directLight;` in three's `lights_fragment_begin`, before the headlights and the
 * key light: each lamp that reaches this fragment's cell, through the material's own direct-light
 * step, and its bounce. By day, and in a cell no lamp reaches, it costs one comparison or one read.
 */
export const LAMP_LIGHT = /* glsl */ `
if (uLamps > 0.0) {
  ivec2 lampCell = ivec2(floor((weatherMap - uLampCorner) / ${num(CELL)}));
  if (all(greaterThanEqual(lampCell, ivec2(0))) && all(lessThan(lampCell, ivec2(${CELLS})))) {
    vec4 lampIds = vec4(-1.0);
    for (int i = 0; i < ${PER_CELL}; i++) {
      if (i % 4 == 0) lampIds = texelFetch(uLampCells, ivec2(${PER_CELL / 4} * lampCell.x + i / 4, lampCell.y), 0);
      int lampId = int(lampIds[i % 4]);
      if (lampId < 0) break;
      vec4 lampAt = texelFetch(uLampList, ivec2(0, lampId), 0);
      vec3 lampWay = texelFetch(uLampList, ivec2(1, lampId), 0).xyz;
      vec3 toLamp = lampAt.xyz - vWeatherWorld;
      float lampFar = length(toLamp);
      float lampShare = clamp(1.0 - pow(lampFar / ${num(STREET.range)}, 4.0), 0.0, 1.0);
      lampShare *= lampShare * uLamps / sqrt(lampFar * lampFar + ${num(STREET.soft ** 2)});
      // Metres in front of the wall the lantern hangs on: it stands 1 m out with its light.
      lampShare *= mix(1.0, smoothstep(${num(-BEHIND)}, 0.0, 1.0 - dot(toLamp, lampWay)), lampAt.w);
      // The bodies between the lamp and here take its direct light, not the street's bounce.
      float lampPast = lampShare > 0.002 ? actorShade(lampId, lampAt.xyz) : 1.0;
      directLight.color = uLampLight * (lampShare * lampPast);
      directLight.direction = normalize((viewMatrix * vec4(toLamp, 0.0)).xyz);
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      reflectedLight.indirectDiffuse += uLampLight * (lampShare * ${num(BOUNCE)} * (1.0 - max(weatherNormal.y, 0.0))) * BRDF_Lambert(material.diffuseColor);
    }
  }
}
`
