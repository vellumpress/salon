import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURED_CAROUSEL_IDS } from "./pitches.ts";
import {
  ADAPTED_BY_SALON_IDS,
  curatorialTrack,
  isAdaptedBySalon,
  NEXT_FEATURED_TRACK_IDS,
} from "./curatorial.ts";
import {
  ADAPTED_WORKS,
  CLASSIC_LOCAL_WORKS,
  featuredWorks,
  FULL_TEXT_WORKS,
  LOCAL_WORKS,
  withLocalBound,
} from "./full-pdf.ts";
import {
  FIRST_SESSION_RITUAL_IDS,
  RITUAL_LANES,
  RITUAL_PITCHES,
  type RitualLane,
} from "./rituals.ts";
import { SHELF, searchShelf, shelfWork } from "./shelf.ts";
import { isBoundLocal } from "./en-rights.ts";
import { placeFor } from "./places.ts";
import { readerIntro } from "../reader-intro.ts";
import type { Work } from "../literature.ts";

const LANE: Record<string, "unwind" | "before-sleep" | "waking-up"> = {
  "bliss-tokyo": "unwind",
  "masque-rio": "before-sleep",
  "the-pattern": "before-sleep",
  "garden-party-barcelona": "unwind",
  "boule-de-suif-istanbul": "unwind",
  "story-of-an-hour-buenos-aires": "before-sleep",
  "late-season": "unwind",
  "open-window-singapore": "waking-up",
  "miss-brill-adapted": "unwind",
  "the-nose-cape-town": "waking-up",
  "usher-prague": "before-sleep",
  "araby-seville": "before-sleep",
  "between-the-drop-and-the-water": "before-sleep",
  "prefer-not": "unwind",
};

