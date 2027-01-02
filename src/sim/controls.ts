/**
 * The player's controls: the actions the game knows, what the keyboard with the mouse, the gamepad
 * and the touch screen bind to them, and the merge of the three into the one snapshot the
 * simulation reads each step (`PlayerInput` in schema.ts), so gameplay, tests and replays never ask
 * which device it came from. Walking is one vector, `move`, any direction and any length up to 1; a
 * vehicle takes pedals and steering, which `driveOf` reads; a gun takes what `gunOf` reads and the
 * `Aim`, which the host works out, as only it knows the camera.
 *
 * @module controls
 */
import { Controls, Gamepad, Keyboard, Pointer, Touch } from "@typeonce/ritmo-browser"

const DECLARED = Controls.actions({
  buttons: [
    "gas",
    "brake",
    "steerLeft",
    "steerRight",
    "sprint",
    "handbrake",
    "action",
    "punch",
    "heavyPunch",
    "guard",
    "grab",
    "insult",
    "fire",
    "raise",
    "reload",
    // The four slots and hands free, then the ways round them: the mouse wheel, the pad's button and the touch icon.
    "firstGun",
    "secondGun",
    "thirdGun",
    "fourthGun",
    "handsFree",
    "nextGun",
    "previousGun",
    "lastGun",
    "gunWheel",
    "turnLeft",
    "turnRight",
    // Only the audio host hears it: no gameplay effect.
    "horn",
    // And this one only in a train's cab.
    "lowHorn",
  ],
  vectors: ["move", "aim"],
})

/** Every button action, in the order declared. */
export const ACTIONS = DECLARED.buttons
/** A button action. */
export type Action = (typeof ACTIONS)[number]

const UP = ["ArrowUp", Keyboard.code("KeyW")] as const,
  DOWN = ["ArrowDown", Keyboard.code("KeyS")] as const,
  LEFT = ["ArrowLeft", Keyboard.code("KeyA")] as const,
  RIGHT = ["ArrowRight", Keyboard.code("KeyD")] as const

/** The keys. The direction keys both walk and drive: held together they walk at 45°, and in a car each works in full. */
export const keyBindings = {
  move: Keyboard.vector({ up: UP, down: DOWN, left: LEFT, right: RIGHT }),
  gas: UP,
  brake: DOWN,
  steerLeft: LEFT,
  steerRight: RIGHT,
  sprint: ["Shift"],
  handbrake: [Keyboard.code("Space")],
  action: [Keyboard.code("KeyF"), "Enter"],
  punch: [Keyboard.code("KeyJ")],
  heavyPunch: [Keyboard.code("KeyK")],
  guard: [Keyboard.code("KeyL")],
  grab: [Keyboard.code("KeyG")],
  insult: [Keyboard.code("KeyI")],
  reload: [Keyboard.code("KeyR")],
  firstGun: [Keyboard.code("Digit1")],
  secondGun: [Keyboard.code("Digit2")],
  thirdGun: [Keyboard.code("Digit3")],
  fourthGun: [Keyboard.code("Digit4")],
  handsFree: [Keyboard.code("Digit0")],
  turnLeft: [Keyboard.code("KeyQ")],
  turnRight: [Keyboard.code("KeyE")],
  horn: [Keyboard.code("KeyH")],
  lowHorn: [Keyboard.code("KeyN")],
} as const

/** The mouse's buttons, which go with the keys: with a gun in hand it points, these fire and raise it, and the wheel switches. */
export const mouseBindings = {
  fire: ["primary"],
  raise: ["secondary"],
  nextGun: ["wheelDown"],
  previousGun: ["wheelUp"],
} as const

/**
 * The gamepad's buttons, by their place on the pad (`south` is A on an Xbox pad). The pedals and the
 * steering are not among them: `driveOf` reads how far the triggers and the stick go. Select and
 * Start are the menus' (`src/hud/gamepad.ts`). The triggers fire and raise a gun in hand, and punch
 * and guard without one (`meleeOf`).
 */
export const padBindings = {
  move: Gamepad.vector({ stick: "left" }),
  aim: Gamepad.vector({ stick: "right" }),
  sprint: ["south"],
  handbrake: ["south"],
  action: ["north"],
  punch: ["rightTrigger"],
  heavyPunch: ["rightBumper"],
  guard: ["leftTrigger"],
  grab: ["east"],
  insult: ["dpadUp"],
  fire: ["rightTrigger"],
  raise: ["leftTrigger"],
  reload: ["west"],
  lastGun: ["leftBumper"],
  turnLeft: ["dpadLeft"],
  turnRight: ["dpadRight"],
  horn: ["leftStick"],
  lowHorn: ["rightStick"],
} as const

/**
 * What no touch button does: the stick that aims raises the gun, and fires it at its edge (`gunOf`), and a tap on the gun
 * (`gunWheel`) opens the wheel, whose places are the buttons of the slots and of hands free.
 */
const NOT_TOUCHED = ["fire", "raise", "nextGun", "previousGun", "lastGun"] as const
type NotTouched = (typeof NOT_TOUCHED)[number]
/** An action with a touch button. */
export type TouchAction = Exclude<Action, NotTouched>
/** Every action with a touch button, in the order declared. */
export const TOUCH_ACTIONS = ACTIONS.filter(
  (action): action is TouchAction => !(NOT_TOUCHED as ReadonlyArray<Action>).includes(action),
)
/** The touch screen's controls: a stick that walks, one that aims, and a button for every other action. */
export const touchNames = { buttons: TOUCH_ACTIONS, sticks: ["move", "aim"] } as const

