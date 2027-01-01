/**
 * Stand-ins for the shader warm-up: one tiny mesh per material the streamed world and the actors
 * draw, built the way the real meshes are (vertex colours; trees instanced with instance colours; a
 * tuft of the ground cover, its one spot instanced as a chunk's are; a car in the vehicles'
 * material with its x-ray box and its lamps on and off; the signal lamps a train and a crossing
 * light), so `PixelView.compile` builds every program before the first frame. The first view need
 * not hold a river, a tree, a lit car or a train: wherever the player goes later, nothing compiles
 * mid-game. The effects (marks, smoke, rain, snow, bolts) are in the scene from the
 * start and compile with it; the level crossings' arms and lights, hidden until their ground is in
 * memory, take the actors' and the signal lamps' programs warmed here.
 *
 * @module render/stand-ins
 */
import { BufferGeometry, Float32BufferAttribute, Group, type InstancedMesh, Mesh } from "three"

import { treeSize } from "../sim/map/index.ts"
import { VehicleNode } from "./actors.ts"
import { bloodMaterial } from "./blood.ts"
import {
  actorMaterial,
  decalMaterial,
  solidMaterial,
  terrainMaterial,
  treeMaterial,
  vehicleMaterial,
  waterMaterial,
} from "./geometry.ts"
import { coverMaterial } from "./ground-cover/material.ts"
import { coverMesh } from "./ground-cover/shapes.ts"
import {
  cabinLightMaterial,
  glowMaterial,
  signalLampMaterials,
  vehicleLampMaterials,
} from "./sky/glow.ts"
import { treeMeshes } from "./trees.ts"

/** One triangle with the attributes every world mesh has: position, normal and colour (linear, three channels); its material code, left out, reads as plain. */
const triangle = (): BufferGeometry =>
  new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0, -0.1], 3))
    .setAttribute("normal", new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
    .setAttribute("color", new Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3))

/** The stand-ins, under one group to compile (never drawn: the group is not added to the scene), and how to free them. */
export const standIns = (): { readonly group: Group; readonly dispose: () => void } => {
  const shape = triangle(),
    group = new Group()
  const car = new VehicleNode("panda", 0xffffff, shape, vehicleMaterial)
  car.showXray(true) // x-ray boxes are built the first time they show
  // One broadleaf at the origin, on no ground (no tile need be in memory): an InstancedMesh with instance colours, as every chunk's trees are.
  const trees: Array<InstancedMesh> = treeMeshes(
    [0, 0, treeSize({ height: 12, crown: 3.5 }), 1],
    treeMaterial,
    () => 0,
    [{ kind: "broadleaf", wood: false, snag: false, phase: 0, north: 0, lean: [0, 0], flat: 0 }],
  )
  const tuft = coverMesh("tuft", new Float32Array(4), coverMaterial)
  group.add(
    ...[
      solidMaterial,
      terrainMaterial,
      decalMaterial,
      waterMaterial,
      actorMaterial,
      glowMaterial,
      vehicleLampMaterials.lit({ brake: false }),
      signalLampMaterials.on,
      signalLampMaterials.off,
      cabinLightMaterial,
      bloodMaterial,
    ].map((material) => new Mesh(shape, material)),
    car,
    ...trees,
    tuft,
  )
  return {
    group,
    dispose: () => {
      shape.dispose()
      car.dispose()
      for (const tree of trees) tree.dispose()
      tuft.geometry.dispose()
    },
  }
}
