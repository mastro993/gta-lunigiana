// The code (`programCode`) of many programs, worked out in a process of its own: the bundler keeps the
// memory it took until its process ends, 2 to 6 GB for the slow tests' 177 files, which whoever starts
// the tests would hold beside them. Run: node src/tools/code-keys.ts <root> <entry>… prints, as JSON,
// each entry's key and modules in turn, null for one whose code cannot be followed (test-memo.ts).
import { programCode } from "./code-key.ts"
import { pool } from "./net.ts"

/** Programs bundled at once: 8 take as long as all together and a third of the memory. */
const AT_ONCE = 8

const [root, ...entries] = process.argv.slice(2)
const codes = await pool(entries, AT_ONCE, async (entry) => {
  try {
    const { key, modules } = await programCode(entry, root!)
    return { key, modules: [...modules] }
  } catch {
    return null
  }
})
process.stdout.write(JSON.stringify(codes))
