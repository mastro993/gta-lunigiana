// Rectangle arithmetic on the parts' rectangles (`Rect`, region.ts): the ground a rectangle keeps
// once another is taken from it.
import type { Rect } from "./region.ts"

/** `p` less `q`: up to four rectangles, `p` itself when they do not overlap. */
export const minus = (p: Rect, q: Rect): Array<Rect> => {
  if (q[0] >= p[2] || q[2] <= p[0] || q[1] >= p[3] || q[3] <= p[1]) return [p]
  const mx0 = Math.max(p[0], q[0]),
    mx1 = Math.min(p[2], q[2])
  const pieces: Array<Rect> = [
    [p[0], p[1], q[0], p[3]],
    [q[2], p[1], p[2], p[3]],
    [mx0, p[1], mx1, q[1]],
    [mx0, q[3], mx1, p[3]],
  ]
  return pieces.filter((r) => r[2] > r[0] && r[3] > r[1])
}
