import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { mapForSearch } from "../maps.ts"

/** index.html's credit blocks as their text reads: the touch HUD's, the settings' and the title card's. */
const BLOCKS = (() => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8")
  const blocks = [
    ...html.matchAll(/<div class="credits">([\s\S]*?)<\/div>|<p class="fine">([\s\S]*?)<\/p>/g),
  ].map((m) =>
    (m[1] ?? m[2]!)
      .replaceAll("<br />", " ")
      .replaceAll("&nbsp;", " ")
      .replaceAll(/\s+/g, " ")
      .trim(),
  )
  if (blocks.length !== 3) throw new Error(`index.html has ${blocks.length} credit blocks, not 3`)
  return blocks
})()

test("each credit block of index.html names every map source with its licence", () => {
  for (const text of [
    "Map data © OpenStreetMap contributors (ODbL)",
    "Fonte dei dati: Regione Toscana",
    "Rilievi LIDAR, DSM 2021",
    "Regione Emilia-Romagna, DTM 5x5, Uso del suolo 2023 (CC BY 4.0)",
    "P.T.A.M.C. - C01 Batimetrie (CC BY 4.0)",
    "Meta and World Resources Institute (WRI), CHMv2, source imagery © 2016 Vantor (CC BY 4.0)",
  ])
    for (const block of BLOCKS) assert.ok(block.includes(text), `${text} in: ${block}`)
})

test("Cesena's credits name every source its map is built from, with its licence", () => {
  const map = mapForSearch("?map=cesena")
  assert.ok("credits" in map)
  for (const text of [
    "Map data © OpenStreetMap contributors (ODbL)",
    "Regione Emilia-Romagna, DTM 5x5, Uso del suolo 2023 (CC BY 4.0)",
    "Meta and World Resources Institute (WRI), CHMv2, source imagery © 2016 Vantor (CC BY 4.0)",
    "Arpae Emilia-Romagna, sottobacini 2021 (CC BY 4.0)",
    "ISTAT, Censimento 2011 (CC BY 4.0)",
  ])
    assert.ok(map.credits.includes(text), text)
})