const EXPECT = {
  "miss-brill-adapted": {
    title: "Katherine Mansfield, Miss Brill recast",
    opening: /^Miss Brill put on her coat the way other people put on a face/,
    last: /Menton kept casting itself without her/,
    place: { label: "Menton / French Riviera", region: "fr" },
    credit: /After Mansfield, Miss Brill, 1920/,
    scene: /river park/i,
  },
  "prefer-not": {
    title: "Herman Melville, Bartleby recast",
    opening: /^I am a man who believes in soft walls and quieter victories/,
    last: /a gentle workplace could always find a door/,
    place: { label: "New York", region: "us" },
    credit: /After Melville, Bartleby, 1853/,
    scene: /screen/i,
  },
  "late-season": {
    title: "Anton Chekhov, The Lady with the Dog recast",
    opening: /^Dmitri Gurov came to Yalta in September/,
    last: /harder to put down/,
    place: { label: "Yalta / Moscow", region: "ru" },
    credit: /After Chekhov, The Lady with the Dog, 1899/,
    scene: /off season/i,
  },
  "between-the-drop-and-the-water": {
    title: "Ambrose Bierce, An Occurrence at Owl Creek Bridge recast",
    opening: /^Peyton Farquhar stood on the edge of the condemned pier/,
    last: /let him go home/,
    place: { label: "Hudson River, New York", region: "us" },
    credit: /After Bierce, An Occurrence at Owl Creek Bridge, 1890/,
    scene: /pier/i,
  },
  "the-pattern": {
    title: "Charlotte Perkins Gilman, The Yellow Wallpaper recast",
    opening: /^John said the country would fix me/,
    last: /did not try to hold anyone in/,
    place: { label: "Hudson, New York", region: "us" },
    credit: /After Gilman, The Yellow Wallpaper, 1892/,
    scene: /wallpaper/i,
  },
  "bliss-tokyo": {
    title: "Katherine Mansfield, Bliss recast",
    opening: /^Haruka felt it in the elevator/,
    last: /pear tree look suddenly like stage dressing/,
    place: { label: "Tokyo", region: "jp" },
    credit: /After Mansfield, Bliss, 1918/,
    scene: /omotesando/i,
  },
  "open-window-singapore": {
    title: "Saki, The Open Window recast",
    opening: /^Adrian Tan arrived with letters of introduction/,
    last: /afternoon were still a simple thing/,
    place: { label: "Singapore", region: "sg" },
    credit: /After Saki, The Open Window, 1914/,
    scene: /veranda/i,
  },
  "story-of-an-hour-buenos-aires": {
    title: "Kate Chopin, The Story of an Hour recast",
    opening: /^They told her carefully/,
    last: /The key turned in the latch/,
    place: { label: "Buenos Aires", region: "ar" },
    credit: /After Chopin, The Story of an Hour, 1894/,
    scene: /recoleta/i,
  },
  "masque-rio": {
    title: "Edgar Allan Poe, The Masque of the Red Death recast",
    opening: /^While the fever moved through the favelas and the hospital corridors like a red rumor with teeth, Príncipe Otávio/,
    last: /changed genres without telling the cast/,
    place: { label: "Rio de Janeiro", region: "br" },
    credit: /After Poe, The Masque of the Red Death, 1842/,
    scene: /hillside|compound/i,
  },
  "boule-de-suif-istanbul": {
    title: "Guy de Maupassant, Boule de Suif recast",
    opening: /^The private van left/,
    last: /inconvenience that made endurance possible/,
    place: { label: "Istanbul", region: "tr" },
    credit: /After Maupassant, Boule de Suif, 1880/,
    scene: /van/i,
  },
  "the-nose-cape-town": {
    title: "Nikolai Gogol, The Nose recast",
    opening: /^Senior Assessor van Wyk/,
    last: /exact as a held breath/,
    place: { label: "Cape Town", region: "za" },
    credit: /After Gogol, The Nose, 1836/,
    scene: /long street/i,
  },
  "garden-party-barcelona": {
    title: "Katherine Mansfield, The Garden Party recast",
    opening: /^They were still deciding where the marquee should go/,
    last: /could not yet carry home/,
    place: { label: "Barcelona", region: "es" },
    credit: /After Mansfield, The Garden Party, 1922/,
    scene: /sarri[aà]|lawn/i,
  },
  "usher-prague": {
    title: "Edgar Allan Poe, The Fall of the House of Usher recast",
    opening: /^I received Radek Uher/,
    last: /share one death, and keep it/,
    place: { label: "Prague", region: "cz" },
    credit: /After Poe, The Fall of the House of Usher, 1839/,
    scene: /vltava/i,
  },
  "araby-seville": {
    title: "James Joyce, Araby recast",
    opening: /^North Richmond Street had been a blind street in Joyce/,
    last: /ordinary failure of wanting/,
    place: { label: "Seville", region: "es" },
    credit: /After Joyce, Araby, 1914/,
    scene: /pureza/i,
  },
} as const;

const CUT_SHORT_IDS = [
  "he-woke-changed",
  "a-coat-worthy-of-respect",
  "what-she-borrowed",
  "it-was-not-nervousness",
  "during-carnival",
  "what-we-sold",
  "happy-prince-hong-kong",
  "hunger-artist-milan",
  "queen-of-spades-paris",
  "decapitated-chicken-lisbon",
] as const;

const NOVEL_REMAKE_IDS = [
  "madame-bovary-tokyo",
  "dorian-gray-shanghai",
  "anna-karenina-milan",
  "jane-eyre-singapore",
  "pride-prejudice-buenos-aires",
  "dracula-istanbul",
  "crime-punishment-cape-town",
  "age-of-innocence-venice",
  "tess-lisbon",
  "scarlet-letter-kyoto",
  "wuthering-heights-rio",
] as const;

