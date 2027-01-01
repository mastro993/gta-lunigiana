# Calibration and climate sources

## Calibration

The weather as it falls is checked against the table it draws from, each month's mean of its days'
odds ([Day by day](climate.md#day-by-day)). `calibration.long-test.ts`
(`pnpm test:long`) runs
`advanceWeather` for 30 simulated years in half-hour steps (seed 1) at sea level at 38, 42 and
45.5 N (and on the shipped map's place for its snow cover), recording each Rome day as the
Aeronautica Militare and SCIA count it:

- a rain day at 1 mm or more at sea level, heavy rain at 10 mm, a rainstorm at 20 mm, a thunder
  day at a storm activity of 0.25 or more, a fog morning at fog 0.5 or more on the low ground at
  08:00, a strong-wind day at 20 knots (10.29 m/s) on the low ground;
- clear-ish at a cloud cover of 0.5 or less, overcast at 7/8 or more outside the fog regime, at 06
  and 18 UTC.

It asserts:

- each day does what its plan said (at most one day in 200 differs, from half-hour steps at the
  intensity classes' edges);
- each month's days within the design's tolerance or four standard errors of the 30 years' mean,
  whichever is wider: rain ±1.5, heavy rain ±1, rainstorms ±0.75, thunder ±1, fog ±2, strong wind
  ±1; the clear-ish and overcast shares within ±0.07; p11 within ±0.08;
- the year's shares of rain days with 10 and 20 mm within 0.03 and 0.02 of ISPRA's national
  shares; thunder days 40 ± 4 a year;
- each month's mean daily range on the low ground within a tenth of SCIA's;
- no snow at sea level from June to September; the odds' snowfall within ×0.7–1.4 of the weather's
  own; and the snow targets below.

At 42 N, measured / table, days a month:

| | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec | Year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rain | 8.0 / 7.9 | 6.8 / 7.3 | 6.7 / 7.6 | 7.5 / 7.6 | 5.6 / 6.5 | 5.3 / 4.2 | 3.1 / 2.9 | 3.5 / 3.3 | 6.9 / 6.4 | 6.9 / 7.2 | 8.7 / 9.0 | 9.7 / 9.0 | 78.8 / 78.9 |
| Heavy rain | 2.4 / 2.2 | 2.0 / 2.0 | 1.9 / 2.4 | 2.3 / 2.2 | 1.6 / 2.0 | 1.8 / 1.4 | 0.9 / 0.9 | 1.1 / 1.1 | 2.8 / 2.4 | 2.4 / 2.7 | 3.2 / 3.5 | 3.6 / 3.0 | 26.0 / 25.6 |
| Rainstorm | 1.0 / 0.9 | 0.8 / 0.7 | 1.0 / 0.8 | 0.8 / 0.8 | 0.7 / 0.7 | 0.6 / 0.5 | 0.4 / 0.3 | 0.6 / 0.5 | 1.4 / 1.1 | 1.3 / 1.2 | 1.7 / 1.6 | 1.7 / 1.1 | 11.8 / 10.2 |
| Thunder | 2.0 / 2.0 | 1.9 / 2.3 | 2.0 / 2.6 | 3.3 / 3.0 | 2.9 / 3.3 | 4.2 / 3.5 | 3.1 / 2.9 | 3.5 / 3.2 | 4.7 / 4.4 | 4.3 / 4.6 | 3.4 / 3.7 | 3.4 / 2.9 | 38.6 / 38.3 |
| Fog morning | 5.0 / 4.6 | 2.9 / 3.1 | 3.0 / 2.8 | 2.3 / 2.0 | 2.0 / 1.8 | 1.0 / 1.0 | 0.6 / 0.7 | 1.2 / 1.1 | 1.5 / 1.5 | 3.2 / 3.3 | 3.7 / 3.8 | 3.9 / 4.3 | 30.4 / 29.9 |
| Strong wind | 1.7 / 1.9 | 1.4 / 1.6 | 1.9 / 1.8 | 2.0 / 1.5 | 0.6 / 0.7 | 0.4 / 0.6 | 0.4 / 0.5 | 0.2 / 0.4 | 0.7 / 0.5 | 0.7 / 0.9 | 1.2 / 1.3 | 2.1 / 1.9 | 13.3 / 13.4 |
| Clear-ish share | 0.46 / 0.48 | 0.48 / 0.48 | 0.48 / 0.47 | 0.46 / 0.44 | 0.52 / 0.53 | 0.63 / 0.64 | 0.78 / 0.78 | 0.77 / 0.76 | 0.65 / 0.65 | 0.53 / 0.54 | 0.49 / 0.48 | 0.46 / 0.48 | |
| Overcast share | 0.34 / 0.33 | 0.35 / 0.34 | 0.34 / 0.33 | 0.25 / 0.27 | 0.22 / 0.23 | 0.18 / 0.16 | 0.13 / 0.11 | 0.12 / 0.13 | 0.22 / 0.23 | 0.31 / 0.31 | 0.36 / 0.38 | 0.39 / 0.37 | |
| p11 | 0.54 / 0.50 | 0.52 / 0.50 | 0.47 / 0.50 | 0.47 / 0.45 | 0.42 / 0.45 | 0.46 / 0.40 | 0.34 / 0.30 | 0.39 / 0.40 | 0.45 / 0.45 | 0.47 / 0.50 | 0.50 / 0.50 | 0.51 / 0.50 | |

The year, measured / table, counted the same way (seed 1; the shipped map's place is a probe run,
not asserted):

| Days a year | 38 N | 42 N | 45.5 N | Shipped map (44.16 N) |
|---|---|---|---|---|
| Rain | 70.9 / 72.1 | 78.8 / 78.9 | 87.0 / 86.2 | 87.2 / 88.1 |
| Heavy rain | 23.7 / 23.4 | 26.0 / 25.6 | 28.8 / 28.1 | 28.8 / 28.7 |
| Rainstorm | 11.1 / 9.4 | 11.8 / 10.2 | 12.8 / 11.3 | 12.6 / 11.5 |
| Thunder | 36.9 / 38.2 | 38.6 / 38.3 | 39.1 / 39.3 | 38.8 / 38.4 |
| Fog morning | 7.7 / 7.7 | 30.4 / 29.9 | 63.0 / 63.2 | 44.3 / 43.0 |
| Strong wind | 12.8 / 13.4 | 13.3 / 13.4 | 13.3 / 13.4 | 13.3 / 13.4 |

### Snow

Snowfall days (at least 1 mm of water as snow, about 1 cm of fresh snow) and snow-cover days (the
snow line at or under the height at 08:00), November to April, the mean of seeds 1–8:

| Place and height | Snowfall days | Target | Snow-cover days | Target (Capozzi et al.) |
|---|---|---|---|---|
| 38 N, 0 m | 0.17 | about none (0.3 at most) | | |
| 42 N, 0 m | 1.5 | | | |
| 42 N, 648 m | | | 10.9 (0.84×) | 12.9 ± 3.8 |
| 42 N, 815 m | | | 15.4 (0.70×) | 22.0 ± 3.0 |
| 42 N, 879 m | 7.6 (0.68×) | 11.2 ± 1.9 (Capozzi et al.) | | |
| 42 N, 1000 m | | | 22.3 (0.67×) | 33.4 ± 4.6 |
| 42 N, 1220 m | 12.5 (0.63×) | 20.0 ± 5.4 (Capozzi et al.) | | |
| 42 N, 1290 m | | | 38.0 (0.64×) | 59.4 ± 12.1 |
| 45.5 N, 0 m | 5.5 | 2–5 (the design's) | | |
| 45.5 N, 250 m | 7.8 | 2–5 below 300 m (the design's) | | |

- **The Apennines** (Capozzi et al.'s central and southern stations, about 40.5–42.8 N, 1971–2000)
  are held within half either way: their inland basins run 1–2 °C colder than a latitude and
  height model, and 1991–2020 runs 0.7–1 °C warmer than 1971–2000. The snow line's melt rate
  (`MELTING`, 1 m a game hour for each °C) was set for the cover days; at the earlier local fit's
  2.5 they were 0.4× Capozzi's.
- **The Po plain** runs a little snowy: 5.5 snowfall days a year at sea level (5.0–7.0 over the
  eight seeds; the odds 5.7) and 7.8 at 250 m (6.7–9.0), against the design's 2–5 below 300 m for
  today (5–8 in 1961–1990, 36 % less fresh snow since 1990). The cooling under falling
  precipitation that brings the Apennines to about 0.65× also snows on the plain, and a model of
  latitude and height cannot be both as cold as the inland basins and as mild as the plain. The
  accepted band is under 6 at sea level and 9 at 250 m, inside the plain's 1961–1990 range, and the
  test holds it there so it gets no worse
  ([Plausible weather](climate.md#plausible-weather-not-a-stations)).
- **The far south's coasts** (38 N, sea level) see 0.17 a year, and no place sees snow at sea level
  from June to September.
- **The shipped map** (seed 1): snow lies on level ground 25–70 days a year at 1100 m and 90–170 at
  1750 m (`calibration.long-test.ts`).

## The climate sources record

Each source considered for the climate model, with what it gives and why it was taken or left,
following the licence rules in [the map standards](../standards/map.md#data-sources-and-requests).
`CREDITS.md` and the three credit blocks of `index.html` credit the accepted data sources; the
papers are cited here.

### The sources

| Source | Used for | Licence or terms | Verdict |
|---|---|---|---|
| ISPRA SCIA, *valori climatici normali* 1991–2020 (<http://valori-climatici-normali.isprambiente.it/>), every station table of mean, maximum and minimum temperature and rain days | the sea-level means by latitude band (stations at or below 800 m), the monthly lapse rate (296 stations) and the daily range's fit (328 stations), the rain days by latitude band (stations at or below 500 m: 30, 113, 37, 94 and 90) | CC BY 4.0 (<https://www.isprambiente.gov.it/it/note-legali>) | accepted, credited |
| ISPRA, *I normali climatici 1991-2020 di temperatura e precipitazione in Italia*, Stato dell'Ambiente 99/2022 | Table 4: the national medians of days with 1, 5, 10, 20 and 50 mm or more over 577 stations, whose 10 and 20 mm shares the odds use; Table 3's daily ranges and frost days as cross-checks; the latitude and height regression behind ISPRA's own 1 km kriging, the same form as the game's | CC BY 4.0 (ISPRA's site; "Riproduzione autorizzata citando la fonte") | accepted, cited, credited with SCIA |
| Aeronautica Militare, *Atlante Climatico d'Italia* 1971–2000, 41 station sheets (terms: <https://www.meteoam.it/it/condizioni-utilizzo>) | from 31 lowland airports in four bands: the share of observations with cumulonimbus 1973–2000 (the thunder's months), fog days, clear-ish days (at most 4/8 at 06 and 18 UTC), observations with wind over 20 knots; the exposed capes, islands and hill stations for the wind's growth with height | free use with a mandatory credit line: "Informazioni elaborate utilizzando, tra l'altro, dati e prodotti del Servizio Meteorologico dell'Aeronautica Militare pubblicati sul sito www.meteoam.it" | accepted by the user, credited verbatim. The sheets were read from web-archive copies of `clima.meteoam.it`, which is offline; the cumulonimbus tables were read by OCR. Only band means are used: reporting cumulonimbus depends on the observer (Firenze 0.7–3.8 % against Pisa 3.3–9.4 %) |
| Jennings, Winchell, Livneh & Molotch (2018), *Nat. Commun.* 9:1148 (<https://doi.org/10.1038/s41467-018-03629-7>) | the rain–snow threshold of 1.0 °C | CC BY 4.0 | accepted, cited (a method) |
| Capozzi et al. (2025), *The Cryosphere* 19:565 (<https://tc.copernicus.org/articles/19/565/2025/>) | snowfall days and snow-cover days with height in the central and southern Apennines | CC BY 4.0 | accepted, cited (calibration targets) |
| NASA MODIS snow cover, MOD10A1 and MYD10A1 version 6.1 (Hall & Riggs, NSIDC DAAC, <https://doi.org/10.5067/MODIS/MOD10A1.061>, <https://doi.org/10.5067/MODIS/MYD10A1.061>), as the `MODIS_Terra_NDSI_Snow_Cover` and `MODIS_Aqua_NDSI_Snow_Cover` images of NASA's GIBS (<https://gibs.earthdata.nasa.gov/>) | the season's snow line on level ground by half-month and its aspect by month ([The season's snow line](ground.md#the-seasons-snow-line)); 4,971 images of 2000/01–2024/25 were fetched once with the project's User-Agent, of which the fit uses the 4,763 of the seasons both satellites saw, 2002/03–2024/25; none ship | NASA's Earth science data carry no restriction on use (CC0 unless marked; <https://www.earthdata.nasa.gov/learn/use-data/data-use-policy>); NSIDC asks the data to be cited | accepted, cited, credited |
| Terrain Tiles (Mapzen/Tilezen on AWS Open Data, terrarium tiles at zoom 11) | the 100 m elevation model the MODIS pixels were binned by | its sources' terms (SRTM public domain; EU-DEM free with the Copernicus credit) | an intermediate step: none of its heights ship |
| Copernicus HR-WSI snow phenology (60 m) | considered for the season's snow line | free reuse with attribution ("Generated using European Union's Copernicus Land Monitoring Service information") | not used yet: the issue's later calibration |
| MeteoSwiss phenological observations (<https://opendatadocs.meteoswiss.ch/a-data-groundbased/a9-phenological-observations>) and climate normals 1991–2020 | the woods' leaf-out and leaf fall ([The woods' leaves](leaves.md)): fits over 138 stations' beech (at least 10 years each) and 10 stations' chestnut south of the Alps, and the normal on each station's mean date; the robinia's lag behind the beech (1,297 station-years), its leaf fall's (1,157) and its flowering after its leaf-out (1,182) | CC BY 4.0, credit "Source: MeteoSwiss" | accepted, cited, credited |
| Čufar et al. (2012), *Trees* 26:1091; Dantec et al. (2014), *Int. J. Biometeorol.*; Vitasse et al. (2009), *Agric. For. Meteorol.* 149:735 | beech's leaf-out and leaf colouring with height: in Slovenia 2.6 days a 100 m for its first leaves and 1.9 for its colouring, in the Pyrenees 1.1–3.4 in spring by species | all rights reserved | facts only: cross-checks of the gradients |
| TEMPO phenology portal (Maury et al. 2023, <https://doi.org/10.57745/NQ9HRV>), the "Forêt" source: France's forest phenology network of 1880–1946 (CNRS UMR 5175 CEFE), its leafing (BBCH 15, presumed by the portal) and leaf colouring or fall (BBCH 95) | the poplar's and willow's lag behind the beech, each pair at the same site and year: the Lombardy poplar 5 days before it (297 site-years at 29 sites), the willow 10 days before the poplar (23 site-years at 3 sites); both drop their leaves about 5 days before the chestnut, inside the spread, so `FALL` is shared. Its chestnut (5 days after the beech), birch and horse chestnut match MeteoSwiss's lags within 4 days | Etalab Open License 2.0 (attribution only; its records with licence id 37 alone) | facts only: the riparian kinds' `LAG` |
| Deutscher Wetterdienst, phenological observations of Germany's annual reporters, wild plants (<https://opendata.dwd.de/climate_environment/CDC/observations_germany/phenology/annual_reporters/wild/historical/>), leaf unfolding (phase 4) of the black alder and the beech | the alder's lag behind the beech, each pair at the same station and year: 6 days before it (the median of 33,523 station-years, 1991–2020; quartiles −14 and −1) | CC BY 4.0 (<https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.txt>) | facts only: the alder's `LAG` |
| Kulfan et al. (2018), *Plant Protect. Sci.* 54:272 | the Turkey oak's budburst about two weeks after the other oaks' | CC BY-NC 4.0 | a fact only: the oaks' lag |
| Škvareninová et al. (2024), *Front. Plant Sci.* 15:1242695; Gričar et al. (2020), *Forests* 11:1104 | beech in the Western Carpathians, 2.2 days a 100 m in spring; the downy oak's and hop-hornbeam's leaf-out and colouring on the Slovenian karst (Table 2: the hop-hornbeam colours 13 days after the downy oak, six trees of each in one year) | CC BY 4.0 | accepted, cited (cross-checks; the hop-hornbeam's `LAG` and `AUTUMN_LAG`) |
| European Atlas of Forest Tree Species (JRC, 2016): *Quercus pubescens* and *Quercus cerris* | the downy oak holds its dead leaves through the winter; the Turkey oak mostly sheds them | reuse with acknowledgement | facts only: `MARCESCENT` |
| Morgenstern, Stucke, Mayr, Zeileis & Simon (2023), *Weather Clim. Dynam.* 4:489 (<https://wcd.copernicus.org/articles/4/489/2023/>) | 20–40 thunder days a year over most of Europe's lowlands, over 60 on northern Italy's mountains (after Taszarek et al. 2019), and the seasons north and south | CC BY 4.0 | accepted, cited |
| Anderson & Klugmann (2014), *NHESS* 14:815 (<https://nhess.copernicus.org/articles/14/815/2014/>) | lightning by latitude band: 30–40 N peaks in September (20.8 % of the year's flashes), 40–50 N in July (26.3 %) | CC BY 3.0 | accepted, cited (checks the thunder's shape) |
| Feudale, Manzato & Micheletti (2013), *Adv. Sci. Res.* 10:77 (<https://asr.copernicus.org/articles/10/77/2013/>) | north-east Italy's lightning: April to November, peaking in July and August, daily at 16–17 UTC | CC BY 3.0 | accepted, cited (the afternoon storms) |
| Zandonai et al. (2025), *ARPHA Conference Abstracts* 8:e151348 (<https://doi.org/10.3897/aca.8.e151348>) | the Italian Alps' lapse rate, 4.7 K/km in winter and 6.7 in spring | CC BY 4.0 | accepted, cited (checks the lapse rate's seasons) |
| Felber, Stoeckli & Calanca (2017), *Int. J. Biometeorol.* 62:621 | the night's decay, b = 3.14 | CC BY 4.0 | accepted, cited (a method) |
| Parton & Logan (1981), *Agric. Meteorol.* 23:205 | the day's temperature curve | a published method | cited |
| ERA5 (Hersbach et al. 2023, <https://doi.org/10.24381/cds.adbb2d47>) through the Open-Meteo archive, daily precipitation and mean temperature 1991–2020 at 10 lowland cells (Milano, Bologna, Firenze, Pescara, Roma, Bari, Napoli, Cagliari, Palermo, Catania) | a cross-check of the persistence design values: p11 0.28–0.52 by month (the 10 cells' mean), the air mass's lag-one correlation 0.79–0.87 and spread 2.2–2.7 °C (a cell's; a station's runs 10–20 % more), wet days 0.3–0.5 °C warmer than normal from November to January and 1.5–2.2 °C colder from May to August. Each cell's wet threshold was first matched to SCIA's rain days: at 1 mm ERA5 counts 15–40 % more wet days than the stations, up to 3 times more in the southern summer (Napoli in July: 4.0 against 1.2) | CC BY 4.0 | a cross-check only: the game ships rounded design values (`WET_PERSISTENCE`, `AIR_MASS`, `WET_OFFSET`), none of its numbers, so no Open-Meteo or Copernicus credit is needed |
| Open-Meteo geocoding (GeoNames) | the latitudes of 732 of SCIA's 804 stations for the fits, from their names (town centres, a few km off) | CC BY 4.0 | an intermediate step: no coordinates ship |
| Caloiero & Coscarelli, Calabria's dry spells 1951–2006 | 6–8-day dry spells on the Tyrrhenian side, over 8 on the Ionian, against the chain's | licence not checked | facts only: a cross-check |
| Pifferetti, Cat Berro, Mercalli et al., *Nimbus*; press summaries of the Aeronautica Militare's 1961–1990 snow days | the Po plain's 5–8 snowfall days a year in 1961–1990 and 36 % less fresh snow in 1990–2017: the design's lowland band | all rights reserved | facts only: no table reproduced |
| Taszarek et al. (2019), *J. Climate* 32:1813 | the 20–40 thunder days | AMS copyright | a fact, cited through Morgenstern et al. |
| Spinoni, Brunetti, Maugeri & Simolo (2012), *Adv. Sci. Res.* 8:19 | considered for relative sunshine | CC BY 3.0 | not used: it gives radiation only |
| DWD lightning climatology (LINET) | considered for thunder days | CC BY 4.0 | not used: Germany and central Europe, and counts of strokes, not days |
| NOAA NCEI Global Surface Summary of the Day (GSOD) | thunder days, snow shares and the wind's growth with height were measured from it in research | no named licence; its non-US records are the Aeronautica Militare's stations through the WMO exchange, and NCEI has flagged non-US GSOD data for limits on commercial use | rejected by the user: none of its numbers ship |
| ECA&D and E-OBS | considered for station series | non-commercial | rejected |
| Servizio Idrologico Regionale Toscana (SIR) gauges | considered for rain gauges | CC BY-SA 4.0 | not used: share-alike; SCIA's normals, which take in SIR's stations, are used instead |
| it.wikipedia station pages | an index to the SCIA and Aeronautica Militare tables | CC BY-SA 4.0 | not a source: they hold copy errors (Sarzana-Luni's 1971–2000 precipitation row repeats Pisa's), so every number was read from the primary source |

### The airports

The 31 lowland airports, by band: north of 44.2 N Bolzano, Udine Rivolto, Torino Caselle, Novara
Cameri, Bergamo Orio al Serio, Milano Linate, Piacenza San Damiano, Brescia Ghedi, Verona
Villafranca, Vicenza, Venezia Tessera and Bologna; 42–44.2 N Sarzana-Luni, Pisa San Giusto,
Firenze Peretola, Arezzo, Perugia Sant'Egidio, Falconara and Grosseto; 40–42 N Roma Ciampino,
Pratica di Mare, Bari Palese, Gioia del Colle, Brindisi, Lecce Galatina and Alghero; south of 40 N
Crotone, Palermo Boccadifalco, Reggio Calabria, Trapani Birgi and Cagliari Elmas. The exposed sites
are Capo Mele, Ponza, Pantelleria and Cozzo Spadaro, the hill stations Dobbiaco, Tarvisio,
Frontone, Campobasso, Potenza and Enna.

**The earlier local model.** The first version of this weather fitted the Lucido valley alone:
temperature from SCIA's Pontremoli depuratore and the Aeronautica Militare's Passo della Cisa and
Monte Cimone, wet days from Pontremoli depuratore and Gallicano, the orographic line from 11 SCIA
gauges, thunder from Sarzana-Luni's cumulonimbus, fog between Sarzana-Luni and Pisa, sunshine from
Pisa San Giusto (1961–1990), and facts from Piccini et al. (1999, the Apuan Alps' rainfall) and
Regione Toscana's landscape plan (the Val di Magra's fog). Giannecchini (2006, *NHESS* 6:357,
CC BY-NC-SA) was rejected as non-commercial. The national model replaced it so that any Italian map
works; against Pontremoli depuratore's 1991–2020 means it runs 0.7–1.0 °C colder in December and
January and 1.0–1.2 °C warmer from June to August.

The sun and moon are checked against JPL Horizons and the USNO API, reference values the tests hold;
the NOAA Solar Calculator is an algorithm, not data.
