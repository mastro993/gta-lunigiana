# The traffic's count and mix come from one demand module: the place, the hour and the kind of day

`Populate` kept at most 10 traffic vehicles round the player and drew them 75/15/10 Panda, Ape and truck on every road at every hour. We decided that one pure module, `src/sim/population/traffic-demand.ts`, gives the target count from the residents within 140 m of the player (as `peopleOut` reads them), a floor near motorway, trunk and primary roads (whose edges have no residents), and a day profile by the kind of day (working day, Saturday, holiday), and the kind weights from the edge's residents, its road class, the hour and the day (the truck ban included), so the tables live in one place and `Populate` only asks. The shares are estimates, tuned in playtests ([spec](../specs/realistic-traffic.md)).

## Considered

- **Keep the cap of 10 and only redistribute it**: no frame-time risk, but town centres stay thin at the rush hour. Rejected by the user (2026-12-10): towns may reach about 20, if the frame time holds.
- **Real traffic counts per road** (ANAS, the regions' counters): no open hourly table covers Lunigiana's roads (searched 2026-12-10; ANAS's section counts are yearly PDFs, light and heavy only). Rejected for now; a class-and-setting table can be calibrated to them later.
