# Population: people out

## How many people are out

Each home holds residents in proportion to its floor space (`src/sim/population/density.ts`): its
footprint × its floors (eave height / 3 m, 1–5) × 0.3 (`LIVED_IN`, an estimate: many village houses
in the Apuan valleys are holiday homes or empty) / 56 m² (`GROSS_PER_RESIDENT`: ISTAT's 2023 average
occupied dwelling is 101 m² for 2.25 people, 45 m² each, and walls and stairs take about a fifth of
the gross). Homes are the historic and modern building types and the farmhouse (`isHome` in
`src/sim/map/building-types.ts`), those out of use left out: a town hall, a school, a Carabinieri
station or a shopping centre houses nobody.

`peopleOut` is 0.09 (`RESIDENTS_OUT`, an estimate of the share of residents out on the street at
the busiest hour) × the residents within 140 m of the player × the hour's share of that most
([By the hour and the kind of day](#by-the-hour-and-the-kind-of-day)), less those the weather
keeps in ([In the rain](#in-the-rain)), rounded, at most 22. Only the living count. The sum
(`residentsNear`) works each home's residents out from its building in the tiles round the point
(`buildingsIn` in `src/sim/map/vectors.ts`) and adds them in the whole map's order, so it is the
same whichever tiles are in memory.

| Spot | Residents within 140 m | People out at the busiest hour |
|---|---|---|
| Fivizzano's walled centre (−526, 8474) | 345 | 22 (31 without the cap) |
| Gragnola's centre (−1751, 3360) | 194 | 17 |
| Vinca (2273, −2620) | 165 | 15 |
| Monzone Alto (−34, −300) | 114 | 10 |
| Monzone, the player's start (−412, 438) | 70 | 6 |
| Equi Terme (1804, 721) | 89 | 8 |
| Casola in Lunigiana (3636, 4246) | 144 | 13 |
| Fosdinovo's centre (−8890, −3090) | 145 | 13 |
| The SR445 out in the country (−279, 3736) | 0 | 0 |

The cap of 22 is the first prototype's ceiling (`PEDESTRIANS.max` in `src/sim/systems/populate.ts`).
It binds in towns' centres, such as Fivizzano's, Pontremoli's and Sarzana's.

A party's followers and company (a neighbour, an evening's friends) count against the target too
(`placeParties`): a party whose leader is the last the hour's count lets out leaves home the
followers and company that do not fit, so the people out never go over the count. Before, a family
brought out into the last place went over it by two, and the cull below then sent another party home
out of view, a chat's pair among them, at an hour that had not changed.

### By the hour and the kind of day

The share of that most out follows the Rome hour of the game clock and the kind of day (`outShare` in
`src/sim/population/outings.ts`), read straight between whole hours as the traffic's profile is; the
kind of day is the traffic's (`kindOfDay`: a Sunday, Easter Monday or a national holiday is a
holiday, whatever its weekday, so Liberation Day on Saturday 25 April 2026 reads the holiday row).
The busiest hours (a Saturday's 11:00 and 18:00, a holiday's 17:00 and 18:00) are 1, so the counts
above are the most, and the frame budget measured at them holds every hour.

| Hour | Working day | Saturday | Holiday |
|---|---|---|---|
| 00:00 | 0.08 | 0.12 | 0.15 |
| 01:00 | 0.03 | 0.06 | 0.08 |
| 02:00 | 0.02 | 0.03 | 0.04 |
| 03:00 | 0.02 | 0.02 | 0.02 |
| 04:00 | 0.02 | 0.02 | 0.02 |
| 05:00 | 0.05 | 0.03 | 0.02 |
| 06:00 | 0.15 | 0.08 | 0.05 |
| 07:00 | 0.40 | 0.25 | 0.12 |
| 08:00 | 0.60 | 0.55 | 0.30 |
| 09:00 | 0.70 | 0.80 | 0.55 |
| 10:00 | 0.80 | 0.95 | 0.80 |
| 11:00 | 0.85 | 1 | 0.95 |
| 12:00 | 0.70 | 0.85 | 0.85 |
| 13:00 | 0.40 | 0.45 | 0.40 |
| 14:00 | 0.35 | 0.40 | 0.35 |
| 15:00 | 0.50 | 0.60 | 0.60 |
| 16:00 | 0.65 | 0.80 | 0.85 |
| 17:00 | 0.80 | 0.95 | 1 |
| 18:00 | 0.90 | 1 | 1 |
| 19:00 | 0.80 | 0.90 | 0.85 |
| 20:00 | 0.45 | 0.55 | 0.50 |
| 21:00 | 0.35 | 0.45 | 0.40 |
| 22:00 | 0.20 | 0.30 | 0.25 |
| 23:00 | 0.12 | 0.20 | 0.15 |

No Italian survey counts people on the street by the hour, so the rows are estimates, shaped by
these sources:

- ISTAT, *I tempi della vita quotidiana* (the 2013–14 time-use survey, 2016 report), section 5.3.4,
  figure 5.19: the share of people aged 15 and over on the move at each time of day is 3.3 % at
  06:40, 12.9 % at 07:50, 10.6 % at 12:00, 11.0 % at 13:00, 11.3 % at 16:00, at its most, 15.8 %,
  at 18:00 and 14.8 % at 19:00, falling after. A working day's row climbs from 06:00 to a late
  morning high and peaks again at 18:00.
- Eurostat's HETUS 2010 round for Italy (ISTAT's 2008–09 survey), `tus_00startime`: 90 % of people
  are asleep or in personal care at 00:00, 98.7 % at 03:00 and 88 % at 06:00, so next to nobody is
  out from 02:00 to 04:00 (0.02, kept above none for the odd walker); household care, the shopping
  in it, is most done at 10:00–11:00, the late morning's high.
- The same round's `tus_00week`, a weekday against a weekend day: walking 16 against 32 minutes,
  travel for leisure 22 against 50, visits 16 against 31, travel to work 32 against 10. A Saturday
  and a holiday start later and fill more by late morning and evening than a working day; a
  holiday's afternoon walk (the *passeggiata*) peaks from 17:00.
- The dip from 13:00 to 15:00 is lunch and the rest after it at home, an estimate.

| Spot and hour | Share | People out |
|---|---|---|
| Fivizzano's walled centre, 03:00 on a working day | 0.02 | 1 (31.1 × 0.02 = 0.6) |
| Fivizzano's walled centre, 11:00 on a Saturday | 1 | 22, the cap (31.1) |
| Monzone, the player's start, 08:00 on Thursday 22 October 2026 (the game's start) | 0.60 | 4 (6.3 × 0.6) |
| Gragnola's centre at 09:00: a working day, a Saturday, a holiday | 0.70, 0.80, 0.55 | 12, 14, 10 |

