/**
 * The colours the HUD's maps are painted in (render/map-style), which `PALETTE` holds with the rest. The map
 * build paints the full map's overview in them, so a change here rebuilds the maps, and one to any other
 * colour (render/palette) does not.
 *
 * @module render/map-palette
 */
export const MAP_PALETTE = {
  // The HUD maps' look (render/map-style), a stylised game atlas the user chose on 2026-12-31 in place of the land cover's
  // own colours, which read as a satellite picture: design values, not measured. Open land sage, the fields olive, parks
  // and scrub lighter and the woods deeper green; the towns' ground blue-grey under slate buildings, the works a shade
  // darker, rock and gravel pale grey, a quarry paler; beaches tan; rivers and lakes cyan, a stream thinner than a pixel
  // a muted blue-green near the land (in cyan, the mountains' thousands of streams drowned the map), the sea deep blue; the rail
  // slate; the roads cream, the motorways and trunk roads white, the tracks grey-green.
  mapLand: 0x6c9c8c,
  mapFields: 0x7f9a74,
  mapPark: 0x76a68c,
  mapWood: 0x5f9078,
  mapWoodDark: 0x568770,
  mapTown: 0xa4acb4,
  mapWorks: 0x9aa1ab,
  mapRock: 0xb9bfbf,
  mapQuarry: 0xd3d6d4,
  mapSand: 0xcdb98e,
  mapWater: 0x44a4cc,
  mapStream: 0x62a2a8,
  mapSea: 0x2c84ac,
  mapBuilding: 0x7b87a3,
  mapRail: 0x5d6679,
  mapRoad: 0xece8dc,
  mapMotorway: 0xffffff,
  mapTrack: 0xbcc4b8,
} as const
