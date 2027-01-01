import "../../sim/map/__tests__/use-cesena.ts"
import { checkEveryBridge } from "./railing-checks.ts"

// Map check (pnpm test:map), on Cesena (railings.map-test.ts reads Lunigiana).

// Slip roads and the other carriageway at grade by a deck's end, and the footpaths beside a deck.
checkEveryBridge(["25600378/23188987", "72561466/1075105030", "917445812/26237741"])