test("Adapted remakes are local sits with source credit, not locked recommend", () => {
  const unwind = RITUAL_LANES.find((lane) => lane.id === "unwind");
  const beforeSleep = RITUAL_LANES.find((lane) => lane.id === "before-sleep");
  const waking = RITUAL_LANES.find((lane) => lane.id === "waking-up");
  assert.ok(unwind);
  assert.ok(beforeSleep);
  assert.ok(waking);
  const lanes: Record<"unwind" | "before-sleep" | "waking-up", RitualLane> = {
    unwind,
    "before-sleep": beforeSleep,
    "waking-up": waking,
  };
  for (const id of ADAPTED_BY_SALON_IDS) {
    const want = EXPECT[id];
    const work = shelfWork(id);
    assert.ok(work, id);
    assert.equal(work.title, want.title, id);
    assert.equal(work.author, "tbr", id);
    assert.equal(work.year, 2026, id);
    assert.equal(work.local, true, id);
    assert.equal(work.gutenberg, undefined, id);
    assert.equal(isBoundLocal(work), true, id);
    assert.match(work.opening ?? "", want.opening, id);
    assert.equal(curatorialTrack(id), "adapted", id);
    assert.equal(FEATURED_CAROUSEL_IDS.includes(id), false, id);
    assert.equal((NEXT_FEATURED_TRACK_IDS as readonly string[]).includes(id), false, id);
    const lane = LANE[id];
    if (lane) {
      const home = lanes[lane];
      assert.ok(home.workIds.includes(id), `${id} ${lane}`);
      for (const [name, other] of Object.entries(lanes) as [
        "unwind" | "before-sleep" | "waking-up",
        RitualLane,
      ][]) {
        if (name === lane) continue;
        assert.equal(other.workIds.includes(id), false, `${id} not ${name}`);
      }
    } else {
      for (const [name, other] of Object.entries(lanes) as [
        "unwind" | "before-sleep" | "waking-up",
        RitualLane,
      ][]) {
        assert.equal(other.workIds.includes(id), false, `${id} not a timed sit in ${name}`);
      }
    }
    assert.deepEqual(placeFor(work), want.place, id);

    const copy = readerIntro({
      id: work.id,
      title: work.title,
      author: work.author,
      year: String(work.year),
      note: work.intro ?? "",
      minutes: work.minutes,
      cover: "",
      coverAlt: "",
      scenes: [],
      breaths: [],
    } satisfies Work);
    assert.match(copy, want.credit, `${id} intro`);
    assert.doesNotMatch(copy, /gutenberg|public domain|copyright|Featured/i, id);

    const packed = JSON.parse(
      readFileSync(new URL(`./openings/${id}.json`, import.meta.url), "utf8"),
    ) as { title: string; author: string; note?: string; scenes: { title: string }[]; breaths: { text: string }[] };
    const full = JSON.parse(
      readFileSync(new URL(`./texts/${id}.json`, import.meta.url), "utf8"),
    ) as { title: string; author: string; note?: string; breaths: { text: string }[] };
    assert.equal(packed.title, want.title, `${id} opening title`);
    assert.equal(full.title, want.title, `${id} text title`);
    assert.equal(packed.author, "tbr", `${id} opening byline`);
    assert.equal(full.author, "tbr", `${id} text byline`);
    const bindNote = [work.intro, packed.note, full.note, copy].filter(Boolean).join("\n");
    assert.doesNotMatch(bindNote, /\bSalon\b|\bVellum\b/, `${id} bind note`);
    assert.match(packed.scenes[0]?.title ?? "", want.scene, id);
    assert.match(packed.breaths[0]?.text ?? "", want.opening, id);
    assert.match(packed.breaths.at(-1)?.text ?? "", want.last, id);
    assert.equal(full.breaths.length, packed.breaths.length, `${id} full sit`);
    assert.equal(work.breaths, packed.breaths.length, `${id} shelf breaths`);
    const joined = packed.breaths.map((breath) => breath.text).join(" ");
    assert.doesNotMatch(joined, /project gutenberg|transcriber/i, id);
  }
});

