/**
 * What bullets do to people and animals (`Wound`), and how the player's health comes back (`Heal`).
 *
 * @module wounds
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { damageAt } from "../guns.ts"
import { boltFrom, heals, hurt, UNHURT } from "../health.ts"
import {
  Animal,
  CombatMove,
  Dead,
  Down,
  Driving,
  Fighter,
  Footing,
  Game,
  Gunplay,
  Motion,
  Player,
  Pose,
  Roam,
  Shot,
  Time,
} from "../schema.ts"

/** What a bullet does besides, TUNED: how fast it pushes whom it hits, m/s, and how many steps they stagger. */
const IMPACT = { push: 2, stagger: 12 } as const

/**
 * Takes each shot's damage from the people and animals its bullets hit, all of a shot's at once: less with distance, half for the
 * player. They are pushed the way the bullet went and stagger, and an animal bolts from the shooter; at no health they die, as the
 * struck by a car do.
 */
export const Wound = Game.System(
  "Lunigiana/Wound",
  {
    queries: {
      bodies: Game.Query({
        selection: {
          motion: Game.Query.write(Motion),
          fighter: Game.Query.optional(Fighter),
          player: Game.Query.optional(Player),
        },
        with: [Pose, Footing],
        without: [Dead, Driving],
      }),
      beasts: Game.Query({ selection: { roam: Game.Query.write(Roam) }, with: [Animal] }),
    },
    resources: {
      time: Game.System.thisTick(Game.System.readResource(Time)),
      gunplay: Game.System.readResource(Gunplay),
    },
    events: { shots: Game.System.thisTick(Game.System.readEvent(Shot)) },
    commands: Game.System.commands(
      Game.System.inserts(Fighter, CombatMove, Down, Dead),
      Game.System.removes(CombatMove),
    ),
  },
  ({ queries, resources, events, commands }) => {
    const { step } = resources.time.get()
    const wounds = new Map<
      number,
      { readonly damage: number; readonly way: Vec2.Vec2; readonly from: Vec2.Vec2 }
    >()
    for (const { gun, x, y, rays } of events.shots.all())
      for (const { passed = [], ...ray } of rays) {
        const { met, who, ...end } = ray
        if (who === undefined || (met !== "person" && met !== "animal")) continue
        const away = Ops.hypot(end.x - x, end.y - y),
          way = Vec2.normalizeOr({ x: end.x - x, y: end.y - y }, { x: 1, y: 0 }),
          // Halved by each garden wall and vehicle it went through.
          damage = damageAt(gun, away) / Ops.pow(2, passed.length) + (wounds.get(who)?.damage ?? 0)
        wounds.set(who, { damage, way, from: { x, y } })
      }
    if (wounds.size === 0) return
    for (const { entity, data } of queries.bodies.each()) {
      const wound = wounds.get(entity.id)
      if (wound === undefined) continue
      const { way, from } = wound,
        damage = Math.round(wound.damage),
        // Rounded down: up, 33 would kill the player in 6 hits and anyone else in 4.
        taken = data.player.present ? Math.floor(damage / 2) : damage,
        fighter = hurt(data.fighter.value() ?? UNHURT, taken, step, resources.gunplay.get())
      commands.insert(entity, [Fighter, fighter])
      data.motion.set({ vx: way.x * IMPACT.push, vy: way.y * IMPACT.push, spin: 0 })
      if (fighter.health === 0) {
        commands.remove(entity, CombatMove)
        commands.insert(entity, [Down, { until: step }], [Dead, { since: step }])
        continue
      }
      commands.insert(entity, [
        CombatMove,
        { _tag: "stagger", since: step, until: step + IMPACT.stagger },
      ])
      const beast = queries.beasts.get(entity.id)
      if (beast.ok) beast.value.data.roam.update((roam) => boltFrom(roam, from, step))
    }
  },
)

/** The player's health climbs back to half once nothing has hurt them for 10 s, on foot or at the wheel: `Fighter.hit` is kept only in a game with guns. */
export const Heal = Game.System(
  "Lunigiana/Heal",
  {
    queries: {
      player: Game.Query({
        selection: { fighter: Game.Query.write(Fighter) },
        with: [Player],
        without: [Dead],
      }),
    },
    resources: { time: Game.System.thisTick(Game.System.readResource(Time)) },
  },
  ({ queries, resources }) => {
    const { step } = resources.time.get()
    for (const { data } of queries.player.each()) {
      const fighter = data.fighter.get()
      if (heals(fighter, step)) data.fighter.set({ ...fighter, health: fighter.health + 1 })
    }
  },
)
