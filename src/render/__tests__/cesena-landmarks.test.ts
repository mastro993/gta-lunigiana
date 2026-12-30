import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three"

import {
  MANUZZI_STANDS,
  manuzziFootZ,
  manuzziPoint,
  manuzziRoofZ,
  manuzziStandPoint,
} from "../../sim/map/cesena-access.ts"
import { MAP } from "../../sim/map/index.ts"
import { facesOf } from "../buildings/__tests__/shapes.ts"
import { drawFrontage, frontageOf } from "../buildings/frontage.ts"
import { buildingPiece } from "../buildings/piece.ts"
import { lookOf, topOf } from "../buildings/recipes.ts"
import { emptySink } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { manuzziStructurePieces } from "../manuzzi-structure.ts"
import { manuzziPieces } from "../manuzzi.ts"
import { hasParkingMarkings, parkingPiece } from "../parking.ts"
import { residentAround, vectorsAround } from "../testing.ts"

const sample = (id: number, x: number, y: number) => {
  const { buildings } = vectorsAround([{ x, y }], 8)
  return buildings.items
    .filter((b) => b.id === id)
    .map((b) => {
      const sink = emptySink()
      buildingPiece(b).draw(() => sink, 0, 0)
      return { b, mesh: sink.solid, paving: sink.decal }
    })
}

test("the Rocca has an elevated patrol walk without roofing its courtyard", () => {
  const curtain = sample(1083815, -219.4, -302.2).find(({ b }) => b.holes?.length === 1)
  assert.ok(curtain)
  const { position, normal } = curtain.mesh
  let walk = 0,
    battlement = 0
  for (let i = 0; i < position.length; i += 9) {
    const h = position[i + 1]!
    if (normal[i + 1]! > 0.99 && Math.abs(h - yOf(85.2)) < 0.05) {
      walk++
      const x = (position[i]! + position[i + 3]! + position[i + 6]!) / 3
      const y = -(position[i + 2]! + position[i + 5]! + position[i + 8]!) / 3
      assert.ok(Math.hypot(x + 222, y + 312) > 15, "patrol walk covers the middle of the courtyard")
    }
    if (h > yOf(86.7)) battlement++
  }
  assert.ok(walk > 30 && battlement > 100)
})

test("custom Cesena façades do not draw generic frontages over their details", () => {
  let generated = 0
  for (const [id, x, y] of [
    [185180766, 525.5, 699.5],
    [153198387, 67, -30],
    [153199080, -65, -239],
    [153197925, 431, -335],
    [153201156, 450, -425],
  ] as const) {
    const site = sample(id, x, y)[0]
    assert.ok(site, `missing building ${id}`)
    const frontage = frontageOf(site.b, lookOf(site.b))
    if (frontage === undefined) continue
    const generic = emptySink()
    drawFrontage(generic, site.b, frontage)
    const keys = new Set(
      facesOf(site.mesh).map(({ at, rgb }) => `${at.join(",")}|${rgb.join(",")}`),
    )
    const overlap = facesOf(generic.solid).filter(({ at, rgb }) =>
      keys.has(`${at.join(",")}|${rgb.join(",")}`),
    )
    generated += generic.solid.position.length
    assert.equal(overlap.length, 0, `generic frontage over building ${id}`)
  }
  assert.ok(generated > 0, "the sample buildings should exercise generic frontages")
})

test("the station and abbey have distinct silhouettes reflected in the sightline height", () => {
  for (const [id, x, y, height] of [
    [185180766, 525.5, 699.5, 12],
    [2468872, 1002.7, -813.8, 24],
  ] as const) {
    const site = sample(id, x, y)[0]
    assert.ok(site, `missing building ${id}`)
    const peak = site.mesh.position.reduce(
      (max, value, i) => (i % 3 === 1 ? Math.max(max, value) : max),
      -Infinity,
    )
    assert.ok(peak >= yOf(site.b.z0 + height), `missing detail above the main roof at ${id}`)
    assert.equal(peak, topOf(site.b))
    if (id === 185180766) {
      const { position } = site.paving
      let area = 0
      for (let i = 0; i < position.length; i += 9) {
        const [ax, , az, bx, , bz, cx, , cz] = position.slice(i, i + 9)
        area += ((bz! - az!) * (cx! - ax!) - (bx! - ax!) * (cz! - az!)) / 2
      }
      assert.ok(area > 1100 && area < 1800, "the paving should cover the forecourt, not the tracks")
    }
  }
})

