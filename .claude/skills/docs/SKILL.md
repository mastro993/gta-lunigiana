---
name: docs
description: Use when you need to know how a part of the game or its map build behaves, which docs a changed source file touches, or where text in docs/ goes when you add or move it.
---

# Docs

`docs/` holds over 300,000 words, more than a context can: find the section, then read its lines.

- Six hubs, `docs/<area>.md` (architecture, audio, gameplay, map, water, weather), each list the topic files in `docs/<area>/` and what each is for.
- Three pages stand outside the hubs: `docs/places.md` (what stands on each part of the map), `docs/controls.md` (every key, gamepad and touch control, the HUD) and `docs/development.md` (the `pnpm` scripts, the repository layout, seeds, dev tools).
- `docs/standards/` holds the rules a change meets, `docs/adr/` the decisions and why, and `docs/specs/` designs as they were decided. For what the game does now, a topic file wins over a spec or an ADR.

## Find

| You have | Run |
|---|---|
| a question | `node src/tools/docs-find.ts <words>`: two or three nouns the docs would use ([GLOSSARY.md](../../../GLOSSARY.md)), not a sentence |
| a source file | `node src/tools/docs-find.ts <path>`: the sections that name it |
| a change | `node src/tools/docs-find.ts --changed --all`: the same for every file changed since `origin/main`, uncommitted ones too |

Each result gives a file, the section's lines and the line that matches. Read those lines, not the file; in a long section, the narrower range under it first. The first result is not always the answer, so choose by the heading. When several results sit under one heading and none answers, read all of that heading: the answer is often a neighbour that ranks lower.

When words miss, search the path of the source file that does it, then read the hub's table, then `git grep` the name, key or number in `docs/`.

## Change

- Each fact has one home, the topic file whose row in the hub covers it, or one of the three pages outside the hubs. Search for the fact first: edit the section that holds it, and link to it from elsewhere.
- A new topic file gets a row in its hub's table, saying what it is for.
- A file past the word cap (`MOST_WORDS` in `src/tools/__tests__/docs.test.ts`) is split by topic.
- Code comments quote headings and bold names, and files link to headings. Keep their words, or change every quote and link with them.
- After a code change, bring up to date each section `--changed --all` lists that describes what changed. It finds only sections that name the file, so also search the words for the behaviour. [CODING_STANDARDS.md](../../../CODING_STANDARDS.md), step 6, says how to write them.

Done when this passes, which checks the links, quotes, hub rows and cap:

```sh
node --test lint/__tests__/markdown-links.test.ts src/tools/__tests__/docs.test.ts
```
