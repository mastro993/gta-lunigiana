# Trains: passengers

People wait on the station platforms for their line's train, get in when it stops and get off it
(`rail/passengers.ts`, with where they stand and where they go in `rail/platforms.ts`). A passenger
is a pedestrian with a `Passenger` component naming the station (one line's entry in
`MAP.railway.stations`) whose train it waits for: it looks, reacts, falls and dies as anyone does
([People and their reactions](people.md)). All values are TUNED unless a source is given.

## Who waits, and where

Passengers are grown-ups alone, an elder as often as among those out alone or in pairs (`ELDERS`),
but only adults late at night, from 22:00 to 06:00, when the elders are in (`lateAt`, [What people
do by the hour](population-people.md#what-people-do-by-the-hour)): no kids, parties or dogs. Each
waits on a platform of its station that people wait on (Gragnola's
trains call along a walkway, which has none), within 22 m of the station's middle along the line
(`WAIT_SPREAD`: about the doors of a train stopped there, centred on the platform), 2.8–5 m off the
line's centreline (`WAIT_OFF`): behind the yellow line, 0.45–0.65 m in from a platform edge
1.63–1.81 m off the track, and beyond the 2.54 m at which a train passing at line speed would
startle them ([Trains](people.md#trains)). The spot is on the rail's level, out of the houses, clear
of walk walls, 2.8 m or more from every line's track and 3 m or more from anyone standing, other
passengers too (`VENUE_CLEAR`). They stand there in the `wait` mood, facing the track. Errand-goers
and evening groups keep as clear of them ([What people do by the
hour](population-people.md#what-people-do-by-the-hour)): the verge of Monzone's Piazza della
Liberazione passes within 2 m of its platform.

A waiting spot has a walk (`walks`) to its nearest door: a person's width clear of walk walls and
[stairheads](#stairheads), with no step over 1 m (`CLIMB`; the platforms' edges on the ways off are
0.72 m at most) and 1.8 m or more off every track on its level (`TRACK_CLEAR`), one on a bridge
beside the platform too.

## The way off the platform

A station gets passengers only if a train's doors open there and each door has a way off the
platform (`exitsOf`), which is two walks: along the platform to a way point, and from there

- **to the street**, where one way serves every door: the way point 3.9 m off the centreline (one
  every 5 m, or up to 2 m beside it where the platform is too narrow there, as
  Villafranca-Bagnone's is but for 3 m: `EXIT_TRIES`), then a straight line to the verge of a walk
  edge whose middle lies within 80 m (`EXIT_REACH`), the shortest such way. Monzone's leads onto
  Piazza della Liberazione;
- else **down the stairs** into the subway: 2 m before the mouth of the nearest stairhead the door
  has a walk to, then 3 m in (`DOWN`), where its roof hides all but their legs, and they are gone;
- else to the street by **a way of the door's own**: Arcola's platform is cut in two between a
  train's doors by the ramp of its subway, 1.4–1.8 m down, and each half has a path.

Of the 39 stations (a station counts once for each line calling at it), 37 have a way off: 22 to the
street, and 15 down the stairs, those on platforms between two tracks or behind one: Sarzana, Aulla
Lunigiana but for the Lucca–Aulla, and Santo Stefano di Magra on four lines each, and Vezzano Ligure
on three of its four. The two without are Gragnola (its walkway) and Pontremoli on line 2 (a wall
along its platform). The ways off are worked out the first time a station is asked, within about
60 ms, and kept.

### Stairheads

A stairhead (`rail/stairheads.ts`) is a small roofed shelter over the top of a subway's stairs, 4.5 m
long and 1.8 m wide, open at its mouth ([how it is
drawn](../architecture/render-rail.md#stairheads)). The map lays a station's steps flat on its
platform, with no stairwell in it and no subway anyone walks under it, so nobody is followed below the
roof. One stands at each of the steps the map lays on a platform trains call at, from their top down to
a tunnel for people, moved across to the middle of the platform: Sarzana's, two at Vezzano Ligure, two
at Pontremoli and one at Aulla's platform by the building. A platform between two tracks trains call on
with no such steps gets two back to back, their mouths 11 m either side of where the trains stop
(`APART`), each before a door: Santo Stefano di Magra's, whose subway the map lacks, and Aulla's other
platform, whose steps lie behind a pit the map's build cuts at their foot.

## How many

At the busiest hour one passenger waits per 30 m of the station's length (`WAIT_SPACING`), at most
4 (`WAIT_MOST`), times the hour's share of the people out less those the rain and a thunderstorm
keep in (`outShare`, [By the hour and the kind of
day](population-people.md#by-the-hour-and-the-kind-of-day), [In the
rain](population-people.md#in-the-rain)), rounded (`waitingAt`; estimates for a single regional
train calling at a valley halt). Rain leaves 0.55 of them, a thunderstorm 0.4:

| Station | Length | At the busiest hour | In rain then | In a thunderstorm then | At 08:00 on a working day (the default start) |
|---|---|---|---|---|---|
| Luni | 46 m | 2 | 1 | 1 | 1 |
| Monzone | 104 m | 3 | 2 | 1 | 2 |
| Equi Terme | 136 m | 4 | 2 | 2 | 2 |
| Gragnola | 146 m | 0 (no way off) | 0 | 0 | 0 |

A station several lines call at counts once for each, each line's passengers waiting on its own
side, but no more than 12 wait round the player over all stations (`MOST`). `PopulatePlatforms`
keeps the count every half second, 3 at a time (`PER_TICK`), out of view (`VIEW_REACH`, 90 m) and
within 140 m of the player (`PEDESTRIANS.despawn`), beyond which `Populate` takes them away as it
does everyone. In `setup`, after the trains, `FillPlatforms` brings them out from 4 m on
(`FILL_NEAR`), behind the title card: at the default start 2 wait at Monzone, where the line's first
train dwells. They count for none of the residents out (`peopleOut`). When the count falls, as the
hour passes or the rain comes, those waiting out of view go home, the farthest first, as parties do
(`partiesHome`); those in view wait on for their train. While a train stands
with its doors open nobody new comes: they would get straight in, and others after them.

## Boarding

While an AI train dwells standing at their station (under 0.5 m/s, `HOLD_SPEED`), until 3 s before
it leaves (`CLOSING`: the closing warning and the closing, after Rail Engineer's door timings), its
doors are open. Each passenger waiting there walks straight to the nearest passenger door on the
platform's side (`board`), at its walking pace, and gets in within 0.5 m of it (`ARRIVED`): it
goes. Each end car of the ATR 220 has a door each side 11.75 m behind its nose (`passengerDoor`),
so a train has two on the platform's side, 32 m apart. The passenger's spot at a door is 0.6 m out
from it (`DOOR_GAP`), or at the platform's edge where that lies farther out, short of 2.8 m off the
line (Pontremoli's edge is up to 2.6 m off). A door past a platform's end opens over the rail bed
and stays shut (one of Filattiera's), as does one with a wall before it (one of Luni's). Whoever is
still on its way when the doors close (at Filattiera, where one door opens, someone waiting 38 m
from it needs 27–33 s at a grown-up's pace, and a dwell leaves the doors open 27–57 s) walks
straight back out from the track until it stands 2.8 m or more off it, behind the yellow line, and
waits there for the next train; one held up on the way back for 5 s (`GIVE_UP_STEPS`) waits where it
is. At the default start the 2 waiting at Monzone are on the train before it leaves.

## Getting off

When an AI train comes to a stand at a station (`DoorsOpen`, emitted by `TrainAI` as its dwell
begins) whose middle lies within 140 m of the player, as many as would wait there at the hour
step out at its doors (`alight`), taking turns, one behind the other 0.8 m apart (`QUEUE`), a little
to either side. They are passengers `leaving` the station: they walk along the platform to the way
off's way point, from there to the street's verge, then on as walkers, no longer passengers, along
its walk edge either way (`onWayOff`), or into the stairhead, where they are gone. At Monzone, within
a minute each walks the verge of Piazza della Liberazione. One stopped for 5 s, by someone standing
in its way, goes on from where it is. A train dwelling at a new game's start opens no doors, so
nobody gets off it.

## No train, and the player's train

- **No train comes.** They wait on, however long, until the count falls ([How many](#how-many));
  out of view beyond 140 m they go with everyone.
- **The player drives the train.** Only an AI train's doors open: a train the player drives, or
  leaves standing at the platform, takes nobody on and lets nobody off, and those waiting wait on.
  A stolen train holds no passengers: it was empty when the player took it.

## Reactions

Waiting, boarding and getting off rank with walking (`RANK`), so any stimulus takes them over, and
like walking they last until something changes them, never until a step (`LASTING`). A passenger
whose reaction runs out waits again if it still stands on its platform, or, getting off, makes for
the way off's way point again; carried off the platform (a flight runs along its route), it gives up
and walks on as a walker. At a station left by the stairs the streets lie across the tracks, so a
passenger there never walks on: one in flight runs for the nearest stairs and down them, and one
carried off the platform goes back to them. From between two stairheads, where no straight walk leads
to a mouth, they go round one by its corners (`towardStairs`), and a runner brakes for each turn, so
it never overruns the platform. One knocked down waits no more: once
up and calm it leaves as those getting off do.

## Limits

- After the first fill a platform fills only while out of view, as the streets do: a player
  waiting on it sees nobody come, and those who board are replaced only once the player has gone.
- Nobody waits for, or gets off, a train at Gragnola, whose trains call along a walkway, nor on
  Pontremoli's line 2, where a wall along the platform cuts a train's doors off.
- A stairhead stops nobody, as the canopies' posts and the lamps don't: the player walks through its
  walls, and stands on its stairs as on the platform. Passengers walk round it.
- In `setup` a passenger's spot keeps clear only of the other passengers: the people `FillPeople`
  brings out are not in the world yet. Any two who overlap step apart (`Contacts`).
- Passengers never change lines or walk to the platform from the street: they come out on it and
  go into a train or along the way off.
- Nobody rides inside a train: the ATR 220 is drawn without passengers, and the player's is empty.
