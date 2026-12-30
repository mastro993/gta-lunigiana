// What the sources say a building is (GLOSSARY: Evidence), each source's codes or tags read once,
// here, into one vocabulary: a claim. The CTR's code and use (ctr.ts), the DBT's and the NC5's type,
// use and state (dbt.ts, nc5.ts) and OSM's tags and points of interest (building-features.ts) each make one,
// and the classifier (building-types.ts) weighs a building's claims, never a source's own codes.
import type { BuildingType, Sign } from "../sim/map/building-types.ts"
import type { Tags } from "./osm.ts"

/**
 * What a source says a building is: its type outright, or less than a type, which its footprint and
 * its place settle: a place of worship (a church or a chapel by size), shops (a commercial building
 * or a home over a shop front by size), a mixed use (homes over shops), and the generic claims, a
 * home of any kind, OSM's own house and its terrace as hints of form, and a minor building.
 */
export type Claim = BuildingType | "worship" | "shops" | "mixed" | Generic
type Generic = "home" | "house" | "terrace" | "minor"

const GENERIC: ReadonlySet<Claim> = new Set<Generic>(["home", "house", "terrace", "minor"])

/** The claims that name a use, a monument or a state: they beat a class (a use such as "social" or "industrial"), which beats a generic claim, whatever the source. */
const NAMED: ReadonlySet<Claim> = new Set<Claim>([
  "town-hall",
  "school",
  "hospital",
  "police",
  "station",
  "worship",
  "bell-tower",
  "tower",
  "castle",
  "ruin",
  "construction",
])

/** Whether a claim names a use, a monument or a state. */
export const isNamed = (claim: Claim): boolean => NAMED.has(claim)

/** What the sources say of one building. */
export interface Evidence {
  /** Each source's claim, a survey's before OSM's. */
  readonly claims: readonly [Claim, ...ReadonlyArray<Claim>]
  /** The trade it shows, from OSM's points of interest and tags or the NC5's use. */
  readonly sign?: Sign
  /** Out of use, by the CTR's use. */
  readonly disused?: true
  /** Whether it stood in 1954, by Regione Toscana's dated footprints (dated-footprints.ts); absent where none says. */
  readonly old?: boolean
  /** The building record a DBT's or an NC5's unit belongs to: a house, or a block of them; no annex reaches past it. */
  readonly record?: string
}

/** The claim that wins: a named one, else a class, else a generic one; the first source's within a level. */
export const settled = (claims: Evidence["claims"]): Claim =>
  claims.find(isNamed) ?? claims.find((c) => !GENERIC.has(c)) ?? claims[0]

/**
 * The CTR's codes read as buildings (`Cod_CTR`, the old schema's `Codice`). Not buildings here:
 * overhangs (0206), canopies (0208), tents (0209), porticoes and loggias (0240, 0241), all open at
 * ground level, and semi-basements (0235). The old schema draws its ruins (0205) as `ML_l` lines.
 */
const CTR_CODES: Readonly<Record<string, Claim>> = {
  "0201": "home",
  "0202": "industrial",
  "0203": "worship",
  "0204": "construction",
  "0205": "ruin",
  "0207": "minor",
  "0210": "greenhouse",
  "0211": "station",
  "0212": "substation",
  "0215": "greenhouse",
  "0216": "barn",
  "0217": "tower",
  "0218": "silo",
  "0244": "garage",
}
/** What the CTR's use (`Dest_uso`) makes of a civil building (0201) and of a shed (0202); any other code says more than its use. */
const CTR_USES: Readonly<Record<string, Readonly<Record<string, Claim>>>> = {
  "0201": { "102": "civic", "103": "civic", "104": "industrial", "105": "shops", "106": "mixed" },
  "0202": { "102": "civic", "103": "civic", "105": "commercial" },
}
/** The CTR's use of a building out of use. */
const CTR_DISUSED = "107"

/** What a survey says of a unit: its claim, and the trade or the disuse its use gives. */
export type SurveyClaim = Pick<Evidence, "sign" | "disused"> & { readonly claim: Claim }

