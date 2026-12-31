# Controls

Every key and touch control, on foot and at the wheel, and what the heads-up display (HUD) shows.
The keyboard bindings live in `bindings` in `src/sim/schema.ts`.

## Keyboard

The same keys walk and drive:

| Key | On foot | Driving |
|---|---|---|
| W A S D or arrow keys | walk along the screen directions; in a river, wade or swim | up: throttle, down: brake and reverse, left/right: steer; in a train up and down drive toward and away from the cab's way, against the motion they brake, and it backs up at 30 km/h at most |
| Shift | sprint; swimming, a hard crawl | |
| J / K | alternate punch and kick / heavy punch | |
| L | hold to guard against punches from the front | |
| F or Enter | enter the nearest vehicle on your level (steal, enter or carjack), or a train at a cab door when it is all but stopped | get out (from a train, only at a stand at grade) |
| G | grab or release a nearby person on the ground, injured or dead; combat and vehicle actions release the held body | |
| I | insult the nearest person in Italian | |
| Q / E | turn the view a quarter left / right | nothing: the view follows the car |
| Space | | handbrake (in a train, the emergency brake) |
| H | | horn while held; in the Carabinieri car, siren on or off; in a train, the train horn while held |
| M | full map (pauses the game); the wheel zooms it and a drag pans it; M, Esc or a click closes it; in dev builds a click on the play area teleports the player there first, to the nearest spot clear of buildings and walls | same |
| Esc | settings, which pause the game: the vehicle physics (Simulation, Balanced or Arcade; a new game starts on Balanced) and the graphics (Low, Medium, High or Ultra, and a switch for each effect; a first launch starts at Medium on a touch screen, High elsewhere); Esc or Resume closes them. With the full map open, Esc closes the map instead | same |
| P (dev builds only) | debug menu: the time of day, the clock's speed and the date, the weather, the vehicle physics presets and handling knobs for every vehicle at once, and the trains and level crossings; P closes it, and so does Esc while it has the focus | same |

## Touch

Where a touch screen is the main pointer, the game runs in mobile mode: the controls are on the
screen, so no keyboard or mouse is needed, and the game is always landscape. A phone held upright
shows the game turned a quarter, to be held sideways. On Android, the first tap also takes the game
full screen and locks it to landscape. On foot a stick walks; in a vehicle, buttons take its place.
The controls press the same keys as the keyboard:

| Control | On foot | Driving |
|---|---|---|
| Stick: a thumb on the left half | walk along the screen directions | |
| ◀ / ▶ on the left | | steer left / right; hidden in a train, which has no steering |
| Gas / Brake on the right | | throttle / brake, then reverse |
| Run | sprint; swimming, a hard crawl | |
| Strike / Heavy / Guard | alternate punch and kick / heavy punch / hold to guard | |
| Grab / Release | physically drag or release a nearby person on the ground | |
| Insult | speak an Italian insult to the nearest person | |
| Steal, Enter, Carjack or Exit (shown only when it would act) | enter the nearest vehicle | get out |
| ↺ / ↻ | turn the view a quarter left / right | hidden: the view follows the car |
| Hand brake | | handbrake (in a train, the emergency brake) |
| Horn | | horn while held; in the Carabinieri car, siren on or off; in a train, the train horn while held |
| A tap on the minimap | full map (pauses the game); a pinch zooms it and a drag pans it; a tap closes it | same |
| II, top right | settings (pauses the game); Resume closes them | same |

## The HUD

The HUD shows the street (a footpath or a pedestrian lane too, by its name) and district you're
in, the time in Rome with the weather and the temperature where you stand (for example
“Rain · 9 °C”), the action the key would take, a speedometer while driving, a minimap, and
“Sei morto” when you are killed. On screens 600 px wide or narrower the clock moves to the
top-right corner.

M, or a click on the minimap, opens the full map: the whole area north-up, with the towns
named, and the villages, hamlets and main peaks as you zoom in, the roads through tunnels dashed (on the minimap too) and your
position marked. Round icons, on the full map and the minimap, mark stations, fuel, pharmacies,
banks, post offices, landmarks, viewpoints, places to eat and drink, and shops; a legend beside
the full map names them. Zoom in to see the streets and to name the places it has no room for. The picture
is painted by the map build and downloaded the first time you open it.

To read fight and insult dialogue, turn on **Italian combat subtitles** in **Settings → Gameplay**.
