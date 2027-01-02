# Audio sources

Where the numbers in the audio come from. What they are used for stands in the topic each belongs to
([Sound and audio](../audio.md)); which levels are estimates stands in [Known limits](limits.md).

## Acoustics, engines and roads

ISO 9613-1 (air absorption) and ISO 9613-2 (ground effect, foliage), Maekawa's barrier chart
(diffraction), Probst 2008 and Sakamoto 2018 (how sound leaves a tunnel's mouth), Thomas et al. 2013
(reverb in streets and in the open), Picaut et al. 2005 (a street's reverb time), Ren et al. 2024
and Choi et al. 2004 (a car's and a train's cabin in a tunnel), Huisman and Attenborough 1991
(forest reverb), Pieren and Wunderli 2011 (cliff echoes), Wunderli and Salomons 2009 (forest edges),
ITU-R BT.1359 (audio lag), D.M. 20/03/1979 (the siren), UN R116 6.3.2 (a car alarm's length and
beat), BBN's insertion loss of cars for the US DOT (1977, a cabin's loss), Land Steiermark 2023 (a
car door's slam), CNOSSOS-EU (tyre rolling noise), Harmonoise D09 and Freitas et al. 2009 (tyres on
a wet road), Danilevičius et al. 2023 (tyres on snow), Osborne et al. 2021 and 2022 (a river's sound
and its flow), van den Doel 2005 (bubbles), Farnell, *Designing Sound* (footsteps, wind, rain),
Peterson and Barney 1952 (vowel formants), Arnal et al. 2015 (the roughness of screams), Dolbear's
law (cricket rate) and Friedlander's form of a blast wave (the explosion's crack).

## Trains and crossings

