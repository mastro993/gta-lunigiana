import assert from "node:assert/strict"
import { test } from "node:test"

import { Random } from "@typeonce/ritmo-math"
import { Color, InstancedMesh, Matrix4, ShaderLib, Vector3 } from "three"

import { PALETTE } from "../../palette.ts"
import { billowMaterial } from "../billows.ts"
import { FIRES } from "../flames.ts"
import {
  BLASTS_AT_ONCE,
  Blasts,
  CLODS,
  DEBRIS,
  DUST,
  FLASH,
  SHOCK,
  type Site,
  SMOKE,
  SPARKS,
} from "../index.ts"
import { CRATER_RADIUS, CRATERS } from "../scorch.ts"
import { SHAKE, shakeOf } from "../shake.ts"
import { TEMPER, temperOf } from "../temper.ts"

/** A seeded sequence: pieces fly every way, the same every run. */
const seeded = (seed = 7) => {
  const random = Random.make(seed)
  return () => random.next()
}
const GROUND = 99.4
/** A blast on level asphalt in still air, its centre 0.6 m up. */
const SITE: Site = {
  x: 10,
  y: 100,
  z: -20,
  ground: () => GROUND,
  surface: () => "asphalt",
  wind: [0, 0],
  paint: PALETTE.signalRed,
}
/** The home view: 30° down from the south-east. */
const BACK = new Vector3(1, 0.816, 1).normalize()
const blast = (site: Partial<Site> = {}, seed?: number) => {
  const blasts = new Blasts(seeded(seed))
  blasts.start({ ...SITE, ...site }, 0)
  return blasts
}
/** Every piece `mesh` draws: where it is, how big (its matrix's scale: decompose reads a zero scale as 1) and its colour. */
const pieces = (mesh: InstancedMesh) =>
  Array.from({ length: mesh.count }, (_, i) => {
    const m = new Matrix4()
    mesh.getMatrixAt(i, m)
    return {
      at: new Vector3().setFromMatrixPosition(m),
      size: new Vector3().setFromMatrixColumn(m, 0).length(),
      color: new Color().fromArray(mesh.instanceColor!.array, i * 3),
      heat: mesh.geometry.getAttribute("billow")?.getX(i) ?? 0,
    }
  })
const out = (p: { readonly at: Vector3 }) => Math.hypot(p.at.x - SITE.x, p.at.z - SITE.z)
const instanced = (blasts: Blasts) =>
  blasts.meshes.filter((mesh): mesh is InstancedMesh => mesh instanceof InstancedMesh)

test("the pools hold sixteen blasts in full, and past that the oldest pieces give way to a new blast's", () => {
  const blasts = blast()
  blasts.update(0.01, BACK)
  const solids = () => [blasts.debris, blasts.clods, blasts.sparks].map((l) => l.mesh.count)
  assert.deepEqual(solids(), [DEBRIS.count, CLODS.count, SPARKS.count])
  const puffs = blasts.billows.mesh.count
  assert.ok(puffs > 500, `${puffs} puffs`)
  for (let n = 0; n < BLASTS_AT_ONCE + 3; n++) blasts.start(SITE, n / 1000)
  blasts.update(0.01, BACK)
  assert.deepEqual(
    solids(),
    [DEBRIS.count, CLODS.count, SPARKS.count].map((n) => n * BLASTS_AT_ONCE),
  )
  assert.ok(blasts.billows.mesh.count >= puffs * (BLASTS_AT_ONCE - 0.2))
  assert.ok(blasts.billows.mesh.count <= blasts.billows.mesh.instanceMatrix.count)
  for (let n = 0; n < 6; n++) blasts.start(SITE, 2)
  blasts.start({ ...SITE, x: SITE.x + 200 }, 2)
  blasts.update(2, BACK)
  const last = pieces(blasts.billows.mesh).filter((p) => p.at.x > SITE.x + 100)
  assert.equal(
    last.filter((p) => p.heat >= FLASH.heat[0]).length,
    FLASH.count,
    "the last one whole",
  )
  assert.ok(last.length > 400, `${last.length} of its puffs`)
})

