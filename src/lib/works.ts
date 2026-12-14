import { readCachedEdition } from "./cached-edition";
import { isLocalBound } from "./catalog/full-pdf";
import { readableIds, shelfWork } from "./catalog/shelf";
import { canonicalWorkId } from "./work-id-alias";
import { fetchShelfWork } from "./fetch-work";
import type { Work } from "./literature";
import { preferLoadedWork } from "./spine-nav";
import { inflateWork } from "./work-shape";

export type { Scene, Breath, Work } from "./literature";
export { breathsFor } from "./literature";
export {
  chapterStartIndex,
  doorWork,
  isLastBreathOfScene,
  lookbackBreaths,
  progressInScene,
  sceneOf,
  sceneStartIndex,
} from "./work-shape";

const files = import.meta.glob("./catalog/texts/*.json", { import: "default" });
const openings = import.meta.glob("./catalog/openings/*.json", { import: "default" });
const cache = new Map<string, Work>();
const complete = new Map<string, boolean>();
const openingWait = new Map<string, Promise<Work | undefined>>();
const fullWait = new Map<string, Promise<Work | undefined>>();
const localWait = new Map<string, Promise<Work | undefined>>();

export function peekWork(id: string) {
  return cache.get(canonicalWorkId(id));
}

export function workIsComplete(id: string) {
  return editionReady(canonicalWorkId(id));
}

export function catalogIds() {
  return readableIds();
}

/** A short opening is not the book the shelf counted. `?at=` past it must keep waiting. */
function editionCoversShelf(id: string, work: Work | undefined) {
  if (!work) return false;
  const expected = shelfWork(id)?.breaths;
  return expected == null || work.breaths.length >= expected;
}

/** The complete flag counts only when the cached bind actually covers the shelf. */
function editionReady(id: string) {
  return complete.get(id) === true && editionCoversShelf(id, cache.get(id));
}

function storeEdition(id: string, work: Work, claimedComplete: boolean) {
  const chosen = preferLoadedWork(cache.get(id), work) ?? work;
  if (cache.get(id) !== chosen) cache.set(id, chosen);
  if (claimedComplete && editionCoversShelf(id, chosen)) complete.set(id, true);
  else if (!editionCoversShelf(id, chosen)) complete.set(id, false);
  else if (!complete.get(id)) complete.set(id, false);
  return chosen;
}

async function pullRemote(id: string, opening: boolean) {
  let packed;
  try {
    packed = await fetchShelfWork({ data: { id, opening } });
  } catch {
    return undefined;
  }
  if (!packed) return undefined;
  const work = inflateWork(packed);
  const prior = cache.get(id);
  if (prior && !packed.complete && prior.breaths.length > work.breaths.length) {
    return prior;
  }
  return storeEdition(id, work, Boolean(packed.complete));
}

function hydrateLocal(id: string) {
  if (!isLocalBound(id)) return Promise.resolve(undefined);
  const loader = files[`./catalog/texts/${id}.json`];
  if (typeof loader !== "function") return Promise.resolve(undefined);
  if (editionReady(id)) return Promise.resolve(cache.get(id));
  const waiting = localWait.get(id);
  if (waiting) return waiting;
  const pending = loader()
    .catch(async () => (await readCachedEdition(canonicalWorkId(id))) as Work | undefined)
    .then((raw) => {
      if (!raw) return cache.get(id);
      return storeEdition(id, raw as Work, true);
    })
    .finally(() => localWait.delete(id));
  localWait.set(id, pending);
  return pending;
}

function loadLocalOpening(id: string) {
  if (!isLocalBound(id)) return Promise.resolve(undefined);
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  const loader = openings[`./catalog/openings/${id}.json`];
  if (typeof loader !== "function") return hydrateLocal(id);
  const waiting = openingWait.get(id);
  if (waiting) return waiting;
  const pending = loader()
    .catch(async () => (await readCachedEdition(canonicalWorkId(id))) as Work | undefined)
    .then((raw) => {
      if (!raw) return cache.get(id);
      if (editionReady(id)) return cache.get(id);
      const chosen = preferLoadedWork(cache.get(id), raw as Work);
      if (chosen && cache.get(id) !== chosen) cache.set(id, chosen);
      if (!complete.has(id)) complete.set(id, false);
      return cache.get(id) ?? chosen;
    })
    .finally(() => openingWait.delete(id));
  openingWait.set(id, pending);
  return pending;
}

