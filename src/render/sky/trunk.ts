/**
 * How long a tree's trunk is drawn, told to its shaders by its instance matrix.
 *
 * @module render/sky/trunk
 */
/**
 * How a tree's instance matrix carries its trunk's length t (crown heights under the crown's base,
 * `DEPTH` in render/tree-models at most) to the shader, which cuts the shared model's trunk there
 * (`TRUNK_GLSL`): its z axis is (1 − TRUNK_CODE · t) times its x axis long, at most 0.4% narrower,
 * which no one sees. A snag's axes are equal, and its model is cut nowhere. Left at `DEPTH`, a tall
 * tree's trunk ran up to 90 m into the ground, and the see-through cut showed it in the hole under
 * a hill as a pole.
 */
export const TRUNK_CODE = 1e-3
/** GLSL after `begin_vertex` for an instanced tree, drawn or in its shadow: its trunk cut at its own length (`TRUNK_CODE`). */
export const TRUNK_GLSL = /* glsl */ `
#ifdef USE_INSTANCING
{
  float trunk = (1.0 - length(instanceMatrix[2].xyz) / length(instanceMatrix[0].xyz)) / ${TRUNK_CODE};
  if (trunk > 0.01) transformed.y = max(transformed.y, -trunk);
}
#endif
`
