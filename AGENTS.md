# AGENTS.md

Grand Theft Auto: Lunigiana is a Ritmo ECS simulation (`src/sim`), the browser hosts that draw, play and show it (`src/render`, `src/audio`, `src/hud`, `src/main.ts`), and the Node pipeline that builds its map (`src/tools`).

- **Changing** any file: first read [CODING_STANDARDS.md](CODING_STANDARDS.md) and follow its steps.
- **Reviewing** a diff or PR: judge it against [CODING_STANDARDS.md](CODING_STANDARDS.md) and the standards files it routes the diff to.
- **Branching**, committing or opening a PR: first read [docs/standards/commits-and-prs.md](docs/standards/commits-and-prs.md).
- **Restructuring** code (extracting, moving or merging modules, in a change or a review's suggestion): first read [docs/adr/](docs/adr/), which records the restructures already rejected and when to revisit them.
- **Proposing** a change to the look, the camera or the controls: first read the user's Settled design in [docs/standards/render.md](docs/standards/render.md).
- **Adding** a map part, region or biome: follow the `map-part` skill ([.claude/skills/map-part/SKILL.md](.claude/skills/map-part/SKILL.md)).
- **Touching** a map input (the map build in `src/tools` and the code it imports, a part's manifest, `data/raw.lock.json`, an npm package the build runs): follow the `map-change` skill ([.claude/skills/map-change/SKILL.md](.claude/skills/map-change/SKILL.md)).
- **Evaluating** a data source: apply the licence rules in [docs/standards/map.md](docs/standards/map.md#data-sources-and-requests) before recommending it.
- **Sending** anything off this machine (request headers, issue and PR text, screenshots): it carries no local paths, personal names or e-mail addresses, and a request names only the project in its `User-Agent`, as `src/tools/net.ts` does for every downloader (its `request`, `getText` and `getBytes`). A subagent once sent the user's e-mail to Overpass.
- **Long runs** (map builds, playtests, background agents): start `pnpm map`, `pnpm maps`, `pnpm test:map` and `pnpm check` with run_in_background, and post a one-line status every few minutes while you wait; the Bash hook in `.claude/settings.json` refuses foreground polling loops.
- **Writing** docs, in the same change as the code they describe: follow the Change section of the `docs` skill ([.claude/skills/docs/SKILL.md](.claude/skills/docs/SKILL.md)). Each fact has one home, a topic file in `docs/<area>/`, under a heading that names it; the hubs (`docs/<area>.md`) only introduce the area and list its topics. Rewrite or delete the text a change makes false rather than adding a note beside it, split a topic that outgrows the size cap by subject, and give each new file its row in the hub.
- **Naming** things in code, docs or issues: use the terms in [GLOSSARY.md](GLOSSARY.md), and add a term there when a new concept gets a name.

`docs/` is the source of truth for how each part behaves. Read the section before you change or explain it, and never a whole area: `node src/tools/docs-find.ts <words or a source path>` prints the sections that answer, with their lines, and each doc below lists its topic files. The `docs` skill ([.claude/skills/docs/SKILL.md](.claude/skills/docs/SKILL.md)) says how to search them and where new text goes.

| Topic | Doc |
|---|---|
| systems, schedules, state, input, rendering, HUD, checks | [docs/architecture.md](docs/architecture.md) |
| the player, vehicles, traffic, people and their reactions, animals, score, tuning | [docs/gameplay.md](docs/gameplay.md) |
| the game clock, the map's place, sun and moon, the national climate model and why it matches no station, odds and day plan and their sources, weather, the season's snow and the woods' leaves, grip, lightning, how the weather looks and sounds | [docs/weather.md](docs/weather.md) |
| the rivers' flow and its calibration, their depth and current, wading and swimming, vehicles in the water, the shore walls, how the water looks | [docs/water.md](docs/water.md) |
| the map build, its sources, the file format, the data's limits | [docs/map.md](docs/map.md) |
| rebuilding the maps, the raw inputs and how to change them | [docs/map/inputs.md](docs/map/inputs.md) |
| adding a part, the runbook's tools | [docs/map/adding-a-part.md](docs/map/adding-a-part.md), [docs/map/tools.md](docs/map/tools.md) |
| sounds, acoustics, calibration, audio tests | [docs/audio.md](docs/audio.md) |
| the towns, castles, passes and roads each part holds | [docs/places.md](docs/places.md) |
| every key, gamepad and touch control, the HUD | [docs/controls.md](docs/controls.md) |
| every `pnpm` script, the repository layout, seeds, dev tools | [docs/development.md](docs/development.md) |
