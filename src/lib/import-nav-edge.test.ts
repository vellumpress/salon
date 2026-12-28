import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import test from "node:test";
import { chromium, webkit, type Browser, type Page } from "playwright";
import { ensureReaderServer } from "./reader-dev-server.ts";
import { skipWithoutWebKit } from "./require-webkit.ts";

const ORIGIN = process.env.READER_ORIGIN ?? "http://127.0.0.1:8080";

const VIEWPORTS = [
  { name: "390x844", width: 390, height: 844 },
  { name: "1280x800", width: 1280, height: 800 },
] as const;

const CHROME_CANDIDATES = [
  "/opt/google/chrome/chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

async function launchChromium(): Promise<Browser> {
  const args = ["--no-sandbox"];
  for (const executablePath of CHROME_CANDIDATES) {
    if (!existsSync(executablePath)) continue;
    try {
      return await chromium.launch({ executablePath, args });
    } catch {
      /* try the next browser */
    }
  }
  try {
    return await chromium.launch({ args });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/Executable doesn't exist|browserType\.launch/.test(message)) throw error;
    execFileSync("npx", ["playwright", "install", "chromium"], {
      stdio: "inherit",
      timeout: 180_000,
    });
    return await chromium.launch({ args });
  }
}

type Edge = {
  vh: number;
  navBottom: number;
  hit: string;
  underNav: boolean;
};

async function readEdge(page: Page): Promise<Edge> {
  return page.evaluate(() => {
    const nav = document.querySelector("nav.tbr-nav");
    const box = nav?.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const hitEl = document.elementFromPoint(Math.floor(vw / 2), Math.max(0, vh - 2));
    const underNav = Boolean(hitEl && nav && (hitEl === nav || nav.contains(hitEl)));
    return {
      vh,
      navBottom: box ? box.bottom : -1,
      hit: hitEl ? `${hitEl.tagName.toLowerCase()}.${String(hitEl.className)}` : "none",
      underNav,
    };
  });
}

async function openImport(page: Page) {
  await page.goto(`${ORIGIN}/salon/import`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await page.getByText("Nothing imported yet.").waitFor({ timeout: 30_000 });
  await page.locator("nav.tbr-nav").waitFor();
}

async function assertImportEdge(browser: Browser, engine: string) {
  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const page = await context.newPage();
    await openImport(page);
    const edge = await readEdge(page);
    assert.equal(edge.vh, viewport.height, `${engine} ${viewport.name} viewport height`);
    assert.ok(
      Math.abs(edge.navBottom - edge.vh) <= 1,
      `${engine} ${viewport.name} tab bar ends at ${edge.navBottom}, viewport ${edge.vh}`,
    );
    assert.equal(
      edge.underNav,
      true,
      `${engine} ${viewport.name} shows a band below the tab bar (${edge.hit})`,
    );
    await context.close();
  }
}

test(
  "the Import tab bar sits on the viewport bottom at phone and desktop sizes",
  { timeout: 120_000 },
  async () => {
    await ensureReaderServer();
    const browser = await launchChromium();
    try {
      await assertImportEdge(browser, "chromium");
    } finally {
      await browser.close();
    }
  },
);

test(
  "WebKit keeps the Import tab bar on the viewport bottom",
  { timeout: 120_000 },
  async (t) => {
    let browser: Browser;
    try {
      browser = await webkit.launch();
    } catch {
      skipWithoutWebKit(t);
      return;
    }
    try {
      await ensureReaderServer();
      await assertImportEdge(browser, "webkit");
    } finally {
      await browser.close();
    }
  },
);
