/** IEC 61672 A-weighting, as a power gain at `hz`: what the thunder's and the tyres' level checks weigh a spectrum by. */
export const aWeight = (hz: number): number => {
  const f2 = hz * hz,
    ra =
      (12194 ** 2 * f2 * f2) /
      ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))
  return (ra * 10 ** (2 / 20)) ** 2
}
