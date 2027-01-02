import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"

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

test("a file is read once, in this run and the next, until it is written or replaced", () => {
  const first = fileDigests(record),
    file = write("a", "one")
  assert.deepEqual(first.of(file), sha("one"))
  // The same size at the same time: only reading it again could tell, and nothing does.
  write("a", "two")
  assert.deepEqual(first.of(file), sha("one"))
  first.save()
  assert.deepEqual(fileDigests(record).of(file), sha("one"))
  renameSync(file, at("b"))
  assert.deepEqual(fileDigests(record).of(at("b")), sha("one"), "a renamed file is the same one")
  write("b", "two", new Date("2026-01-02T00:00:00Z"))
  assert.deepEqual(fileDigests(record).of(at("b")), sha("two"), "written since")
  write("b", "three")
  assert.deepEqual(fileDigests(record).of(at("b")), sha("three"), "another size")
  write("c", "six")
  renameSync(at("c"), at("b"))
  assert.deepEqual(fileDigests(record).of(at("b")), sha("six"), "another file in its place")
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
  const kept = JSON.parse(readFileSync(record, "utf8")) as Record<string, string>
  assert.deepEqual(Object.values(kept), [sha("four").sha256])
})
