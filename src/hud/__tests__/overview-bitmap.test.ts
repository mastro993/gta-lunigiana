import assert from "node:assert/strict"
import { test } from "node:test"

import { HttpError } from "../../stream.ts"
import { overviewBitmap, overviewPicture } from "../overview-bitmap.ts"

test("the overview downloads once, is decoded at each opening and let go at each closing, even when it comes late", async () => {
  const heard: Array<number | undefined> = []
  let downloads = 0,
    offline = true
  const bitmaps: Array<{ readonly n: number; closed: boolean; close(): void }> = []
  const overview = overviewBitmap(
    () => {
      downloads++
      return offline ? Promise.reject(new Error("offline")) : Promise.resolve(new Blob(["png"]))
    },
    () => {
      const bitmap = {
        n: bitmaps.length,
        closed: false,
        close() {
          this.closed = true
        },
      }
      bitmaps.push(bitmap)
      return Promise.resolve(bitmap)
    },
    () => heard.push(overview.bitmap?.n),
  )
  const settle = () =>
    new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  overview.want()
  await settle()
  assert.deepEqual([downloads, overview.bitmap, heard], [1, undefined, []], "a failed download")
  overview.release()
  offline = false
  overview.want()
  overview.want() // a repaint while it is open
  await settle()
  assert.deepEqual(
    [downloads, overview.bitmap?.n, heard],
    [2, 0, [0]],
    "tried again when it opens again",
  )
  overview.release()
  assert.deepEqual(
    [overview.bitmap, bitmaps[0]!.closed],
    [undefined, true],
    "let go when it closes",
  )
  overview.want()
  overview.release() // closed before its file came
  await settle()
  assert.deepEqual(
    [overview.bitmap, bitmaps.length, heard],
    [undefined, 1, [0]],
    "an opening closed before the file came decodes nothing",
  )
  overview.want()
  await settle()
  assert.deepEqual([downloads, overview.bitmap?.n, heard], [2, 1, [0, 1]], "downloaded once")
})

test("the overview decodes once for the opening still open when its file comes, and a download that failed while the map was shut is tried again", async () => {
  let arrive: (blob: Blob) => void = () => {},
    fail: (error: Error) => void = () => {},
    downloads = 0,
    decodes = 0
  const overview = overviewBitmap(
    () => {
      downloads++
      return new Promise<Blob>((resolve, reject) => {
        arrive = resolve
        fail = reject
      })
    },
    () => {
      decodes++
      return Promise.resolve({ close() {} })
    },
    () => {},
  )
  const settle = () =>
    new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  // opened and shut three times while the file downloads, then open when it comes
  for (let k = 0; k < 3; k++) {
    overview.want()
    overview.release()
  }
  overview.want()
  arrive(new Blob(["png"]))
  await settle()
  assert.deepEqual([downloads, decodes], [1, 1])
  assert.ok(overview.bitmap !== undefined)
  overview.release()
  // a fresh overview whose download fails after the map has shut
  const late = overviewBitmap(
    () => {
      downloads++
      return new Promise<Blob>((resolve, reject) => {
        arrive = resolve
        fail = reject
      })
    },
    () => Promise.resolve({ close() {} }),
    () => {},
  )
  late.want()
  late.release()
  fail(new Error("offline"))
  await settle()
  late.want()
  arrive(new Blob(["png"]))
  await settle()
  assert.equal(downloads, 3, "downloaded again at the next opening")
  assert.ok(late.bitmap !== undefined)
})

const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

/** A full map's picture whose files are 1000 (the small one) and 4000 px wide, and what it did: the downloads it started, the bitmaps it decoded, whether each is still held. A file 0 px wide does not decode. */
const picture = () => {
  const log: Array<string> = [],
    held = new Set<number>()
  const arrive: Record<string, (width: number | Error) => void> = {}
  const file = (name: string) => () => {
    log.push(name)
    return new Promise<Blob>((resolve, reject) => {
      arrive[name] = (width) =>
        width instanceof Error ? reject(width) : resolve(new Blob([String(width)]))
    })
  }
  const map = overviewPicture(
    { small: file("small"), full: file("full") },
    async (blob) => {
      const width = Number(await blob.text())
      if (width === 0) throw new Error("not a picture")
      log.push(`decode ${width}`)
      held.add(width)
      return { width, close: () => void held.delete(width) }
    },
    () => log.push("ready"),
  )
  /** The file `name` comes, `width` px wide, or fails. */
  const come = async (name: string, width: number | Error) => {
    arrive[name]!(width)
    await settle()
    await settle()
  }
  return { map, log, held, come }
}

