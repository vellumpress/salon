import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import {
  RETIRED_SHELL_CACHE_NAME,
  SHELL_ASSET_CACHE_NAME,
  SHELL_CACHE_ATTR,
  SHELL_CACHE_NAME,
  applyPagesHtmlSafety,
  injectShellNetworkHints,
  placeFaceHoldStyleFirst,
  collectShellPrecache,
  FONT_FILES,
  renderBootWatchScript,
  renderShellNetworkHints,
  renderShellServiceWorker,
  rewriteDehydrateSsrMatchId,
  stripHtmlNulBytes,
} from "./ssr-nul.mjs";

/** Published router-core 1.171 ESM codec, slash step still U+0000. */
function publishedCodec() {
  return [
    "function dehydrateSsrMatchId(id) {",
    '\treturn id.replaceAll("~", "~~").replaceAll("\\0", "~0").replaceAll("\uFFFD", "~r").replaceAll("/", "\\0");',
    "}",
    "function hydrateSsrMatchId(id) {",
    '\treturn id.replaceAll("\\0", "/").replaceAll("\uFFFD", "/").replace(/~([~0r])/g, (_, code) => code === "0" ? "\\0" : code === "r" ? "\uFFFD" : code);',
    "}",
    "export { dehydrateSsrMatchId, hydrateSsrMatchId };",
    "",
  ].join("\n");
}

test("rewrites only the slash delimiter, not the ~0 escape", () => {
  const source = publishedCodec();
  const { code, hits } = rewriteDehydrateSsrMatchId(source);
  assert.equal(hits, 1);
  assert.match(code, /replaceAll\("\/", "\\uFFFD"\)/);
  assert.match(code, /replaceAll\("\\0", "~0"\)/);
  assert.match(code, /replaceAll\("\\0", "\/"\)/);
  assert.equal(rewriteDehydrateSsrMatchId(code).hits, 0);
});

test("rewrites the TypeScript single-quoted slash step", () => {
  const source = ".replaceAll('\\0', '~0').replaceAll('/', '\\0')";
  const { code, hits } = rewriteDehydrateSsrMatchId(source);
  assert.equal(hits, 1);
  assert.equal(code, ".replaceAll('\\0', '~0').replaceAll('/', '\\uFFFD')");
});

test("dehydrated root match id round-trips without a NUL", async () => {
  const { code } = rewriteDehydrateSsrMatchId(publishedCodec());
  const file = join(mkdtempSync(join(tmpdir(), "ssr-nul-")), "codec.mjs");
  writeFileSync(file, code);
  const mod = await import(pathToFileURL(file).href);
  const rootId = "__root__/";
  const dehydrated = mod.dehydrateSsrMatchId(rootId);
  assert.equal(dehydrated.includes("\0"), false);
  assert.equal(dehydrated, "__root__\uFFFD");
  assert.equal(mod.hydrateSsrMatchId(dehydrated), rootId);
  assert.equal(mod.hydrateSsrMatchId("__root__\0"), rootId);

  const shaped = "/$orgId/projects/$projectId//acme/projects/dashboard/{}";
  const hidden = mod.dehydrateSsrMatchId(shaped);
  assert.equal(hidden.includes("/"), false);
  assert.equal(hidden.includes("\0"), false);
  assert.equal(mod.hydrateSsrMatchId(hidden), shaped);

  const mixed = "a/\0b/\uFFFDc/~d";
  assert.equal(mod.hydrateSsrMatchId(mod.dehydrateSsrMatchId(mixed)), mixed);
});

test("strip removes NUL bytes and keeps the slash delimiter decodable", () => {
  const raw = Buffer.from('matches:{i:"__root__\0",s:"success"}', "utf8");
  assert.ok(raw.includes(0));
  const { buf, removed } = stripHtmlNulBytes(raw);
  assert.equal(removed, 1);
  assert.equal(buf.includes(0), false);
  assert.equal(buf.toString("utf8"), 'matches:{i:"__root__\uFFFD",s:"success"}');
  const again = stripHtmlNulBytes(buf);
  assert.equal(again.removed, 0);
  assert.equal(again.buf.equals(buf), true);
});

