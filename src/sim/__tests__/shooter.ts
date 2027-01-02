/**
 * A player with a gun in hand on Via Cesare Battisti, nobody else coming, for the tests that fire it.
 *
 * @module sim/__tests__/shooter
 */
import type { Gamepad, Pointer, Touch } from "@typeonce/ritmo-browser"
import { Ops } from "@typeonce/ritmo-math"

import { HANDS, inHand } from "../carried.ts"
import type { Aim, DeviceControls, TouchAction } from "../controls.ts"
import { GUNS } from "../guns.ts"
import { Aiming, CombatMove, Game, Guns, type GunsValue, Player, type PoseValue } from "../index.ts"
import { scripted, type Timeline } from "../testing-controls.ts"
import { ON_BATTISTI, start } from "../testing.ts"

/** The guns saved, with whether one is drawn and the rounds of the gun in hand and of its class's stock beside them. */
const seen = (guns: GunsValue | undefined) =>
  guns && {
    ...guns,
    drawn: guns.held !== HANDS,
    rounds: inHand(guns).rounds,
    stock: guns.stock[GUNS[inHand(guns).gun].class],
    stocks: guns.stock,
  }

const Held = Game.Inspector(
  "Test/Guns",
  {
    queries: {
      player: Game.Query({
        selection: {
          guns: Game.Query.optional(Guns),
          aiming: Game.Query.optional(Aiming),
          move: Game.Query.optional(CombatMove),
        },
        with: [Player],
      }),
    },
  },
  ({ queries }) =>
    queries.player.each().map(({ data }) => ({
      guns: seen(data.guns.value()),
      aiming: data.aiming.value(),
      move: data.move.value()?._tag,
    }))[0]!,
)

/** Up the street from the lane's start, `d` m on. */
export const ahead = (d: number): PoseValue => ({
  x: ON_BATTISTI.x + Ops.cos(ON_BATTISTI.angle) * d,
  y: ON_BATTISTI.y + Ops.sin(ON_BATTISTI.angle) * d,
  angle: ON_BATTISTI.angle,
})
/** The pointer 15 m up the street, or as far behind the player. */
export const upStreet =
  (way = 1) =>
  (): Aim => ({
    by: "pointer",
    x: (ahead(15).x - ON_BATTISTI.x) * way,
    y: (ahead(15).y - ON_BATTISTI.y) * way,
    yaw: 0,
  })

/** A game with guns on Via Cesare Battisti, nobody else coming, played on the devices given. */
export const play = (
  {
    keys,
    aimOf = upStreet(),
    ...devices
  }: {
    readonly keys?: Timeline
    readonly mouse?: Pointer.Timeline
    readonly gamepad?: Gamepad.Timeline
    readonly touch?: Touch.Timeline<TouchAction, "move" | "aim">
    readonly aimOf?: (controls: DeviceControls) => Aim
  } = {},
  { at = ON_BATTISTI, cast = {}, gunplay = true }: Partial<Scene> = {},
) => {
  const game = start([], [at, cast], {
    alone: true,
    gunplay,
    input: scripted(keys, { ...devices, aimOf }),
  })
  return { ...game, held: () => game.runtime.inspect(Held) }
}
interface Scene {
  readonly at: PoseValue
  readonly cast: NonNullable<Parameters<typeof start>[1]>[1]
  readonly gunplay: boolean
}

/** A click of a mouse's button at `frame`. */
export const click = (
  frame: number,
  button: Pointer.PhysicalButton = "primary",
): Pointer.Timeline => [
  { frame, press: [button] },
  { frame: frame + 1, release: [button] },
]

/** The ring's angle round the crosshair of `game`, degrees: the spread it shows. */
export const ringOf = (game: ReturnType<typeof play>): number => {
  const { gun, pose } = game.view()!,
    { x, y, radius } = gun!.aim!
  return (Ops.atan2(radius, Ops.hypot(x - pose.x, y - pose.y)) * 180) / Math.PI
}
