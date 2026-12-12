// Run by far-part.long-test.ts: node src/tools/__tests__/far-part-lookups.ts. Loads Lunigiana's
// map as built and prints, as JSON, the lookups round Monzone station (`readLookups`).
import { readLookups } from "./far-part.ts"

console.log(JSON.stringify(await readLookups()))
