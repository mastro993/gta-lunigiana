import { checkEveryBridge } from "./railing-checks.ts"

// Map check (pnpm test:map), on Lunigiana (railings-cesena.map-test.ts reads Cesena).

// Slip roads and the other carriageway at grade by a deck's end, and the footpaths beside a deck.
checkEveryBridge([
  "1149354823/23277462",
  "188955448/674029800",
  "277687642/23339995",
  "277687657/135653550",
  "60208804/446697501",
  "81987552/697288459",
  "81987552/697288460",
])
