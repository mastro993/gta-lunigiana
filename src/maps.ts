/** Maps that can be selected before creating a world. */
export type MapId = "lunigiana" | "cesena"

/** A selectable map: its names, its global file, where each of its tiles (`"i_j"`) downloads from, and its overview (the full map's picture, src/tools/overview.ts). */
interface MapEntry {
  readonly id: MapId
  readonly name: string
  readonly subtitle: string
  readonly url: URL
  readonly tileUrl: (key: string) => URL
  readonly overview: URL
  /** The credits of the map's sources, where index.html's, Lunigiana's, do not hold. */
  readonly credits?: string
}

// Each URL is a literal `new URL(…, import.meta.url)`, so Vite emits the files as hashed assets: a
// template literal becomes a lookup over every file its pattern matches (the map's tile directory).
const maps = {
  lunigiana: {
    id: "lunigiana",
    name: "Lunigiana",
    subtitle:
      "Sarzana · Luni · Bocca di Magra · Aulla · Fivizzano · Fosdinovo · Casola · Monzone · Equi Terme — Magra, Vara, Aulella, Valle del Lucido e Bardine (SP, MS, LU)",
    url: new URL("./sim/map/monzone.bin", import.meta.url),
    tileUrl: (key) => new URL(`./sim/map/monzone/${key}.bin`, import.meta.url),
    overview: new URL("./sim/map/monzone/overview.png", import.meta.url),
  },
  cesena: {
    id: "cesena",
    name: "Cesena",
    subtitle: "Cesena · Centro urbano · Fiume Savio (FC)",
    url: new URL("./sim/map/cesena.bin", import.meta.url),
    tileUrl: (key) => new URL(`./sim/map/cesena/${key}.bin`, import.meta.url),
    overview: new URL("./sim/map/cesena/overview.png", import.meta.url),
    credits:
      "Map data © OpenStreetMap contributors (ODbL) · Regione Emilia-Romagna, DTM 5x5, Uso del suolo 2023 (CC BY 4.0) · Meta and World Resources Institute (WRI), CHMv2, source imagery © 2016 Vantor (CC BY 4.0) · Arpae Emilia-Romagna, sottobacini 2021 (CC BY 4.0) · ISTAT, Censimento 2011 (CC BY 4.0) · Dati climatici: ISPRA SCIA (CC BY 4.0) · Neve: NASA MODIS (MOD10A1, MYD10A1) · Fenologia: Source: MeteoSwiss (CC BY 4.0) · Informazioni elaborate utilizzando, tra l'altro, dati e prodotti del Servizio Meteorologico dell'Aeronautica Militare pubblicati sul sito www.meteoam.it",
  },
} as const satisfies Record<MapId, MapEntry>

/** Resolves a map from the page query, preserving Lunigiana as the default. */
export const mapForSearch = (search: string): (typeof maps)[MapId] => {
  const id = new URLSearchParams(search).get("map") ?? "lunigiana"
  if (id !== "lunigiana" && id !== "cesena")
    throw new Error(`Unknown map: ${id}. Choose lunigiana or cesena.`)
  return maps[id]
}
