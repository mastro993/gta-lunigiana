/**
 * Browser entry: turns the title card into a loading screen, downloads the map's global file with
 * byte progress (gunzipping it as it arrives), hands it to the sim, then downloads the tiles round
 * the start in parallel the same way, hands them over too, and imports the game a few modules at a
 * time so the bar moves between the heavy ones. `main.ts` builds the rest and opens the card once
 * the first frame is drawn; from then on `src/stream.ts` brings the tiles in as the player moves.
 * Any failure stays on the card with a retry.
 *
 * @module boot
 */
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

/** What the game builds from the global file alone, evaluated or built before the tiles are in (in this order). */
const untiled: ReadonlyArray<() => Promise<unknown>> = [
  () => import("./sim/edges.ts"),
  () => import("./sim/route.ts"),
  () => import("./sim/rail/lines.ts"),
  () => import("./sim/rail/crossings.ts"),
  () => import("./sim/rail/roads.ts"),
  async () => (await import("./sim/population/farms.ts")).readyPastures(),
  // Which tiles each chunk of the world reads, planned in slices for the `World` main.ts makes.
  async () => {
    const { chunkTilesSteps, providePlan } = await import("./render/chunk-tiles.ts")
    providePlan(await drive(chunkTilesSteps()))
  },
]

try {
  const map = mapForSearch(location.search)
  document.title = `Grand Theft Auto: ${map.name}`
  document.getElementById("title-place")!.textContent = map.name
  document.getElementById("title-subtitle")!.textContent = map.subtitle
  if (map.id === "cesena")
    for (const credit of document.querySelectorAll(".credits, .fine"))
      credit.textContent =
        "Map data © OpenStreetMap contributors (ODbL) · Terrain: Regione Emilia-Romagna, DTM 5x5 - ultima edizione (CC BY 4.0) · Dati climatici: ISPRA SCIA (CC BY 4.0) · Neve: NASA MODIS (MOD10A1, MYD10A1) · Fenologia: Source: MeteoSwiss (CC BY 4.0) · Informazioni elaborate utilizzando, tra l'altro, dati e prodotti del Servizio Meteorologico dell'Aeronautica Militare pubblicati sul sito www.meteoam.it"
  for (const link of document.querySelectorAll<HTMLAnchorElement>("#map-choice a")) {
    const url = new URL(link.href)
    const seed = new URLSearchParams(location.search).get("seed")
    if (seed !== null) url.searchParams.set("seed", seed)
    link.href = url.href
    if (url.searchParams.get("map") === map.id) link.setAttribute("aria-current", "page")
  }
  loading(document, "Downloading map", 0)
  const [global] = await download([map.url], "Downloading map", 0, GLOBAL)
  // The global file decodes in slices, a section at a time, before anything imports the map.
  await step(document, "Decoding map", GLOBAL)
  const { decodeMapSteps } = await import("./sim/map/format/global-file.ts")
  provideDecodedMap(await drive(decodeMapSteps(global!)))
  // Each import evaluates only what the earlier ones left: the global map, then the traffic lanes
  // every vehicle model can use while the tiles round the start download (the lanes read no tile),
  // then those tiles (every one the first steps and the first view read), then the rest of the game.
  const { MAP } = await import("./sim/map/index.ts")
  const { provideTile, tilesOver } = await import("./sim/map/tiles.ts")
  const { x, y } = MAP.spawns.player
  const start = tilesOver(x - NEAR, y - NEAR, x + NEAR, y + NEAR)
  const downloading = download(start.map(map.tileUrl), "Downloading terrain", GLOBAL, DOWNLOAD)
  // Rejected later than it fails when the lanes are slower: awaited below, where it throws.
  downloading.catch(() => undefined)
  await step(document, "Planning traffic", GLOBAL)
  // What reads no tile is built while they download, each in a task of its own.
  for (const build of untiled) {
    await build()
    await yielded()
  }
  const tiles = await downloading
  await step(document, "Decoding terrain", DOWNLOAD)
  for (const tile of tiles) provideTile(tile)
  await step(document, "Loading the game", 0.74)
  await import("./main.ts")
} catch (error) {
  loadFailed(document, error)
}
