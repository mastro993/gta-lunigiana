# Traffic: stuck cars

What a [traffic](traffic.md) driver (`TrafficAI`, `systems/traffic.ts`) does when it is held up: it
honks, backs up or turns round within the road.

## Unsticking

A car stuck below 1 m/s for 3 s backs up along its lane for 1.5 s, at up to 3 m/s, or [turns
round](#turning-round). If it is lined up with its lane, it may turn back: half the time when the
way back is not a dead end, always from its second try, never on a oneway, and never with another
driver queued within 12 m behind it (`TAIL_REACH`), which it would meet head-on: the last of a queue
turns first. If it stands askew in its lane, over 45° off it (`LINED_UP`), it comes round to it the
same way. Where it cannot turn it backs up. Waiting for a living person or animal in the way (ahead
of the bumper, on the carriageway or the verge pedestrians walk), or for a train across it, counts
four times slower: the car holds about 12 s for them to move on, then backs up and turns round like
for anything else. Waiting at a level crossing closed for a train does not count at all ([Traffic at
the crossings](trains-around.md#traffic-at-the-crossings)), nor does a bus's own standing at a stop,
nor waiting behind a bus standing at one (within 60 m behind it, headed its way): the car queues and
does not honk or back away, as at a closed crossing. One beside the car or off the road, or a body,
counts like any other obstacle. Backing up, the car slows as its tail nears anything behind it, as
when following, and stops 0.5 m short (`BACK_GAP`; about 1 m in practice, as it stops once the gap
allows less than 0.5 m/s), holding the handbrake, so it does not reverse into the car queued behind
it; with anything within 0.6 m alongside (`ALONGSIDE`) it keeps the wheel straight, so its swinging
nose does not sweep into it. It looks 2 m behind its wheels (`BEHIND`) and slows to a stop where one
would come onto ground over 0.4 m above or below that under its middle (`STEP`), or, off the
carriageway, within 0.4 m of such ground (`BRINK`): backing straight off a bend at (−2225, 3625)
near Gragnola, a car went over a drop of 1.6 m at the road's edge. Nothing else about the road stops
it, or a car could not back away from what holds it: neither a level verge, nor a wall, which it
grazes past, nor, with a wheel already down a drop, the way out of it, as from the ditch inside Via
Noce Verde's hairpin at Equi Terme.

## Turning round

A car turns round in moves (`systems/turning.ts`): forward at full lock to the road's edge, back at
the opposite lock, and forward again, until it stands within 0.6 rad of its lane's heading
(`NEARLY`), from where its lane's own aim brings it in. Where the road is as wide as its turning
circle, or at a dead end with room, that is one move. On each it follows its rear axle's arc 1.6 m
ahead of it (`LOOK`), and stops where a wheel would come within 0.2 m of the carriageway's edge
(`KEEP`) or onto ground over 0.4 m above or below that under its middle (`STEP`), or its body within
0.15 m of a wall or another body (`ROOM`). A road narrower than its wheelbase plus 1.4 m (`NEEDS`)
has no room for that, so there its wheels may take a level verge, half the difference to each side.
It goes at up to 2 m/s and swings its wheels over before each move. It turns the way that takes
fewer moves, and not at all where it would take more than 9 (`MOVES`). One that a car or a person
shuts in on the way, or that stands still for 3 s, backs up and goes on turning; with no room yet it
backs up again, up to its fourth try in all (`GIVE_UP_TRIES`), after which it drives on along its
lane from wherever it stands.

It nears a dead end straight on, not aiming along its way back before it is there: aiming on, it
swung out over the edge and circled there. Of 43 dead ends round Monzone a Panda now turns back at
every one, a wheel at most 0.4 m off the road, where it went over 1 m off at 40.

No car turns round on a bridge or in a tunnel, on an edge touching one, or within 12 m of a railway's
track at grade (`roomToTurn`). A truck or a bus never turns round: it only backs up.

## Honking

Half-way to backing up (`HONK_STEPS`: 1.5 s stuck, about 6 s when waiting for a person or an animal)
the driver honks once, a `Honk` event the audio host plays and the people and cows near it react to
([Reactions](people.md#reactions), [Animals](animals.md)). It honks again only in a new stuck episode: after
backing up, or after getting going above 2.5 m/s.

## Lost

A car more than 12 m from its edge joins the nearest usable road.