test("the stone square has a recessed town hall loggia rather than painted arches", () => {
  const site = sample(153199080, -65, -239)[0]
  assert.ok(site)
  const geometry = site.mesh.geometry()
  const material = new MeshBasicMaterial()
  const model = new Mesh(geometry, material)
  const start = new Vector3(-10.6, yOf(site.b.z0 + 1.8), 258.2)
  const along = new Vector3(-60.7, 0, -22.4)
  const normal = new Vector3(-along.z, 0, along.x).normalize()
  const depth = (fraction: number) => {
    const from = start.clone().addScaledVector(along, fraction).addScaledVector(normal, 4)
    return new Raycaster(from, normal.clone().negate()).intersectObject(model)[0]?.distance
  }
  try {
    const pier = depth(0.1),
      bay = depth(0.15)
    assert.ok(pier !== undefined && bay !== undefined)
    assert.ok(bay - pier > 2, "the middle of a bay must be recessed from the pier")
  } finally {
    geometry.dispose()
    material.dispose()
  }
})

test("the Bonci's nine arches recess behind its piers and both theaters have modeled rooflines", () => {
  const bonci = sample(153197925, 431, -335)[0],
    verdi = sample(153201156, 450, -425)[0]
  assert.ok(bonci && verdi)
  for (const site of [bonci, verdi]) {
    const peak = site.mesh.position.reduce(
      (max, y, i) => (i % 3 === 1 ? Math.max(max, y) : max),
      -Infinity,
    )
    assert.ok(peak >= yOf(site.b.z0 + (site === bonci ? 18 : 10)))
    assert.equal(peak, topOf(site.b))
  }
  const geometry = bonci.mesh.geometry(),
    material = new MeshBasicMaterial()
  const model = new Mesh(geometry, material)
  const start = new Vector3(449.4, yOf(bonci.b.z0 + 1.8), 337.9),
    along = new Vector3(-37.7, 0, -6.5),
    normal = new Vector3(-along.z, 0, along.x).normalize()
  const depth = (fraction: number) => {
    const from = start.clone().addScaledVector(along, fraction).addScaledVector(normal, 4)
    return new Raycaster(from, normal.clone().negate()).intersectObject(model)[0]?.distance
  }
  try {
    for (let i = 0; i < 9; i++) {
      const pier = depth((i + 0.04) / 9),
        arch = depth((i + 0.5) / 9)
      assert.ok(pier !== undefined && arch !== undefined && arch - pier > 2.3, `Bonci bay ${i + 1}`)
    }
  } finally {
    material.dispose()
    geometry.dispose()
  }
})

test("the existing Piazza Aguselli lots draw parking lines without painting their access streets", () => {
  const { areas } = vectorsAround([{ x: 93, y: -351 }], 34)
  const parking = areas.items.filter(hasParkingMarkings)
  assert.equal(parking.length, 2)
  for (const area of parking) {
    const sink = emptySink()
    parkingPiece(area).draw(() => sink, 0, 0)
    assert.ok(sink.decal.position.length >= 15 * 18)
    for (let i = 0; i < sink.decal.position.length; i += 3) {
      const x = sink.decal.position[i]!,
        y = -sink.decal.position[i + 2]!
      assert.ok(y > -359.7 || y < -366, "markings cross the access street")
      if (y > -359.7) assert.ok(x < 103.2, "markings cross the eastern access street")
    }
  }
})

test("the mapped café and pizzeria have outdoor furniture on the square side", () => {
  for (const [id, x, y] of [
    [153198438, -38.5, -211.1],
    [153200766, -56.7, -198.4],
  ] as const) {
    const business = sample(id, x, y)[0]
    assert.ok(business)
    const { position, normal } = business.mesh
    let tabletops = 0
    for (let i = 0; i < position.length; i += 9) {
      const a = position[i]!,
        b = -position[i + 2]!
      const height = position[i + 1]! - terrainY(a, b)
      const area =
        Math.abs(
          (position[i + 3]! - a) * (position[i + 8]! + b) -
            (position[i + 6]! - a) * (position[i + 5]! + b),
        ) / 2
      if (normal[i + 1]! > 0.99 && b < y && height > 0.55 && height < 1.05 && area > 0.2)
        tabletops++
    }
    assert.equal(tabletops, 4)
  }
})