When the count falls (the evening, the rain, or the player walking out of a centre), `Populate`
sends the people over it home out of view (`partiesHome` in `src/sim/population/outings.ts`): whole parties
go, and only a party wholly beyond 90 m, its dog too, the farthest first, until the living out are
within the count; nobody in view goes, nor a party with anyone in view, as with the traffic. When it rises (the morning), parties come out out of view, 3 a run.

### In the rain

Rain and thunderstorms keep people in: `outShare` takes the hour's share down by what the
`Weather` resource has falling and storming now (`RAIN` and `STORM_IN` in
`src/sim/population/outings.ts`), so fewer parties come out, and the parties out of view over the
new count go home as the rain comes.

- **Rain** keeps 0.45 of the hour's people in. Attaset, Schneider, Arnold and Ragland (*Effects of
  weather variables on pedestrian volumes in Alameda County, California*, UC Berkeley SafeTREC,
  2010) counted the walkers by the hour at 13 sidewalks for a year: an hour of rain cut the counts
  by 35–56 % of the usual, and the game takes 45 %, about the middle. They counted in a
  Mediterranean climate like Lunigiana's, where it rains rather than snows; Montpelier's counter, in
  a Vermont town of 8,000, fell 13–15 % in hours of rain or snow (Aultman-Hall, Lane and Lambert,
  *Transportation Research Record* 2140, 2009).
- **How hard it rains**: the share falls from none at 0.05 mm/h, the drizzle the ground still dries
  under, to all of it at 0.25 mm/h, about the least an hourly gauge records (one 0.01-inch tip), in
  a straight line between: an estimate of where the counts' hour of rain begins. An overcast day's
  0.03 mm/h keeps nobody in. It reads the rain at sea level, so a village on a hill, where more
  falls, reads the same; snow falling counts as rain (an estimate).
- **A thunderstorm** overhead (`storm` 1) keeps 0.15 more in, so 0.4 of the hour's people are out in
  its rain, about as many as rain kept in at its most measured (61 % at noon on Sundays): an
  estimate, as no count measures a thunderstorm alone.
- The counts fell more on a Sunday's noon (61 %) than at 08:00 on a working day (24 %), when fewer
  can stay in; the game takes one share for every hour.