function loadOpening(id: string) {
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  const waiting = openingWait.get(id);
  if (waiting) return waiting;
  const pending = pullRemote(id, true).finally(() => openingWait.delete(id));
  openingWait.set(id, pending);
  return pending;
}

function loadFull(id: string) {
  if (editionReady(id)) return Promise.resolve(cache.get(id));
  const waiting = fullWait.get(id);
  if (waiting) return waiting;
  const pending = pullRemote(id, false)
    .then((work) => {
      const cached = cache.get(id);
      // A missed full fetch must not promote the opening into the whole book.
      if (!work && editionCoversShelf(id, cached)) complete.set(id, true);
      return work;
    })
    .finally(() => fullWait.delete(id));
  fullWait.set(id, pending);
  return pending;
}

function deviceImport(id: string) {
  return id === "page" || id.startsWith("import-");
}

export async function loadWork(
  id: string,
  onUpdate?: (work: Work) => void,
): Promise<Work | undefined> {
  try {
    return await loadWorkInner(id, onUpdate);
  } catch {
    return cache.get(id);
  }
}

async function loadWorkInner(
  id: string,
  onUpdate?: (work: Work) => void,
): Promise<Work | undefined> {
  id = canonicalWorkId(id);
  if (!id || deviceImport(id)) return undefined;
  const cached = cache.get(id);
  if (cached) onUpdate?.(cached);
  if (cached && editionReady(id)) return cached;

  const localLoader = isLocalBound(id) ? files[`./catalog/texts/${id}.json`] : undefined;
  if (typeof localLoader === "function") {
    void hydrateLocal(id).catch(() => undefined);
    const opened = cached ?? (await loadLocalOpening(id));
    // The full bind can land while the opening is parsing. Publish that,
    // not the sit, or the reader stays on the first pages.
    if (editionReady(id)) {
      const ready = preferLoadedWork(opened, cache.get(id));
      if (ready) onUpdate?.(ready);
      return ready;
    }
    if (opened) onUpdate?.(opened);
    if (typeof requestAnimationFrame === "function") {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    let full: Work | undefined;
    try {
      full = await hydrateLocal(id);
    } catch {
      try {
        full = await hydrateLocal(id);
      } catch {
        full = undefined;
      }
    }
    if (!complete.get(id)) {
      await new Promise<void>((resolve) => setTimeout(resolve, 600));
      try {
        full = (await hydrateLocal(id)) ?? full;
      } catch {
        full = full ?? cache.get(id);
      }
    }
    const next = preferLoadedWork(opened, full ?? cache.get(id));
    if (next && next !== opened) onUpdate?.(next);
    return next;
  }

  const opened = cached ?? (await loadOpening(id));
  if (!opened) return undefined;
  onUpdate?.(opened);
  if (editionReady(id)) return opened;

  if (typeof requestAnimationFrame === "function") {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }
  const full = await loadFull(id);
  if (full) onUpdate?.(full);
  return full ?? opened;
}

export function prefetchWork(id: string) {
  id = canonicalWorkId(id);
  if (!id || deviceImport(id)) return;
  void loadWork(id);
}

/** Opening only — enough for the first page, without parsing a full novel. */
export function prefetchOpening(id: string) {
  id = canonicalWorkId(id);
  if (!id || deviceImport(id)) return;
  if (cache.get(id)) return;
  if (isLocalBound(id)) {
    const loader = openings[`./catalog/openings/${id}.json`];
    if (typeof loader !== "function") return;
    void loadLocalOpening(id);
    return;
  }
  void loadOpening(id);
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (event) => {
      const hit = (event.target as HTMLElement | null)?.closest("a[href]");
      if (!hit) return;
      const href = hit.getAttribute("href") ?? "";
      const match = href.match(/\/read\/([a-z0-9-]+)/i);
      const next = match?.[1];
      if (next) prefetchWork(next);
    },
    { capture: true, passive: true },
  );
}
