/**
 * The Monzone palette (sRGB hex), hand-tuned from photo medians of the village
 * (.research/monzone-reference.md §2). Every colour the renderer and HUD draw
 * comes from here.
 *
 * @module render/palette
 */
export const PALETTE = {
  outline: 0x17161a,
  cobbleDark: 0x363b38,
  stoneDark: 0x5f5a51,
  stoneMid: 0x8b8170,
  stoneLight: 0xb3a78f,
  limestone: 0xcfccc0,
  marbleWhite: 0xf2efe6,
  plasterGrey: 0xbdbbb6,
  plasterCream: 0xe3d3ad,
  plasterOchre: 0xd4a85e,
  plasterPink: 0xd8a18c,
  roofTile: 0xb0664b,
  woodBrown: 0x4a3222,
  shutterGreen: 0x3d6155,
  // The buildings' roofs (render/buildings), measured on Regione Toscana's 2023 summer flight (rt_ofc.5k23, CC BY 4.0): the
  // median of each roof 1 m in from its walls, over the median of the asphalt in its square of 240 m, as the flight's strips
  // are not equally bright. The tiles are roofTile scaled in linear light by their medians over the 73 tiled roofs round
  // Monzone: the darkest quarter of 929 old homes' (0.68, 0.73, 0.78), whose middle half is roofTile's within 5%; the most
  // colourful quarter of 449 villette's and row houses' (1.33, 1.21, 1.10); and 235 blocks of flats' (0.79, 0.86, 0.93). The
  // greys are asphaltWorn scaled by their own medians over the asphalt: the darker and the lighter half of 109 slab roofs in
  // the upper Magra and the Zerasco (0.76, 0.70, 0.75) and (1.14, 1.10, 1.17); 67 metal works' (1.71, 1.70, 1.63); and the
  // darker and the lighter half of 83 flat roofs of schools, shops, offices and blocks, tar (0.71, 0.68, 0.68) and gravel
  // (1.80, 1.75, 1.52).
  tileOld: 0x945842,
  tileNew: 0xc8704f,
  tileWorn: 0x9e5f48,
  slab: 0x666261,
  slabLight: 0x7b7977,
  metalRoof: 0x95948b,
  roofTar: 0x63615c,
  roofGravel: 0x989687,
  // The buildings' walls and openings by type (render/buildings): design values from photos, from the prototype the user chose
  // the look on (docs/specs/building-types/prototype.html), not measured: the borghi's bare stone, grey, brown, warm and
  // smoke-darkened; old lime plaster; the villette's pastels; the offices', the barracks' and the blocks' plasters; concrete;
  // a greenhouse's panes; and shutters, roller shutters and doors.
  stoneGrey: 0x87847b,
  stoneBrown: 0x7c6f5e,
  stoneWarm: 0x9b8a72,
  stoneSmoked: 0x716a5e,
  plasterFaded: 0xc8b89a,
  plasterPeach: 0xe9bd98,
  plasterYellow: 0xead690,
  plasterRose: 0xe8c4b8,
  plasterWhite: 0xeeeadf,
  plasterSalmon: 0xdfa98f,
  plasterSand: 0xdccdb0,
  plasterBeige: 0xd9c6a2,
  plasterApricot: 0xe2b58f,
  concrete: 0xaaa9a2,
  concreteLight: 0xcfcdc6,
  greenhouseGlass: 0xb9c8c4,
  shutterFaded: 0x687868,
  shutterBrown: 0x6b4a30,
  rollerShutter: 0xbfb39b,
  garageDoor: 0x8a8478,
  steelDoor: 0x667780,
  // The painted iron of the balconies' and the terraces' railings, from the same prototype: darker, it reads as a hole.
  railingIron: 0x4f5853,
  // What the town centres hang on their walls (render/buildings): design values from the same prototype and from photos, not
  // measured. The dark under a portico, the slab over a school's door, the awnings' canvas, the flag's green and red (its white
  // is marbleWhite), and the signs' colours that are not named elsewhere here: the Poste's blue, a pharmacy's green, a bank's, a
  // hotel's dark red and the tobacconists' blue.
  archDark: 0x2e2a27,
  canopySlab: 0xd3cfc5,
  awningRed: 0xa8392f,
  awningGreen: 0x3e6a49,
  awningBlue: 0x35578c,
  awningCream: 0xe7dcc0,
  flagGreen: 0x1f8a4c,
  flagRed: 0xcd2b37,
  posteBlue: 0x1c3f8f,
  pharmacyGreen: 0x1f9a4a,
  bankGreen: 0x2f5f52,
  hotelRed: 0x8c2f3a,
  tobaccoBlue: 0x2a5fb0,
  grassDry: 0xb4b06a,
  grass: 0x7d9447,
  forestLight: 0x62783f,
  // The chestnut woods' canopy (render/tree-models: the chestnut's crown, which the other broadleaf kinds share), and the
  // reference the other woods' canopies are scaled from: on Regione Toscana's 2023 summer flight (rt_ofc.5k23) the chestnut
  // patches the oak, the hop-hornbeam, the robinia, the alder and the conifer were measured against (render/sky/season's
  // SUMMER_COLOUR, conifer below).
  forest: 0x47592f,
  forestDark: 0x2c3d22,
  // The conifer plantations' canopy (render/trees), their ground and their woods on the HUD's maps: forest scaled in linear light
  // by the medians of the black pine, Douglas fir and silver fir woods above 600 m over the chestnut woods' (400–800 m), on
  // Regione Toscana's 2023 summer flight (rt_ofc.5k23, CC BY 4.0): (0.82, 0.76, 0.83) over 44 conifer patches against 73
  // chestnut ones, each a 30 m square round a sample point of Regione Toscana's forest inventory, at least 80% of it under
  // canopy 3 m or taller, over its three nearest chestnut ones within 1.5 km, on a slope facing the same way within 45°.
  conifer: 0x404e2a,
  // Beech and pine canopies (render/trees): forest scaled in linear light by their orthophoto medians over the chestnut woods'
  // (400–800 m, north faces), on Regione Toscana's 2021 and 2023 summer flights (rt_ofc.5k21 and 5k23, CC BY 4.0), each pair
  // in one flight strip and aspect: beech (0.82, 0.79, 0.57) over 17 patches above 1250 m; pine (0.59, 0.58, 0.86) over the
  // pine woods on the Massa hills (the coast's stone pines read 4–7 times apart on the two flights).
  beech: 0x404f22,
  pine: 0x36442b,
  // The holm oak's evergreen crown (render/tree-models), a design value: forest scaled in linear light by (0.62, 0.68, 0.8),
  // darker than the deciduous oaks' and a little bluer, as its leathery leaves stand out dark among the chestnut woods'. Its
  // woods lie in Liguria, off the Tuscan flights the canopies above were measured on.
  holmOak: 0x384a2a,
  // The olive's grey-green crown (render/trees), and an olive grove on the HUD's maps: forest scaled in linear light by the
  // sunlit olive crowns' medians over the woods beside them, (1.90, 1.44, 1.81), on rt_ofc.5k23 over three groves round
  // Gragnola (250–460 m; the woods there low mixed broadleaf, not the chestnut woods beech and pine were scaled from).
  olive: 0x616a40,
  // The riparian kinds' canopies (render/trees), measured as the conifer was, on rt_ofc.5k23, over the IFT's sample points
  // whose first species is a poplar or a willow: the poplar (1.06, 1.10, 1.11) over 12 patches against 27 chestnut ones; the
  // willow (1.07, 1.14, 1.12) over 11 against their chestnut ones within 3 km, its patches at least 50% under canopy (its
  // strips are narrow: 5 pass the 80% test, reading (1.16, 1.23, 1.12)), a weak figure: the inventory's points are 400 m
  // cells' centres, and some of its patches show mixed broadleaf, not willow crowns.
  poplar: 0x495d32,
  willow: 0x495f32,
  // Out of leaf (render/sky/season): the grey-brown twigs of a bare chestnut or beech crown, the dull tan of the dead leaves a
  // downy oak holds through the winter, and the leaf litter on a broadleaf wood's floor. Design values, not measured.
  bareCrown: 0x7a6a5f,
  oakDead: 0x8c6a48,
  litter: 0x6e5b44,
  // Autumn (render/sky/season): each deciduous kind's crown as its leaves colour, the chestnut's and hop-hornbeam's yellow-brown,
  // the beech's copper, the oaks' brown, the poplar's and the robinia's yellow and the willow's yellow-green; and the chestnut's
  // cream catkins and the robinia's white racemes in flower. Design values, as dark as the summer canopies they replace, not
  // measured: the regional flights are flown in summer.
  autumnBroadleaf: 0x7a6226,
  autumnBeech: 0x7a421e,
  autumnOak: 0x624a2a,
  autumnPoplar: 0x8a7828,
  autumnWillow: 0x767030,
  blossom: 0xb0a668,
  robiniaBlossom: 0xc4c2aa,
  // A drought (render/sky/season): the dry olive-brown an exposed crown fades toward once the soil store has run dry, held through the season to the autumn's colours.
  // A design value, as dark as the summer canopies, not measured.
  drought: 0x6f6a36,
  dirtTrack: 0x8f7a58,
  // The beach and the sea (render/terrain, the water shader): limestone scaled in linear light by orthophoto medians over the
  // sunlit faces of the Parmignola jetties' Apuan limestone blocks beside the patches (the brighter half of 12 crest boxes), on
  // Regione Toscana's 2023 summer flight (rt_ofc.5k23, CC BY 4.0), which reaches only 300 m into Liguria at Marinella (no
  // photo licensed when they were measured covers Fiumaretta or Bocca di Magra): dry sand (0.75, 0.71, 0.68) over 9 patches; wet sand (0.41, 0.39,
  // 0.42) within 6 m of the waterline and the sea 3–12 m out (0.15, 0.24, 0.30) on 30 transects; the deep sea (0.004, 0.10,
  // 0.22) 480–700 m off the beach by Carrara's port, about 7–8 m deep by the profile of Regione Liguria's survey off Marinella
  // (the survey stops at the Parmignola, short of the patches); foam (1.46, 1.51, 1.61) over the same jetties on the 2024/25
  // flight's storm surf (rt_ofc.5k24). The woods' ratio the trees use turns these yellow and green: it maps the jetties'
  // limestone to 0xffffa5. The dust a sliding tyre throws up on sand and the rut it leaves take sand and sandWet too.
  sand: 0xb6afa1,
  sandWet: 0x8b8682,
  seaShallow: 0x57696e,
  seaDeep: 0x094560,
  foam: 0xf5f5ed,
  waterShallow: 0x8db4b0,
  waterDeep: 0x3f6d63,
  asphalt: 0x4b4d50,
  asphaltWorn: 0x74746f,
  carabinieriBlue: 0x1d2b4f,
  signalRed: 0xb8312b,
  signYellow: 0xf0c93c,
  flameOrange: 0xe8762c,
  // Not from the village photos: what the people and animals wear and bleed. A flat cap's tweed in two muted weaves, worn
  // dark leather shoes, the pink of a snout or an udder, a dark nose, a cow's pale horn, and a pool of blood, dark red as it
  // soaks into stone and asphalt.
  tweedBrown: 0x6e624d,
  tweedGrey: 0x5c5d55,
  shoe: 0x2e2621,
  snoutPink: 0xe2a29a,
  nose: 0x1c1a19,
  horn: 0xd8cdb4,
  blood: 0x6b0d10,
  // The ATR 220 "Swing" in Trenitalia's DPR livery (render/train), between it.wikipedia "Livrea DPR"'s RAL and Pantone swatches
  // and samples of Commons photos of units at Aulla, Fivizzano-Gassano and Lucca: the RAL 9006 silver side, the RAL 7021 window
  // band and cab panels, the blue of the roof, cantrail and hoods (the photos' brighter blue, not RAL 5002's), the front's RAL
  // 3020 red band, the gommagutta yellow swoosh and line, the Pantone 2296 lime doors, and the dark underframe and bogies.
  dprSilver: 0xb8bcbc,
  dprWindow: 0x2a2f33,
  dprBlue: 0x1f4fa8,
  dprRed: 0xc8161e,
  dprYellow: 0xf5b800,
  dprLime: 0xa8c23a,
  dprUnder: 0x2b2b2d,
  // Night and weather (render/sky): window glass by day, lit windows, lanterns and their light, headlight beams, rain, snow, lightning.
  windowGlass: 0x323a46,
  windowLit: 0xffc56e,
  windowAmber: 0xf09a4c,
  // A train's saloon at night (render/train): the cool white of LED strip lighting, against the homes' warm lamplight.
  cabinLit: 0xe4ecf0,
  lanternIron: 0x26241f,
  lampLight: 0xffcf8a,
  headlight: 0xfff1d0,
  rain: 0xb4c2d2,
  snowFlake: 0xf4f6fa,
  bolt: 0xe4e9ff,
  // Sky light (render/sky/light): the sun at 50° (its hue then follows the air mass), the moon, the hemisphere's sky and
  // ground by the sun's elevation (noon ≥ 30°, low sun, golden, sunset, blue hour, nautical twilight, night), the grey
  // of an overcast sky, a lightning flash, fog (its albedo, ≈ 0.83 linear: a thick fog reflects most light), slush ruts in snow.
  sun: 0xfff0d8,
  moonlight: 0x9fb4e0,
  skyNoon: 0xdbe8f5,
  groundNoon: 0x9a8a68,
  skyLow: 0xd8dce6,
  groundLow: 0x93795a,
  skyGolden: 0xdcbcaa,
  groundGolden: 0x8a6646,
  skySunset: 0xb49aa6,
  groundSunset: 0x684a40,
  skyBlueHour: 0x5e70a8,
  groundBlueHour: 0x2e3040,
  skyNautical: 0x4a5a8c,
  groundNautical: 0x22222e,
  skyNight: 0x46557f,
  groundNight: 0x1e1e28,
  skyOvercast: 0xa4aab2,
  flash: 0xdfe6ff,
  fog: 0xe8ebee,
  snowRut: 0x4a4640,
  // Snow lying on the ground, roofs and canopies (render/sky/surface): off-white, ≈ 0.72 linear, so a sunlit slope keeps its facets.
  snow: 0xdcdfe6,
  // The railway's static parts (render/rail, render/stations), estimated from photos of the line: grey limestone ballast, the
  // prestressed-concrete sleepers and UNI 60 rail of the 2010–12 renewal (rusty, its head polished where tyres cross it), worn
  // concrete crossing panels, the white barrier housing, the road light's grey pole and black back plate, a grey equipment
  // cabinet, the dark of a tunnel's mouth, a platform's concrete kerb, the blue of RFI's name boards (RAL 5017) and a station
  // canopy's grey metal (Gragnola's).
  ballast: 0x7f7a70,
  sleeperConcrete: 0xa9a49a,
  railSteel: 0x4d4640,
  railHead: 0x9c9a94,
  crossingPanel: 0x85827a,
  barrierWhite: 0xe4e2da,
  signalPole: 0x8d9190,
  signalBlack: 0x1e1e20,
  cabinetGrey: 0xa6aaa6,
  tunnelDark: 0x121114,
  kerb: 0xc4bfb2,
  rfiBlue: 0x0e518d,
  canopyGrey: 0x7c827f,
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
} as const satisfies Record<string, number>

/** `#rrggbb` CSS string of a palette (or any sRGB hex) colour. */
export const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`
