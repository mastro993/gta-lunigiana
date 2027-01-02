# Browser playtest

Anything the player sees or hears is checked in a real browser, on top of the steps in
[CODING_STANDARDS.md](../../CODING_STANDARDS.md). The T3 and MCP browser preview tools time out on
this WebGL page, so drive headless Chrome over CDP:

1. Start Vite on a free port: `pnpm exec vite --port <port> --strictPort`. The user's own server
   is on 5173, and other sessions run their own Vite and Chrome. When other sessions edit the same
   checkout, serve a snapshot of it instead: Vite reloads the page on every save (nothing accepts
   hot updates), which cuts a shot or a measurement short.

   ```sh
   rsync -a --delete --exclude node_modules --exclude .git --exclude .research --exclude docs \
     --exclude data/raw --exclude test-maps ./ /tmp/<name>/
   ln -sfn "$PWD/node_modules" /tmp/<name>/node_modules
   cd /tmp/<name> && pnpm exec vite --port <port> --strictPort
   ```

   Vite listens on `localhost`, not `127.0.0.1`. Stop it when you are done: it
   [watches the checkout](../development.md#the-dev-server) as long as it runs.

2. Start Chrome with `--headless=new`, `--remote-debugging-port=<port>`,
   `--user-data-dir=$(mktemp -d)` (or a folder in `.research/`, which the dev server does not
   watch), `--window-size=1280,720`, `--force-device-scale-factor=1` and
   `--mute-audio`, plus `--use-angle=metal --enable-gpu --ignore-gpu-blocklist` on macOS
   (`--use-angle=swiftshader --enable-unsafe-swiftshader` elsewhere). Always `--mute-audio`, sound
   checks included: the user works beside these runs, and an unmuted Chrome plays the game through
   their speakers once a key dismisses the title card. It silences the output only, so the game's
   meter still reads its sound (`gta.audio.level()`: −38.3 to −43.7 dBFS at the spawn, `?seed=3`,
   over the 6 s after the card, on 2026-11-06). For sound, add
   `--autoplay-policy=no-user-gesture-required`.
3. Drive it over CDP. For screenshots of map spots and the full map, for a cold start against
   its budgets (the first frame and the frames after it; the longest task and the bytes before it, and
   the heap, are reported), and for a 40 m/s run across the map's tile seams (the slowest frame
   at each seam, the tiles in memory and the heap at the end), run
   `pnpm playtest shots|perf|drive … --port <port>` (`src/tools/playtest.ts` runs the modes, with
   `playtest-cli.ts` reading the flags, `playtest-perf.ts` and `playtest-warm.ts` the start-up
   budgets, `playtest-drive.ts` the drive, `playtest-frames.ts` the frames mode, and `cdp.ts` the
   protocol client they share)
   ([Tools for parts and maps](../map/tools.md)); `perf` loads on a cold cache
   (`--warm`: a second visit, after the service worker kept the
   first one's files, on a production build), and fails on a broken budget
   ([Start-up budgets](../architecture/start-up-budgets.md)); `shots` and `perf` take
   `--date YYYY-MM-DD` to start the game on another day (its snow and its woods' leaves) and
   `--time HH:MM` to hold the clock at that Rome time (noon with `--date` alone; the game still
   starts at 08:00, so the people and traffic in view of the start are 08:00's until they leave the
   view; for the hour's crowd, `gta.teleport` the player over 140 m away and back first),
   `perf --at` takes `--traffic N` to wait until N traffic vehicles stand round the player before it
   measures, `shots` (with `--time` or `--date`) and `frames` take `--weather <regime>` to hold
   that weather instead of the clear sky, `shots` and `frames` take
   `--graphics <preset>[,<switch>=<level>…]` (low, medium, high, ultra; High unset, over whatever
   an earlier run stored; `medium,edgeHighlights=false` for a mix no preset sets) to play at those
   graphics switches; `frames` takes it more than once to compare at the first set and time every
   set, the sets taking turns each round (the GPU's clock moves more between runs than between
   presets), and
   `--wait s` (6) is the time a shot waits for the world to stream, `--seconds s` (perf: 10; drive:
   the route's length at its speed) the time a mode runs, and `--speed m/s` (40) and
   `--route x1,y1,x2,y2,…` the drive's pace and path;
   `shots`, `frames`, `drive` and `perf --at` need the dev server. To show a render change keeps
   today's frame, or to time it against the frame before it, write the base with
   `node src/tools/playtest-frames.ts [<commit>]` (the merge-base with `origin/main` by default;
   it writes `.research/base/src`), then run
   `pnpm playtest frames <url> <outdir> /.research/base/src <spots> …`. It puts the player at each
   spot first (`gta.teleport`, then waits for `gta.tiles()` to hold still), since the ambient life
   gathers round the player and not round the view, and fails when the player stands over 60 m
   from a spot (`clearSpot`'s reach), since the teleport then did not land. A set that turns
   Ambient life off lets the leaves go, and the paused game gives off no more, so every later
   round times no leaves: time them by showing and hiding `gta.effects.life.leaves.mesh`
   instead. With the game paused, it
   draws each spot with the base's pixel view and the page's, both at the page's graphics switches
   (`CELLS` in `src/tools/playtest-frames.ts`; an effect the base lacks stays off there) and
   showing the same metres (a base whose picture is fewer texels tall draws fewer per metre),
   reports the pixels that differ and, per graphics set, the median ms per frame of each over
   `--rounds` rounds of 30 frames (5; `--size 3840x2160` for a 4K page), and fails when the base
   differs from itself. It times each frame alone, the GPU drained after it: ANGLE's Metal timer
   adds up whole command buffers, and frames queued back to back overlap on the GPU, so each would
   take in its neighbour's work. A base from before every effect draws none, so compare it with the
   page's frame with them off: `--graphics
   medium,edgeHighlights=false,distanceHaze=false,surfaceDetail=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off,groundCover=false,ambientLife=false`
   (Shadows Normal, every effect off). Both views draw the page's own lit materials, so a change to
   a material's shader (`src/render/sky/surface.ts`) does not show in the comparison. The base links
   to the checkout's own files, so serve the checkout itself, not an rsync snapshot, and save
   nothing while it runs. A negative coordinate takes the `=` form (`--at=-526,8474`): the command
   line reads `-526,…` as a flag. Every mode fails, exit 1 with no report, once the game stops: at
   once when the page logs "game stopped" (the game loop catches a frame's error, so no exception
   reaches CDP), else when the Stopped card is up at the end (a tile gone for good logs nothing).
   For play, `.research/playtest/bot.ts <seed>` walks, steals the Carabinieri car, drives and gets
   out; `cdp.ts` sends single steps. `.research/` is gitignored, so these scripts live only in the
   main checkout (`git worktree list`): copy them over, then change their hard-coded CDP port (9333)
   and game URL (port 5173). On every new CDP connection send `Emulation.setDeviceMetricsOverride`
   with `{ width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }`: the override lasts only
   as long as the connection that set it, and without it the page is 1280×633 (the window's 720 px
   include the browser's frame), and so are the shots. For a phone, send it before loading the page
   with `mobile: true` (for example 844 × 390 at `deviceScaleFactor` 3; swap the sides for a phone
   held upright), together with `Emulation.setTouchEmulationEnabled`; both make `(pointer: coarse)`
   match, so the game starts in mobile mode. Drive the touch controls with
   `Input.dispatchTouchEvent`.
4. Dev builds expose `window.gta`: `renderer`, `view`, `scene`, `world`, `effects` (its
   `crossings.boxes` hold each level crossing's barriers and road lights, as the render last set
   them; `undefined` at a foot crossing), `graphics` (the graphics settings' store:
   `gta.graphics.choose("low")`), `blobs` (the blob shadows it shows with Shadows Off), `heightAt`
   (exact where its tile is in memory, else the coarse grid's height), `player()`, `tiles()` (the
   keys of the tiles in memory, in key order), `teleport(x, y, angle)` (below), `gun(name)` (any gun
   into a slot of its size, [Carrying guns](../gameplay/guns.md#carrying-guns)), `handling()` (the
   handling knobs in force), `audio` (`level()` gives the output in dBFS), `sky`, `skyLook()`,
   `trains()`, `traffic()` (each traffic vehicle's `model`, `x` and `y`: `TrafficView`) and `cut`
   (the see-through cut: `open`, its earth section `underground`, and `follow`, which the render
   schedule calls with the player each frame; wrap it to pin the cut to a spot you shoot). Load
   `?seed=N`, wait for `gta`, then press a key to dismiss the title card.
   - `gta.teleport(x, y, angle)` puts the player at (x east, y north) facing `angle` (radians from
     east toward north, as a spawn's), standing still, with the car they drive if any (dropped while
     they drive a train), or on the nearest spot clear of every wall and out of every building
     when that point is not (within 60 m, `clearSpot`). The game pauses while a tile a step reads
     round the goal is not in memory, showing "Loading map…" after 300 ms, then `main.ts` sends
     `SetPlayer`, and it forgets the goal once the player stands within 2 m of it. Wait until `gta.tiles()` holds still before
     you measure or shoot there. A click on the full map's play area makes the same jump, keeping
     the player's heading.
   - `gta.sky` is the debug menu's sky store: `now()` (the game time, its rate, Rome's wall clock
     in `local`, and the weather), `rate()`, `regime()` (the regime held, `null` in Auto),
     `heading()`, and the setters `setTime(secondOfDay)` (Rome time),
     `setDate({ year, month, day })`, `setSeconds(utc)`, `setRate(gameSecondsPerStep)`,
     `force(regime | null)` and `settle()`.
     The game clock is held behind the title card (`gta.sky.rate()` reads 0 there) and its release
     sends rate 1, so set rates after dismissing the card. The game takes a request on its next
     step, and not while the map or the settings pause it. Night rain on 21 December, the clock
     stopped:

     ```js
     gta.sky.setRate(0);
     gta.sky.setDate({ year: 2026, month: 12, day: 21 });
     gta.sky.setTime(20 * 3600 + 30 * 60);
     gta.sky.force("rain");
     gta.sky.settle();
     ```

   - `gta.skyLook()` returns what the sky host drew last: the sky frame (night, lamps, ambient,
     flash, wind, rain and snow), the sun and the moon, the light, the key light's aim, the
     exposure, whether shadows were drawn, the fog layers and the weather at the focus.
   - `gta.trains()` returns the railway as the debug menu's Trains area shows it (`TrainView`
     through the trains store): `lines` (`due`, real seconds until each line's next train may
     enter, 0 once due, `null` when none is; `from`, the end it enters from), `trains` (id, label,
     line, `s`, `v`, `facing`, the AI driver's `state`, `next`, `driver` and `stolen`) and
     `crossings` (centre, road, `walk`, `phase`, `arm`, `lit`, `ringing`). `gta.trains.call()`
     calls a train now onto every line no AI train runs on (`SetTrains`); until the game steps,
     `gta.trains()` already shows those lines due now. At the start of a new game each line's train
     stands at its station nearest the player, so the call reaches a line only once its train is
     gone or stolen. A crew door, to board a train from a bot, is 2.5 m behind each nose
     (`doorsOf` in `src/sim/rail/boarding.ts`, which Vite serves to the page as
     `/src/sim/rail/boarding.ts`).
   - The debug menu (P) has ids for bots: `#debug-time-rate-{0,1,10,60}`, `#debug-time-of-day`,
     `#debug-time-date`, `#debug-time-sunrise`, `#debug-time-sunset`,
     `#debug-weather-{auto,clear,fair,cloudy,overcast,fog,rain,storm,windy,snow}`,
     `#debug-weather-settle`, and `#debug-trains-call` under `#debug-trains-title`.
5. To shoot the spot at (x east, y north), run this, then wait about 6 s:

   ```js
   const f = gta.view.focus;
   f.set = function () {
     return this;
   };
   f.x = x;
   f.y = gta.heightAt(x, y) - 200;
   f.z = -y;
   ```

   For a spot off the tiles in memory (only those round the player and the view are), `gta.heightAt`
   gives the coarse grid's height: wait 2 s for the view's tiles to stream in, then run the line
   again to stand the focus on the exact ground, as `pnpm playtest shots` does. To have the game
   itself there (its people, its sounds), run `gta.teleport(x, y, 0)` first and wait for
   `gta.tiles()` to hold still.

   For a visible change, shoot the same spot before you change the code too: the PR shows before
   and after. M opens the full map. Shots for the README come from `pnpm build && pnpm preview` at
   1280×720 (the full map's at 1180×1000, since at 1280×720 the credits cover its southern place
   names), go in `docs/screenshots/`, and are committed with the README change.

6. Kill the Vite and Chrome processes you started, by PID.

Done when you have seen the changed behaviour in the browser (a PNG of it that you opened, or for
a sound a `gta.audio.level()` reading), opened every PNG you cite, and no process you started is
still running.
