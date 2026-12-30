# Grand Theft Auto: Lunigiana

![A stolen Carabinieri car passes olive trees, a bell tower and a crenellated castle in Bagnone, seen from above in pixel art, with the street name, the minimap and the speedometer on screen](docs/screenshots/hero.png)

**What if GTA were set in your hometown?** This one is set in Lunigiana, the Italian valley of the river Magra, where Tuscany meets Liguria. It is an open-world car-theft game in isometric pixel art. The map is built from survey data of the real place: its streets, houses, rivers, railways and mountains.

**[Play it in your browser](https://gta-lunigiana.fedemas.dev/)**, with nothing to install. A keyboard is best, and touch controls appear on phones and tablets.

The game is in early development. It is an open world to roam: it has no missions, no police chases and no saved games yet.

## What you can do

### Steal a car

![The player stands beside a Carabinieri car on Via Cesare Battisti in Monzone, and the prompt reads “F: steal Alfa Romeo Giulia dei Carabinieri”](docs/screenshots/monzone.png)

You start on foot in Monzone, a village of the Valle del Lucido, right outside the Carabinieri station. Two of their Alfa Romeo Giulias are parked by the door, and nothing stops you from taking one. You can take any other vehicle too, parked or moving: a Fiat Panda, a three-wheeled Piaggio Ape, a tractor, a bus, or a lorry loaded with a block of marble.

Each vehicle drives from the data of the real one: its mass, engine, gears, tyres and brakes. If that is too much realism, switch from Balanced to Arcade in the settings. Crashes wear the engine down until it smokes, burns and explodes, so get out in time.

### Steal a train

![A blue regional train stands at the platform of Monzone station, with the player beside it](docs/screenshots/train.png)

Trains run on the valley's real lines and call at every station. Level crossings ring, lower their barriers and hold the traffic. Wait on a platform until the train stops, walk to the cab door and press F to drive it yourself.

### Meet the locals

![Two villagers walk past the player on Via Giuseppe Mazzini in Fosdinovo, and the prompt reads “I: insult”](docs/screenshots/fosdinovo.png)

The number of people out depends on the homes nearby and the hour. Town centres are liveliest at six on a Saturday evening, and country roads are empty. People walk alone, in couples, with their children or a dog, and stop to chat. They glare at a speeding car and jump out of its way.

You can insult them in Italian, and some will answer back or hit you. Cats and dogs roam the villages, and cows and pigs live on the farms.

### Watch the weather turn

| | |
|---|---|
| ![The stolen car drives through snow and bare trees on the road to the Passo del Cerreto](docs/screenshots/snow.png) | ![Headlights, street lamps and lit windows in a night storm in Fivizzano](docs/screenshots/storm.png) |
| January at the Passo del Cerreto | A night storm in Fivizzano |

A game day lasts 24 minutes under the real sun and moon for the date. The weather follows Italy's climate statistics for the season and the height you stand at. Rain wets the roads and snow whitens the passes, and both cost you grip. Rivers rise in a storm and carry off parked cars.

### Hear the valley

The browser synthesises every sound, with no recordings. Engines, church bells, crickets, thunder and voices reach you across the valley, muffled by houses and echoing off the slopes. [How the game sounds](docs/audio.md) explains the acoustics.

## The map

![The full map of the game, from Pontremoli and the Apennine passes in the north, down the Magra past Aulla and Sarzana, to the beaches in the south](docs/screenshots/full-map.png)

The map covers 1,206 km², from the beaches at the mouth of the Magra to the Apennine ridge at 1,900 m. Drive from Sarzana up to Pontremoli and the hairpins of the Cisa, or down to the sea at Bocca di Magra.

Buildings stand where the surveys put them, most of them at their surveyed height, and the streets have their real names. If you know the area, look for your own house. [The places on the map](docs/places.md) lists the towns, castles, passes and roads of each part.

A second, experimental map runs from the Adriatic coast through Cesena to Mercato Saraceno. Choose **Cesena** on the title card to play it.

## Controls

These keys are enough to start:

| Key | On foot | Driving |
|---|---|---|
| W A S D or arrow keys | walk | throttle, brake and steer |
| F or Enter | get in, steal or carjack | get out |
| Shift | sprint | |
| Q / E | turn the view | |
| Space | | handbrake |
| H | | horn, or the siren in the Carabinieri car |
| J / K / L | punch and kick, heavy punch, guard | |
| I | insult the nearest person | |
| M | full map | full map |
| Esc | settings | settings |

[All controls](docs/controls.md) covers touch screens, trains, swimming and what the screen shows.

## Run it on your machine

You need:

- **Node 24**, the version pinned in `.node-version`
- **pnpm 10**, which `corepack enable` installs
- **A browser with WebGL**
- **The GitHub CLI**, if you like: signed in with `gh auth login`, it lets `pnpm maps` download maps that are already built

The maps are not in git. `pnpm maps` downloads about 720 MB of pinned survey data, then downloads the built maps or builds them. A build took six minutes on an 18-core Mac, and each of its processes can use up to 3 GB of memory. To set everything up, run:

```sh
git clone https://github.com/mastro993/gta-lunigiana.git
cd gta-lunigiana
pnpm install
pnpm maps
pnpm dev
```

Then open `http://localhost:5173`. Add `?seed=42` to the address to replay the same world every time. [Development](docs/development.md) describes the debug menu, every `pnpm` script and the layout of the repository.

## Contribute

Choose **Cesena** on the title card, or open `http://localhost:5173/?map=cesena&seed=42`. The separate Cesena map covers a continuous 29 × 34 km area from the Adriatic coast through Cesena and Cesenatico to Mercato Saraceno. It uses OpenStreetMap streets and building footprints and Regione Emilia-Romagna's 5 m terrain model. It does not replace or extend Lunigiana. Building heights use OSM tags and selected regional survey measurements where available, and defaults elsewhere.

You don't have to write code to help. If you know Lunigiana, you can spot what the data got wrong: a missing bridge, a road that doesn't exist, a church with no bell tower.

- **Report a problem.** [Open an issue](https://github.com/mastro993/gta-lunigiana/issues/new) with the name of the place or street, what you see, what should be there and a screenshot.
- **Correct the source.** Roads, rivers and place names come from [OpenStreetMap](https://www.openstreetmap.org/). A fix made there reaches the game the next time that part of the map is downloaded again.
- **Pick up planned work.** The [open issues](https://github.com/mastro993/gta-lunigiana/issues) list bugs and improvements.

To change the code:

1. Fork the repository, and create a branch named after the change, such as `fix/bridge-railing` or `feat/new-car`.
2. Read [CODING_STANDARDS.md](CODING_STANDARDS.md). It has the steps every change follows and points to the rules for the part of the game you touch.
3. Write a test for the change, then make the change.
4. Update the page in `docs/` that describes what you changed.
5. Run `pnpm check`, which runs the formatter, the type checker, the linter and all the tests.
6. Open a pull request, and fill in its template. Add screenshots if the player can see the difference.

[Commits and pull requests](docs/standards/commits-and-prs.md) has the naming rules. If you work with a coding agent, [AGENTS.md](AGENTS.md) tells it where to look.

## How it works

The game is written in TypeScript, in three parts. A deterministic simulation, built on the [Ritmo](https://ritmo.typeonce.dev) entity component system, runs the world. The browser code draws it with Three.js and plays it with Web Audio. A set of Node tools turns the survey data into the map.

These pages explain each part. The larger ones list their topics, one file each, and `node src/tools/docs-find.ts <words or a source path>` prints the sections that answer a question:

- [Architecture](docs/architecture.md): the simulation, rendering, start-up and the automated checks
- [Gameplay](docs/gameplay.md): driving, traffic, people, animals and trains
- [Weather](docs/weather.md): the clock, the climate model, snow and grip
- [Water](docs/water.md): how rivers rise, flow and carry things away
- [Audio](docs/audio.md): every sound and how it travels
- [The map](docs/map.md): the pipeline from survey data to game, and its known limits
- [Map inputs](docs/map/inputs.md): how to rebuild the maps or change their data
- [Glossary](GLOSSARY.md): the project's own terms

## Credits

Map data © OpenStreetMap contributors, under the [Open Database License (ODbL) 1.0](https://www.openstreetmap.org/copyright). Surveys, terrain and land cover come from Regione Toscana, Regione Liguria and Regione Emilia-Romagna, and tree heights also from Meta and the World Resources Institute. The climate model uses data from ISPRA, NASA, MeteoSwiss and the Aeronautica Militare. [CREDITS.md](CREDITS.md) gives each source, its licence and the attribution it asks for.

This is a fan project. It isn't affiliated with or endorsed by Rockstar Games or Take-Two Interactive; “Grand Theft Auto” is their trademark.
