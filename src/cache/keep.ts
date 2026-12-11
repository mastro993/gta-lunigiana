/**
 * The page's one message to the service worker: the files it has loaded, which the worker keeps
 * (`keep` in `src/cache/assets.ts`).
 *
 * @module cache/keep
 */

/** The message that asks the worker to keep the files at `urls`. */
export const keepMessage = (
  urls: ReadonlyArray<string>,
): { readonly keep: ReadonlyArray<string> } => ({
  keep: urls,
})

/** The URLs a message from the page asks the worker to keep; undefined when it is not `keepMessage`'s. */
export const urlsToKeep = (data: unknown): ReadonlyArray<string> | undefined => {
  if (typeof data !== "object" || data === null || !("keep" in data) || !Array.isArray(data.keep))
    return undefined
  return data.keep.filter((url): url is string => typeof url === "string")
}
