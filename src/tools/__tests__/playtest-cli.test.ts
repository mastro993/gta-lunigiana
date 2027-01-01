import assert from "node:assert/strict"
import { test } from "node:test"

import { GRAPHICS_PRESETS } from "../../render/graphics.ts"
import { parseCli, parseSpot } from "../playtest-cli.ts"

test("parseSpot: name, map metres and an optional zoom; map; bad spots throw", () => {
  assert.deepEqual(parseSpot("monzone:-494,436.9"), {
    kind: "spot",
    name: "monzone",
    x: -494,
    y: 436.9,
  })
  assert.deepEqual(parseSpot("vinca-2:2274,-2620,4"), {
    kind: "spot",
    name: "vinca-2",
    x: 2274,
    y: -2620,
    zoom: 4,
  })
  assert.deepEqual(parseSpot("map"), { kind: "map" })
  // The name becomes a file name: no paths.
  for (const bad of ["../up:1,2", "a/b:1,2", "a:1", "a:1,x", "a:1,2,0", "a:1,2,3,4", ":1,2"])
    assert.throws(() => parseSpot(bad), /bad/, bad)
})

test("parseCli: shots, perf and drive with their defaults and flags; bad lines throw", () => {
  assert.deepEqual(
    parseCli(["shots", "http://localhost:5174/?seed=1", "out", "a:1,2", "map", "--port", "9444"]),
    {
      command: "shots",
      url: "http://localhost:5174/?seed=1",
      outdir: "out",
      spots: [{ kind: "spot", name: "a", x: 1, y: 2 }, { kind: "map" }],
      port: 9444,
      waitS: 6,
    },
  )
  assert.deepEqual(parseCli(["perf", "http://localhost:4173/", "--seconds", "3"]), {
    command: "perf",
    url: "http://localhost:4173/",
    port: 9333,
    warm: false,
    seconds: 3,
  })
  assert.equal((parseCli(["perf", "http://h/", "--warm"]) as { warm: boolean }).warm, true)
  assert.equal(
    (parseCli(["shots", "http://h/", "o", "map", "--wait", "1.5"]) as { waitS: number }).waitS,
    1.5,
  )
  assert.deepEqual(
    (parseCli(["shots", "http://h/", "o", "map", "--date", "2027-03-01"]) as { date: object }).date,
    { year: 2027, month: 3, day: 1 },
  )
  assert.deepEqual(parseCli(["perf", "http://h/", "--at", "4210,-2454", "--date", "2027-03-01"]), {
    command: "perf",
    url: "http://h/",
    port: 9333,
    warm: false,
    seconds: 10,
    at: { x: 4210, y: -2454 },
    date: { year: 2027, month: 3, day: 1 },
  })
  assert.deepEqual(
    parseCli([
      "perf",
      "http://h/",
      // A negative x takes the = form (node:util's parseArgs reads "-526,…" as a flag).
      "--at=-526,8474",
      "--date",
      "2026-10-22",
      "--time",
      "08:30",
      "--traffic",
      "20",
    ]),
    {
      command: "perf",
      url: "http://h/",
      port: 9333,
      warm: false,
      seconds: 10,
      at: { x: -526, y: 8474 },
      date: { year: 2026, month: 10, day: 22 },
      time: 8.5 * 3600,
      traffic: 20,
    },
  )
  assert.equal(
    (parseCli(["shots", "http://h/", "o", "map", "--time", "23:59"]) as { time: number }).time,
    23 * 3600 + 59 * 60,
  )
  for (const bad of ["8:00", "24:00", "12:60", "noon"])
    assert.throws(() => parseCli(["perf", "http://h/", "--time", bad]), /bad --time/)
  for (const bad of ["0", "2.5", "-1"])
    assert.throws(
      () => parseCli(["perf", "http://h/", "--at", "1,2", `--traffic=${bad}`]),
      /bad --traffic/,
    )
  assert.throws(() => parseCli(["perf", "http://h/", "--traffic", "5"]), /--traffic needs --at/)
  for (const bad of ["4210", "4210,", "a,b", "1,2,3"])
    assert.throws(() => parseCli(["perf", "http://h/", "--at", bad]), /bad --at/)
  for (const bad of ["2027-3-1", "2027-13-01", "1 March"])
    assert.throws(() => parseCli(["shots", "http://h/", "o", "map", "--date", bad]), /bad --date/)
  assert.deepEqual(parseCli(["drive", "http://h/"]), {
    command: "drive",
    url: "http://h/",
    port: 9333,
    speed: 40,
  })
  assert.deepEqual(
    parseCli([
      "drive",
      "http://h/",
      "--speed",
      "25.5",
      "--seconds",
      "30",
      "--route",
      "0,0,-10.5,2e3",
    ]),
    {
      command: "drive",
      url: "http://h/",
      port: 9333,
      speed: 25.5,
      seconds: 30,
      route: [0, 0, -10.5, 2000],
    },
  )
  for (const bad of [
    [],
    ["shots", "http://h/", "out"],
    ["perf"],
    ["perf", "http://h/", "extra"],
    ["perf", "not a url"],
    ["perf", "http://h/", "--port", "0"],
    ["perf", "http://h/", "--port", "70000"],
    ["perf", "http://h/", "--seconds=-1"],
    ["drive"],
    ["drive", "http://h/", "extra"],
    ["drive", "http://h/", "--speed", "0"],
    ["drive", "http://h/", "--seconds", "x"],
    ["drive", "http://h/", "--route", "1,2"],
    ["drive", "http://h/", "--route", "1,2,3"],
    ["drive", "http://h/", "--route", "1,2,3,y"],
    ["drive", "http://h/", "--route", "1,2,,4"],
  ])
    assert.throws(() => parseCli(bad), /bad|missing or extra/, bad.join(" "))
  assert.throws(() => parseCli(["perf", "http://h/", "--nope"]))
})

