# Rendering: the earth section

While the player is in a tunnel, on foot, in a car or in a train, and as they come to one, the hill
over it is not drawn and the inside of the earth shows, cut level just over the tunnel: soil, stony
subsoil and beds of rock, with the tunnel running through them as an open trench (the user's choice,
2027-01-02: the player must see that they are underground).

## When it opens

**When** (`Underground` in `src/render/underground/index.ts`, which the
[see-through cut](render-cut.md)'s `SeeThrough` hands the player each frame): in a tunnel, or 2.5 s
before its mouth at the player's speed, at least 6 m and at most 80 m before it, along the way they
move. The heading is the way they moved since the last frame while they move at 1 m/s or more, kept
while they stand and forgotten after a jump of over 25 m; with none, only the tunnel they stand in
counts. The section comes down through the hill from its highest point in 0.45 s, stays 0.5 s after
the player was last in the tunnel or coming to it, and goes back up as fast; under
`prefers-reduced-motion` it is there and gone at once. A player short of the mouth whom a hill hides
still gets the see-through cut: the section does not stop it until they are in.

**Outside the tunnel the player and the ground under them stay** (`sectionSpares` in `section.ts`,
which reads the field on the CPU as the shaders do on the GPU). Whoever stands on the hill over the
section is on a road over the tunnel, as the SS63 by (-1035, 7420), not on the way in: it stays
shut, and while it still goes back up it never stands lower than 0.5 m (`CLEAR`) over their top. The
trench opens only as wide as the view past the ground under them allows: at once where that holds it
back, over about 0.45 s as it lets go at the mouth, where the trench's edge jumped by up to 3 m.
What stands out of the mouth, the road to it, goes before the trench only once they are in, when the
bank there could hide them. A drive at 30 frames a second along every road within about 100 m of a
tunnel, both ways (12,666 drives on Lunigiana, 1,426 with the section open; 2027-01-02), found the
car cut in 105 and the road under it in 763 without these rules, and in none with them.

**Which tunnel**: a road's from the ground model's `boreAt` (inside its walls, short of its mouths,
on the level nearest the one asked within `ONE_LEVEL`), looked for ahead every 1 m, each step on the
level of the ground there (`groundZ`), as the SR445's east approach climbs 3–4 m to its mouth over
its last 20–30 m (`roadBore` in `line.ts`). A train's from the railway's own track (`rail-bore.ts`),
since the ground model keeps no railway tunnel; the look ahead follows the track. A track side by
side with it (`SIDE_BY_SIDE`), on its left or its right, is in the same tunnel and shares its
trench.

**Its line** (`boreLine`) is followed both ways every 0.5 m, each step along the way the line runs
there and brought back onto it only sideways, to its mouths and 6 m out of them, or 112 m each way.
Snapped to the line's nearest point, a step just past a joint fell back on the joint, which the last
segment's round end holds, and the march stuck there. The audio measures how deep in a bore the ears
are by the same march (`toMouth`).

## The field

What a shader needs to know where it stands is a field round the player (`section.ts`): a texture of
128 × 128 half floats, 1.5 m a texel, 96 m each way, holding how far the terrain stands over the
section, how far the place lies outside the tunnel's walls, how high the section stands there, and
whether the nearest of the line is in the tunnel or past its mouth. The section stands 4.6 m
(`ROOF`) over the nearest point of the tunnel's floor, so it follows any bend and grade. Past the
end of the line, 6 m out of a mouth, it rises 0.5 m a metre (`RISE`), over any road that comes down
to the mouth. The field is worked out again when the player is 16 m from its middle or in another
tunnel, a few rows a frame (`ROWS`) beside the one shown, which it replaces when whole, 8 frames
later; the section waits for a tunnel's first. One being worked out is finished before the next of
the same tunnel is begun: begun again every 16 m, at 36 m/s and under 18 frames a second it was
never whole, and the section never opened. Worked out at once it took 7 to 17 ms, a dropped frame
every 16 m; now 0.4 to 1.3 ms a frame for those 8 (Node, 2027-01-02).

## What goes

Every lit program reads the field (`SECTION_GLSL`), one test on a uniform while there is no section:
- the terrain, its cover, the roads, the water, the houses and the lit panes over the section where
  the hill stands over it, and a portal and its throat down to the section; a tree whole, by its
  foot;
- what stands on that hill and moves, its lamps and their beams;
- what stands between the camera and the inside of the trench (`overTrench`): the near wall, the
  earth and the hill before it. The view is followed from the fragment down to the floor, at four
  points, and a fragment less than 0.15 m (`KERB`) over the floor never goes: the rails, the road.
  What stands out of the mouth, but for the trees, goes only while the player is in;
- no sun, no snow, no wet and no rain splash lies under the section, and no drop or flake falls
  there (`sky/precipitation.ts`); on the ground outside it they fall as before.

The tunnel's walls, near black so that the mouths stay dark, show as a concrete lining with a darker
foot and crown while the section is open (`linedBySection`).

## The earth

**The earth** (`earth.ts`) is two sheets of 64 × 64 quads over the field, in one draw: the section,
and the tunnel's bare floor under its road or its track. By how deep the section lies under the
slope it shows dark soil to 1.3 m, stony brown subsoil to 4.5 m, then beds of sandstone broken by
joints with thin marl between them, tilted and folded, as the Macigno of these hills lies. It
darkens away from the tunnel, where the only light is, by day takes three quarters of the sky's
light and at night a fifth of the lamps'.

## Cost

In the 78 m tunnel at Equi Terme the frame took 1.29 ms with the section and 1.19 without it (the
GPU timer, as in [the cut's cost](render-cut.md#cost)).

## Limits

- Where a tunnel bends so tightly that the corners inside its bends are set back more than the piece
  of road between them is long, its walls cross or leave a gap there: 13 pieces in 8 small tunnels
  on the two maps, of 1352 pieces in 914.
- The section is level across the line: on a bend with a grade its inside and its outside stand at
  the height of the nearest floor, so two turns of one tunnel, one over the other, would share one
  section; the map has none.
- Another tunnel the section cuts shows as its road or track on the earth, with no trench.
- A railway tunnel's track is drawn whole for it, and lies under the terrain everywhere but for 12 m
  of 44 km near the mouths, where the ground is less than 0.5 m over the rails
  ([Track and stations](render-rail.md#track-and-stations)).
