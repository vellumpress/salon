import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const ROOT = new URL("../../", import.meta.url);

/** Navy, orange, paper, ink. Grey is a tint of ink (equal channels, not darker than ink). */
const ALLOWED = new Set(["1f2f5a", "e07b39", "1a1a1a", "ffffff"]);
/** Mint is only the resume progress fill. */
const MINT = "8fd0b8";

const SKIP = new Set([
  "src/lib/tbr-palettes.ts",
  "src/lib/daylight-colors.ts",
  "src/lib/daylight-colors.test.ts",
]);

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(css|tsx|svg|webmanifest)$/.test(name)) out.push(path);
  }
  return out;
}

function expand(hex: string) {
  const body = hex.toLowerCase();
  if (body.length === 3) return body.split("").map((channel) => channel + channel).join("");
  return body.slice(0, 6);
}

function greyTint(hex: string) {
  const n = Number.parseInt(hex, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return r === g && g === b && r >= 0x1a;
}

test("ui styles stay on navy, orange, paper, ink, and mint progress fills", () => {
  const root = ROOT.pathname;
  const files = walk(join(root, "src")).concat(walk(join(root, "public")));
  const bad: string[] = [];
  for (const file of files) {
    const rel = file.slice(root.length).replaceAll("\\", "/");
    if (SKIP.has(rel) || rel.startsWith("public/__grok/") || rel === "src/components/reader-notes.css") continue;
    const lines = readFileSync(file, "utf8").split("\n");
    let readerPage = false;
    lines.forEach((line, index) => {
      if (line.includes("@property --reader-bg")) readerPage = true;
      if (readerPage && line.includes(".reader-daylight.frame-screen")) readerPage = false;
      if (readerPage) return;
      const found = line.matchAll(/#([0-9a-fA-F]{6})\b/g);
      for (const match of found) {
        const hex = expand(match[1] ?? "");
        if (hex.length !== 6) continue;
        if (ALLOWED.has(hex) || greyTint(hex)) continue;
        if (hex === MINT && /progress|resume-green|tbr-read/.test(line)) continue;
        bad.push(`${rel}:${index + 1} #${hex}`);
      }
    });
  }
  assert.deepEqual(bad, [], bad.join("\n"));
});