test("the flash is gone in 0.1 s, the fire burns for about a second, and the smoke stays the longest", () => {
  const blasts = blast()
  const puffs = (t: number) => {
    blasts.update(t, BACK)
    return pieces(blasts.billows.mesh).filter((p) => p.size > 0)
  }
  const flash = (t: number) => puffs(t).filter((p) => p.heat >= FLASH.heat[0])
  assert.equal(flash(0).length, FLASH.count, "in the frame it blows")
  assert.ok(Math.max(...flash(0.05).map((p) => p.size)) > 1.5, "swollen within 0.05 s")
  assert.equal(flash(0.11).length, 0)
  const burning = (t: number) => puffs(t).filter((p) => p.heat > 0.4).length
  assert.ok(burning(0.5) > 50, `${burning(0.5)} puffs on fire at 0.5 s`)
  assert.ok(burning(2) < 5, `${burning(2)} at 2 s`)
  const late = puffs(4)
  assert.ok(
    late.length > (SMOKE.count * TEMPER.smoke[0]) / 2 && late.every((p) => p.heat < 0.2),
    "cold smoke at 4 s",
  )
  assert.ok(Math.max(...late.map((p) => p.at.y)) > GROUND + 5, "risen")
  blasts.update(SMOKE.over[1] + SMOKE.life[1] + 0.01, BACK)
  assert.equal(blasts.billows.mesh.count, 0)
})

test("a shock wave races over the ground, a ring of dust after it, both along the ground's slope", () => {
  const slope = (x: number) => GROUND + 0.2 * (x - SITE.x)
  const blasts = blast({ ground: slope })
  const ring = (hex: number, t: number) => {
    blasts.update(t, BACK)
    return pieces(blasts.billows.mesh).filter((p) => p.color.getHex() === hex && p.heat === -1)
  }
  const shock = ring(PALETTE.limestone, 0.3)
  assert.equal(shock.length, SHOCK.count)
  const dust = ring(PALETTE.stoneLight, 0.3).filter((p) => p.at.y < slope(p.at.x) + 1)
  assert.ok(dust.length >= DUST.count)
  const nearest = Math.min(...shock.map(out))
  assert.ok(nearest > 5, `the wave ${nearest} m out at 0.3 s`)
  assert.ok(dust.filter((p) => out(p) < nearest).length > DUST.count * 0.8, "the dust behind it")
  for (const p of shock) assert.ok(Math.abs(p.at.y - slope(p.at.x) - 0.25) < 0.3, "on the slope")
})

// Regression: each puff ran straight for the ground where it stops, so on a bridge both rings sank through the deck.
test("on a bridge the shock wave and the dust run along the deck and out over its edge", () => {
  const blasts = blast({ ground: (x) => (Math.abs(x - SITE.x) < 4 ? GROUND : GROUND - 12) })
  for (const t of [0.05, 0.1, 0.2, 0.3]) {
    blasts.update(t, BACK)
    const low = pieces(blasts.billows.mesh).filter((p) => p.heat === -1 && out(p) < 4)
    for (const p of low) assert.ok(p.at.y > GROUND, `${out(p).toFixed(1)} m out at ${t} s`)
  }
})

test("the puffs draw from the farthest to the nearest along the view, whichever way it looks", () => {
  const blasts = blast()
  for (const back of [BACK, new Vector3(-1, 0.816, 1).normalize()]) {
    blasts.update(0.4, back)
    const near = pieces(blasts.billows.mesh).map((p) => p.at.dot(back))
    for (let i = 1; i < near.length; i++) assert.ok(near[i]! >= near[i - 1]! - 1e-3)
  }
})

test("the smoke drifts off on the wind", () => {
  const middle = (wind: readonly [number, number]) => {
    const blasts = blast({ wind })
    blasts.update(4, BACK)
    const puffs = pieces(blasts.billows.mesh)
    return puffs.reduce((sum, p) => sum + p.at.x, 0) / puffs.length
  }
  assert.ok(middle([6, 0]) > middle([0, 0]) + 5)
})