test("parseCli: frames takes a base src path and spots, the held weather, a page size, the rounds timed and graphics switches; shots the weather, a page size and the switches", () => {
  assert.deepEqual(
    parseCli([
      "frames",
      "http://h/?seed=1",
      "out",
      "/.research/base/src/",
      "monzone:-494,436.9,8",
      "--time",
      "23:00",
      "--weather",
      "storm",
      "--size",
      "3840x2160",
      "--rounds",
      "24",
      "--graphics",
      "low",
    ]),
    {
      command: "frames",
      url: "http://h/?seed=1",
      outdir: "out",
      base: "/.research/base/src",
      spots: [{ kind: "spot", name: "monzone", x: -494, y: 436.9, zoom: 8 }],
      port: 9333,
      waitS: 6,
      time: 23 * 3600,
      weather: "storm",
      size: { width: 3840, height: 2160 },
      rounds: 24,
      graphics: [
        {
          shadows: "off",
          ambientOcclusion: false,
          edgeHighlights: false,
          distanceHaze: false,
          surfaceDetail: false,
          shine: false,
          waterReflections: false,
          weatherDetail: "off",
          goldenHour: false,
          bloom: false,
          sunShafts: false,
          lampBeams: false,
          groundCover: false,
          ambientLife: false,
        },
      ],
    },
  )
  assert.equal(
    (
      parseCli(["shots", "http://h/", "o", "map", "--time", "07:00", "--weather", "fog"]) as {
        weather: string
      }
    ).weather,
    "fog",
  )
  assert.deepEqual(
    (parseCli(["shots", "http://h/", "o", "map", "--size", "1920x1080"]) as { size: unknown }).size,
    { width: 1920, height: 1080 },
  )
  // The weather is held with the clock: without one, shots would get the live weather.
  assert.throws(
    () => parseCli(["shots", "http://h/", "o", "map", "--weather", "fog"]),
    /--weather needs --time or --date/,
  )
  assert.throws(() => parseCli(["frames", "http://h/", "o", "/b", "map"]), /not the map/)
  assert.throws(() => parseCli(["frames", "http://h/", "o", "/b"]), /missing or extra/)
  for (const bad of ["sunny", ""])
    assert.throws(
      () => parseCli(["shots", "http://h/", "o", "map", "--time", "07:00", "--weather", bad]),
      /bad --weather/,
    )
  const graphics = (text: string) =>
    (parseCli(["shots", "http://h/", "o", "a:1,2", "--graphics", text]) as { graphics: unknown })
      .graphics
  assert.deepEqual(graphics("ultra"), {
    shadows: "sharp",
    ambientOcclusion: true,
    edgeHighlights: true,
    distanceHaze: true,
    surfaceDetail: true,
    shine: true,
    waterReflections: true,
    weatherDetail: "high",
    goldenHour: true,
    bloom: true,
    sunShafts: true,
    lampBeams: true,
    groundCover: true,
    ambientLife: true,
  })
  assert.deepEqual(
    graphics(
      "medium,edgeHighlights=false,shadows=sharp,weatherDetail=off,goldenHour=false,bloom=false,lampBeams=true,groundCover=true",
    ),
    {
      shadows: "sharp",
      ambientOcclusion: false,
      edgeHighlights: false,
      distanceHaze: true,
      surfaceDetail: true,
      shine: true,
      waterReflections: false,
      weatherDetail: "off",
      goldenHour: false,
      bloom: false,
      sunShafts: false,
      lampBeams: true,
      groundCover: true,
      ambientLife: true,
    },
    "each switch after the preset set to its level",
  )
  assert.deepEqual(
    (
      parseCli([
        "frames",
        "http://h/",
        "o",
        "/b",
        "a:1,2",
        "--graphics",
        "low",
        "--graphics",
        "ultra",
      ]) as {
        graphics: unknown
      }
    ).graphics,
    [GRAPHICS_PRESETS.low.switches, GRAPHICS_PRESETS.ultra.switches],
    "frames times every set",
  )
  assert.throws(
    () => parseCli(["shots", "http://h/", "o", "a:1,2", "--graphics", "low", "--graphics", "high"]),
    /shots takes one --graphics/,
  )
  for (const bad of [
    "Low",
    "toString",
    "",
    "high,",
    "high,godRays=true",
    "high,shadows=soft",
    "high,edgeHighlights=yes",
    "high,toString=true",
    "high,edgeHighlights",
  ])
    assert.throws(
      () => parseCli(["shots", "http://h/", "o", "a:1,2", "--graphics", bad]),
      /bad --graphics/,
    )
  for (const bad of ["3840", "0x10", "10x", "axb"])
    assert.throws(
      () => parseCli(["frames", "http://h/", "o", "/b", "a:1,2", "--size", bad]),
      /bad --size/,
    )
  for (const bad of ["0", "2.5", "x"])
    assert.throws(
      () => parseCli(["frames", "http://h/", "o", "/b", "a:1,2", "--rounds", bad]),
      /bad --rounds/,
    )
})
