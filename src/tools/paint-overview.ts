// The map build's overview stage: the full map's picture (overview.ts) painted from the vectors of
// a cut (cut-files.ts), beside the bakes, as neither reads the other. Run by build-map.ts:
// node src/tools/paint-overview.ts --cut <directory> --out <file>
import { parseArgs } from "node:util"

import { readCut } from "./cut-files.ts"
import { writeOverview } from "./overview.ts"

const { values } = parseArgs({
  options: { region: { type: "string" }, cut: { type: "string" }, out: { type: "string" } },
})
const { header, facts, vectors } = readCut(values.cut!).parts
const bytes = writeOverview(
  values.out!,
  { outline: header.outline, rail: facts.rail, ...vectors },
  header.bounds,
)
console.log(`overview   ${(bytes / 1024).toFixed(0)} KB`)
