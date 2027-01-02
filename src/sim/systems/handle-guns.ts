/**
 * What puts a gun in the player's hand, switches it, takes it away and loads it. `Shoot` (guns.ts)
 * then aims and fires what is in hand.
 *
 * @module handle-guns
 */
import { Ops } from "@typeonce/ritmo-math"

import {
  HANDS,
  inHand,
  lockOf,
  pointed,
  stepped,
  switched,
  taken,
  unlocked,
  withSlot,
} from "../carried.ts"
import { gunOf, meleeOf, type PlayerControls } from "../controls.ts"
import { GUNS, LONG_AGO } from "../guns.ts"
import {
  Aiming,
  type AimingValue,
  BodyDrag,
  CombatMove,
  Down,
  Driving,
  Game,
  GiveGun,
  Guns,
  type GunsValue,
  Input,
  InWater,
  Player,
  Pose,
  type PoseValue,
  STEP,
  Time,
} from "../schema.ts"
import { reloadSteps } from "../spread.ts"

/** A gamepad's button let go within this many steps of going down, with nothing picked, is a tap (0.25 s). */
const TAP = Math.round(0.25 * STEP.hz)
/** The actions that put a slot in hand, and hands free. */
const PICKS = [
  ["firstGun", 0],
  ["secondGun", 1],
  ["thirdGun", 2],
  ["fourthGun", 3],
  ["handsFree", HANDS],
] as const

/** A gun just drawn: down, cold, and pointing the way its owner at `me` faces until it is aimed. */
const drawnAt = (me: PoseValue): AimingValue => ({
  raised: 0,
  holds: false,
  heat: 0,
  swing: 0,
  toward: null,
  pull: LONG_AGO,
  reload: 0,
  x: me.x + Ops.cos(me.angle),
  y: me.y + Ops.sin(me.angle),
  z: 0,
  ground: 0,
  person: false,
})

/** `guns` after a step's switching: the keys, the mouse wheel and the wheel of guns, which the pad holds open and a tap opens. */
const switching = (guns: GunsValue, input: PlayerControls, step: number): GunsValue => {
  const { actions } = input
  const close = (next: GunsValue): GunsValue => ({ ...next, wheel: null })
  for (const [action, slot] of PICKS)
    if (actions[action].pressed) return close(switched(guns, slot))
  if (actions.nextGun.pressed) return close(stepped(guns, 1))
  if (actions.previousGun.pressed) return close(stepped(guns, -1))
  if (actions.gunWheel.pressed)
    return { ...guns, wheel: guns.wheel === null ? { since: step, by: "touch", pick: null } : null }
  const wheel = actions.lastGun.pressed
    ? ({ since: step, by: "pad", pick: null } as const)
    : guns.wheel
  if (wheel?.by !== "pad") return guns
  // A stick that has not moved since the button went down is still aiming, and picks nothing.
  const pick = guns.lock?.lean
    ? wheel.pick
    : (pointed(guns, input.devices.gamepad.vectors.aim) ?? wheel.pick)
  if (actions.lastGun.held) return { ...guns, wheel: { ...wheel, pick } }
  if (pick !== null) return close(switched(guns, pick))
  return close(step - wheel.since <= TAP ? switched(guns, guns.last) : guns)
}

/** `switching`, with the aim locked from the pad's wheel opening until its stick may aim again; `toward` is where the gun points now. */
const chosen = (
  guns: GunsValue,
  input: PlayerControls,
  step: number,
  toward: number,
): GunsValue => {
  const stick = input.devices.gamepad.vectors.aim,
    lock = lockOf(guns.lock, stick, input.actions.lastGun.pressed, toward)
  return unlocked(switching(lock === guns.lock ? guns : { ...guns, lock }, input, step), stick)
}

