/**
 * Book texts are hashed chunks. When import() cannot reach one, the Cache
 * API still has the bytes from the last time that book was opened.
 */

export type CachedEdition = { id: string } & Record<string, unknown>;

function tryJson(text: string): CachedEdition | undefined {
  try {
    const value = JSON.parse(text) as CachedEdition;
    if (!value || typeof value !== "object" || typeof value.id !== "string") return undefined;
    return value;
  } catch {
    return undefined;
  }
}

function asEdition(value: unknown): CachedEdition | undefined {
  if (!value || typeof value !== "object") return undefined;
  const id = (value as { id?: unknown }).id;
  if (typeof id !== "string" || !id) return undefined;
  return value as CachedEdition;
}

/**
 * A book chunk is JSON, `export default` of that JSON, or the Rolldown
 * module `var e={...};export{e as default}`.
 */
export function parseCachedEdition(source: string): CachedEdition | undefined {
  const text = source.trim();
  const direct = tryJson(text);
  if (direct) return direct;
  const marker = "export default ";
  const at = text.indexOf(marker);
  if (at >= 0) {
    let body = text.slice(at + marker.length).trim().replace(/;\s*$/, "");
    if (body.startsWith("JSON.parse(")) {
      const open = body.indexOf("(");
      const close = body.lastIndexOf(")");
      if (close > open) {
        try {
          const json = JSON.parse(body.slice(open + 1, close)) as string;
          if (typeof json === "string") return tryJson(json);
        } catch {
          return undefined;
        }
      }
    }
    const parsed = tryJson(body);
    if (parsed) return parsed;
  }
  const rolled = /^var (\w+)=([\s\S]*);export\{\1 as default\};?\s*$/.exec(text);
  if (!rolled) return undefined;
  try {
    return asEdition(new Function(`return (${rolled[2]});`)());
  } catch {
    return undefined;
  }
}

function urlHasWork(url: string, id: string) {
  return url.includes(`/${id}.`) || url.includes(`/${id}-`);
}

export async function readCachedEdition(id: string): Promise<CachedEdition | undefined> {
  if (typeof caches === "undefined" || !id) return undefined;
  let names: string[] = [];
  try {
    names = await caches.keys();
  } catch {
    return undefined;
  }
  for (const name of names) {
    let cacheStore: Cache;
    try {
      cacheStore = await caches.open(name);
    } catch {
      continue;
    }
    let keys: readonly Request[] = [];
    try {
      keys = await cacheStore.keys();
    } catch {
      continue;
    }
    for (const key of keys) {
      if (!urlHasWork(key.url, id)) continue;
      const res = await cacheStore.match(key);
      if (!res) continue;
      const parsed = parseCachedEdition(await res.text());
      if (parsed && parsed.id === id) return parsed;
    }
  }
  return undefined;
}