test("Adapted remakes do not keep remake nicknames as the display title", () => {
  const banned = [
    "The Bench at Four",
    "Prefer Not",
    "Late Season",
    "Between the Drop and the Water",
    "He Woke Changed",
    "The Pattern",
    "A Coat Worthy of Respect",
    "What She Borrowed",
    "It Was Not Nervousness",
    "During Carnival",
    "What We Sold",
    "Bartleby, the Scrivener after",
    "Miss Brill after",
    "Bartleby after",
    "The Lady with the Dog after",
    "An Occurrence at Owl Creek Bridge after",
    "The Metamorphosis after",
    "The Yellow Wallpaper after",
    "The Overcoat after",
    "The Necklace after",
    "The Tell-Tale Heart after",
    "The Cask of Amontillado after",
    "The Gift of the Magi after",
    "The Silver Pear",
    "The Open Veranda",
    "The Hour Above Recoleta",
    "The Masque Above the Bay",
    "What the Van Required",
    "Gold Leaf Over Harbour",
    "The Fast in Brera",
    "The Nose on Long Street",
    "Three Cards in the Huitieme",
    "The Villa Above the Tagus",
    "Bliss after",
    "The Open Window after",
    "The Story of an Hour after",
    "The Masque of the Red Death after",
    "Boule de Suif after",
    "The Happy Prince after",
    "A Hunger Artist after",
    "The Nose after",
    "The Queen of Spades after",
    "The Decapitated Chicken after",
    "The Party in Sarrià",
    "The House Above the Vltava",
    "The Stall After Closing",
    "The Garden Party after",
    "The Fall of the House of Usher after",
    "Araby after",
    "The Ceiling Rectangle",
    "Ginza After Rain",
    "Fluorescent Honesty",
    "Madame Bovary after",
  ];
  for (const id of ADAPTED_BY_SALON_IDS) {
    const title = shelfWork(id)?.title ?? "";
    assert.ok(title.endsWith(" recast"), `${id} ends with recast`);
    assert.doesNotMatch(title, / after$/, `${id} not after`);
    assert.equal(banned.includes(title), false, `${id} ${title}`);
  }
});

test("classic Miss Brill collection stays on the shelf beside the remake", () => {
  const classic = SHELF.find((item) => item.id === "the-garden-party-and-other-stories");
  const remake = SHELF.find((item) => item.id === "miss-brill-adapted");
  assert.ok(classic);
  assert.ok(remake);
  assert.notEqual(classic!.id, remake!.id);
  assert.equal(remake!.title, "Katherine Mansfield, Miss Brill recast");
});

test("Locked recommend order stays the locked five titles", () => {
  assert.deepEqual(
    featuredWorks().map((item) => item.id),
    [...FEATURED_CAROUSEL_IDS],
  );
  assert.equal(featuredWorks().every((item) => !isAdaptedBySalon(item.id)), true);
});

test("homepage classics strip does not mix in Adapted remakes", () => {
  const adapted = new Set<string>(ADAPTED_BY_SALON_IDS);
  assert.deepEqual(
    ADAPTED_WORKS.map((item) => item.id),
    [...ADAPTED_BY_SALON_IDS],
  );
  assert.equal(
    CLASSIC_LOCAL_WORKS.some((item) => adapted.has(item.id)),
    false,
  );
  assert.ok(LOCAL_WORKS.some((item) => item.id === "miss-brill-adapted"));
  assert.ok(CLASSIC_LOCAL_WORKS.some((item) => item.id === "passing"));
  assert.ok(LOCAL_WORKS.some((item) => item.id === "the-pattern"));
  assert.ok(LOCAL_WORKS.some((item) => item.id === "he-woke-changed"));
  assert.equal(
    CLASSIC_LOCAL_WORKS.some((item) => item.author === "tbr" || item.author === "Salon"),
    false,
  );
  for (const id of NOVEL_REMAKE_IDS) {
    assert.equal(ADAPTED_WORKS.some((item) => item.id === id), false, id);
    assert.equal(CLASSIC_LOCAL_WORKS.some((item) => item.id === id), false, id);
  }
});

