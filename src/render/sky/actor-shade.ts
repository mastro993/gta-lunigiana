/**
 * The shadows people, animals, vehicles and trains cast in the street lamps' and the headlights'
 * light, as the lit materials read them: `render/actor-shadows` writes each body near the view as
 * boxes, and beside each light the bodies near it; a fragment takes a light only where the ray to it
 * meets no box. So a shadow has a hard edge at any distance, a person between two lamps throws two,
 * and nothing is drawn twice, as a shadow map a lamp would ask. What a light's bounce gives still
 * reaches the shadow.
 *
 * @module render/sky/actor-shade
 */
import { Vector3 } from "three"

import { MOST_LAMPS } from "./lamp-light.ts"
import { dataTexture } from "./textures.ts"
import { glslFloat as num } from "./uniforms.ts"

/** The boxes a body is taken as: its lower part's two sides (a person's legs), its middle and its top. */
export const BOXES = 4
/** The bodies near the view that cast at most. */
export const MOST_CASTERS = 96
/** The bodies a light casts the shadows of at most, the nearest it, four to a texel. */
export const PER_LIGHT = 16
/** The headlights' rows in the lists, after the lamps'. */
export const BEAMS = 4
/** A body's texels: its ball; the rows that turn a three-space offset into its frame, each with a coordinate of its origin; the box round it; then its boxes. */
export const CASTER_TEXELS = 6 + 2 * BOXES

/** The cells the lit programs hold by reference: the switch (Shadows), the bodies, the bodies near each light (a body's row plus nine tenths of its shadow's strength; −1 past the last) and where the headlights stand. */
export const SHADE_UNIFORMS = {
  uActorShadows: { value: true },
  uCasters: { value: dataTexture(CASTER_TEXELS, MOST_CASTERS) },
  uCastersNear: { value: dataTexture(PER_LIGHT / 4, MOST_LAMPS + BEAMS, -1) },
  uBeamAt: { value: Array.from({ length: BEAMS }, () => new Vector3()) },
}

/**
 * `float actorShade(int light, vec3 at)`: the share of the light in row `light`, standing at `at`,
 * that reaches this fragment past the bodies near it. A body never shades itself: its boxes stand
 * proud of its limbs.
 */
export const SHADE_PARS = /* glsl */ `
uniform bool uActorShadows;
uniform sampler2D uCasters;
uniform sampler2D uCastersNear;
uniform vec3 uBeamAt[${BEAMS}];
float actorShade(int light, vec3 at) {
  if (!uActorShadows) return 1.0;
  vec3 ray = at - vWeatherWorld;
  vec4 near = vec4(-1.0);
  float lit = 1.0;
  for (int i = 0; i < ${PER_LIGHT}; i++) {
    if (i % 4 == 0) near = texelFetch(uCastersNear, ivec2(i / 4, light), 0);
    float entry = near[i % 4];
    if (entry < 0.0) break;
    int row = int(entry);
    vec4 ball = texelFetch(uCasters, ivec2(0, row), 0);
    vec3 toBall = ball.xyz - vWeatherWorld;
    vec3 off = toBall - ray * clamp(dot(toBall, ray) / dot(ray, ray), 0.0, 1.0);
    if (dot(off, off) > ball.w * ball.w) continue;
    vec4 x = texelFetch(uCasters, ivec2(1, row), 0);
    vec4 y = texelFetch(uCasters, ivec2(2, row), 0);
    vec4 z = texelFetch(uCasters, ivec2(3, row), 0);
    vec3 from = vWeatherWorld - vec3(x.w, y.w, z.w);
    from = vec3(dot(x.xyz, from), dot(y.xyz, from), dot(z.xyz, from));
    #ifdef WEATHER_ACTOR
      if (all(greaterThan(from, texelFetch(uCasters, ivec2(4, row), 0).xyz - 0.05)) && all(lessThan(from, texelFetch(uCasters, ivec2(5, row), 0).xyz + 0.05))) continue;
    #endif
    vec3 way = vec3(dot(x.xyz, ray), dot(y.xyz, ray), dot(z.xyz, ray));
    way += vec3(lessThan(abs(way), vec3(1e-5))) * 2e-5;
    for (int b = 0; b < ${BOXES}; b++) {
      vec3 a = (texelFetch(uCasters, ivec2(6 + 2 * b, row), 0).xyz - from) / way;
      vec3 c = (texelFetch(uCasters, ivec2(7 + 2 * b, row), 0).xyz - from) / way;
      vec3 enters = min(a, c), leaves = max(a, c);
      if (max(max(enters.x, enters.y), max(enters.z, 0.0)) < min(min(leaves.x, leaves.y), min(leaves.z, 1.0))) {
        lit = min(lit, 1.0 - (entry - float(row)) / ${num(0.9)});
        break;
      }
    }
  }
  return lit;
}
`

/** In Three's unrolled spot loop, only the leading headlight slots have actor-shadow data. */
export const SHADE_BEAM = /* glsl */ `
		#if UNROLLED_LOOP_INDEX < ${BEAMS}
			if (directLight.visible) directLight.color *= actorShade(${MOST_LAMPS} + UNROLLED_LOOP_INDEX, uBeamAt[ i ]);
		#endif
`
