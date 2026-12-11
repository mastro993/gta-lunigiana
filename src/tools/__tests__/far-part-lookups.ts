// Run by far-part.long-test.ts: node src/tools/__tests__/far-part-lookups.ts. Loads Lunigiana's
// map as built and prints, as JSON, the lookups round Monzone station (`readLookups`): what the test
// compares the map grown by a far part with.
import { readLookups } from "./far-part.ts"

console.log(JSON.stringify(await readLookups()))
