# Controls

Every key, gamepad and touch control, on foot and at the wheel, and what the heads-up display (HUD)
shows. The bindings live in `src/sim/controls.ts` (`keyBindings`, `padBindings`). The devices all
work at once, so a player can change device in the middle of the game.

The guns' controls are in dev builds only, as the [guns](gameplay/guns.md) are so far.

## Keyboard

The same keys walk and drive:

| Key | On foot | Driving |
|---|---|---|
| W A S D or arrow keys | walk along the screen directions; in a river, wade or swim | up: throttle, down: brake and reverse, left/right: steer; in a train up and down drive toward and away from the cab's way, against the motion they brake, and it backs up at 30 km/h at most |
| Shift | sprint; swimming, a hard crawl | |
| Mouse (dev builds) | with a gun in hand: point to aim, left button to fire, right button held to hold the gun up | |
| 1–4 / 0 (dev builds) | draw the gun of that slot / hands free | |
| Mouse wheel (dev builds) | the next or previous of hands free and the guns carried, one a notch or flick | |
| R (dev builds) | reload | |
| J / K | alternate punch and kick / heavy punch | |
| L | hold to guard against punches from the front | |
| F or Enter | enter the nearest vehicle on your level (steal, enter or carjack), or a train at a cab door when it is all but stopped | get out (from a train, only at a stand at grade) |
| G | grab or release a nearby person on the ground, injured or dead; combat and vehicle actions release the held body | |
| I | insult the nearest person in Italian | |
| Q / E | turn the view a quarter left / right | nothing: the view follows the car |
| Space | | handbrake (in a train, the emergency brake) |
| H | | horn while held; in the Carabinieri car, siren on or off; in a train, its horn's high tone while held |
| N | | in a train, its horn's low tone while held |
| M | full map (pauses the game); the wheel zooms it and a drag pans it; M, Esc or a click closes it; in dev builds a click on the play area teleports the player there first, to the nearest spot clear of buildings and walls | same |
| Esc | settings, which pause the game: the vehicle physics (Simulation, Balanced or Arcade; a new game starts on Balanced) and the graphics (Low, Medium, High or Ultra, and a switch for each effect; a first launch starts at Medium on a touch screen, High elsewhere); Esc or Resume closes them. With the full map open, Esc closes the map instead | same |
| P (dev builds only) | debug menu: the time of day, the clock's speed and the date, the weather, the vehicle physics presets and handling knobs for every vehicle at once, and the trains and level crossings; P closes it, and so does Esc while it has the focus | same |

## Gamepad

Any pad the browser knows works, plugged in before or during the game; the browser shows it to the
page once a button is pressed. The buttons go by their place, named here as on an Xbox pad:

| Control | On foot | Driving |
|---|---|---|
| Left stick | walk in any direction, slower when pushed lightly; in a river, wade or swim | steer, as far as it is pushed |
| RT / LT | alternate punch and kick / hold to guard | throttle / brake, then reverse, as far as they are pulled |
| Right stick (dev builds) | with a gun in hand, aim | |
| RT / LT with a gun in hand (dev builds) | fire / hold the gun up | |
| RB | heavy punch (nothing with a gun in hand) | |
| X (dev builds) | reload | |
| LB held (dev builds) | the wheel of guns: point with the right stick, let go to take it; the gun does not turn meanwhile, nor until a stick moved on the wheel has come back to rest | |
| LB tapped (dev builds) | what was held before | |
| A | sprint; swimming, a hard crawl | handbrake (in a train, the emergency brake) |
| Y | enter the nearest vehicle, or a train at a cab door | get out |
| B | grab or release a nearby person | |
| D-pad up | insult the nearest person | |
| D-pad left / right | turn the view a quarter left / right | nothing: the view follows the car |
| Left stick click | | horn while held; in the Carabinieri car, siren on or off; in a train, its horn's high tone while held |
| Right stick click | | in a train, its horn's low tone while held |
| Select | full map (pauses the game): the left stick or the D-pad pans it, RT and LT zoom in and out; Select, Start or B closes it | same |
| Start | settings (pauses the game): the D-pad or the left stick moves the focus, A picks, Start or B closes them | same |

Any button dismisses the title card. A button held as a menu closes does nothing in the game until
it is pressed again. A pad that disconnects while you play with it opens the settings, which pause
the game; if you were last playing with the keys or the screen, the game goes on. Browsers do not
all let a gamepad button start the sound: if the game is silent, press a key, click or tap once.

## Touch

Where a touch screen is the main pointer, the game runs in mobile mode: the controls are on the
screen, so no keyboard or mouse is needed, and the game is always landscape. A phone held upright
shows the game turned a quarter, to be held sideways. On Android, the first tap also takes the game
full screen and locks it to landscape. On foot a stick walks; in a vehicle, buttons take its place:

| Control | On foot | Driving |
|---|---|---|
| Stick: a thumb on the left half | walk in any direction, slower when pushed lightly | |
| Aim stick: a thumb on the right half with a gun in hand, in the place of Strike, Heavy and Guard (dev builds) | hold the gun up and aim; pushed to its edge, fire | |
| The rounds (dev builds) | reload | |
| The gun's icon, then a place on the wheel (dev builds) | switch gun, or go hands free | |
| ◀ / ▶ on the left | | steer left / right; hidden in a train, which has no steering |
| Gas / Brake on the right | | throttle / brake, then reverse |
| Run | sprint; swimming, a hard crawl | |
| Strike / Heavy / Guard | alternate punch and kick / heavy punch / hold to guard | |
| Grab / Release | physically drag or release a nearby person on the ground | |
| Insult | speak an Italian insult to the nearest person | |
| Steal, Enter, Carjack or Exit (shown only when it would act) | enter the nearest vehicle | get out |
| ↺ / ↻ | turn the view a quarter left / right | hidden: the view follows the car |
| Hand brake | | handbrake (in a train, the emergency brake) |
| Horn | | horn while held; in the Carabinieri car, siren on or off; in a train, its horn's high tone while held |
| Low horn on the left, in a train only | | its horn's low tone while held |
| A tap on the minimap | full map (pauses the game); a pinch zooms it and a drag pans it; a tap closes it | same |
| II, top right | settings (pauses the game); Resume closes them | same |

## The HUD

The HUD shows the street (a footpath or a pedestrian lane too, by its name) and district you're
in, the action the key or the gamepad button would take (it names the device used last), a
speedometer while driving, a minimap, and “Sei morto” when you are killed. The minimap zooms out a
little while you drive, and its top-left corner shows the weather where you stand (sun, moon,
cloud, rain or snow) and the temperature, its top-right one the time in Rome.

M, or a click on the minimap, opens the full map: the whole area north-up, with the towns
named, and the villages, hamlets and main peaks as you zoom in, the roads through tunnels dashed (on
the minimap too) and your position marked. Round icons, on the full map and the minimap, mark
stations, fuel, pharmacies, banks, post offices, landmarks, viewpoints, places to eat and drink, and
shops; a legend beside the full map names them. Zoom in to see the streets and to name the places it
has no room for. The picture is painted by the map build and downloaded the first time you open it.

In dev builds, above the speedometer's corner (on a touch screen at the top right, by the pause
button), the gun's name, the rounds in its magazine and those in stock show on foot, and fade 3 s
after it is put away. Where the gun points a crosshair takes the cursor's place: a dot in a ring as
wide as the spread, red while a person stands in it, with a short cross when a bullet strikes
someone or something that moves.

To read fight and insult dialogue, turn on **Italian combat subtitles** in **Settings → Gameplay**.
