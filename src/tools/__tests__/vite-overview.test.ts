import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { smallOverview } from "../overview-small.ts"
import { encodePngRgba, pngData } from "../png.ts"
import { smallOverviews } from "../vite-overview.ts"

/** A 404 × 200 px overview: green, its left 40 px clear, with a road 8 px wide that fades at its edges, in `shades` tones along it. */
const overview = (shades = 1) => {
  const [width, height] = [404, 200]
  const rgba = new Uint8Array(4 * width * height)
  for (let y = 0; y < height; y++)
    for (let x = 40; x < width; x++) {
      const across = Math.max(0, Math.min(1, 5 - Math.abs(y - 99.5))),
        tone = 200 + (x % shades)
      const blend = (road: number, grass: number) =>
        Math.round(road * across + grass * (1 - across))
      rgba.set([blend(tone, 60), blend(tone, 140), blend(180, 60), 255], 4 * (y * width + x))
    }
  return encodePngRgba(width, height, rgba)
}

/** The chunks of a PNG, by type. */
const chunks = (file: Buffer) => {
  const found = new Map<string, Buffer>()
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at))
    found.set(
      file.toString("latin1", at + 4, at + 8),
      file.subarray(at + 8, at + 8 + file.readUInt32BE(at)),
    )
  return found
}

test("the small overview is the overview half as large each way in a palette, its clear ground still clear", () => {
  const file = smallOverview(overview()),
    { width, height, data } = pngData(file),
    colours = chunks(file).get("PLTE")!
  assert.deepEqual([width, height], [202, 100])
  assert.deepEqual([...chunks(file).get("tRNS")!], [0], "only the first colour is clear")
  const at = (x: number, y: number) => data[y * (width + 1) + 1 + x]!
  const rgb = (x: number, y: number) => [...colours.subarray(3 * at(x, y), 3 * at(x, y) + 3)]
  assert.equal(at(19, 20), 0)
  assert.deepEqual(rgb(20, 20), [60, 140, 60])
  assert.deepEqual(rgb(100, 48), [200, 200, 180], "the road, whole pixels of it")
  assert.ok(file.equals(smallOverview(overview())), "the same bytes every time")
})

test("an overview of many colours keeps 64 of them, each pixel within a few of its own", () => {
  const file = smallOverview(overview(50)),
    { width, data } = pngData(file),
    colours = chunks(file).get("PLTE")!
  assert.ok(colours.length <= 3 * 65, `${colours.length / 3} colours`)
  // Along the road the tone climbs 200 to 249: the mean of the 2 px under x 100 (columns 200 and 201) is 200.5.
  const k = 3 * data[48 * (width + 1) + 1 + 100]!
  assert.ok(Math.abs(colours[k]! - 200.5) < 8, `${colours[k]}`)
})

test("a build emits the small overview the page names, and the dev server makes it when asked", () => {
  const root = mkdtempSync(join(tmpdir(), "gta-overview-"))
  try {
    mkdirSync(join(root, "map/monzone"), { recursive: true })
    writeFileSync(join(root, "map/monzone/overview.png"), overview())
    const emitted: Array<{ name: string; source: Buffer }> = [],
      warned: Array<string> = []
    const host = {
      emitFile: (file: { name: string; source: Buffer }) => `ref${emitted.push(file)}`,
      warn: (message: string) => void warned.push(message),
    }
    type Next = () => void
    interface Answer {
      setHeader: (name: string, value: string) => void
      end: (body: Buffer) => void
    }
    // The hooks Vite calls, with the parts of their arguments the plugin reads.
    interface Hooks {
      configResolved: (config: unknown) => void
      transform: (this: typeof host, code: string, id: string) => { code: string } | undefined
      configureServer: (server: unknown) => void
    }
    const plugin = (command: string) => {
      const hooks = smallOverviews() as unknown as Hooks
      hooks.configResolved({ command })
      return hooks
    }
    const code = 'const a = new URL("./map/monzone/overview-small.png", import.meta.url)'
    const id = join(root, "page.ts")
    assert.equal(
      plugin("build").transform.call(host, code, id)?.code,
      "const a = new URL(import.meta.ROLLUP_FILE_URL_ref1, import.meta.url)",
    )
    assert.equal(emitted[0]!.name, "overview-small.png")
    assert.ok(emitted[0]!.source.equals(smallOverview(overview())))
    assert.throws(
      () => plugin("build").transform.call(host, code.replace("import.meta.url", "here"), id),
      /overview-small\.png/,
      "a URL written so that the plugin would miss it",
    )
    const unbuilt = code.replace("monzone", "cesena")
    assert.equal(plugin("build").transform.call(host, unbuilt, id)?.code, unbuilt, "no maps built")
    assert.equal(warned.length, 1)
    assert.match(warned[0]!, /cesena[/\\]overview\.png is missing/)
    assert.equal(plugin("build").transform.call(host, "const a = 1", id), undefined)
    assert.equal(plugin("serve").transform.call(host, code, id), undefined)

    let serve = (_request: { url: string }, _response: Answer, _next: Next) => {}
    plugin("serve").configureServer({
      config: { root },
      middlewares: { use: (handler: typeof serve) => (serve = handler) },
    })
    const heads: Array<string> = [],
      bodies: Array<Buffer> = []
    let passed = 0
    const ask = (url: string) =>
      serve(
        { url },
        {
          setHeader: (name, value) => heads.push(`${name}: ${value}`),
          end: (body) => bodies.push(body),
        },
        () => passed++,
      )
    ask("/map/monzone/overview-small.png?t=1")
    ask("/map/monzone/overview.png")
    assert.deepEqual([heads, passed], [["content-type: image/png"], 1])
    assert.ok(bodies[0]!.equals(emitted[0]!.source))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