test("sparks and shards bounce off the ground and never sink under it", () => {
  const blasts = blast()
  // No shard goes within 4 s, so each keeps its place in the pool: its heights, frame by frame.
  const heights = Array.from({ length: DEBRIS.count }, () => [] as number[])
  for (let frame = 1; frame <= 240; frame++) {
    blasts.update(frame / 60, BACK)
    for (const p of pieces(blasts.sparks.mesh)) assert.ok(p.at.y > GROUND - 1e-3)
    pieces(blasts.debris.mesh).forEach((p, i) => heights[i]!.push(p.at.y))
  }
  const bounces = heights.filter((ys) =>
    ys.some((y, i) => i > 1 && y > ys[i - 1]! + 1e-3 && ys[i - 1]! < ys[i - 2]!),
  )
  assert.equal(bounces.length, DEBRIS.count)
  assert.ok(heights.flat().every((y) => y > GROUND - 1e-3))
})

// Regression: every piece's floor was the ground under the blast, so where the ground falls away (a hillside, beside a bridge) debris
// vanished metres up in the air.
test("debris comes down to the ground where it lands, on a slope falling away from the blast too, and lies there before it goes", () => {
  const ground = (x: number, z: number) => GROUND - 0.5 * Math.hypot(x - SITE.x, z - SITE.z) // 50 %, every way
  const blasts = blast({ ground })
  blasts.update(5.4, BACK)
  const lying = pieces(blasts.debris.mesh)
  assert.equal(lying.length, DEBRIS.count)
  blasts.update(5.5, BACK)
  pieces(blasts.debris.mesh).forEach((p, i) => {
    assert.ok(p.at.distanceTo(lying[i]!.at) < 1e-3, "at rest")
    const over = p.at.y - ground(p.at.x, p.at.z)
    assert.ok(Math.abs(over) < 0.5, `a shard ${out(p).toFixed(1)} m out ${over.toFixed(2)} m over`)
  })
  blasts.update(20, BACK)
  assert.equal(blasts.debris.mesh.count, 0)
})

// Regression: a piece's floor was held under the wreck's height, so those thrown uphill lay buried in the slope.
test("debris and clods thrown up a hillside set out from the blast, and lie on it, not in it", () => {
  for (const grade of [0.2, 0.5])
    for (const seed of [1, 2, 3, 4]) {
      const ground = (x: number) => GROUND + grade * (x - SITE.x)
      const blasts = blast({ ground }, seed)
      // Regression: a piece that lands uphill was drawn at its landing height from the moment it was thrown.
      blasts.update(0.001, BACK)
      for (const { at } of [...pieces(blasts.debris.mesh), ...pieces(blasts.clods.mesh)])
        assert.ok(Math.abs(at.y - SITE.y) < 1, `${grade}: thrown from ${at.y - SITE.y} m up`)
      blasts.update(5, BACK)
      const lying = [...pieces(blasts.debris.mesh), ...pieces(blasts.clods.mesh)]
      assert.ok(lying.some((p) => p.at.x > SITE.x + 3))
      for (const { at } of lying) {
        const over = at.y - ground(at.x)
        assert.ok(
          Math.abs(over) < 0.3,
          `${grade}: ${(at.x - SITE.x).toFixed(1)} m up, ${over.toFixed(2)} m over`,
        )
      }
    }
})

test("debris: a third in the body's paint, the rest charred", () => {
  const blasts = blast()
  blasts.update(0.1, BACK)
  const colors = pieces(blasts.debris.mesh).map((p) => p.color)
  const painted = colors.filter((c) => c.getHex() === PALETTE.signalRed)
  assert.equal(painted.length, DEBRIS.count / 3)
  assert.ok(
    colors.filter((c) => !painted.includes(c)).every((c) => c.r + c.g + c.b < 0.2),
    "charred: near black",
  )
})