test("homepage search is local binds only — no Gutenberg-only dead ends", () => {
  const home = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
  assert.match(home, /useShelfSearch\("local"\)/);
  assert.doesNotMatch(home, /useShelfSearch\("fullPdf"\)/);

  // OPEN-FIX-2 language sweep: 42 non-English binds off (EN_OFF_READABLE_IDS).
  // pan-tadeusz stays on the shelf, so the pin is 1151; DONA-PERFECTA brings Doña Perfecta back (1152).
  // GOOSE-MAN adds the-goose-man (1153).
  // CLAY-ZANZIBAR adds two (1155); STEEL-FLEA adds the-steel-flea (1156).
  // HOLBERG-FJELD adds two (1158); AKSAKOV-ZEROMSKI adds two (1160); WALTER-PIETERSE adds one (1161).
  // FROTH adds one (1162).
  // MOBY-DICK adds one (1163).
  // MARIE-CLAIRE adds one (1164).
  // CRANFORD adds one (1165).
  // ANNALS adds one (1166).
  // DEEPHAVEN adds one (1167).
  // LANE-FIX drops the short Trooper slug; the full novel stays (1166).
  // PRECIOUS-BANE adds one (1167).
  // FRIENDSHIP-VILLAGE adds one (1168).
  // The partial Colonel's Dream leaves the shelf; the 419-minute book stays (1167).
  // Shelf dedupe retires 22 local duplicate rows; the keepers stay (1145).
  // ANNE adds one (1146); ARNE adds one more (1147).
  // GARMAN adds one (1148); LIE-SLAVES one more (1149); SERAO-FANTASY one more (1150);
  // GORKY-CONFESSION one more (1151).
  // DELEDDA-NOSTALGIA one more (1152).
  // CHEKHOV-SHOOTING-PARTY one more (1153).
  // SCHREINER-DREAMS one more (1154).
  // SIENKIEWICZ-LIFE-AND-DEATH one more (1155).
  // DUTT-BALLADS one more (1156).
  // SERBIAN-LYRICS one more (1157).
  // STANDING-RULE pull holds six off the live shelf (1151).
  // SEVEN-LEGENDS one more (1152).
  // LITTLE-BAREFOOT one more (1153).
  // BLUE-CASTLE one more (1154).
  // BAMBI one more (1155).
  // THE FOUR SEASONS one more (1156).
  // THE OLD WILLOW-TREE one more (1157).
  // FOUR-MEETINGS one more (1158).
  // AUTRES-TEMPS one more (1159).
  // ATHEISTS-MASS one more (1160).
  // HEADSWOMAN one more (1161).
  // PUTOIS one more (1162).
  // CHAIR one more (1163).
  // WALL one more (1164).
  // BRIC one more (1165).
  // COURTELINE one more (1166).
  // CHEKHOV one more (1167).
  // GABORIAU one more (1168).
  // TELESHOV one more (1169).
  // OYSTERS one more (1170).
  // CHAMELEON one more (1171).
  // BAD WEATHER one more (1172).
  // LUZY one more (1173).
  // FOLLY one more (1174).
  // BRAHMADAITYA one more (1175).
  // CORMORANTS one more (1176).
  // FATHER one more (1177).
  // HEDGEHOG one more (1178).
  // FRIEND one more (1179).
  // BRIGHT NIGHTS one more (1180).
  // SAILOR one more (1181).
  // NEIGHBOURS one more (1182).
  // SERVANTS one more (1183).
  // SPIDER one more (1184).
  // HONG one more (1185).
  // MISER one more (1186).
  // SHEEP one more (1187).
  // BINGO one more (1188).
  // DOMESTIC one more (1189).
  // THUNDER one more (1190).
  // WITHERED one more (1191).
  // THREE-Q one more (1192).
  // TIN-SOLDIER one more (1193).
  // BREMEN one more (1194).
  // DUN-COW one more (1195).
  // BARTLEBY one more (1196).
  assert.equal(LOCAL_WORKS.length, 1196);
  assert.ok(LOCAL_WORKS.every((item) => isBoundLocal(item)));
  assert.ok(FULL_TEXT_WORKS.length > LOCAL_WORKS.length);

  const nana = SHELF.find((item) => item.id === "nana");
  assert.ok(nana);
  assert.equal(isBoundLocal(nana), false);
  assert.ok(nana.gutenberg);
  assert.equal(
    withLocalBound(searchShelf("nana")).some((item) => item.id === "nana"),
    false,
  );

  assert.ok(
    withLocalBound(searchShelf("house of mirth")).some((item) => item.id === "the-house-of-mirth"),
  );
});