test("pages safety strips index and 404 without touching hashed assets", () => {
  const dest = mkdtempSync(join(tmpdir(), "salon-html-"));
  const asset = "/salon/assets/index-19cvAC2M.js";
  writeFileSync(
    join(dest, "index.html"),
    `<!DOCTYPE html><html><head><script data-spa-pages-restore type="text/javascript">/*restore*/</script></head><body><script>i:"__root__\0"</script><script type="module" src="${asset}"></script></body></html>`,
  );
  writeFileSync(join(dest, "404.html"), `<html><body>Opening\0</body></html>`);
  writeFileSync(join(dest, "assets-note.js"), `keep\0this`);
  const { files, removed } = applyPagesHtmlSafety(dest);
  assert.equal(files, 2);
  assert.equal(removed, 2);
  const index = readFileSync(join(dest, "index.html"));
  const fallback = readFileSync(join(dest, "404.html"));
  const js = readFileSync(join(dest, "assets-note.js"));
  assert.equal(index.includes(0), false);
  assert.equal(fallback.includes(0), false);
  assert.ok(js.includes(0));
  const html = index.toString("utf8");
  assert.match(html, new RegExp(SHELL_CACHE_ATTR));
  assert.match(html, /type="module"/);
  assert.match(html, /data-shell-paint/);
  assert.match(html, /\/salon\/sw\.js/);
  assert.match(html, /updateViaCache:"all"/);
  assert.match(html, /navigator\.onLine===false\)return/);
  assert.match(html, /cache:"reload"/);
  assert.ok(html.includes(asset));
  assert.ok(html.includes("__root__\uFFFD"));
  assert.match(html, /data-spa-pages-restore[\s\S]*data-shell-network/);
  const twice = injectShellNetworkHints(html);
  assert.equal(twice, html);
  const sw = readFileSync(join(dest, "sw.js"), "utf8");
  assert.equal(sw, renderShellServiceWorker());
  assert.equal(sw.includes("\0"), false);
  assert.match(sw, /req\.mode !== "navigate"/);
  assert.match(sw, /cache:\s*"no-store"/);
  assert.match(sw, /cache\.put\(req\.url/);
  assert.match(sw, /cache\.match\(url\.href, opts\)/);
  assert.match(sw, /navigationPreload\.disable/);
  assert.doesNotMatch(sw, /navigationPreload\.enable\(/);
  assert.match(sw, /tbr-assets/);
  assert.match(sw, /data-spa-pages-restore/);
  assert.match(sw, /String\.fromCharCode\(0\)/);
  assert.doesNotMatch(sw, /Hashed assets are not intercepted/);
  assert.match(sw, /\(\?:js\|mjs\|css\)/);
  assert.match(html, /data-boot-watch/);
  assert.match(html, /data-boot-watch[\s\S]*data-shell-network/);
  assert.doesNotMatch(renderBootWatchScript(), /type="module"/);
});

test("the face-hold style sits ahead of the shell paint style", () => {
  const face = `<style data-face-hold="1">html:not([data-faces="ready"]) body { color: transparent !important; }</style>`;
  const paint = `<style data-shell-paint>html,body{background:#F3F1EB;color:#111111}</style>`;
  const html = `<head><script data-spa-pages-restore></script>${paint}<title>tbr.</title>${face}</head>`;
  const next = placeFaceHoldStyleFirst(html);
  assert.ok(next.indexOf(face) < next.indexOf(paint));
  assert.equal(placeFaceHoldStyleFirst(next), next);
  assert.equal(placeFaceHoldStyleFirst(`<head>${paint}</head>`), `<head>${paint}</head>`);
  assert.equal(
    placeFaceHoldStyleFirst(`<head>${face}${paint}</head>`),
    `<head>${face}${paint}</head>`,
  );
});

test("a new shell is stored only after its entry assets exist", () => {
  const sw = renderShellServiceWorker();
  assert.equal(SHELL_CACHE_NAME, "tbr-shell-v4");
  assert.equal(SHELL_ASSET_CACHE_NAME, "tbr-assets-v4");
  assert.equal(RETIRED_SHELL_CACHE_NAME, "tbr-shell-v3");
  assert.match(sw, /tbr-shell-v4/);
  assert.match(sw, /tbr-assets-v4/);
  assert.match(sw, /tbr-shell-v3/);
  assert.match(sw, /droppedLegacy/);
  assert.doesNotMatch(sw, /key === current \|\| key === assets \|\| key === RETIRED/);
  assert.match(sw, /__fresh=/);
  assert.match(sw, /recover-shell/);
  assert.match(sw, /withTimeout/);
  assert.match(sw, /SHELL_RACE_MS = 600/);
  assert.match(sw, /sameAssetSet/);
  assert.match(sw, /__sw_live/);
  assert.match(sw, /skipWaiting/);
  assert.match(sw, /clients\.claim/);
  assert.match(sw, /reloadOpenClients/);
  assert.match(sw, /shellBehindWorker/);
  assert.match(sw, /clients\.claim\(\)[\s\S]{0,400}shellBehindWorker/);
  const hints = renderShellNetworkHints();
  assert.match(hints, /reg\.update\(\)/);
  assert.match(hints, /skip-waiting/);
  assert.match(hints, /visibilitychange/);
  assert.match(hints, /pageshow/);
  const commit = sw.slice(sw.indexOf("function commitShell"));
  const warmAt = commit.indexOf("warmAssets(critical)");
  const putAt = commit.indexOf("cache.put(shellUrl()");
  assert.ok(warmAt > 0 && putAt > warmAt, "entry assets warm before the shell is replaced");
  assert.match(commit, /pruneToGenerations/);
  assert.doesNotMatch(sw, /nextCache\.put/);
  const keepPrev = sw.slice(sw.indexOf("function pruneToGenerations"));
  assert.match(keepPrev, /keep\[prev\[i\]\]/);
  assert.match(keepPrev, /keep\[live\[i\]\]/);
  const asset = sw.slice(sw.indexOf("function cacheFirstAsset"), sw.indexOf("function handleNavigate"));
  const goodReturn = asset.indexOf("if (goodHit)");
  const fetchAt = asset.indexOf("return fetch(req");
  assert.ok(goodReturn > 0 && fetchAt > goodReturn, "a good cached module is served without waiting");
  assert.match(asset, /if \(offline\) return plainMiss\(504\)/);
  assert.match(asset, /hit\.clone\(\)/);
  assert.match(asset, /plainMiss/);
  assert.match(asset, /text\/html/);
  assert.match(asset, /cache:\s*"no-cache"/);
  assert.match(asset, /!res\.ok \|\| type\.indexOf\("text\/html"\)/);
});

test("an open book is not reloaded when the shell worker takes over", () => {
  const sw = renderShellServiceWorker();
  const skip = sw.slice(sw.indexOf("An open book keeps this document"));
  assert.match(skip, /\/\\\/read\\\/\[\^\/\?#&\]\+\/\.test\(url\.pathname \+ url\.search\)/);
  assert.ok(
    skip.indexOf("return Promise.resolve()") < skip.indexOf("client.navigate"),
    "a reader client returns before navigate",
  );
  const hints = renderShellNetworkHints();
  assert.match(hints, /function readerOpen\(\)/);
  assert.match(hints, /querySelector\("\.reader-frame"\)/);
  const changeAt = hints.indexOf('addEventListener("controllerchange"');
  const messageAt = hints.indexOf('addEventListener("message"');
  assert.ok(changeAt > 0 && messageAt > changeAt);
  assert.match(hints.slice(changeAt, messageAt), /if\(readerOpen\(\)\)return/);
  assert.match(hints.slice(messageAt, hints.indexOf("serviceWorker.register")), /if\(readerOpen\(\)\)return/);
});

test("boot watch reloads once when the entry module never hydrates", () => {
  const script = renderBootWatchScript();
  assert.match(script, /data-boot-watch/);
  assert.match(script, /data-boot/);
  assert.match(script, /__fresh/);
  assert.match(script, /history\.replaceState/);
  assert.match(script, /recover-shell/);
  assert.match(script, /\/salon\/assets\//);
  assert.match(script, /20000/);
  assert.match(script, /navigator\.onLine === false/);
  assert.match(script, /\.reader-frame/);
  assert.doesNotMatch(script, /type="module"/);
  const hints = renderShellNetworkHints();
  assert.match(hints, /hadController=Boolean\(navigator\.serviceWorker\.controller\)/);
  assert.match(hints, /if\(!hadController\)\{hadController=true;return\}/);
});

test("the built asset manifest is precached with the shell", () => {
  const dest = mkdtempSync(join(tmpdir(), "salon-precache-"));
  const assets = join(dest, "assets");
  mkdirSync(assets);
  writeFileSync(join(assets, "index-abc.js"), "export {}");
  writeFileSync(join(assets, "routes-def.js"), "export {}");
  writeFileSync(join(assets, "reader-ghi.js"), "export {}");
  writeFileSync(join(assets, "app-jkl.css"), "body{}");
  writeFileSync(join(assets, "note.txt"), "skip");
  writeFileSync(join(dest, "manifest.webmanifest"), "{}");
  writeFileSync(join(dest, "favicon.svg"), "<svg/>");
  const listed = collectShellPrecache(dest);
  assert.deepEqual(listed.precache, [
    "/salon/assets/app-jkl.css",
    "/salon/assets/index-abc.js",
    "/salon/assets/reader-ghi.js",
    "/salon/assets/routes-def.js",
  ]);
  assert.deepEqual(listed.extras, ["/salon/favicon.svg", "/salon/manifest.webmanifest"]);
  const sw = renderShellServiceWorker(listed);
  assert.match(sw, /\/salon\/assets\/routes-def\.js/);
  assert.match(sw, /\/salon\/assets\/reader-ghi\.js/);
  assert.match(sw, /precacheBuild/);
  assert.match(sw, /tbr-static/);
  assert.match(sw, /warmFonts/);
  assert.doesNotMatch(sw, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  for (const file of FONT_FILES) assert.match(sw, new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(sw, /return fetch\(event\.request\)/);
  assert.match(sw, /function offlinePage/);
  assert.match(sw, /function fallbackShell/);
  assert.match(sw, /Retry/);
  assert.match(sw, /self\.navigator && self\.navigator\.onLine === false/);
});

test("the breath-id map is precached after install, not in the boot set", () => {
  const dest = mkdtempSync(join(tmpdir(), "salon-remap-"));
  const assets = join(dest, "assets");
  mkdirSync(assets);
  writeFileSync(join(assets, "index-abc.js"), "export {}");
  writeFileSync(join(assets, "store-def.js"), "export {}");
  writeFileSync(join(assets, "at-remap-Abcdef12.js"), "export default {}");
  const listed = collectShellPrecache(dest);
  const remap = "/salon/assets/at-remap-Abcdef12.js";
  assert.ok(listed.precache.includes(remap));
  assert.ok(listed.fill.includes(remap));
  assert.equal(listed.boot.includes(remap), false);
  assert.ok(listed.boot.includes("/salon/assets/index-abc.js"));
  assert.ok(listed.boot.includes("/salon/assets/store-def.js"));
  writeFileSync(join(assets, "cranford-Abcdef12.js"), "export default {}");
  writeFileSync(join(assets, "routes-Abcdef12.js"), "export {}");
  writeFileSync(join(assets, "styles-Abcdef12.css"), "body{}");
  const withBook = collectShellPrecache(dest);
  const book = "/salon/assets/cranford-Abcdef12.js";
  assert.equal(withBook.boot.includes(book), false);
  assert.equal(withBook.precache.includes(book), false);
  assert.equal(withBook.fill.includes(book), false);
  assert.ok(withBook.boot.includes("/salon/assets/routes-Abcdef12.js"));
  assert.ok(withBook.boot.includes("/salon/assets/styles-Abcdef12.css"));
  const sw = renderShellServiceWorker({ precache: withBook.fill, boot: withBook.boot });
  assert.match(sw, /at-remap-Abcdef12\.js/);
  assert.doesNotMatch(sw, /cranford-Abcdef12/);
  const boot = sw.slice(sw.indexOf("var BOOT"), sw.indexOf("var EXTRAS"));
  assert.doesNotMatch(boot, /at-remap/);
});

test("reading faces are local files and the offline page uses them", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const root = readFileSync(new URL("../src/routes/__root.tsx", import.meta.url), "utf8");
  const card = readFileSync(new URL("../src/lib/salon-card.ts", import.meta.url), "utf8");
  const popup = readFileSync(new URL("../src/lib/auth/popup.server.ts", import.meta.url), "utf8");
  assert.doesNotMatch(`${css}\n${root}\n${card}\n${popup}`, /fonts\.googleapis\.com|fonts\.gstatic\.com|Times New Roman|system-ui|ui-sans-serif|ui-serif|\bArial\b/);
  for (const file of FONT_FILES) {
    assert.match(css, new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    const onDisk = new URL(`../public${file.replace(/^\/salon/, "")}`, import.meta.url);
    assert.equal(existsSync(onDisk), true, file);
  }
  assert.match(css, /--font-sans:\s*"Azeret Mono"/);
  assert.match(css, /--font-serif:\s*"Sorts Mill Goudy"/);
  const sw = renderShellServiceWorker();
  const offline = sw.slice(sw.indexOf("function offlinePage"), sw.indexOf("function fallbackShell"));
  assert.match(offline, /font-family:\\"Sorts Mill Goudy\\"/);
  assert.match(offline, /\/salon\/fonts\/sorts-mill-goudy-latin-400-normal\.woff2/);
  assert.doesNotMatch(offline, /system-ui|Times New Roman|Arial|ui-sans-serif|sans-serif/);
  const dest = mkdtempSync(join(tmpdir(), "salon-fonts-"));
  mkdirSync(join(dest, "fonts"));
  writeFileSync(join(dest, "fonts", "azeret-mono-latin-400-normal.woff2"), "woff");
  const listed = collectShellPrecache(dest);
  assert.ok(listed.extras.includes("/salon/fonts/azeret-mono-latin-400-normal.woff2"));
});
