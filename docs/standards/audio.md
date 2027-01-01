# Audio standards

Checks for a change in `src/audio`, on top of the steps in
[CODING_STANDARDS.md](../../CODING_STANDARDS.md):

- **Levels**: tune `src/audio/director/levels.ts` by measurement (`measure.ts`, the crash tests).
- **New sound kind**: "Render all" on the audition page (`lab.html`, or `window.lab.renderAll()`)
  flags no row.
- **Tests tables**: keep the tests tables in [tests.md](../audio/tests.md) (the laws, `Hear`, the director,
  the speaker, the places), [tests-trains.md](../audio/tests-trains.md) (the trains, the track and the
  tunnels) and [tests-synth.md](../audio/tests-synth.md) (the synths and the speech) in step with the
  tests.