test("one to three small fires stay burning on the ground for some seconds", () => {
  const blasts = blast()
  blasts.update(0.1, BACK)
  const shown = () => pieces(blasts.flames.mesh).filter((p) => p.size > 0)
  assert.equal(shown().length, 0, "not lit under the flash")
  blasts.update(6, BACK)
  assert.ok(
    shown().length > FIRES.tongues * 0.8 && shown().length <= TEMPER.fires[1] * FIRES.tongues,
  )
  for (const p of shown()) assert.ok(out(p) < 5 && p.at.y < GROUND + 2)
  blasts.update(0.3 + FIRES.burns[1] + 0.01, BACK)
  assert.equal(blasts.flames.mesh.count, 0)
})

test("no two blasts are alike: each has a size, a spread, a burn and bursts of its own", () => {
  const random = seeded(3),
    tempers = Array.from({ length: 200 }, () => temperOf(random))
  for (const key of ["size", "tall", "cools", "smoke", "streams", "bits", "fires"] as const) {
    const [least, most] = TEMPER[key],
      drawn = tempers.map((t) => t[key])
    assert.ok(Math.min(...drawn) >= least && Math.max(...drawn) <= most, key)
    assert.ok(Math.max(...drawn) - Math.min(...drawn) > 0.9 * (most - least), `${key} varies`)
  }
  const late = tempers.filter((t) => t.lobes.some((l) => l.late > 0.1)).length
  assert.ok(late > 40 && late < 180, `${late} of 200 with a second burst`)
  assert.ok(
    tempers.every((t) => t.lobes[0]!.late === 0),
    "every one goes off at once",
  )
  // As drawn, one after the other out of one random sequence: how tall and how wide the fire stands at 0.5 s.
  const blasts = new Blasts(seeded())
  const shapes = Array.from({ length: 12 }, (_, n) => {
    blasts.start(SITE, n * 100)
    blasts.update(n * 100 + 0.5, BACK)
    const fire = pieces(blasts.billows.mesh).filter((p) => p.heat > 0.4)
    return [Math.max(...fire.map((p) => p.at.y)) - GROUND, Math.max(...fire.map(out))] as const
  })
  for (const k of [0, 1] as const) {
    const sizes = shapes.map((s) => s[k])
    assert.ok(
      Math.max(...sizes) > 1.5 * Math.min(...sizes),
      sizes.map((v) => v.toFixed(1)).join(" "),
    )
  }
})

/** The corners of the crater left last that show, and how far each is over `ground`. */
const crater = (blasts: Blasts, n = 0) => {
  const { geometry } = blasts.scorch.mesh,
    at = geometry.getAttribute("position"),
    color = geometry.getAttribute("color"),
    size = at.count / CRATERS
  return Array.from({ length: size }, (_, v) => v + n * size)
    .filter((v) => color.getW(v) > 0)
    .map((v) => new Vector3().fromBufferAttribute(at, v))
}

test("a blast leaves a crater draped on the ground, its faces turned up, and the oldest gives way once the map holds its most", () => {
  const ground = (x: number, z: number) => GROUND + 0.3 * (x - SITE.x) - 0.1 * (z - SITE.z)
  const blasts = blast({ ground })
  const corners = crater(blasts)
  assert.ok(Math.max(...corners.map((at) => out({ at }))) > CRATER_RADIUS * 0.7)
  for (const at of corners) assert.ok(Math.abs(at.y - ground(at.x, at.z) - 0.05) < 1e-3)
  const { geometry } = blasts.scorch.mesh,
    at = geometry.getAttribute("position"),
    index = geometry.index!
  const corner = (i: number) => new Vector3().fromBufferAttribute(at, index.getX(i))
  for (let i = 0; i < geometry.drawRange.count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)]
    assert.ok(b.sub(a).cross(c.sub(a)).y > -1e-3, "turned up")
  }
  for (let n = 0; n < CRATERS; n++) blasts.start(SITE, 1)
  assert.equal(blasts.scorch.count, CRATERS)
})

