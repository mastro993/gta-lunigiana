import { FIRST_GUNS } from "../carried.ts"
import { firstFooting } from "../footing.ts"
import { MAP } from "../map/index.ts"
import {
  asParked,
  CARABINIERI,
  carabinieriOn,
  carOn,
  PARKING,
  parkedOn,
  spotsWithin,
} from "../population/parked.ts"
import {
  CarInput,
  Footing,
  Game,
  Gunplay,
  Guns,
  Motion,
  Parked,
  Parking,
  Person,
  Player,
  Pose,
  PrevPose,
  Vehicle,
} from "../schema.ts"

/**
 * Setup: the player at the map spawn on their first footing, with their first gun in a game that has guns, the Carabinieri at their station, and the cars the spots' hash parks within
 * `PARKING.fill[1]` m of the start (`PopulateParked` keeps them round the player from then on); the title card hides them coming.
 */
export const SpawnWorld = Game.System(
  "Lunigiana/SpawnWorld",
  {
    resources: {
      parking: Game.System.readResource(Parking),
      gunplay: Game.System.readResource(Gunplay),
    },
    commands: Game.System.commands(
      Game.System.spawns(
        Player,
        Person,
        Pose,
        PrevPose,
        Motion,
        Footing,
        Guns,
        Vehicle,
        CarInput,
        Parked,
      ),
    ),
  },
  ({ resources, commands }) => {
    const start = MAP.spawns.player
    const player = [
      [Player, {}],
      [Pose, start],
      [PrevPose, start],
      [Motion, { vx: 0, vy: 0, spin: 0 }],
      [Footing, { z: firstFooting(start.x, start.y) }],
      [
        Person,
        {
          skin: 0xe7b896,
          hair: 0x2b1d14,
          shirt: 0xf0c93c,
          pants: 0x1d2b4f,
          age: "adult",
          female: false,
          outfit: "trousers",
          hairdo: "short",
          height: 1.78,
        },
      ],
    ] as const
    commands.spawn(
      resources.gunplay.get()
        ? Game.Command.spawn(...player, [Guns, FIRST_GUNS])
        : Game.Command.spawn(...player),
    )
    for (const index of CARABINIERI) commands.spawn(carabinieriOn(index))
    const { seed } = resources.parking.get()
    for (const index of spotsWithin(start, PARKING.fill[1])) {
      const car = carOn(seed, index)
      if (car !== undefined) commands.spawn(parkedOn(index, asParked(index, car)))
    }
  },
)