The ATR 220's type test in ERATV (13-041-0001-7-001: stationary, starting and pass-by levels), EN
ISO 3095:2013 (how they are measured), DISSQ (Becker-Lindhorst 2003, an ICE3's brake squeal), Ronk
and Staiano 1981 (WMATA's), TSI Noise, Reg. 1304/2014 (the cab's limits, the air dryer's exhaust),
TSI HS RST 2008/232 and EN 15153-2 (the horn's tones and level), UIC 644, RFI's Regolamento Segnali
art. 5 and 7 (when a driver whistles, the alarm), DPR 495/1992 art. 186 (the bell heard from 100 m),
the Wegh eLCSP data sheet (the bell's 90 dB at 1 m), a Commons recording of an Italian crossing's
bell (CC BY-SA 4.0, measured for its partials and stroke, not shipped), MAN (the D2876's 1800 rpm),
pesa.pl (the ATR 220's length and layout), RFI's track design manual (RFI DTC SI M AR 01 001, as
Italferr's 2022 designs for the Pontremolese quote it: running track is long welded rail), Il
Tirreno of 10 August 2015 (the Lucca–Aulla's rails from Fornaci di Barga to Aulla welded into long
rail) and Schall 03 (a bridge's correction to the rolling). For curve squeal, Vincent et al. 2006
(J. Sound Vib. 293) and Kim, Yun and Noh 2019 (Int. J. Precis. Eng. Manuf. 20: its level at 7.5 m
and the radii it starts at), Thompson, Squicciarini, Ding and Baeza 2018 (the review in Notes on
Numerical Fluid Mechanics 139: the wheel modes it squeals at, flanging's peaks and broadband noise,
and rain silencing it), Castellini et al. 2024 (Applied Acoustics: a wheel's n = 5 mode between its
n = 4 and 6) and squeals recorded round curves on Freesound (eight trains' and trams', CC0, CC BY
3.0 and 4.0, not shipped): the grinding the game plays sits by the two trains' that grind (its
flatness 0.22 between their 0.13 and 0.42, 66 % of its energy over 3 kHz between their 60 and 77
%, its centroid 4.9 kHz just under their 5.5–7.5).

## Weather and wildlife round the clock

Few 1969 and Hill 1968 (thunder's string of pearls and its channel), Wischmeier and Smith (rain's
kinetic energy), Sato et al. 2020 (rain's level outdoors), Medwin and Nystuen 1992 (rain on water),
Albert, CRREL (sound over snow), Thomas et al. 2002 (the dawn chorus), the BTO on the tawny owl's
calls; for the Italian tree cricket Pfeifer 2001 and Sander 1995 (it sings by the light, from about
sunset to dawn), Köhler and Krech 2021 and the species sheets of orthoptera.ch and France's
Observatoire de la faune (its adults' months); and for the ash cicada Pinto-Juma et al. 2005 (its
song), Patterson and Cavallini 1996 and Patterson et al. 1997 (its chorus's level and density), ten
years of first and last songs in the Maremma (Ecologia Balkanica 2014) and Cano-Barbacil and Cano
Sánchez 2025 (the air and wind it sings in, Madrid).

## Gunshots

The takes in `src/audio/samples/` are ElevenLabs sound effects (model
`eleven_text_to_sound_v3`, made on 2027-01-02 on a paid plan), then trimmed, mixed to mono and
levelled, and encoded as Opus in Ogg, mono, 48 kHz, 96 kbps (`ffmpeg -c:a libopus -b:a 96k`).
Their prompts:

| Takes | Prompt |
|---|---|
| `basco92-1` to `-4` | "Single 9mm pistol gunshot, sharp dry crack, light metallic slide clack, close-mic, outdoors, no echo" |
| `pitone-1` to `-4` | "Single .357 magnum revolver gunshot, loud sharp bark with a full low punch, no slide, close-mic, outdoors, no echo" |
| `basco12-1` to `-4` | "One single submachine gun shot, 9mm, short dull pop with a heavy metallic bolt clack, close-mic, outdoors, no echo" |
| `kalinka47-1` to `-4` | "One single assault rifle shot, 7.62x39mm, hollow throaty crack with a loose metal rattle, close-mic, outdoors, no echo" |
| `dragone-1` to `-4` | "Single semi-automatic marksman rifle shot, 7.62x54mm, piercing whip-like crack with a crisp bolt snap, close-mic, outdoors, no echo" |
| `barile50-1` to `-4` | "Single .50 caliber anti-materiel rifle shot, enormous concussive boom with a hard crack and deep chest thump, close-mic, outdoors, no echo" |
| `razzo7-1` to `-4` | "Shoulder rocket launcher firing once, hollow tube thump then a fierce whoosh of the rocket leaving, no explosion, close-mic, outdoors, no echo" |
| `schietti12-1` to `-4` | "Single 12-gauge shotgun blast, deep heavy boom with a wide low thump, heavy bolt clunk, close-mic, outdoors, no echo" |
| `motosega42-1` to `-4` | "Single heavy machine gun shot, 7.62mm, hard punchy crack with a short low thud and belt rattle, close-mic, outdoors, no echo" |

The Basco 12's takes in part and the Kalinka 47's wholly were also brought toward one take of their own in tone and decay,
since takes that differ more make a burst sound like several guns; the next automatic guns will need the same.

The muzzle blasts' peaks the levels start from are the CDC/NIOSH measurements at the shooter's ear
(pistols 148–171 dB, shotguns 152–170, rifles 159–174, under 10 ms outdoors).

## Crashes

Crash-pulse durations (Locey et al. 2012, NHTSA fleet data), restitution (Cipriani 2002),
crumpling's power law (Houle and Sethna 1996), modal synthesis and contact spectra (van den Doel and
Pai; Chadwick, Zheng and James 2012), PhISEM grain streams (Cook, STK), tempered glass (UN R43 Annex
5; Nielsen et al. 2009), the W-beam's bands (a highway guard rail's contact-mic recording) and 16
crash recordings measured for the critique (Freesound CC0/CC BY, BBC Sound Effects for analysis
only).

## Speech

Pearsons, Bennett and Fidell 1977 (speech levels), Klatt 1980 and Klatt and Klatt 1990 (the
synthesiser and voice quality), Ferrero 1972 (Italian vowels), Delattre, Liberman and Cooper 1955
(consonant transitions), Stevens and Blumstein 1978 (bursts), Jongman, Wayland and Wong 2000
(fricatives), Fujimura 1962 (nasals), Ladefoged and Maddieson 1996 (the trill), Esposito and Di
Benedetto 1999, Bertinetto 1981 and D'Imperio and Rosenthall 1999 (Italian durations), Krämer 2009
(Italian phonotactics), Pellegrino, Coupé and Marsico 2011 (speech rate), Titze 1994 (F0), Xue and
Deliyski 2001 (elders' voices), Schulman 1989 (shouting), Bachorowski, Smoski and Owren 2001
(laughter) and Stivers et al. 2009 (turn-taking).

## Animals

Brumm et al. 2025 (songbirds' levels), Lengagne and Slater 2002 (the tawny owl's hoot), Padilla de
la Torre et al. 2015 (cattle calls), Riede and Fitch 1999 (dogs' vocal tracts), Schötz 2013 (meows),
Engenharia Agrícola 2018 (piglets' squeals) and Rosenberg's glottal pulse.