| Spot and hour | Fine | Rain | Thunderstorm |
|---|---|---|---|
| Gragnola's centre, 11:00 on a Saturday | 17 | 10 | 7 |
| Gragnola's centre, 09:00 on a working day | 12 | 7 | 5 |
| Fivizzano's walled centre, 11:00 on a Saturday | 22, the cap (31) | 17 | 12 |
| Monzone, the player's start, 08:00 on a working day | 4 | 2 | 2 |

## Where they come out

- A party comes out on a walk edge drawn by the residents within 60 m of its midpoint
  (`residentsAlong`), so the village centres fill first. An edge with fewer than 6 (`PEOPLED`, within
  `EDGE_REACH` = 60 m) never gets one: a lone house or two, the woods and the fields stay empty.
  53,475 of the map's 218,613 walk edges are peopled with Sarzana's part (2026-11-22; 23,664 of
  135,674 with Aulla's, 11,337 of 87,868 with Fosdinovo's, 7,877 of 61,091 before it).
  A sum reads the buildings round the edge, so the game works it out the first time the edge is
  asked and keeps it (`residentsAlong`); no map file holds it.
- The leader stands on a verge at a random point along the edge, never inside a building (where a
  verge runs into houses that crowd the road) and clear of walk walls and the water's edge; 4
  spots are tried a party.
- Each follower stands at its place beside the leader, or at the mirror place where that is taken
  or off the leader's level (its footing more than 0.5 m from the leader's, `SAME_LEVEL`: past the
  edge of a bridge's deck, over the ground under it); with room for neither it stays home, so a kid
  never comes out alone. A leader on a deck or in a tunnel stands on its floor (the level its way
  gives, `firstFooting`), and so does a dog on its lead: a dog once came out on the stream's bank
  under Via Borgo Lucido's bridge in Gragnola, beside its walker on the deck, and was left behind
  there by the deck's end wall (`population.long-test.ts`).

## Parties