/**
 * Takes the guns asked for (`GiveGun`), switches between the slots and hands free (a blow or a grab puts the gun away, and the
 * same press then gives it), and loads the gun in hand: a reload asked for, or begun by pulling the trigger on an empty magazine,
 * moves rounds from the class's stock when it ends, all of them or, for a gun that loads shell by shell, one after another. The
 * gun is in hand (`Aiming`) only where it can be used: on foot and on one's feet, out of the water, dragging nobody, no blow of
 * their own under way. Switching, or putting it out of hand, loses the reload under way. At the wheel what is held stays.
 */
export const HandleGuns = Game.System(
  "Lunigiana/HandleGuns",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          guns: Game.Query.write(Guns),
          aiming: Game.Query.optional(Aiming),
          down: Game.Query.optional(Down),
          driving: Game.Query.optional(Driving),
          wet: Game.Query.optional(InWater),
          drag: Game.Query.optional(BodyDrag),
          move: Game.Query.optional(CombatMove),
        },
        with: [Player],
      }),
      hand: Game.Query({ selection: { aiming: Game.Query.write(Aiming) }, with: [Player] }),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
    },
    events: { given: Game.System.readEvent(GiveGun) },
    commands: Game.System.commands(Game.System.inserts(Aiming), Game.System.removes(Aiming)),
  },
  ({ queries, resources, events, commands }) => {
    const { step } = resources.time.get(),
      input = resources.input.get(),
      given = events.given.all()
    for (const { entity, data } of queries.player.each()) {
      const before = data.guns.get()
      let guns = before
      for (const { gun } of given)
        if (Object.hasOwn(GUNS, gun)) guns = taken(guns, gun, 2 * GUNS[gun].magazine)
      if (!data.driving.present) {
        const blow = meleeOf(input, guns.held !== HANDS),
          away = input.actions.grab.pressed || blow.punch || blow.heavyPunch || blow.guard
        // Only a gun in hand is put away: hands free, the guard held stops no draw.
        guns =
          data.drag.present || (away && guns.held !== HANDS)
            ? { ...switched(guns, HANDS), wheel: null }
            : chosen(guns, input, step, data.aiming.value()?.toward ?? data.pose.get().angle)
      } else if (guns.wheel !== null) guns = { ...guns, wheel: null }
      if (guns !== before) data.guns.set(guns)
      const strikes = ["windup", "recovery"].includes(data.move.value()?._tag ?? "")
      const usable =
        guns.held !== HANDS &&
        !strikes &&
        !data.down.present &&
        !data.driving.present &&
        !data.wet.present
      if (usable !== data.aiming.present) {
        if (usable) commands.insert(entity, [Aiming, drawnAt(data.pose.get())])
        else commands.remove(entity, Aiming)
        continue
      }
      const hand = queries.hand.get(entity.id)
      if (!usable || !hand.ok) continue
      // Another gun in hand, by a switch or in the place of the one there, starts afresh: down, cold, nothing loading.
      if (inHand(guns) !== inHand(before)) {
        hand.value.data.aiming.set(drawnAt(data.pose.get()))
        continue
      }
      const aiming = hand.value.data.aiming.get(),
        { gun, rounds } = inHand(guns),
        { magazine, shells, class: gunClass } = GUNS[gun],
        stock = guns.stock[gunClass]
      if (aiming.reload > 0) {
        if (step < aiming.reload) continue
        const loaded = Math.min(shells ? 1 : magazine, magazine - rounds, stock)
        data.guns.set({
          ...guns,
          slots: withSlot(guns.slots, guns.held, { gun, rounds: rounds + loaded }),
          stock: { ...guns.stock, [gunClass]: stock - loaded },
        })
        const more = shells && rounds + loaded < magazine && stock > loaded
        hand.value.data.aiming.set({ ...aiming, reload: more ? step + reloadSteps(gun) : 0 })
        continue
      }
      const { reload, pulled, held, down } = gunOf(input),
        fires = pulled || (GUNS[gun].auto ? down : held)
      if (stock > 0 && rounds < magazine && (reload || (fires && rounds === 0)))
        hand.value.data.aiming.set({ ...aiming, reload: step + reloadSteps(gun) })
    }
  },
)
