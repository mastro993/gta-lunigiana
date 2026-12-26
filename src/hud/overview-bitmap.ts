/**
 * The full map's overview (src/tools/overview.ts) as it holds the picture: downloaded once,
 * decoded at each opening and let go at each closing; and the small overview shown until it is in,
 * or for as long as it is as sharp.
 *
 * @module hud/overview-bitmap
 */
import type { MapId } from "../maps.ts"

/**
 * The overview's bitmap as the full map holds it: its file downloaded the first time the map opens
 * (`want`; a failed download is tried again at the next opening), decoded at each opening still open
 * when the file is in (so openings while it downloads decode it once), and released when the map
 * closes (`release`), as Lunigiana's decodes to about 63 MB (3842 × 4096 × 4 B). `ready` hears that
 * the bitmap came while the map is still open, `failed` that it will not come in this opening; one
 * that comes after the map closed is let go at once.
 */
export const overviewBitmap = <B extends { close(): void }>(
  download: () => Promise<Blob>,
  decode: (file: Blob) => Promise<B>,
  ready: () => void,
  failed: () => void = () => {},
) => {
  let file: Promise<Blob> | undefined,
    bitmap: B | undefined,
    openings = 0,
    /** The current opening's number; 0 while the map is closed. */
    open = 0
  /** Lets a failed download (or a file that does not decode) go, so it is tried again when next asked for. */
  const forget = (pending: Promise<Blob>) => {
    if (file === pending) file = undefined
  }
  const load = (): Promise<Blob> => {
    if (file !== undefined) return file
    const pending = (file = download())
    pending.catch(() => forget(pending))
    return pending
  }
  return {
    /** The decoded overview, while the map is open and it has come. */
    get bitmap(): B | undefined {
      return bitmap
    },
    /** Downloads the file if it has not been, without decoding it. */
    load: (): void => void load(),
    /** The map opened: download the overview if it has not been, and decode it. */
    want: (): void => {
      if (open !== 0) return
      const opening = (open = ++openings),
        pending = load()
      const fail = () => {
        forget(pending)
        if (open === opening) failed()
      }
      pending.then((blob) => {
        // An opening closed before the file came decodes nothing: only the current one does.
        if (open !== opening) return
        decode(blob).then((decoded) => {
          if (open === opening) {
            bitmap = decoded
            ready()
          } else decoded.close()
        }, fail)
      }, fail)
    },
    /** The map closed: let the decoded overview go. */
    release: (): void => {
      open = 0
      bitmap?.close()
      bitmap = undefined
    },
  }
}

/** Where each map's small overview downloads from: a file the page's build makes from the overview (src/tools/vite-overview.ts). */
export const SMALL_OVERVIEWS: Readonly<Record<MapId, URL>> = {
  lunigiana: new URL("../sim/map/monzone/overview-small.png", import.meta.url),
  cesena: new URL("../sim/map/cesena/overview-small.png", import.meta.url),
}

/** How many of its pixels the small overview needs for each device pixel it is shown on to be as sharp as the overview. */
const SHARP = 1.5

/**
 * The picture the full map shows: the small overview first, then the overview itself. The overview's
 * file downloads as soon as the small one's is in (or has failed), so it is there for a zoom, and is
 * decoded only when the map is shown larger than the small one is sharp (`at`), which it then
 * replaces until the map closes: decoded, Lunigiana's holds 63 MB and its small one 15.7 MB. If its
 * download fails before `at` first asks for it, that asks again; after, the next opening does.
 */
export const overviewPicture = <B extends { readonly width: number; close(): void }>(
  downloads: { readonly small: () => Promise<Blob>; readonly full: () => Promise<Blob> },
  decode: (file: Blob) => Promise<B>,
  ready: () => void,
) => {
  const full = overviewBitmap(downloads.full, decode, () => {
    small.release()
    ready()
  })
  const small = overviewBitmap(
    downloads.small,
    decode,
    () => {
      ready()
      full.load()
    },
    full.want,
  )
  return {
    /** The picture for a whole map `width` device px wide, if one has come; asks for the overview when the small one is not as sharp there. */
    at: (width: number): B | undefined => {
      const picture = full.bitmap ?? small.bitmap
      if (picture !== undefined && picture.width < SHARP * width) full.want()
      return picture
    },
    /** The map opened. */
    want: (): void => {
      if (full.bitmap === undefined) small.want()
    },
    /** The map closed: let what is decoded go. */
    release: (): void => {
      small.release()
      full.release()
    },
  }
}
