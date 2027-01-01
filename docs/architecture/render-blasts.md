# Rendering: blasts

When a burning wreck blows up ([Explosions](../gameplay/damage.md#explosions)), `DrawEffects` draws
the `Explosion` event, if it is within 150 m of the player, as a blast (`src/render/blasts/`),
started at the drawn moment's sim time. It ages by sim time, so it hangs still while the game is
paused.

## The layers

`index.ts` holds each layer's numbers, for a middling blast:

- **The temper** (`temper.ts`), drawn at random as the blast goes off, so no two look alike: its size
  (0.72–1.3 times), how tall or how low and wide it is, the 2–5 bursts most of its fire goes out in,
  some up to 0.3 s after the first, how fast its fire cools to soot, how much smoke it gives off and
  how brown, and how many streams of earth, burning bits and small fires it has.
- **The billows** (`billows.ts`): lumpy low-poly puffs in one `InstancedMesh` and one program
  (`weather-billow`), each with a heat that falls as it ages. Hot it is unlit and over 1, pale
  yellow, then orange, then red, in hard steps; as it cools noise opens it into red cracks in soot,
  and cold it is smoke lit like the cars, its rim ragged. They write no depth and are sorted from the
  farthest to the nearest along the view each frame, so fire burns in front of and behind its own
  smoke. They are:
  - the flash: 7 white-hot balls, some 9 m across together, gone in 0.1 s;
  - the fireball: 52, flung out and up at 5–24 m/s and stopped short by the air, burning 1–1.7 s;
  - the shock wave: 120 small pale puffs racing out over the ground to about 9 m in 0.3–0.45 s;
  - the ring of dust after it: 60, to about 7 m, in the colour of the surface under the wreck, lit by
    the fire, then drifting 1.6–3 s. Both rings run along the ground's slope, and off a
    bridge straight out over its edge;
  - 8–17 streams of earth, shot up at 14–21 m/s and falling back;
  - 3–11 burning bits that arc out with a trail of fire cooling into smoke;
  - the smoke: up to 58, born over the first 1.5 s, off on the wind for 4.5–9 s.
- **The solid pieces** (`src/render/shards.ts`, shared with the crash debris and the wakes), whose
  whole flight is known as they are thrown: 44 sparks that bounce twice and burn out in 0.9–2.2 s,
  24 shards of the car (0.25–0.6 m, a third in the body's paint, the rest charred) that bounce once,
  and 46 clods of earth. Shards and clods lie 5–9 s where they stop, then shrink away. A piece comes
  down where its arc meets the ground, uphill or down, on the level nearest the wreck's (a bridge's
  deck, then the valley past its edge). From there its bounces follow the ground to where they end.
  Over 20 blasts on a plane, every shard and clod came to rest within 0.15 m of the ground up to a
  50 % slope, and 1.4 % of them more than 0.3 m off it at 80 %.
- **What it leaves**: one to three small fires on the ground (`flames.ts`) that burn for 8–12 s, and
  a crater (`scorch.ts`), a flat star of burnt earth about 4.6 m in radius laid over the drawn ground
  in the tyre marks' material. It ends at a deck's edge or a wall's foot. The map keeps the latest
  64. A fire that would burn off the deck's edge, up a wall or in the water is not lit. Under water a
  blast throws up spray in the foam's colour and leaves neither.
- **The camera's shake** (`shake.ts`), added to the view's focus each frame
  ([The view and its turns](render-camera.md#the-view-and-its-turns)): up to about 0.5 m beside a
  middling blast, gone in 0.55 s and not felt 70 m away. Under `prefers-reduced-motion` the view
  stays still.

## Pools and programs

Each pool is sized for 16 blasts at once. Past that the oldest pieces give way, room made for a whole
layer in one pass (`Pool.makeRoom`): finding the oldest anew for each piece cost one frame 83 ms in
the stress test below. No blast adds a light: a light's count is part of every lit program's key, so
adding one would recompile them all. All the meshes are in the scene from the first frame, so their
programs compile behind the title card.

## Checks

`src/render/blasts/__tests__/blasts.test.ts`: each layer's timing, the tempers' ranges and that no two
blasts look alike, the rings along a slope and over a deck's edge, the debris on a slope, up and down,
the small fires, the sort, the crater and the shake.

## Measured

On 2027-01-01, in headless Edge on Windows, High, dev server, seed 3, at (-420, 330):

- 4 blasts set off at once, 1280×720, the GPU waited for each frame: 2.8 ms a frame at the median as
  they go off, 2.5 ms at 0.6 s and 1.9 ms at 2 s, against 1.4–1.6 ms with none and 1.7–1.8 ms with
  the flat blasts before them. 0.5 ms of it is the billows' sort and upload. Setting the four off
  takes up to 2.9 ms, once.
- The stress test, 1920×1080 while a video of it was encoded: 56 parked cars blowing up within 9 s,
  up to 9,445 puffs in the air. A frame took 17.5 ms at the median (that browser's refresh) and
  20.6 ms at the 95th percentile, the slowest 32–42 ms; the blasts' own code took 0.8 ms at the median
  and 4.2 ms at most. Takes with other work on the machine had single frames of up to 138 ms, some
  with nothing in the air. 28 programs before and after.