/** The claim of a CTR record of code `code` and use `use`, in either schema; undefined when the code is no building's. */
export const ctrClaim = (code: string, use = ""): SurveyClaim | undefined => {
  const claim = CTR_CODES[code]
  if (claim === undefined) return undefined
  return {
    claim: CTR_USES[code]?.[use] ?? claim,
    ...(use === CTR_DISUSED ? { disused: true } : {}),
  }
}

/** A DBT unit's or an NC5 footprint's attributes, as `dbtClaim` reads them. */
export type DbtAttrs = Readonly<Record<string, string>>

/**
 * The claim of a DBT unit standing on the ground or an NC5 footprint, from its building's state
 * (`edifc_stat`), type (`edifc_ty`) and use (`edifc_uso`, whose longer codes refine the shorter) or
 * its minor building's type (`edi_min_ty`); the first rule that holds wins. Undefined for the minor
 * buildings open at the sides (loggias 17, pressurised tents 14).
 */
export const dbtClaim = (a: DbtAttrs): SurveyClaim | undefined => {
  const ty = a.edifc_ty ?? "",
    uso = a.edifc_uso ?? "",
    min = a.edi_min_ty ?? ""
  const used = (...codes: ReadonlyArray<string>) => codes.some((code) => uso.startsWith(code))
  const claim = ((): Claim | undefined => {
    if (a.edifc_stat === "01") return "construction"
    if (a.edifc_stat === "02" || min === "06") return "ruin" // disused or ruined, archaeological
    if (ty === "07") return "bell-tower" // a place of worship by its use too
    if (min === "05") return "tower" // a tower or a gate
    if (ty === "10") return "castle"
    if (["06", "11", "22"].includes(ty) || used("05") || min === "18") return "worship" // baptistery, church, cathedral, place of worship, chapel
    if (uso === "0603" || used("060301", "060304")) return "station" // rail service (the NC5's), passenger station, halt
    if (used("0301")) return "hospital"
    if (used("0303")) return "school"
    if (used("0306")) return "police"
    if (used("080206")) return "substation"
    if (ty === "08" || used("08", "060302")) return "industrial" // shed, industry, rail depot
    if (ty === "09" || used("09")) return "barn" // rural building, agricultural use, cowshed, hayloft
    if (used("07")) return "commercial"
    if (used("02", "03", "10")) return "civic" // administrative, any other public service, recreation
    if (ty === "04") return "villa"
    if (ty === "05") return "row-house"
    if (min === "07") return "garage"
    if (min === "14" || min === "17") return undefined
    return min !== "" && min !== "-" ? "minor" : "home" // huts, kiosks, tombs and the other minor buildings
  })()
  if (claim === undefined) return undefined
  return { claim, ...(uso === "12" || used("1201") ? { sign: "hotel" } : {}) } // accommodation, hotels; not the camp sites (1203)
}

/** The claim an industrial artefact of the DBT's `020201_mn_ind` or the NC5's L6872 makes, by type (`mn_ind_ty`): greenhouses, silos, transformer cabins. */
export const ARTEFACTS: Readonly<Record<string, Claim>> = {
  "13": "greenhouse",
  "0703": "silo",
  "01": "substation",
}

/** A row of an OSM table: what one of the tag's values says. */
type TagRow<T> = readonly [says: T, key: string, values: ReadonlyArray<string>]

const says = <T>(rows: ReadonlyArray<TagRow<T>>, t: Tags): T | undefined =>
  rows.find(([, key, values]) => values.includes(t[key] ?? ""))?.[0]

/** The uses a point of interest gives the building that holds it, as a footprint's own tags do. */
const OSM_USES: ReadonlyArray<TagRow<Claim>> = [
  ["town-hall", "amenity", ["townhall"]],
  ["school", "amenity", ["school", "kindergarten", "college", "university"]],
  ["hospital", "amenity", ["hospital", "clinic", "nursing_home"]],
  ["police", "amenity", ["police", "fire_station"]],
  ["worship", "amenity", ["place_of_worship"]],
  ["castle", "historic", ["castle", "fort"]],
  ["civic", "amenity", ["library", "theatre", "community_centre", "arts_centre", "courthouse"]],
  ["civic", "tourism", ["museum"]],
]

