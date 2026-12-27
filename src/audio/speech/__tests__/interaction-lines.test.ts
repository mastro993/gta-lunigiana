import assert from "node:assert/strict"
import { test } from "node:test"

import {
  drawDialogue,
  INSULTS,
  insultsFor,
  REPLIES,
  type DialogueLine,
} from "../../../sim/npc-dialogue.ts"
import { parseToken, tokenize } from "../phonemes.ts"

const lines = [INSULTS, ...Object.values(REPLIES)].flat()

test("interaction dialogue is natural-text Italian with renderable phonemes", () => {
  assert.ok(lines.length >= 30)
  const seen = new Set<string>()
  for (const line of lines) {
    assert.match(line.text, /[!?.]$/)
    assert.ok(line.ipa.length > 0)
    assert.ok(!seen.has(line.text), `duplicate line: ${line.text}`)
    seen.add(line.text)
    for (const word of line.ipa.split(" ").filter(Boolean)) {
      if (word !== "|")
        for (const token of tokenize(word))
          assert.ok(parseToken(token), `${line.text}: invalid phoneme ${token}`)
    }
  }
})

test("line selection never repeats the previous line when another is available", () => {
  let previous = 1
  let state = 1
  const random = {
    next: () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 4294967296
    },
  }
  for (let i = 0; i < 20; i++) {
    const picked = drawDialogue(INSULTS, random, previous)
    assert.notEqual(picked.index, previous)
    assert.equal(picked.line, INSULTS[picked.index])
    previous = picked.index
  }
})

test("hostility and reaction banks include every required level", () => {
  assert.deepEqual([...new Set(INSULTS.map(({ hostility }: DialogueLine) => hostility))].sort(), [
    "hard",
    "medium",
    "mild",
  ])
  for (const replies of Object.values(REPLIES)) assert.ok(replies.length >= 3)
})

test("insults use a larger bank that addresses children, women, men and elders", () => {
  const child = insultsFor({ age: "kid", female: false })
  const woman = insultsFor({ age: "adult", female: true })
  const man = insultsFor({ age: "adult", female: false })
  const elder = insultsFor({ age: "elder", female: false })
  assert.ok(child.some((line) => line.text.includes("Torna dai tuoi")))
  assert.ok(woman.some((line) => line.target?.includes("adultWoman")))
  assert.ok(man.some((line) => line.target?.includes("adultMan")))
  assert.ok(elder.some((line) => line.target?.includes("elder")))
})
