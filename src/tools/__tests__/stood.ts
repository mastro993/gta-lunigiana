// What the pinned dated footprints say of the built map's buildings, for the checks of their age.
import { join } from "node:path"

import { readDatedFootprints, stoodIn1954 } from "../dated-footprints.ts"
import { readManifest } from "../manifest.ts"
import { PARTS, sedimiFile } from "../region.ts"

/** Whether a building of Lunigiana's stood in 1954, by the dated footprints of every part that takes them; undefined where none says. */
export const stood = stoodIn1954(
  readDatedFootprints(
    PARTS.filter((part) => readManifest(part.key).sedimi).map((part) =>
      join(import.meta.dirname, "../../..", sedimiFile(part)),
    ),
  ),
)
