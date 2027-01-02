# Gameplay

All rules are simulation systems in `src/sim/systems`, and the railway's in `src/sim/rail`. The step
order is in [architecture.md](architecture.md). Units are metres, seconds and radians. One step is
1/60 s. The keys named here are the keyboard's; a gamepad and, in mobile mode, the touch
screen have controls for the same actions ([Controls](controls.md)).

## Topics

Each topic is one file. `node src/tools/docs-find.ts <words or a source path>` finds the section and its
lines.

| Read | For |
|---|---|
| [The player: view, on foot, melee, dragging, getting in](gameplay/player.md) | start, camera turns, walking, fighting, dragging bodies, insults, entering and stealing |
| [Guns](gameplay/guns.md) | dev builds only so far: the gun in hand, aiming, the spread, what stops a bullet, rockets, the guns' numbers |
| [Driving: physics and vehicle models](gameplay/driving.md) | controls to forces, the chassis on its springs and tyres, each vehicle, frozen vehicles |
| [Driving: handling presets and knobs](gameplay/handling.md) | Simulation, Balanced and Arcade, every knob, horn and siren |
| [Damage, explosions, deaths and score](gameplay/damage.md) | crash damage, burning wrecks, knockdowns, who dies of what, the score |
| [What a blast does to the land: felled trees and wildfires](gameplay/wildfire.md) | which trees, fences and hedges a blast takes, what burns, how a fire spreads and dies out, what it does to people and cars |
| [Traffic AI](gameplay/traffic.md) | lanes, steering, speed, braking, bus stops, how it flows |
| [Traffic: stuck cars](gameplay/traffic-stuck.md) | backing up, turning round in moves, honking, a car off its road |
| [People and their reactions](gameplay/people.md) | walking, walking together, moods and reactions, witnesses |
| [Population: traffic and parked cars](gameplay/population-traffic.md) | how much traffic by place and hour, its mix, which spots hold a car |
| [Population: people out](gameplay/population-people.md) | how many people are out by hour, where, in what parties, looks |
| [Animals](gameplay/animals.md) | species, behaviour, where they live |
| [Trains: service, AI driver, physics](gameplay/trains.md) | timetable, dispatch, the AI driver, train dynamics |
| [Trains: driving one, crossings, limits](gameplay/trains-player.md) | the player in the cab, level crossings' cycle, known limits |
| [Trains: what happens around them](gameplay/trains-around.md) | traffic at crossings, people and animals near trains, what a train strikes |
| [Trains: passengers](gameplay/trains-passengers.md) | who waits on the platforms, how many, getting in and off, where they go |
| [Footing: which level a body stands on](gameplay/footing.md) | how feet and wheels keep to a deck, tunnel floor, platform or the ground |
| [Tuning](gameplay/tuning.md) | which file holds each gameplay constant |
