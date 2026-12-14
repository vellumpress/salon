import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { documentIsWordmarkShell } from "./wordmark-shell.ts";

function doc(selectors: string[]) {
  return {
    querySelector(selector: string) {
      return selectors.some((have) => selector.split(",").some((part) => part.trim() === have))
        ? {}
        : null;
    },
  };
}

test("a wordmark-only document holds the shell until after hydration", () => {
  assert.equal(documentIsWordmarkShell(null), false);
  assert.equal(documentIsWordmarkShell(doc([".wordmark"])), true);
  assert.equal(documentIsWordmarkShell(doc([".wordmark", ".board"])), false);
  assert.equal(documentIsWordmarkShell(doc([".frame-screen"])), false);
  assert.equal(documentIsWordmarkShell(doc([".reader-frame"])), false);
  assert.equal(documentIsWordmarkShell(doc([])), false);
});

test("rituals matches the wordmark document before painting the lanes", () => {
  const page = readFileSync(new URL("../routes/rituals.tsx", import.meta.url), "utf8");
  const gate = page.slice(page.indexOf("function RitualsPage"), page.indexOf("function RitualsBody"));
  assert.match(gate, /documentIsWordmarkShell\(document\)/);
  assert.match(gate, /if \(!booted\) return <PagesShell \/>/);
  const root = readFileSync(new URL("../routes/__root.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(root, /beforeLoad|OutletGate/);
});

test("the You layout holds the wordmark until the score can paint", () => {
  const page = readFileSync(new URL("../routes/profile.tsx", import.meta.url), "utf8");
  assert.match(page, /if \(!booted\) return <PagesShell \/>/);
  assert.match(page, /hydration error\s*\n\s*#418|#418/);
  assert.match(page, /return <Outlet \/>/);
});

test("login matches the wordmark document before painting the form", () => {
  const page = readFileSync(new URL("../routes/login.tsx", import.meta.url), "utf8");
  const gate = page.slice(page.indexOf("function LoginPage"), page.indexOf("function LoginBody"));
  assert.match(gate, /documentIsWordmarkShell\(document\)/);
  assert.match(gate, /if \(!booted\) return <PagesShell \/>/);
  assert.match(gate, /hydration error #418/);
});

test("club and old reader links match the wordmark document before they redirect", () => {
  for (const file of ["../routes/clubs.tsx", "../routes/reader.$readerId.tsx"]) {
    const page = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(page, /documentIsWordmarkShell\(document\)/, file);
    assert.match(page, /if \(!booted\) return <PagesShell \/>/, file);
    assert.match(page, /hydration error #418/, file);
  }
});

test("home, curated, import, and the page import match the wordmark document first", () => {
  for (const file of ["../routes/index.tsx", "../routes/curated.tsx", "../routes/page.tsx", "../routes/import.tsx"]) {
    const page = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(page, /documentIsWordmarkShell\(document\)/, file);
    assert.match(page, /if \(!booted\) return <PagesShell \/>/, file);
  }
});

test("an unknown address matches the wordmark document before the missing page", () => {
  const page = readFileSync(new URL("../routes/$.tsx", import.meta.url), "utf8");
  const gate = page.slice(page.indexOf("function MissingPage"), page.indexOf("if (!booted)"));
  assert.match(gate, /documentIsWordmarkShell\(document\)/);
  assert.match(page, /if \(!booted\) return <PagesShell \/>/);
  assert.match(page, /hydration error #418/);
  assert.match(page, /This page is not on the shelf/);
});

test("a sitting matches the wordmark document before painting the lengths", () => {
  const page = readFileSync(new URL("../routes/shuffle.tsx", import.meta.url), "utf8");
  const gate = page.slice(page.indexOf("function ShufflePage"), page.indexOf("function ShuffleBody"));
  assert.match(gate, /documentIsWordmarkShell\(document\)/);
  assert.match(gate, /if \(!booted\) return <PagesShell \/>/);
  assert.match(gate, /hydration error #418/);
});

test("the reader matches the wordmark document before painting a breath", () => {
  const page = readFileSync(new URL("../routes/read.$workId.tsx", import.meta.url), "utf8");
  const gate = page.slice(page.indexOf("function ReadPage"), page.indexOf("function ReadBody"));
  assert.match(gate, /documentIsWordmarkShell\(document\)/);
  assert.match(gate, /if \(!booted\) return <PagesShell \/>/);
  assert.match(gate, /hydration error #418/);
  assert.match(page, /directShell && \(!hydrated \|\| work === undefined\)\) return <PagesShell \/>/);
});
