/**
 * The guns in the browser (docs/architecture/host-loop.md): the mouse and the aim the controls take from it, how
 * far the view slides toward what the player aims at, and the crosshair and the corner drawn each frame. The view is the
 * one drawn last: an aim is read between two frames, and the player sees it against the last of them.
 *
 * @module hud/gunplay
 */
import { Vec2 } from "@typeonce/ritmo-math"

import { zOf } from "../render/ground.ts"
import type { PixelView } from "../render/pipeline.ts"
import type { DeviceControls, mergeControls } from "../sim/controls.ts"
import type { PlayerViewModel } from "../sim/index.ts"
import { aimSlide, axesAt, ELEVATION } from "../sim/view.ts"
import { aimOf, type DrawnPlayer, keyHost, makeMouse, type Picture, pointing } from "./aim.ts"
import { crosshairOn, makeCrosshair } from "./crosshair.ts"
import { makeGunCorner } from "./gun.ts"

/** What of the pixel view says where the map lies on the page. */
type View = Pick<PixelView, "focus" | "scale" | "texelsPerMetre" | "view" | "yaw">

/** Binds the guns to the page. `playable` in a game with guns; `mouse` where one may point them (not in mobile mode). */
export const makeGunplay = (
  document: Document,
  canvas: HTMLCanvasElement,
  view: View,
  { playable, mouse: pointed }: { readonly playable: boolean; readonly mouse: boolean },
) => {
  document.documentElement.classList.toggle("guns", playable)
  const mouse = playable && pointed ? makeMouse(canvas, window) : undefined,
    crosshair = makeCrosshair(document),
    corner = makeGunCorner(document)
  /** The player as drawn last, whom the pointer's aim is measured from, and whether the mouse pointed the gun at the last step. */
  let drawn: DrawnPlayer = { x: 0, y: 0, height: 0 },
    byPointer = false
  /** The view as drawn last, in the page's pixels: the picture starts at the canvas's bottom left, and its last row and column may be cut. */
  const picture = (): Picture => {
    const px = view.scale / devicePixelRatio
    return {
      x: view.focus.x,
      y: -view.focus.z,
      height: zOf(view.focus.y),
      yaw: view.yaw,
      middle: { x: (view.view.x / 2) * px, y: canvas.clientHeight - (view.view.y / 2) * px },
      metresPerPx: 1 / (px * view.texelsPerMetre),
    }
  }
  return {
    /** What the keyboard listens on: the page, less the browser's shortcuts on the guns' keys. */
    keys: keyHost(window),
    /** What the guns add to the devices `mergeControls` merges. */
    devices: {
      ...(mouse === undefined ? {} : { mouse: mouse.device }),
      ...(playable
        ? {
            aimOf: (controls: DeviceControls) => {
              byPointer = pointing(controls, mouse?.at())
              return aimOf(controls, mouse?.at(), picture(), drawn)
            },
          }
        : {}),
    } satisfies Partial<Parameters<typeof mergeControls>[0]>,
    /** Lets a held mouse button go, until it is pressed again. */
    letGo: (): void => mouse?.letGo(),
    /** How far the view slides off `player` while they hold the gun up (ADR 0020); undefined while they do not. */
    slide: ({ pose, gun }: PlayerViewModel): Vec2.Vec2 | undefined => {
      const aim = gun?.aim
      if (aim?.holds !== true) return undefined
      const { right, up } = axesAt(view.yaw),
        off = Vec2.subtract(aim, pose),
        half = Vec2.scale(view.view, 1 / (2 * view.texelsPerMetre))
      const slide = aimSlide(
        { x: Vec2.dot(off, right), y: Vec2.dot(off, up) },
        { x: half.x, y: half.y / Math.sin(ELEVATION) },
      )
      return Vec2.add(Vec2.scale(right, slide.x), Vec2.scale(up, slide.y))
    },
    /**
     * Draws the corner and, where the gun points while it can be used, the crosshair in the cursor's place, for
     * `player` as drawn `at`. `hit`: a bullet has just struck someone or something that moves.
     */
    draw: (player: PlayerViewModel, at: Vec2.Vec2, hit: boolean): void => {
      drawn = { x: at.x, y: at.y, height: player.z }
      corner.draw(player.gun, player.mode === "foot")
      const aim = player.gun?.aim,
        shown = aim !== undefined && (byPointer || aim.holds || player.gamepad === true)
      const cursor = shown && byPointer ? "none" : ""
      if (mouse !== undefined && canvas.style.cursor !== cursor) canvas.style.cursor = cursor
      crosshair.draw(
        shown
          ? {
              ...crosshairOn(
                picture(),
                { pose: player.pose, aim },
                drawn,
                byPointer ? mouse?.at() : undefined,
              ),
              person: aim.person,
              hit,
            }
          : undefined,
      )
    },
  }
}