Who goes out together (`src/sim/population/parties.ts`), by day: late at night only adults come out,
and of an evening friends gather ([What people do by the hour](#what-people-do-by-the-hour)). The
weights are TUNED so that the people out are Fivizzano's residents by age (ISTAT, 1 January 2025:
7.7 % under 15, 53.8 % aged 15–64, 38.5 % over 65); kids come out only in families, so families are
rarer than the kids' share suggests.

| Party | Weight | Who |
|---|---|---|
| A lone adult | 0.34 | |
| A lone elder | 0.25 | |
| A pair | 0.13 | two adults or two elders (elders 42 % of the time, `ELDERS`) side by side, the second 0.7 m to one side |
| A family | 0.075 | an adult, or a grandparent 25 % of the time (estimate: Italian grandparents often mind the kids while the parents work), with one kid, or two 40 % of the time (estimate), each 0.5 m to a side and 0.4 m back; two walk one on each side |
| A dog walker | 0.09 | an adult or an elder (42 %) with a dog on a lead 0.5 m to a side and 0.9 m back |
| Neighbours | 0.12 | two grown-ups (each an elder 42 % of the time) stopped on the verge 1.1 m apart (`FACE_TO_FACE`), facing each other, chatting for 30–120 s (`DOORSTEP`, estimate: a chat on the doorstep); then each walks away from the other, the neighbour on up the lane, the leader back down it |

- A party comes out on a spot out of the houses, clear of walls and off the railway's track at
  grade (3 m or more off a line's centreline, `offTrack`, as the animals: before it, a walker and
  their dog came out on the track where a path crosses Monzone's line, and a street over a level
  crossing a party on the box, its dog 0.98 m off the centreline); a follower with no such spot at
  its place, or its mirror, stays home.
- A family is of one origin: its kids take the leader's, and its natural hair or one shade fairer
  (40 % of the time, `FAIRER`, estimate; red stays red). A kid whose grown-up has greyed or dyed
  hair draws from the kids' colours. A partner shares the leader's origin 90 % of the time
  (`SAME_ORIGIN`, estimate).
- Over 100,000 parties: kids 7.7 %, adults 54.5 % and elders 37.8 % of the people, 1.35 people a
  party, 50.6 % women and girls, 2.9 % darker-skinned, a dog with 9.1 % of the parties and
  neighbours 12 %.

## What people do by the hour

Each party coming out draws what it is out for, its activity, by the Rome hour and the kind of day
(`drawActivity` in `src/sim/population/activities.ts`), and where it stands and what it does first
follow from it (`placeParties` in `src/sim/population/placing.ts`). The errands' share is
measured; the hours, the evening's share, the waits and the talks are estimates.

| Activity | Hours | Share of the parties coming out | Where, and what first |
|---|---|---|---|
| A walk | any | the rest | on a street people live on ([Where they come out](#where-they-come-out)), walking or, two neighbours, chatting |
| An errand | the shops' hours, 08:30–12:30 and 16:00–19:30 on working days and Saturdays (`SHOP_HOURS`) | 0.3 (`ERRAND`) | at a shop's door, facing it for 30–120 s (`ERRAND_WAIT`, mood `errand`: at its window, or waiting its turn), with its kids, partner or dog beside it, then walking on; two neighbours chat there instead |
| An evening out | 18:00–24:00, every day (`EVENING_HOURS`) | 0.5 (`EVENING`) | a group of 2 to 4 friends (0.45, 0.35 and 0.2 of the groups, `GROUP_SIZES`) talking for 1–3 min of play (`EVENING_TALK`: 1–3 hours on the game clock, which runs a game minute a second) at a bar's door or in a square, then each walking its own way |

- **The errands' share**: ISFORT's *Audimob* (22nd report on Italians' mobility, December 2025)
  counts 31.4 % of the trips of 2024 as made for the household (*gestione familiare*: shopping,
  the bank, the post office, taking someone somewhere); the game takes 0.3.
- **Late at night**, from 22:00 to 06:00 (`LATE`), the kids and the elders are in and nobody stops
  on a doorstep: only lone adults, pairs of adults and adults walking a dog come out (in
  `PARTY_WEIGHTS`' 0.34, 0.13 and 0.09), and an evening's friends are adults.
- **Venues** (`src/sim/population/venues.ts`): a shop is any building with a sign but a hotel's (a
  bar's coffee is an errand too), a bar one with the `bar` sign (OSM's bars, cafés, pubs,
  restaurants, fast food and ice cream). Its door is the middle of its front (GLOSSARY: Front): an
  errand-goer stands 1 m in front of it, an evening's group round a point 1.8 m out (`STAND_OFF`),
  and both leave by the walk edge nearest a step out from the door; a door 15 m or more from every
  walk edge (`WALK_REACH`), or nearest a bridge's deck, has no venue. A square is any walk edge of a
  road named Piazza, Piazzale, Piazzetta or Largo; a group stands on its verge. The game works a
  building's door out the first time it is asked and keeps it, as it does a walk edge's residents
  ([ADR 0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)).
- A venue someone stands within 3 m of is taken (`VENUE_CLEAR`): one errand-goer to a shop's door,
  one group to a bar's or a spot in a square. A party out on an errand or for an evening with no
  free venue in the band it comes out in walks instead, so Vinca's evening is all walks.
- **In the rain** the shares stay the same, and an errand-goer and an evening's friends are parties
  like any other, each friend one of its own: when rain or a thunderstorm takes the count down
  ([In the rain](#in-the-rain)), those wholly out of view go home with the rest, the farthest
  first, and those in view finish their wait or their talk.
- An evening's friends, like two neighbours, stand 1.1 m apart round their middle (`FACE_TO_FACE` in
  `src/sim/population/rings.ts`): 0.55 m from it for two, 0.64 m for three and 0.78 m for four. They
  talk in pairs, each facing the other (`facedIn`), as the audio director voices a chat only between
  two who face each other ([Conversations](../audio/weather-voices.md#conversations-and-cries)): two
  and four face across the ring, so four face their middle as two pairs; of three, the first two
  face each other and the third faces the first. When the talk ends each walks off along the verge
  away from the middle.

| Spot | Shops | Bars | Square edges |
|---|---|---|---|
| Fivizzano's walled centre (−526, 8474) | 23 | 3 | 10 (Piazza Marzocco) |
| Gragnola's centre (−1751, 3360) | 6 | 2 | 5 (Piazza della Resistenza, Piazza S. Nicola) |
| Vinca (2273, −2620) | 1 | 0 | 0 |
| Monzone, the player's start (−412, 438) | 6 | 0 | 11 (Piazza Paolo Sist, Piazza della Liberazione) |
| Equi Terme (1804, 721) | 4 | 1 | 6 (Piazza delle terme) |
| Casola in Lunigiana (3636, 4246) | 9 | 1 | 0 |

The venues within 120 m, the edge of the band people come out in. Over Gragnola's first fill on
eight seeds on Thursday 22 October 2026 (`activities.long-test.ts`): at 12:00, 18 of the 96 people
out wait at a shop's door and none stands in a group of three or more; at 22:00, none of the 24 out
waits at a shop, 16 talk at a bar's door or in a square, 6 of them in groups of three or four, and
all are adults.

## Looks

`lookOf` (`src/sim/population/looks.ts`) draws a person of an age group:

- **Sex**: women and girls are 0.49 of kids (the birth ratio of 105 boys to 100 girls), 0.48 of
  adults and 0.55 of elders (1,453 of Fivizzano's 2,656 over-65s; ISTAT, 1 January 2025).
- **Origin**: 3 % have darker skin (`DARKER`, an estimate: Fivizzano's foreign residents are 6.2 %,
  428 of 6,907, and 37 % of Massa-Carrara's are African or South Asian, which gives 2.3 %, a little
  more with those who took Italian citizenship), in North African, South Asian and West African
  tones, with black or dark brown hair until it greys. The rest have Italian tones, light to olive.
- **Height**: men 1.75 ± 0.068 m and women 1.62 ± 0.062 m (between NCD-RisC 2016 and the CUORE
  survey of 2018–19); elders 5 cm shorter (an estimate); kids 1.00–1.45 m, about 4 to 11 years old
  (WHO growth medians).
- **Hair, hairdo and clothes** (estimates): mostly dark brown or black hair, some blond, rare red;
  kids fairer, elders grey or white (many elder women dye theirs chestnut or auburn). Men short,
  bald for 12 % of adults and 40 % of elders, a flat cap (the coppola) on 30 % of elder men; women
  long 45 %, a bun 25 %, short 30 %, elder women mostly short or in a bun. Men in trousers 85 % and
  shorts 15 %, elder men always in trousers; women in trousers 45 %, a skirt 30 %, a dress 25 %,
  elder women mostly in a skirt or a dress; kids more often in shorts. Kids wear brighter colours,
  elders muted ones; a dress is the skirt in the shirt's colour.
- The player is an adult man, 1.78 m tall, in a yellow shirt. A carjacked driver is a random
  grown-up.

## The first fill

`setup` peoples the start before the first frame: `FillPeople` puts out the `peopleOut` people of
the game's start hour (08:00 on a working day by default; a start at 03:00 puts out nobody) in
parties, each out for what the hour draws, from 4 m (`FILL_NEAR`: round the player, none on them) to
120 m, and `FillAnimals` the animals `PopulateAnimals` keeps, the cats out to 120 m and the farm
animals to 140 m. The title card hides them coming; after it, people and animals spawn only out of
view. Over 40 seeds at the start (08:00 on a working day): 4 people out (the target is 4), 1.3 of
them within 45 m (the residents there are 32 % of those within 140 m), 1 cat and 3 free dogs.

## Limits

- After the first fill people come out only out of view, and neighbours chatting, an errand-goer at
  a shop's door and an evening's friends stand where they came out, so a player standing still
  hears a chat only when one starts near, and sees a shop's or a bar's door in view left empty once
  those there walk on; one walking about meets them. Nobody walks to a shop or a bar, goes in, or
  comes out of a door: the morning fills a village 3 parties a half second, out of view.
- In Vinca's narrow alleys about half the walkers stall in place, blocked by the walk walls
  whatever way they choose: of 8 walkers staged at its centre, 4 never move in 2 minutes, with a
  random walk choice as with this one. Vinca's centre stays nearly empty.
- The weather changes only how many people are out, not what they do: those out walk, chat, wait at
  a shop's door and stand in a group at a bar's door in a thunderstorm as on a fine evening, and
  nobody shelters under a porch or opens an umbrella. The cats, the free dogs and the farm animals
  are out in any weather.
- The hours are the same every day of the year: a summer evening's square empties at 24:00 as a
  winter one's does, and the shops keep no early closing day.
- An evening's group seldom talks its 1–3 minutes. A look ends it for good: when a car speeding
  past, a horn or a crash draws a look from one of a pair, the pair stops talking and nobody picks
  the talk up once the look is over. And each friend is a party of its own to the count, which
  falls through the evening and in the rain, so the farthest party out of view, often one of a
  group at the edge of the band, goes home first and those facing it stop talking. In Gragnola's
  centre on Thursday 22 October 2026, with the clock and the weather running, over seeds 1–8 and 5
  minutes of play: from 19:00, of 19 evening groups 12 were broken off by a look, 5 lost a member
  to the count and 2 ran their course, and the median group talked 24 s; from 21:00, of 7 groups 6
  lost a member to the count and 1 ran its course (median 60 s). A talk taken up again after a
  look would need the talk kept through it, a partner check that waits for the others' looks to
  end, and an audio director that does not greet again.
- No walk wall edges the raised road past the end of Via Borgo Lucido's bridge in Gragnola, so a
  walker fleeing along it can step off its side onto the stream's bank 5 m down, and a follower
  with it; on seed 1's fill a dog walker and its dog end up there apart, each on its own level.