/** What an OSM footprint's tags say, the first row that holds: the named uses and monuments, then the classes, then the generic values. */
const OSM_TAGS: ReadonlyArray<TagRow<Claim>> = [
  ["ruin", "building", ["ruins", "collapsed", "abandoned"]],
  ["construction", "building", ["construction"]],
  ["bell-tower", "building", ["bell_tower", "campanile"]],
  ["bell-tower", "man_made", ["campanile"]],
  ["bell-tower", "tower:type", ["bell_tower"]],
  ...OSM_USES.slice(0, 4),
  ["school", "building", ["school", "kindergarten", "college", "university"]],
  ["hospital", "building", ["hospital", "clinic"]],
  ["police", "building", ["police", "fire_station"]],
  ["castle", "building", ["castle", "fortress"]],
  ["worship", "building", ["church", "chapel", "cathedral", "shrine", "mosque"]],
  ["worship", "historic", ["church", "wayside_shrine"]],
  ...OSM_USES.slice(4, 6),
  ["station", "building", ["train_station"]],
  ["tower", "building", ["tower"]],
  ["tower", "man_made", ["tower"]],
  ...OSM_USES.slice(6),
  [
    "civic",
    "building",
    [
      "public",
      "civic",
      "government",
      "museum",
      "office",
      "stadium",
      "grandstand",
      "pavilion",
      "sports_hall",
      "riding_hall",
      "transportation",
    ],
  ],
  ["civic", "leisure", ["sports_centre", "sports_hall"]],
  ["commercial", "building", ["commercial", "retail", "supermarket", "restaurant", "business"]],
  ["commercial", "shop", ["mall", "supermarket"]],
  ["villa", "building", ["villa"]],
  ["condominio", "building", ["apartments"]],
  ["farmhouse", "building", ["farm", "farmhouse"]],
  ["barn", "building", ["barn", "farm_auxiliary", "stable", "cowshed", "sty", "poultry_house"]],
  ["silo", "building", ["silo", "storage_tank", "water_tank"]],
  ["silo", "man_made", ["silo", "storage_tank"]],
  ["substation", "building", ["transformer_tower"]],
  [
    "industrial",
    "building",
    ["industrial", "warehouse", "hangar", "depot", "manufacture", "parking", "bunker"],
  ],
  ["industrial", "man_made", ["works"]],
  ["greenhouse", "building", ["greenhouse"]],
  ["garage", "building", ["garage", "garages", "carport"]],
  ["terrace", "building", ["terrace"]],
  ["house", "building", ["house", "detached", "semidetached_house", "bungalow"]],
  [
    "minor",
    "building",
    ["shed", "hut", "cabin", "service", "kiosk", "toilets", "container", "static_caravan"],
  ],
]

/** What the tags of an OSM footprint say it is; a home where they say nothing (`building=yes`, nearly always a house). */
export const osmClaim = (t: Tags): Claim => {
  if (t.ruins !== undefined && t.ruins !== "no") return "ruin"
  return says(OSM_TAGS, t) ?? (t.power === undefined ? "home" : "substation")
}

/** What a point of interest says of the building that holds it: a use, and no more (a supermarket on a ground floor makes no condominio a commercial building). */
export const poiClaim = (t: Tags): Claim | undefined => says(OSM_USES, t)

/** The trades an OSM element shows, in the signs' order; any other shop is a `shop`. */
const OSM_SIGNS: ReadonlyArray<TagRow<Sign>> = [
  ["post", "amenity", ["post_office"]],
  ["pharmacy", "amenity", ["pharmacy"]],
  ["bank", "amenity", ["bank"]],
  ["bar", "amenity", ["bar", "cafe", "pub", "restaurant", "fast_food", "ice_cream"]],
  ["tobacco", "shop", ["tobacco"]],
  ["hotel", "tourism", ["hotel", "guest_house", "hostel", "motel"]],
  ["hotel", "building", ["hotel"]],
]

/** The trade an OSM footprint or point of interest shows, if any. */
export const osmSign = (t: Tags): Sign | undefined =>
  says(OSM_SIGNS, t) ??
  (t.shop === undefined || t.shop === "no" || t.shop === "vacant" ? undefined : "shop")
