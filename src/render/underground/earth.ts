/**
 * The cut earth of the section (render/underground/section): a sheet at the section's level that
 * shows wherever the hill stood over it, soil under the slope, then stony subsoil, then beds of the
 * Apennines' sandstone and marl tilted and folded, and the tunnel's bare floor under its road. It is lit by
 * the sky's light alone, dimmed: no sun comes down there.
 *
 * @module render/underground/earth
 */
import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial } from "three"

import { PALETTE } from "../palette.ts"
import { glslFloat as num, SKY_UNIFORMS } from "../sky/uniforms.ts"
import { GRAIN_GLSL } from "./grain.ts"
import { ROOF, SECTION_GLSL, SECTION_UNIFORMS } from "./section.ts"

/** The sheets' quads along a side. */
const QUADS = 64

/** Two sheets over the field, x and z from 0 to 1 across it: the section (y 1) and the tunnel's floor (y 0). */
const sheets = (): BufferGeometry => {
  const at: Array<number> = [],
    index: Array<number> = []
  for (const level of [0, 1])
    for (let j = 0; j <= QUADS; j++)
      for (let i = 0; i <= QUADS; i++) {
        const k = at.length / 3
        at.push(i / QUADS, level, j / QUADS)
        if (i < QUADS && j < QUADS)
          index.push(k, k + QUADS + 1, k + 1, k + 1, k + QUADS + 1, k + QUADS + 2)
      }
  return new BufferGeometry()
    .setAttribute("position", new BufferAttribute(new Float32Array(at), 3))
    .setIndex(index)
}

const colour = (hex: number) => ({ value: new Color(hex) })

const earthMaterial = new ShaderMaterial({
  uniforms: {
    ...SECTION_UNIFORMS,
    uAmbient: SKY_UNIFORMS.uAmbient,
    uLamps: SKY_UNIFORMS.uLamps,
    uExposure: SKY_UNIFORMS.uExposure,
    uSoil: colour(PALETTE.earthSoil),
    uSubsoil: colour(PALETTE.earthSubsoil),
    uSandstone: colour(PALETTE.earthSandstone),
    uMarl: colour(PALETTE.earthMarl),
  },
  vertexShader: /* glsl */ `
    ${SECTION_GLSL}
    varying vec3 vAt;
    varying float vFloor;
    void main() {
      vec2 xz = uSectionAt.xy + position.xz / uSectionAt.w;
      vFloor = 1.0 - position.y;
      float y = sectionAt(xz).z + (position.y > 0.5 ? uSectionOpen.x : ${num(-ROOF - 0.05)});
      vAt = vec3(xz.x, y, xz.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${SECTION_GLSL}
    uniform float uAmbient;
    uniform float uLamps;
    uniform float uExposure;
    uniform vec3 uSoil;
    uniform vec3 uSubsoil;
    uniform vec3 uSandstone;
    uniform vec3 uMarl;
    varying vec3 vAt;
    varying float vFloor;
    ${GRAIN_GLSL}
    void main() {
      vec4 s = sectionAt(vAt.xz);
      vec3 back = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
      vec2 p = floor(vAt.xz * 8.0) / 8.0;
      float deep = s.x - uSectionOpen.x;
      vec3 c;
      if (vFloor > 0.5) {
        // Past the walls, which meet farther out than their distance on the outside of a bend, and hide the rest.
        if (s.w < 0.5 || s.y > 1.0) discard;
        c = uSectionWall * (0.3 + 0.05 * sectionLattice(p * 8.0));
      } else {
        if (deep < -0.3 || overTrench(vAt, back, uSectionOpen.y)) discard;
        float rough = sectionNoise(p * 0.6) + 0.5 * sectionNoise(p * 1.9);
        // The beds: thick sandstone and thin marl between, tilted and folded, each of its own tone.
        float bed = dot(p, vec2(0.13, 0.1)) + 1.6 * sectionNoise(p * 0.03) + 0.5 * sectionNoise(p * 0.11) + 0.1 * rough;
        float tone = sectionLattice(vec2(floor(bed), 17.0)), within = fract(bed), thin = 0.25 + 0.3 * sectionLattice(vec2(floor(bed), 5.0));
        c = uSandstone * (0.72 + 0.5 * tone);
        if (within < thin) c = uMarl * (0.62 + 0.3 * step(0.5, fract(within / thin * 3.0)));
        else {
          // Joints break the sandstone into blocks.
          float along = dot(p, vec2(-0.1, 0.13)) * 1.6 + 0.35 * sectionNoise(p * 0.4) + 7.0 * tone;
          if (fract(along) < 0.035 || abs(fract((within - thin) / (1.0 - thin) * 2.0) - 0.5) < 0.03) c *= 0.55;
          else c *= 0.9 + 0.2 * sectionLattice(vec2(floor(along), floor(bed) * 2.0 + floor((within - thin) / (1.0 - thin) * 2.0)));
        }
        c *= 0.94 + 0.12 * sectionNoise(p * 2.3);
        float edge = deep + 2.0 * (rough - 0.75);
        if (edge < 4.5) c = mix(uSubsoil * (0.85 + 0.2 * sectionNoise(p * 2.0)), uSandstone * 1.1, sectionStone(p, 1.1, 0.5));
        if (edge < 1.3) c = mix(uSoil * (0.8 + 0.35 * sectionNoise(p * 3.0)), uSubsoil, sectionStone(p, 0.6, 0.15));
        // Dark away from the tunnel: the only light down there comes from it.
        c *= mix(1.0, 0.28, smoothstep(0.0, 22.0, s.y) * smoothstep(1.0, 8.0, deep));
      }
      // At night, a little of the lamps' light. No rain splashes here: the actors' alpha.
      gl_FragColor = vec4(c * (uAmbient * 0.75 + uLamps * 0.2 / uExposure), 2.0);
    }
  `,
})

/** The cut earth, drawn while the section is open (`visible`): one a page, its place the section's cells. */
export const earthMesh = (): Mesh => {
  const mesh = new Mesh(sheets(), earthMaterial)
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}