test("homepage Curated is the only curated block; Adapted stays a deep link", () => {
  const src = readFileSync(new URL("../../components/curated-strip.tsx", import.meta.url), "utf8");
  const mix = readFileSync(new URL("../../components/daily-mix.ts", import.meta.url), "utf8");
  const door = readFileSync(new URL("../../components/door-carousel.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
  const lane = readFileSync(new URL("../../routes/adapted.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

  assert.match(`${src}\n${door}`, /to=["']\/curated["']/);
  assert.match(mix, /homeMixRows/);
  assert.doesNotMatch(src, /to=["']\/adapted["']/);
  assert.doesNotMatch(src, /STRIP_DRIFT|stripDriftDelta|stripItems|adapted-scroller/);
  assert.doesNotMatch(src, /to=["']\/read\/\$workId["']/);
  assert.doesNotMatch(src, /FEATURED_CAROUSEL|NEXT_FEATURED|CLASSIC_LOCAL_WORKS|ADAPTED_WORKS/);
  assert.doesNotMatch(home, /FeaturedStrip|featured-strip|cell-featured|AdaptedStrip|NextStrip/);
  assert.doesNotMatch(home, /\bFeatured\b|\bAdapted\b/);
  assert.match(home, /to="\/curated"/);
  assert.match(home, /to="\/rituals"/);
  assert.match(home, /to="\/together"/);
  assert.doesNotMatch(css, /\.cell-featured|\.featured-kicker/);
  assert.match(lane, /ADAPTED_WORKS/);
  assert.match(lane, /to=["']\/read\/\$workId["']/);
  assert.doesNotMatch(lane, /FEATURED_CAROUSEL|stripDriftDelta|adapted-scroller|\bFeatured\b/);
  assert.doesNotMatch(src, /\bFeatured\b/);
  assert.doesNotMatch(css, /\.adapted-scroller/);
});

function listSource(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSource(path));
    else if (/\.(tsx|ts)$/.test(entry.name)) out.push(path);
  }
  return out;
}

function withoutComments(src: string) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

test("routes and components have no reader-facing Featured label", () => {
  const here = fileURLToPath(new URL("../..", import.meta.url));
  const hits: string[] = [];
  for (const folder of ["routes", "components"]) {
    for (const file of listSource(join(here, folder))) {
      const code = withoutComments(readFileSync(file, "utf8"));
      const quoted = [...code.matchAll(/(["'`])(?:\\.|(?!\1)[\s\S])*?\1/g)].map((m) => m[0]);
      const jsx = [...code.matchAll(/>([^<{]{1,200})</g)].map((m) => m[1] ?? "");
      for (const chunk of [...quoted, ...jsx]) {
        if (/\bFeatured(?:-track)?\b|\bFEATURED\b/.test(chunk)) {
          hits.push(`${file.slice(here.length + 1)}: ${chunk.trim().slice(0, 100)}`);
        }
      }
    }
  }
  assert.deepEqual(hits, []);
});

test("novel-length Adapted remakes are off the live shelf", () => {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const archive = join(here, "off-shelf", "novel-remakes");
  const classics: Record<string, { id: string; title: string }> = {
    "madame-bovary-tokyo": { id: "bovary", title: "Madame Bovary" },
    "dorian-gray-shanghai": { id: "picture-of-dorian-gray", title: "The Picture of Dorian Gray" },
    "anna-karenina-milan": { id: "anna", title: "Anna Karenina" },
    "dracula-istanbul": { id: "dracula", title: "Dracula" },
    "crime-punishment-cape-town": { id: "crime-and-punishment", title: "Crime and Punishment" },
    "age-of-innocence-venice": { id: "the-age-of-innocence", title: "The Age of Innocence" },
  };
  assert.equal(NOVEL_REMAKE_IDS.length, 11);
  for (const id of NOVEL_REMAKE_IDS) {
    assert.equal(shelfWork(id), undefined, id);
    assert.equal(isAdaptedBySalon(id), false, id);
    assert.notEqual(curatorialTrack(id), "adapted", id);
    assert.notEqual(curatorialTrack(id), "featured", id);
    assert.equal(FEATURED_CAROUSEL_IDS.includes(id), false, id);
    assert.equal((NEXT_FEATURED_TRACK_IDS as readonly string[]).includes(id), false, id);
    assert.equal((FIRST_SESSION_RITUAL_IDS as readonly string[]).includes(id), false, id);
    assert.equal(ADAPTED_WORKS.some((item) => item.id === id), false, id);
    assert.equal(LOCAL_WORKS.some((item) => item.id === id), false, id);
    assert.equal(id in RITUAL_PITCHES, false, id);
    for (const lane of RITUAL_LANES) {
      assert.equal(lane.workIds.includes(id), false, `${id} ${lane.id}`);
    }
    for (const kind of ["texts", "openings"] as const) {
      assert.equal(existsSync(join(here, kind, `${id}.json`)), false, `${kind}/${id}`);
      assert.equal(existsSync(join(archive, kind, `${id}.json`)), true, `archive ${kind}/${id}`);
    }
    const classic = classics[id];
    if (classic) {
      const source = SHELF.find((item) => item.id === classic.id);
      assert.ok(source, classic.id);
      assert.equal(source!.title, classic.title);
    }
  }
});

test("Adapted remakes are whole stories — never waking/unwind/before-sleep siblings", () => {
  const sitSuffix = /-(waking|unwind|before-sleep)$/;
  assert.deepEqual(
    ADAPTED_BY_SALON_IDS.filter((id) => sitSuffix.test(id)),
    [],
  );
  assert.equal(ADAPTED_BY_SALON_IDS.length, 14);
  const titles = ADAPTED_BY_SALON_IDS.map((id) => {
    const work = shelfWork(id);
    assert.ok(work, id);
    return work!.title;
  });
  assert.equal(new Set(titles).size, titles.length, "one remake title = one id");

  const here = fileURLToPath(new URL(".", import.meta.url));
  for (const id of ADAPTED_BY_SALON_IDS) {
    for (const suffix of ["waking", "unwind", "before-sleep"] as const) {
      const sibling = `${id}-${suffix}`;
      assert.equal(isAdaptedBySalon(sibling), false, sibling);
      assert.equal(shelfWork(sibling), undefined, sibling);
      assert.equal(existsSync(join(here, "openings", `${sibling}.json`)), false, sibling);
      assert.equal(existsSync(join(here, "texts", `${sibling}.json`)), false, sibling);
    }
  }
  for (const lane of RITUAL_LANES) {
    const spliced = lane.workIds.filter(
      (id) => isAdaptedBySalon(id) && sitSuffix.test(id),
    );
    assert.deepEqual(spliced, [], lane.id);
  }

  const shortRemakes = [
    "prefer-not",
    "bliss-tokyo",
    "masque-rio",
    "the-pattern",
    "garden-party-barcelona",
    "boule-de-suif-istanbul",
    "story-of-an-hour-buenos-aires",
    "late-season",
    "open-window-singapore",
    "miss-brill-adapted",
    "the-nose-cape-town",
    "usher-prague",
    "araby-seville",
    "between-the-drop-and-the-water",
  ] as const;
  assert.deepEqual([...ADAPTED_BY_SALON_IDS], [...shortRemakes]);
  for (const id of shortRemakes) {
    assert.ok(LANE[id], `${id} stays one whole remake on a ritual lane`);
    assert.equal(sitSuffix.test(id), false, id);
  }
  for (const id of NOVEL_REMAKE_IDS) {
    assert.equal(isAdaptedBySalon(id), false, id);
    assert.equal(LANE[id], undefined, `${id} is not a timed sit`);
    assert.equal(sitSuffix.test(id), false, id);
  }
});

test("FINAL LOCK KEEP 14 is live Adapted; CUT shorts and uninvented remakes stay off", () => {
  const uninvented = [
    "the-kiss-nice",
    "jewels-monaco",
    "nightingale-vienna",
    "rappaccini-florence",
    "tobermory-rome",
    "miss-brill-remake",
  ] as const;
  assert.equal(ADAPTED_WORKS.length, 14);
  assert.deepEqual(
    ADAPTED_WORKS.map((item) => item.id),
    [...ADAPTED_BY_SALON_IDS],
  );
  for (const id of CUT_SHORT_IDS) {
    assert.equal(isAdaptedBySalon(id), false, id);
    assert.notEqual(curatorialTrack(id), "adapted", id);
    assert.notEqual(curatorialTrack(id), "featured", id);
    assert.equal(FEATURED_CAROUSEL_IDS.includes(id), false, id);
    assert.equal(ADAPTED_WORKS.some((item) => item.id === id), false, id);
    assert.equal(CLASSIC_LOCAL_WORKS.some((item) => item.id === id), false, id);
    assert.equal(id in RITUAL_PITCHES, false, `${id} leftover ritual pitch`);
    for (const lane of RITUAL_LANES) {
      assert.equal(lane.workIds.includes(id), false, `${id} ${lane.id}`);
    }
  }
  for (const id of uninvented) {
    assert.equal(isAdaptedBySalon(id), false, id);
    assert.equal(shelfWork(id), undefined, id);
    assert.equal(ADAPTED_WORKS.some((item) => item.id === id), false, id);
  }
  assert.equal(isAdaptedBySalon("miss-brill-adapted"), true);
  assert.equal(shelfWork("miss-brill-adapted")?.title, "Katherine Mansfield, Miss Brill recast");
});

test("glam-10 remakes use Mira city reseats, not raw Gutenberg extracts", () => {
  const bliss = readFileSync(new URL("./texts/bliss-tokyo.json", import.meta.url), "utf8");
  const framton = readFileSync(new URL("./texts/open-window-singapore.json", import.meta.url), "utf8");
  const louise = readFileSync(
    new URL("./texts/story-of-an-hour-buenos-aires.json", import.meta.url),
    "utf8",
  );
  assert.match(bliss, /Omotesando/);
  assert.match(bliss, /Haruka/);
  assert.match(framton, /Bukit Timah/);
  assert.match(framton, /Adrian Tan/);
  assert.match(louise, /Recoleta/);
  assert.match(louise, /Luisa|Bernardo/);
  assert.doesNotMatch(bliss, /Although Bertha Young was thirty/);
  assert.doesNotMatch(bliss, /Bertha felt it in the elevator/);
  assert.doesNotMatch(framton, /My aunt will be down presently, Mr. Nuttel/);
  assert.doesNotMatch(framton, /Framton Nuttel arrived/);
  assert.doesNotMatch(louise, /Knowing that Mrs. Mallard was afflicted/);
});

test("KEEP-14 new remakes use Mira city reseats, not raw source extracts", () => {
  const garden = readFileSync(new URL("./texts/garden-party-barcelona.json", import.meta.url), "utf8");
  const usher = readFileSync(new URL("./texts/usher-prague.json", import.meta.url), "utf8");
  const araby = readFileSync(new URL("./texts/araby-seville.json", import.meta.url), "utf8");
  assert.match(garden, /Sarrià|Sarria/);
  assert.match(garden, /Laura|Sra\. Serra/);
  assert.match(usher, /Vltava/);
  assert.match(usher, /Radek Uher|Magdalena/);
  assert.match(araby, /Triana|Calle Pureza/);
  assert.match(araby, /Moreno/);
  assert.doesNotMatch(garden, /And after all the weather was ideal/);
  assert.doesNotMatch(usher, /During the whole of a dull, dark, and soundless day/);
  assert.doesNotMatch(araby, /North Richmond Street, being blind, was a quiet street/);
});

test("batch-2 remakes use Mira open-ats, not raw keep-as-is extracts", () => {
  const gregor = readFileSync(new URL("./texts/he-woke-changed.json", import.meta.url), "utf8");
  const pattern = readFileSync(new URL("./texts/the-pattern.json", import.meta.url), "utf8");
  const nerve = readFileSync(new URL("./texts/it-was-not-nervousness.json", import.meta.url), "utf8");
  assert.doesNotMatch(gregor, /When Gregor Samsa woke one morning/);
  assert.doesNotMatch(gregor, /transformed in his bed/);
  assert.match(gregor, /would not fit under the covers/);
  assert.match(pattern, /locked gate/);
  assert.match(nerve, /Roosevelt/);
});
