/**
 * Browser entry: turns the title card into a loading screen, downloads the map's global file with
 * byte progress (gunzipping it as it arrives), hands it to the sim, then downloads the tiles round
 * the start in parallel the same way, hands them over too, and imports the game a few modules at a
 * time so the bar moves between the heavy ones. `main.ts` builds the rest and opens the card once
 * the first frame is drawn, and then the service worker (`src/cache/`) is registered, so the next
 * visit starts from its cache; from then on `src/stream.ts` brings the tiles in as the player moves.
 * Any failure stays on the card with a retry, and drops the service worker's cache, as a last
 * resort so the retry reads the network, unless the map's download lost its connection for the first
 * time in a row (`src/cache/drop.ts`).
 *
 * @module boot
 */
import { dropAssets, started } from "./cache/drop.ts"
import { keepAssets } from "./cache/register.ts"
import { handOver } from "./handover.ts"
import { loadFailed, loading, step } from "./hud/title.ts"
import { mapForSearch } from "./maps.ts"
import { provideDecodedMap } from "./sim/map/source.ts"
import { drive, yielded } from "./slices.ts"
import { fetchFile, gunzipped, NEAR } from "./stream.ts"

/**
 * Shares of the bar the global file's download and the start tiles' fill (by their bytes on
 * Lunigiana: the global file 1.25 MB, its 4 start tiles 2.11 MB); the build steps share the rest.
 */
const GLOBAL = 0.22
const DOWNLOAD = 0.6
const mb = (bytes: number) => (bytes / 1e6).toFixed(1)

/**
 * The files at `urls`, downloaded in parallel and gunzipped, moving the bar from `from` to `to` by
 * the bytes received against their summed Content-Length under step `name` (only bytes when a host
 * sends none; when it compresses the files again, the two differ slightly: clamped).
 */
const download = async (
  urls: ReadonlyArray<URL>,
  name: string,
  from: number,
  to: number,
): Promise<Array<Uint8Array>> => {
  const responses = await Promise.all(urls.map((url) => fetchFile(url)))
  const lengths = responses.map((response) => Number(response.headers.get("content-length") ?? 0))
  const total = lengths.every((length) => length > 0) ? lengths.reduce((a, b) => a + b, 0) : 0
  let received = 0
  const count = (bytes: number) => {
    received += bytes
    const detail =
      total > 0 ? `${mb(Math.min(received, total))} / ${mb(total)} MB` : `${mb(received)} MB`
    loading(
      document,
      name,
      total > 0 ? from + (to - from) * Math.min(1, received / total) : from,
      detail,
    )
  }
  return Promise.all(responses.map((response) => gunzipped(response, count)))
}

try {
  const map = mapForSearch(location.search)
  document.title = `Grand Theft Auto: ${map.name}`
  document.getElementById("title-place")!.textContent = map.name
  document.getElementById("title-subtitle")!.textContent = map.subtitle
  if (map.id === "cesena")
    for (const credit of document.querySelectorAll(".credits, .fine"))
      credit.textContent =
        "Map data © OpenStreetMap contributors (ODbL) · Regione Emilia-Romagna, DTM 5x5, Uso del suolo 2023 (CC BY 4.0) · Meta and World Resources Institute (WRI), CHMv2, source imagery © 2016 Vantor (CC BY 4.0) · Arpae Emilia-Romagna, sottobacini 2021 (CC BY 4.0) · ISTAT, Censimento 2011 (CC BY 4.0) · Dati climatici: ISPRA SCIA (CC BY 4.0) · Neve: NASA MODIS (MOD10A1, MYD10A1) · Fenologia: Source: MeteoSwiss (CC BY 4.0) · Informazioni elaborate utilizzando, tra l'altro, dati e prodotti del Servizio Meteorologico dell'Aeronautica Militare pubblicati sul sito www.meteoam.it"
  for (const link of document.querySelectorAll<HTMLAnchorElement>("#map-choice a")) {
    const url = new URL(link.href)
    const seed = new URLSearchParams(location.search).get("seed")
    if (seed !== null) url.searchParams.set("seed", seed)
    link.href = url.href
    if (url.searchParams.get("map") === map.id) link.setAttribute("aria-current", "page")
  }
  loading(document, "Downloading map", 0)
  const [global] = await download([map.url], "Downloading map", 0, GLOBAL)
  // The tiles round the start are named by the global file's line, so they download while the rest of it decodes, in slices.
  await step(document, "Decoding map", GLOBAL)
  const { decodeMapSteps, globalHeadOf } = await import("./sim/map/format/global-file.ts")
  const { tileIndex } = await import("./sim/map/tile-index.ts")
  const head = globalHeadOf(global!)
  const { x, y } = head.line.spawns.player
  const start = tileIndex(head.line.tiles, head.line.heightmap.cell).tilesOver(
    x - NEAR,
    y - NEAR,
    x + NEAR,
    y + NEAR,
  )
  const downloading = download(start.map(map.tileUrl), "Downloading terrain", GLOBAL, DOWNLOAD)
  // Rejected later than it fails when the rest is slower: awaited below, where it throws. When the bytes are in and the
  // work that waits for them is not, the card names that.
  downloading.then(() => loading(document, "Planning traffic", DOWNLOAD)).catch(() => undefined)
  provideDecodedMap(await drive(decodeMapSteps(global!, head)))
  // Each import evaluates only what the earlier ones left: the map and its tile store first. Then, while the tiles round
  // the start download, everything that reads the map but no tile: each module is a task of its own when its file comes, and
  // the game's own (`main.ts`) too, which waits at its first tile (`handedOver`).
  await import("./sim/map/index.ts")
  const { provideTile } = await import("./sim/map/tiles.ts")
  const modules = Promise.all([
    import("./sim/edges.ts"),
    import("./sim/route.ts"),
    import("./sim/rail/lines.ts"),
    import("./sim/rail/crossings.ts"),
    import("./sim/rail/roads.ts"),
    import("./render/chunk-tiles.ts"),
  ])
  const game = import("./main.ts")
  // Rejected before it is awaited below when a module of the game fails: awaited there, where it throws.
  game.catch(() => undefined)
  const [, route, , , , chunks] = await modules
  // The slices of work they leave, one task apiece: the dead ends of each vehicle model, and the plan of which tiles each chunk
  // of the world reads (for the `World` main.ts makes).
  await drive(route.readyDeadEnds())
  await yielded()
  chunks.providePlan(await drive(chunks.chunkTilesSteps()))
  const tiles = await downloading
  await step(document, "Decoding terrain", DOWNLOAD)
  for (const tile of tiles) provideTile(tile)
  await step(document, "Loading the game", 0.74)
  handOver()
  await game
  started()
  // The card is up, the first frame drawn: the service worker (production builds only) comes now, off the start's path.
  if (import.meta.env.PROD) void keepAssets()
} catch (error) {
  // What the worker's check of the bytes cannot see (a stored file's wrong headers) would fail the reload too: the worker's cache goes, the network answers next time.
  loadFailed(document, error, () => dropAssets(error))
}
