import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"

import { digestOf, fileDigests } from "../file-digest.ts"

const dir = mkdtempSync(join(tmpdir(), "file-digest-")),
  record = join(dir, "cache/digests.json"),
  at = (name: string) => join(dir, name)
after(() => rmSync(dir, { recursive: true, force: true }))

const OLD = new Date("2026-01-01T00:00:00Z")

/** Writes `text` to the file `name`, `when` being its time of writing. */
const write = (name: string, text: string, when = OLD): string => {
  writeFileSync(at(name), text)
  utimesSync(at(name), when, when)
  return at(name)
}

const sha = (text: string) => digestOf(Buffer.from(text))

/** The digests `record` holds. */
const kept = () => Object.values(JSON.parse(readFileSync(record, "utf8")) as Record<string, string>)

test("a file is read once, in this run and the next, until it is touched or replaced", async () => {
  const first = fileDigests(record),
    file = write("a", "one")
  assert.deepEqual(first.of(file), sha("one"))
  first.save()
  assert.deepEqual(kept(), [sha("one").sha256])
  // Told another text's digest: only a file that is not read answers with it.
  first.know(file, sha("ONE").sha256)
  assert.deepEqual(first.of(file), sha("ONE"))
  first.save()
  assert.deepEqual(fileDigests(record).of(file), sha("ONE"))
  // Once the file system's clock has moved on: a write then is told from the last one.
  await sleep(30)
  write("a", "two")
  assert.deepEqual(fileDigests(record).of(file), sha("two"), "written as long, its time put back")
  write("b", "seven")
  renameSync(at("b"), file)
  assert.deepEqual(fileDigests(record).of(file), sha("seven"), "another file in its place")
})

test("a file written as its digest was asked for is read again", () => {
  const digests = fileDigests(record),
    now = new Date(),
    file = write("fresh", "one", now)
  assert.deepEqual(digests.of(file), sha("one"))
  // Within one tick of the file system's clock: the same size at the same time.
  write("fresh", "two", now)
  assert.deepEqual(digests.of(file), sha("two"))
})

test("a file whose digest it is told is read for it only once written again", () => {
  const digests = fileDigests(record),
    file = write("copy", "five")
  // Another text of that size: only reading the file could tell, and nothing does.
  digests.know(file, sha("nine").sha256)
  assert.deepEqual(digests.of(file), sha("nine"))
  write("copy", "four", new Date("2026-01-02T00:00:00Z"))
  assert.deepEqual(digests.of(file), sha("four"))
})

test("a record cut short is no record, and the next run writes a whole one", () => {
  const file = write("d", "four")
  writeFileSync(record, '{"1 2')
  const digests = fileDigests(record)
  assert.deepEqual(digests.of(file), sha("four"))
  digests.save()
  assert.deepEqual(kept(), [sha("four").sha256])
})