test("a crater on a bridge ends at the deck's edge", () => {
  const blasts = blast({ ground: (x) => (x > SITE.x + 2 ? GROUND - 12 : GROUND) })
  for (const at of crater(blasts)) assert.ok(at.y > GROUND - 0.1, "none hangs into the valley")
})

test("the small fires stay on the wreck's level and out of the water", () => {
  const lit = (site: Partial<Site>) =>
    [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => {
      const blasts = blast(site, seed)
      blasts.update(6, BACK)
      return pieces(blasts.flames.mesh).filter((p) => p.size > 0)
    })
  const deck = lit({ ground: (x) => (x > SITE.x + 1.5 ? GROUND - 12 : GROUND) }),
    bank = lit({ surface: (x) => (x > SITE.x + 1.5 ? undefined : "grass") })
  assert.ok(deck.length > 0 && bank.length > 0)
  for (const p of deck) assert.ok(p.at.y > GROUND - 0.1, "none in the valley under the deck")
  for (const p of bank) assert.ok(p.at.x < SITE.x + 3, "none on the river's bed")
})

test("under water a blast throws up spray and leaves no crater or fire", () => {
  const blasts = blast({ surface: () => undefined })
  blasts.update(0.3, BACK)
  assert.equal(blasts.scorch.count, 0)
  assert.equal(blasts.flames.mesh.count, 0)
  assert.ok(pieces(blasts.billows.mesh).some((p) => p.color.getHex() === PALETTE.foam))
})

test("the camera's shake is strongest as the blast goes off beside the player, and dies away with time and distance", () => {
  const most = (from: number, to: number, away: number) => {
    let found = 0
    for (let t = from; t < to; t += 1 / 240)
      found = Math.max(found, Math.hypot(...shakeOf(t, away)))
    return found
  }
  assert.ok(most(0, 0.1, 0) > 0.4 && most(0, 1, 0) < 2 * SHAKE.most)
  assert.ok(most(0.3, 0.5, 0) < most(0, 0.1, 0) / 3)
  assert.ok(most(0, 0.1, 40) < most(0, 0.1, 0) / 3)
  assert.deepEqual(
    [shakeOf(SHAKE.lasts, 0), shakeOf(0, SHAKE.felt)],
    [
      [0, 0],
      [0, 0],
    ],
  )
  const blasts = blast()
  blasts.update(0.02, BACK)
  const [across, up] = blasts.shake(SITE.x, SITE.z),
    size = Math.hypot(across, up) / Math.hypot(...shakeOf(0.02, 0))
  assert.ok(size >= TEMPER.size[0] && size <= TEMPER.size[1], "as big as the blast")
})

test("the billows' shader finds every anchor it patches in three's Lambert", () => {
  const { vertexShader, fragmentShader } = ShaderLib.lambert
  const shader = { vertexShader, fragmentShader, uniforms: {} }
  billowMaterial.onBeforeCompile(shader as never, undefined as never)
  assert.match(shader.vertexShader, /vBillow = billow/)
  assert.match(shader.fragmentShader, /float burning/)
  assert.ok(!/NaN|undefined/.test(shader.fragmentShader))
})

test("a blast stands still while sim time does, and empty pools upload nothing", () => {
  const blasts = blast()
  blasts.update(0.2, BACK)
  const drawn = () =>
    instanced(blasts).map((mesh) => mesh.instanceMatrix.array.slice(0, mesh.count * 16))
  const before = drawn()
  for (let frame = 0; frame < 30; frame++) blasts.update(0.2, BACK)
  assert.deepEqual(drawn(), before)

  const idle = new Blasts(seeded())
  idle.update(1, BACK)
  idle.update(2, BACK)
  const versions = (b: Blasts) =>
    instanced(b).map((mesh) => mesh.instanceMatrix.version + mesh.instanceColor!.version)
  assert.ok(versions(idle).every((v) => v === 0))
  blasts.update(60, BACK)
  const spent = versions(blasts)
  blasts.update(61, BACK)
  assert.deepEqual(versions(blasts), spent, "burnt out: nothing more uploaded")
})
