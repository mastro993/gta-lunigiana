import { Random, Vec2 } from "@typeonce/ritmo-math"

import { halfLength } from "../body.ts"
import { MENDS_BEYOND } from "../breaches.ts"
import { onGround } from "../felling.ts"
import { Explosion, Game, GameClock, Rivers, Rng, Time, Weather, Wildfire } from "../schema.ts"
import { airAt, snowAspect } from "../sky/climate.ts"
import { windAt } from "../sky/local.ts"
import { underfoot } from "../sky/underfoot.ts"
import { drynessOf } from "../water/flow.ts"
import { type Fire, type FireWeather, light, middleOf, spread, SPREADS_EVERY } from "../wildfire.ts"
import { inReach, playerPose } from "./reach.ts"

/** A blast lights what grows within this far of the wreck's nose and tail, or of a rocket's burst, m. TUNED. */
const LIGHTS_PAST = 4

/**
 * Wildfire (`wildfire.ts`): each blast lights the dry vegetation round it, and every half second the fires spread and burn out.
 * Burnt ground is whole again once the player is farther from it than a breach mends at (`MENDS_BEYOND`). Nothing spreads beyond the
 * player's reach (`inReach`), where the map is not in memory. The world's random stream is drawn from only while something burns.
 */
export const SpreadFire = Game.System(
  "Lunigiana/SpreadFire",
  {
    queries: { player: playerPose() },
    resources: {
      fire: Game.System.writeResource(Wildfire),
      rng: Game.System.writeResource(Rng),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      clock: Game.System.readResource(GameClock),
      weather: Game.System.readResource(Weather),
      rivers: Game.System.readResource(Rivers),
    },
    events: { explosions: Game.System.thisTick(Game.System.readEvent(Explosion)) },
  },
  ({ queries, resources, events }) => {
    const before = resources.fire.get(),
      blasts = events.explosions.all(),
      { step } = resources.time.get(),
      turn = step % SPREADS_EVERY === 0
    if (blasts.length === 0 && (!turn || before.burning.length + before.burnt.length === 0)) return
    const player = queries.player.each()[0]?.data.pose.get(),
      { seconds } = resources.clock.get(),
      sky = resources.weather.get(),
      weather: FireWeather = {
        ground: underfoot(sky, airAt(seconds, sky), snowAspect(seconds)),
        wind: (z) => windAt(sky, z),
        drought: drynessOf(resources.rivers.get(), seconds),
      },
      random = Random.draw(resources.rng)
    let fire: Fire = before
    for (const { x, y, z, model } of blasts)
      if (onGround(x, y, z))
        fire = light(fire, x, y, halfLength(model) + LIGHTS_PAST, step, weather, random)
    if (turn) {
      if (fire.burning.length > 0)
        fire = spread(fire, step, weather, random, (x, y) => inReach({ x, y }, player))
      if (player !== undefined) {
        const near = ({ i, j }: { readonly i: number; readonly j: number }) =>
          Vec2.distance({ x: middleOf(i), y: middleOf(j) }, player) <= MENDS_BEYOND
        if (![...fire.burning, ...fire.burnt].every(near))
          fire = { burning: fire.burning.filter(near), burnt: fire.burnt.filter(near) }
      }
    }
    if (fire !== before) resources.fire.set({ burning: [...fire.burning], burnt: [...fire.burnt] })
  },
)