test("the full map shows its small overview while the overview downloads, then the overview where that is sharper, and only it is held", async () => {
  const { map, log, held, come } = picture()
  map.want()
  assert.equal(map.at(900), undefined)
  await come("small", 1000)
  assert.equal(map.at(900)?.width, 1000, "the small one, at once")
  assert.deepEqual(log, ["small", "decode 1000", "ready", "full"])
  await come("full", 4000)
  assert.equal(map.at(900)?.width, 4000)
  assert.deepEqual([...held], [4000])
  map.want() // a repaint while it is open
  await settle()
  assert.deepEqual([...held], [4000])
  map.release()
  assert.deepEqual([map.at(900), held.size], [undefined, 0])
})

test("shown so small that the small overview is as sharp, the overview downloads for a later zoom but is not decoded until then", async () => {
  const { map, log, held, come } = picture()
  map.want()
  await come("small", 1000)
  await come("full", 4000)
  assert.equal(map.at(500)?.width, 1000)
  await settle()
  assert.deepEqual([...held], [1000], "not decoded")
  assert.equal(map.at(5000)?.width, 1000, "zoomed in: the small one, until the overview is decoded")
  await settle()
  await settle()
  assert.equal(map.at(5000)?.width, 4000)
  assert.deepEqual(log.filter((name) => name === "full").length, 1, "downloaded once")
})

const OFFLINE = new Error("offline")

test("without its small overview the full map shows the overview, as it did before it had one", async () => {
  for (const [why, small] of [
    ["the server has none", new HttpError(new URL("http://game/small.png"), 404)],
    ["the connection dropped", OFFLINE],
    ["it does not decode", 0],
  ] as const) {
    const { map, log, held, come } = picture()
    map.want()
    await come("small", small)
    assert.equal(map.at(500), undefined, why)
    assert.deepEqual(log.slice(-1), ["full"], `${why}: asked for at once`)
    await come("full", 4000)
    assert.equal(map.at(500)?.width, 4000, why)
    map.release()
    assert.equal(held.size, 0, why)
  }
})

test("zooming in and out decodes the overview once, and closing the map lets go whatever is decoded", async () => {
  const { map, log, held, come } = picture()
  map.want()
  await come("small", 1000)
  map.release()
  assert.equal(held.size, 0, "closed on the small one")
  await come("full", 4000)
  assert.equal(held.size, 0, "the overview came after the map closed")
  map.want()
  await settle()
  await settle()
  assert.deepEqual([...held], [1000])
  for (const width of [5000, 500, 5000, 500, 5000]) {
    map.at(width)
    await settle()
    await settle()
  }
  assert.deepEqual([...held], [4000])
  assert.equal(log.filter((name) => name === "decode 4000").length, 1)
  assert.equal(log.filter((name) => name === "full").length, 1)
  map.release()
  assert.equal(held.size, 0, "closed on the overview")
  map.want()
  await settle()
  await settle()
  map.at(5000)
  map.release() // before the overview is decoded
  await settle()
  await settle()
  assert.equal(held.size, 0, "closed while the overview decoded")
})

test("a dropped download of the overview leaves the small one shown, and is asked for again by a zoom", async () => {
  const cut = picture()
  cut.map.want()
  await cut.come("small", 1000)
  await cut.come("full", OFFLINE)
  assert.equal(cut.map.at(500)?.width, 1000, "the connection dropped after the small one came")
  assert.equal(cut.map.at(5000)?.width, 1000)
  await cut.come("full", 4000)
  assert.equal(cut.map.at(5000)?.width, 4000, "asked for again by the zoom")
})
