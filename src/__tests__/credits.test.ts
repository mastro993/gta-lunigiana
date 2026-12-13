import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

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
    "Fonte dei dati: Ministero dell’Ambiente e della tutela del Territorio e del Mare – “Rilievi Lidar” (CC BY-SA 3.0 IT)",
    "Regione Emilia-Romagna, DTM 5x5 (CC BY 4.0)",
    "P.T.A.M.C. - C01 Batimetrie (CC BY 4.0)",
    "Meta and World Resources Institute (WRI), CHMv2, source imagery © 2016 Vantor (CC BY 4.0)",
  ])
    for (const block of BLOCKS) assert.ok(block.includes(text), `${text} in: ${block}`)
})