/**
 * Where the player points, m east (x) and north (y) of them on the ground at their own level: `by` the
 * pointer, the point under it, or `by` a stick, the way it leans and as far as it is pushed (0, 0 at
 * rest); `yaw` is the view's. The host works it out (`aimOf` below), the sim finds what stands there.
 */
export interface Aim {
  readonly by: "pointer" | "stick"
  readonly x: number
  readonly y: number
  readonly yaw: number
}
/** Nobody points anywhere. */
const NO_AIM: Aim = { by: "stick", x: 0, y: 0, yaw: 0 }

const devicesOf = ({
  keyboard = Keyboard.scripted(keyBindings, []),
  mouse = Pointer.scripted(mouseBindings, []),
  gamepad = Gamepad.scripted(padBindings, []),
  touch = Touch.scripted(touchNames, []),
}: {
  readonly keyboard?: Keyboard.Actions<typeof keyBindings>
  readonly mouse?: Pointer.Actions<typeof mouseBindings>
  readonly gamepad?: Gamepad.Actions<typeof padBindings>
  readonly touch?: Touch.Actions<TouchAction, "move" | "aim">
}) =>
  DECLARED.merge({
    keys: DECLARED.lacking(DECLARED.group({ keyboard, mouse }), ["lastGun", "gunWheel", "aim"]),
    gamepad: DECLARED.lacking(gamepad, [
      "gas",
      "brake",
      "steerLeft",
      "steerRight",
      "firstGun",
      "secondGun",
      "thirdGun",
      "fourthGun",
      "handsFree",
      "nextGun",
      "previousGun",
      "gunWheel",
    ]),
    touch: DECLARED.lacking(touch, NOT_TOUCHED),
  })
/** One step's controls as the devices give them, before the host says where they point. */
export type DeviceControls = ReturnType<ReturnType<typeof devicesOf>["snapshot"]>
/** One step's controls, every device's merged, and where they point. */
export type PlayerControls = DeviceControls & { readonly aim: Aim }

/**
 * Merges the devices into the one source `PlayerInput` takes; a device left out is never touched.
 * `aimOf` turns a step's pointer or stick into the `Aim`; left out, nobody points anywhere.
 */
export const mergeControls = ({
  aimOf = () => NO_AIM,
  ...devices
}: Parameters<typeof devicesOf>[0] & {
  readonly aimOf?: (controls: DeviceControls) => Aim
} = {}) => {
  const merged = devicesOf(devices)
  return {
    ...merged,
    snapshot: (): PlayerControls => {
      const controls = merged.snapshot()
      return { ...controls, aim: aimOf(controls) }
    },
  }
}

/** Nothing held and no device used yet: the input before the first step. */
export const idleControls: PlayerControls = {
  ...DECLARED.idle({
    keyboard: Keyboard.idle(keyBindings),
    mouse: Pointer.idle(mouseBindings),
    gamepad: Gamepad.idle(padBindings),
    touch: Touch.idle(touchNames),
  }),
  aim: NO_AIM,
}

/** A trigger pulled less than this is at rest: a worn one never quite reads 0. */
export const TRIGGER_REST = 0.1

/** How far a trigger is pulled past its rest, 0…1. */
const pull = (trigger: number): number => Math.max(0, (trigger - TRIGGER_REST) / (1 - TRIGGER_REST))

/**
 * What the controls ask of a vehicle: `throttle` from −1 (Brake) to 1 (Gas) and `steer` from −1
 * (right) to 1 (left). A key or a touch button works in full; while none is held, the pad's
 * triggers and its stick work as far as they are pushed.
 */
export const driveOf = ({
  actions,
  vectors,
  devices,
}: PlayerControls): { readonly throttle: number; readonly steer: number } => {
  const axis = (minus: Action, plus: Action) => +actions[plus].held - +actions[minus].held
  const { leftTrigger, rightTrigger } = devices.gamepad
  return {
    throttle: axis("brake", "gas") || pull(rightTrigger) - pull(leftTrigger),
    steer: axis("steerRight", "steerLeft") || 0 - vectors.move.x,
  }
}

/** How far the touch stick that aims is pushed to fire, 0…1: its edge. */
const FIRES_AT = 0.95

/**
 * What the controls ask of the gun in hand: to hold it `raised`, a `pulled` trigger (pressed this step),
 * a trigger `held` at the edge of the touch stick, which goes on firing a gun of one shot a press, a
 * trigger `down` by any device, which an automatic gun fires on, and a `reload`.
 */
export const gunOf = ({ actions, devices }: PlayerControls) => {
  const { x, y } = devices.touch.vectors.aim,
    held = Math.sqrt(x * x + y * y) >= FIRES_AT
  return {
    raised: actions.raise.held || x !== 0 || y !== 0,
    pulled: actions.fire.pressed,
    held,
    down: held || actions.fire.held,
    reload: actions.reload.pressed,
  }
}

/**
 * The player's blows: strikes pressed this step and the guard held. With a gun in hand (`armed`) the
 * gamepad's buttons for them are the gun's, so only the keys give them, and the gun is put away first.
 */
export const meleeOf = ({ actions, devices }: PlayerControls, armed: boolean) => {
  const { punch, heavyPunch, guard } = armed ? devices.keyboard.actions : actions
  return { punch: punch.pressed, heavyPunch: heavyPunch.pressed, guard: guard.held }
}