test("the Manuzzi terraces stay off the pitch and its four floodlights rise above the canopies", () => {
  const site = MAP.pois.find((p) => p.id === -124108183)
  assert.ok(site)
  residentAround([site], 120)
  let towers = 0,
    stands = 0,
    markings = 0
  for (const piece of manuzziPieces()) {
    const sink = emptySink()
    const { solid, decal } = sink
    piece.draw(() => sink, 0, 0)
    if (!decal.empty) {
      markings += decal.position.length / 9
      const pitchProps = new Mesh(solid.geometry(), new MeshBasicMaterial())
      pitchProps.updateMatrixWorld()
      for (const [u, v, label] of [
        [-34.04, -15, "south team shelter"],
        [-34.04, 15, "north team shelter"],
        [0, -54.39, "rear of the south goal"],
        [0, 54.39, "rear of the north goal"],
      ] as const) {
        const [x, y] = manuzziPoint(u, v)
        const ray = new Raycaster(new Vector3(x, terrainY(x, y) + 4, -y), new Vector3(0, -1, 0))
        assert.ok(ray.intersectObject(pitchProps).length > 0, label)
      }
      pitchProps.geometry.dispose()
      pitchProps.material.dispose()
      continue
    }
    let high = -Infinity
    for (let i = 0; i < solid.position.length; i += 3) {
      const dx = solid.position[i]! - 1515.85,
        dy = -solid.position[i + 2]! - 141.9
      const cross = 0.9945 * dx + 0.1046 * dy,
        along = 0.9945 * dy - 0.1046 * dx
      assert.ok(
        Math.abs(cross) > 32.83 || Math.abs(along) > 52.44,
        "solid seating crosses the field",
      )
      high = Math.max(high, solid.position[i + 1]!)
    }
    if (high > yOf(48.3)) {
      towers++
      const [x, y] = piece.pts
      assert.ok(x !== undefined && y !== undefined)
      const across = 0.9945 * (x - 1515.85) + 0.1046 * (y - 141.9),
        along = 0.9945 * (y - 141.9) - 0.1046 * (x - 1515.85)
      assert.ok(Math.abs(across) > 55 && Math.abs(along) > 79, "tower bases must clear the stands")
      assert.ok(!sink.glow.empty, "the tower has luminous fittings")
    } else if (high > yOf(36)) stands++
  }
  assert.equal(stands, 10, "four stands, four framed exterior approaches and two joins")
  assert.equal(towers, 4)
  assert.ok(markings > 400, "pitch outline, boxes and circle must render as ground markings")
})

test("the Manuzzi canopies leave the front rows open and still cover the rows behind them", () => {
  const pieces = manuzziStructurePieces()
  for (const [i, stand] of MANUZZI_STANDS.entries()) {
    const sink = emptySink()
    pieces[i]!.draw(() => sink, 0, 0)
    const canopy = new Mesh(sink.solid.geometry(), new MeshBasicMaterial())
    canopy.updateMatrixWorld()
    for (const [depth, covered] of [
      [2, false],
      [5, true],
    ] as const) {
      const [x, y] = manuzziStandPoint(stand, 0, stand.first + depth)
      const ray = new Raycaster(
        new Vector3(x, yOf(manuzziRoofZ(stand) + 1), -y),
        new Vector3(0, -1, 0),
        0,
        2,
      )
      assert.equal(ray.intersectObject(canopy).length > 0, covered, `stand ${i}, depth ${depth} m`)
    }
    canopy.geometry.dispose()
    canopy.material.dispose()
  }
})

test("both Manuzzi joins carry their neighbours' treads without overlapping the end stands", () => {
  const sink = emptySink()
  for (const piece of manuzziPieces().slice(0, 6)) piece.draw(() => sink, 0, 0)
  const terraces = new Mesh(sink.solid.geometry(), new MeshBasicMaterial())
  const foot = (u: number, v: number) => manuzziFootZ(...manuzziPoint(u, v))
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const checkTread = (u: number, v: number, expected: number | undefined) => {
    const [x, y] = manuzziPoint(u, v)
    assert.ok(expected !== undefined)
    assert.equal(foot(u, v), expected, `footing at ${u}, ${v}`)
    ray.ray.origin.set(x, yOf(47), -y)
    const hits = ray.intersectObject(terraces)
    assert.ok(
      hits.some(({ point }) => Math.abs(point.y - yOf(expected)) < 0.001),
      `missing tread at ${u}, ${v}`,
    )
    assert.ok(hits[0]!.point.y <= yOf(expected + 0.121), `overlapping tread at ${u}, ${v}`)
  }
  const east = MANUZZI_STANDS[1]
  try {
    for (const end of [MANUZZI_STANDS[2], MANUZZI_STANDS[3]]) {
      const { sign } = end
      checkTread(53.85, sign * 58.525, foot(0, sign * 58.525))
      for (const depth of [20.1, 21.65, 22.8]) {
        const u = east.first + depth
        const v = sign * (end.first + depth)
        const z = foot(0, v)
        checkTread(end.to - 0.5, v, z)
        checkTread(end.to + 0.1, v, z)
        checkTread(u, sign * (end.first + 0.5), z)
        checkTread(u, sign * (end.first - 0.5), z)
        checkTread(u, v, z)
      }
    }
  } finally {
    terraces.geometry.dispose()
    terraces.material.dispose()
  }
})
