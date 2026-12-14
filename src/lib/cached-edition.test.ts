import assert from "node:assert/strict";
import test from "node:test";
import { parseCachedEdition, readCachedEdition } from "./cached-edition.ts";

test("a cached book module is the JSON object or a default export", () => {
  const book = { id: "the-bet", title: "The Bet", breaths: [], scenes: [] };
  assert.equal(parseCachedEdition(JSON.stringify(book))?.id, "the-bet");
  assert.equal(parseCachedEdition(`export default ${JSON.stringify(book)};`)?.id, "the-bet");
  assert.equal(
    parseCachedEdition(`export default JSON.parse(${JSON.stringify(JSON.stringify(book))});`)?.id,
    "the-bet",
  );
  assert.equal(parseCachedEdition("export default 1;"), undefined);
  assert.equal(parseCachedEdition("not a book"), undefined);
  assert.equal(
    parseCachedEdition('var e={id:"the-bet",title:"The Bet",breaths:[{text:"It was a dark autumn night."}]};export{e as default};')
      ?.title,
    "The Bet",
  );
});

test("an opened book is read back from the Cache API when the chunk request fails", async () => {
  const book = { id: "the-bet", title: "The Bet", breaths: [{ id: "b0", text: "It was a dark autumn night." }], scenes: [] };
  const url = "https://vellumpress.github.io/salon/assets/the-bet-abc.js";
  const stored = new Response(`export default ${JSON.stringify(book)};`, {
    status: 200,
    headers: { "content-type": "text/javascript" },
  });
  const bucket = new Map<string, Response>([[url, stored]]);
  const previous = globalThis.caches;
  Object.assign(globalThis, {
    caches: {
      async keys() {
        return ["tbr-assets-v4"];
      },
      async open() {
        return {
          async keys() {
            return [{ url }];
          },
          async match(key: { url: string }) {
            const hit = bucket.get(key.url);
            return hit ? hit.clone() : undefined;
          },
        };
      },
    },
  });
  try {
    const read = await readCachedEdition("the-bet");
    const breaths = read?.breaths as { text?: string }[] | undefined;
    assert.equal(read?.title, "The Bet");
    assert.equal(breaths?.[0]?.text, "It was a dark autumn night.");
    assert.equal(await readCachedEdition("the-awakening"), undefined);
  } finally {
    if (previous === undefined) delete (globalThis as { caches?: CacheStorage }).caches;
    else Object.assign(globalThis, { caches: previous });
  }
});
