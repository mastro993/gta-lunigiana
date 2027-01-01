/**
 * The full map's names' font, Barlow Condensed Bold (SIL Open Font License 1.1: fonts/OFL.txt), a
 * condensed bold sans as a game map names its places in, and its advance widths, so the game and
 * the tests measure a name alike without a browser: the canvas draws the names with kerning off
 * (`fontKerning` "none"), so a name is as wide as its characters' advances.
 *
 * @module hud/map-font
 */

/** The names' CSS font family (hud.css loads its file). */
export const NAME_FONT = '"Barlow Condensed", "Arial Narrow", sans-serif'

/** The characters the table holds: printable ASCII, the Latin-1 letters and the typographic apostrophe and dash. */
const CHARS =
  " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿ’–"
/** Each of CHARS's advance, in thousandths of an em (the font's hmtx table; 1000 units an em). */
// prettier-ignore
const ADVANCES = [
  200, 279, 346, 616, 444, 766, 603, 170, 311, 311, 361, 438, 211, 331, 223, 415,
  453, 284, 438, 436, 484, 439, 440, 407, 440, 435, 275, 232, 438, 438, 438, 437,
  759, 482, 470, 464, 476, 438, 421, 467, 480, 230, 452, 491, 426, 548, 514, 473,
  465, 461, 471, 444, 468, 479, 488, 689, 475, 474, 412, 345, 415, 345, 422, 421,
  220, 446, 445, 434, 445, 436, 298, 441, 447, 219, 217, 449, 209, 675, 447, 442,
  448, 448, 324, 412, 291, 447, 436, 613, 439, 423, 373, 344, 186, 344, 490, 482,
  482, 482, 482, 482, 482, 755, 464, 438, 438, 438, 438, 230, 230, 230, 230, 506,
  514, 473, 473, 473, 473, 473, 554, 479, 479, 479, 479, 474, 465, 461, 445, 445,
  445, 445, 445, 445, 686, 434, 436, 436, 436, 436, 190, 190, 190, 190, 449, 447,
  442, 442, 442, 442, 442, 457, 447, 447, 447, 447, 422, 442, 422, 188, 380,
]

const ADVANCE = new Map(Array.from(CHARS, (c, k) => [c, ADVANCES[k]!]))
/** A character outside CHARS takes an "n"'s advance. */
const OTHER = ADVANCE.get("n")!

/** The width of `text` in px at `size` px in the names' font: the sum of its characters' advances. */
export const nameWidth = (text: string, size: number): number => {
  let units = 0
  for (const c of text) units += ADVANCE.get(c) ?? OTHER
  return (units * size) / 1000
}
