// A share of the tiles' trees (trees.ts), scattered in a process of its own: each tile's scatter
// reads the sources and the pinned canopy alone, so the build starts several of these once the
// platforms are laid and raises the walls meanwhile (build-world.ts). Started by `aside` with the
// features the trees read and the share: tiles k where k % <of> is <share>, in the region's order.
import { canopyOf } from "./canopy.ts"
import { answerInts, asked } from "./programs.ts"
import { REGION } from "./region.ts"
import { scatterTrees, type TreeFeatures } from "./trees.ts"

const { input, args } = asked()
const [share = 0, of = 1] = args.map(Number)
answerInts(
  scatterTrees(
    input as TreeFeatures,
    { ...REGION, tiles: REGION.tiles.filter((_, k) => k % of === share) },
    canopyOf(REGION),
  ).flatMap(({ trees, ids }) => [trees, ids]),
)
