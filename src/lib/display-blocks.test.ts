import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { shelfWork } from "./catalog/shelf.ts";
import {
  displayKindForForm,
  packDisplayBlocks,
  phoneBlockLimit,
  phoneLineMeasure,
  resolveDisplayBlocks,
  unmeasuredBlocks,
  VIEWPORT_BLOCK_FRACTION,
  type DisplayMetrics,
} from "./display-blocks.ts";
import { interiorQuoteBreaks, legacyInteriorQuoteBreaks, quoteIntervals, sentenceSpans, splitSentences } from "./sentences.ts";

function breathById(id: string, breathId: string) {
  const work = JSON.parse(
    readFileSync(new URL(`./catalog/texts/${id}.json`, import.meta.url), "utf8"),
  ) as { breaths: { id: string; text: string }[] };
  const found = work.breaths.find((item) => item.id === breathId);
  if (!found) throw new Error(`${id} ${breathId} missing`);
  return found.text;
}

/** Verse repros follow the stanza. A poetry rebind moves breath ids. */
const VERSE_REPROS = [
  ["a-shropshire-lad", "Oh, look in my eyes"],
  ["leaves-of-grass", "Then falter not O book"],
] as const;

function breathByText(id: string, opening: string) {
  const work = JSON.parse(
    readFileSync(new URL(`./catalog/texts/${id}.json`, import.meta.url), "utf8"),
  ) as { breaths: { id: string; text: string }[] };
  const found = work.breaths.filter((item) => item.text.includes(opening));
  if (found.length !== 1) throw new Error(`${id} ${opening}: ${found.length} breaths`);
  return found[0]!.text;
}

function parts(text: string) {
  return sentenceSpans(text).map((span) => text.slice(span.start, span.end));
}

function recoverSpeech(blocks: { text: string }[], speaker: string) {
  const prefix = `${speaker}: `;
  return blocks
    .map((block, index) => {
      if (index === 0) return block.text;
      assert.ok(block.text.startsWith(prefix), block.text.slice(0, 40));
      return block.text.slice(prefix.length);
    })
    .join("");
}

function loadBreath(id: string, index: number) {
  const work = JSON.parse(
    readFileSync(new URL(`./catalog/texts/${id}.json`, import.meta.url), "utf8"),
  ) as { breaths: { text: string }[] };
  return work.breaths[index]?.text ?? "";
}

/** Phone column: 29.5 characters a line, 29px a line, third of 844. */
function lineMeasure(text: string) {
  return phoneLineMeasure(text);
}

const PHONE_THIRD = phoneBlockLimit(844);

/** True when every sentence boundary in the block sits inside a quotation that itself fits. */
function heldQuoteOnly(text: string, limit = PHONE_THIRD) {
  const spans = sentenceSpans(text, "in-quotes");
  if (spans.length <= 1) return true;
  const fitting = quoteIntervals(text).filter((range) => lineMeasure(text.slice(range.start, range.end)) <= limit);
  for (let i = 0; i < spans.length - 1; i += 1) {
    const boundary = spans[i]!.end;
    if (!fitting.some((range) => range.start < boundary && range.end > boundary)) return false;
  }
  return true;
}

/** A block may pass the limit when every sentence join sits inside a quotation that itself fits. */
function overLimitAllowed(text: string, limit = PHONE_THIRD): boolean {
  return heldQuoteOnly(text, limit);
}

function assertPacked(text: string, limit = PHONE_THIRD) {
  const blocks = packDisplayBlocks(text, lineMeasure, limit);
  assert.equal(blocks.map((block) => block.text).join(""), text);
  for (const block of blocks) {
    assert.ok(block.sentences >= 1);
    if (block.sentences > 1 && lineMeasure(block.text) > limit) {
      assert.ok(
        overLimitAllowed(block.text, limit),
        `multi-sentence block measured ${lineMeasure(block.text)} over ${limit}: ${block.text.slice(0, 80)}`,
      );
    }
  }
  return blocks;
}

test("sentence slices join back to the original characters", () => {
  const samples = [
    loadBreath("moby-dick", 0),
    loadBreath("the-price-of-love", 0),
    "I met Mr. Smith in town. He waved.",
    "Call me Ishmael.",
    "No. 12 stood open. She went in.",
    "",
  ];
  for (const text of samples) {
    const spans = sentenceSpans(text);
    assert.equal(spans.map((span) => text.slice(span.start, span.end)).join(""), text);
    for (let i = 1; i < spans.length; i += 1) {
      assert.equal(spans[i]?.start, spans[i - 1]?.end);
    }
  }
});

test("Mr. and No. 12 stay inside the sentence they belong to", () => {
  const mister = sentenceSpans("I met Mr. Smith in town. He waved.");
  assert.equal(mister.length, 2);
  assert.equal("I met Mr. Smith in town.".slice(0), "I met Mr. Smith in town.");
  assert.match("I met Mr. Smith in town. He waved.".slice(mister[0]!.start, mister[0]!.end), /Mr\. Smith/);
  const number = sentenceSpans("No. 12 stood open. She went in.");
  assert.equal(number.length, 2);
  assert.match("No. 12 stood open. She went in.".slice(number[0]!.start, number[0]!.end), /No\. 12/);
});

test("a paragraph taller than a third of the phone splits only at sentences", () => {
  const moby = loadBreath("moby-dick", 0);
  const fleck = loadBreath("the-price-of-love", 0);
  for (const text of [moby, fleck]) {
    assert.ok(lineMeasure(text) > PHONE_THIRD);
    const blocks = assertPacked(text);
    assert.ok(blocks.length > 1, "long paragraph stayed one block");
    assert.ok(blocks.some((block) => block.sentences >= 1));
  }
});

test("one sentence taller than a third stays a single block", () => {
  const text = `${"word ".repeat(400)}end.`;
  assert.equal(sentenceSpans(text).length, 1);
  assert.ok(lineMeasure(text) > PHONE_THIRD);
  const blocks = assertPacked(text);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]?.sentences, 1);
  assert.equal(blocks[0]?.text, text);
});

test("a short paragraph is left whole", () => {
  const text = "Call me Ishmael. The sea was calm.";
  const blocks = assertPacked(text);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]?.text, text);
});

test("an unmeasured paragraph uses the same chunks as the phone estimate", () => {
  const text = loadBreath("moby-dick", 0);
  const blocks = unmeasuredBlocks(text);
  const fitted = packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD);
  assert.deepEqual(blocks, fitted);
  assert.equal(blocks.map((block) => block.text).join(""), text);
  assert.ok(blocks.length < sentenceSpans(text).length);
  for (const block of blocks) assert.doesNotMatch(block.text, /^\s/);
});

test("the block limit is one third of the viewport", () => {
  assert.equal(VIEWPORT_BLOCK_FRACTION, 1 / 3);
  assert.equal(PHONE_THIRD, 281);
});

test("a split block does not open on a space", () => {
  const text = "Alpha went home. Bravo stayed out. Charlie left at dawn.";
  const slices = parts(text);
  assert.ok(slices.length >= 3);
  for (const slice of slices) assert.doesNotMatch(slice, /^\s/);
  assert.equal(slices.join(""), text);
  const blocks = packDisplayBlocks(text, () => 400, 1);
  assert.ok(blocks.length >= 3);
  for (const block of blocks) assert.doesNotMatch(block.text, /^\s/);
  assert.equal(blocks.map((block) => block.text).join(""), text);
});

test("a period inside an open quote is not a sentence break", () => {
  const closed = "He said “Go.” Then he left. She smiled.";
  const closedParts = parts(closed);
  assert.deepEqual(closedParts, ["He said “Go.” ", "Then he left. ", "She smiled."]);

  const held = "She whispered “Go. Then stay.” He nodded. She left.";
  const heldParts = parts(held);
  assert.equal(heldParts.length, 3);
  assert.match(heldParts[0] ?? "", /Go\. Then stay\./);
  assert.doesNotMatch(heldParts[1] ?? "", /^\s/);

  const inches = 'He stood 6" tall in the room. Then he left the hall.';
  assert.equal(parts(inches).length, 2);
});

test("moby-dick s3-32 keeps the landlord's quote in one piece", () => {
  const text = breathById("moby-dick", "s3-32");
  const slices = parts(text);
  assert.equal(slices.length, 2);
  assert.match(slices[0] ?? "", /comprehension\.\s*$/);
  assert.match(slices[1] ?? "", /worm\. But to-night/);
  assert.match(slices[1] ?? "", /sell his head\.”$/);
  for (const slice of slices) assert.doesNotMatch(slice, /^\s/);
  const blocks = assertPacked(text);
  assert.ok(blocks.length >= 1);
  for (const block of blocks) assert.doesNotMatch(block.text, /^\s/);
});

test("moby-dick s3-6 does not break the harpooneer's question", () => {
  const text = breathById("moby-dick", "s3-6");
  const slices = parts(text);
  assert.equal(slices.length, 3);
  assert.match(slices[0] ?? "", /skrimshander\*\.\s*$/);
  assert.match(slices[1] ?? "", /unoccupied\.\s*$/);
  assert.match(slices[2] ?? "", /have ye\? I s’pose/);
  assert.match(slices[2] ?? "", /sort of thing\.”$/);
  for (const slice of slices) assert.doesNotMatch(slice, /^\s/);
  assertPacked(text);
});

test("cranford s0-14 keeps Captain Brown's advice inside the quote", () => {
  const text = breathById("cranford", "s0-14");
  const slices = parts(text);
  const advice = slices.find((slice) => slice.includes("Get her a flannel"));
  assert.ok(advice, "the flannel speech was not one slice");
  assert.match(advice ?? "", /alive\. But my advice/);
  assert.match(advice ?? "", /at once\.”$/);
  for (const slice of slices) assert.doesNotMatch(slice, /^\s/);
  assertPacked(text);
});

test("cranford s2-4 breaks the letter at sentence ends inside the quote", () => {
  const text = breathById("cranford", "s2-4");
  assert.equal(sentenceSpans(text).length, 1);
  assert.ok(sentenceSpans(text, "in-quotes").length > 1);
  assert.ok(lineMeasure(text) > PHONE_THIRD);
  // These are the character estimate, 29px times ceil(chars / 29.5).
  // Cormorant on a 390-wide WebKit column paints the two 377px sentences under the third.
  const estimated = sentenceSpans(text, "in-quotes").map((span) => lineMeasure(text.slice(span.start, span.end)));
  assert.deepEqual(estimated, [232, 116, 261, 261, 377, 232, 377, 58]);
  const blocks = assertPacked(text);
  assert.ok(blocks.length > 1);
  assert.equal(blocks.map((block) => block.text).join(""), text);
  assert.deepEqual(unmeasuredBlocks(text), blocks);
  const mundane = blocks.filter((block) => block.text.includes("mundane failings"));
  assert.equal(mundane.length, 1);
  assert.doesNotMatch(mundane[0]?.text ?? "", /British aristocracy/);
  assert.equal(mundane[0]?.sentences, 1);
  const aristocracy = blocks.find((block) => block.text.includes("British aristocracy"));
  assert.ok(aristocracy);
  assert.doesNotMatch(aristocracy?.text ?? "", /mundane failings/);
  assert.ok(blocks.every((block) => block.sentences >= 1));
  assert.equal(
    blocks.reduce((sum, block) => sum + block.sentences, 0),
    sentenceSpans(text, "in-quotes").length,
  );
  const tail = blocks[blocks.length - 1]?.text ?? "";
  assert.match(tail, /mundane failings/);
  assert.ok(lineMeasure(tail) < PHONE_THIRD / 3, "the short tail stays separate when merging would pass the third");
});

test("a quotation that fits is not cut, and a short tail folds upward", () => {
  const limit = PHONE_THIRD;
  const tailMin = limit / 3;
  for (const [id, breathId, needle] of [
    ["cranford", "s0-14", "kill the poor creature at once"],
    ["cranford", "s2-17", "Come in—come to my sister"],
    ["cranford", "s2-36", "He knows now how you loved him"],
  ] as const) {
    const text = breathById(id, breathId);
    const quote = quoteIntervals(text).find((range) => text.slice(range.start, range.end).includes(needle));
    assert.ok(quote, `${breathId} quote missing`);
    assert.ok(lineMeasure(text.slice(quote.start, quote.end)) <= limit, `${breathId} quote itself exceeds the third`);
    const blocks = assertPacked(text);
    const holding = blocks.filter((block) => block.text.includes(needle));
    assert.equal(holding.length, 1, `${breathId} split a quotation that fits`);
    assert.match(holding[0]?.text ?? "", /alive\.|Come in|loved him/u);
    if (breathId === "s0-14") {
      assert.match(holding[0]?.text ?? "", /alive\. But my advice is, kill the poor creature at once/);
    }
  }
  const stub = "123456789012345678901234567890. 1234567.";
  const measured = new Map<string, number>([
    ["123456789012345678901234567890. ", 240],
    ["1234567.", 40],
    ["123456789012345678901234567890. 1234567.", 280],
  ]);
  const folded = packDisplayBlocks(stub, (sample) => measured.get(sample) ?? 999, limit);
  assert.equal(folded.length, 1, "a 40px tail folds into the block above");
  const wide = "AAAAAAAAAA. BBBBBBBBBB. CCCCC.";
  const wideMeasure = new Map<string, number>([
    ["AAAAAAAAAA. ", 200],
    ["BBBBBBBBBB. ", 70],
    ["CCCCC.", 40],
    ["AAAAAAAAAA. BBBBBBBBBB. ", 270],
    ["BBBBBBBBBB. CCCCC.", 110],
    ["AAAAAAAAAA. BBBBBBBBBB. CCCCC.", 310],
  ]);
  const rebalanced = packDisplayBlocks(wide, (sample) => wideMeasure.get(sample) ?? 999, limit);
  assert.equal(rebalanced.length, 2);
  assert.ok((wideMeasure.get(rebalanced[1]?.text ?? "") ?? 0) >= tailMin);
  assert.ok((wideMeasure.get(rebalanced[1]?.text ?? "") ?? 0) <= limit);
  assert.match(rebalanced[1]?.text ?? "", /^BBBBBBBBBB\. CCCCC\./);
  const stuck = "SENTENCE. STUB.";
  const stuckMeasure = new Map<string, number>([
    ["SENTENCE. ", 264],
    ["STUB.", 59],
    ["SENTENCE. STUB.", 323],
  ]);
  const keptTail = packDisplayBlocks(stuck, (sample) => stuckMeasure.get(sample) ?? 999, limit);
  assert.equal(keptTail.length, 2, "a 59px stub stays separate when the merge would be 323px");
  assert.equal(keptTail[0]?.text, "SENTENCE. ");
  assert.equal(keptTail[1]?.text, "STUB.");
  assert.deepEqual(
    keptTail.map((block) => block.sentences),
    [1, 1],
  );
  const kept = "LEFTSIDE. RIGHTSIDE.";
  const keptMeasure = new Map<string, number>([
    ["LEFTSIDE. ", 200],
    ["RIGHTSIDE.", 150],
    ["LEFTSIDE. RIGHTSIDE.", 350],
  ]);
  const apart = packDisplayBlocks(kept, (sample) => keptMeasure.get(sample) ?? 999, limit);
  assert.equal(apart.length, 2, "a block already past the stub line stays on its own");
  const moby = breathById("moby-dick", "s46-1");
  const mobyBlocks = assertPacked(moby);
  const tall = mobyBlocks.filter((block) => block.sentences === 1 && lineMeasure(block.text) > limit);
  assert.ok(tall.length >= 2, "the two long Moby sentences stay whole");
  assert.ok(tall.some((block) => lineMeasure(block.text) > 500));
  assert.ok(tall.some((block) => lineMeasure(block.text) > 400 && lineMeasure(block.text) < 500));
});

test("poetry stays one block", () => {
  for (const [id, opening] of VERSE_REPROS) {
    const text = breathByText(id, opening);
    // The rebind keeps line breaks as " / ", which sentenceSpans reads as one span; count marks on the joined lines.
    assert.ok(sentenceSpans(text.replaceAll(" / ", " ")).length > 1, `${id} ${opening} has no sentence marks`);
    const blocks = packDisplayBlocks(text, lineMeasure, 40, "verse");
    assert.equal(blocks.length, 1, id);
    assert.equal(blocks[0]?.sentences, 1);
    assert.equal(blocks[0]?.text, text);
    const cold = unmeasuredBlocks(text, "verse");
    assert.equal(cold.length, 1);
    assert.equal(cold[0]?.text, text);
    assert.ok(lineMeasure(text) > 40);
  }
});

test("a play speech repeats the speaker on every block", () => {
  const cases = [
    ["the-father", "s0-51", "Captain"],
    ["the-little-clay-cart", "s2-1", "Maitreya"],
    ["the-little-clay-cart", "s1-30", "Director"],
  ] as const;
  for (const [id, breathId, speaker] of cases) {
    const text = breathById(id, breathId);
    const blocks = packDisplayBlocks(text, lineMeasure, 70, "speech");
    assert.ok(blocks.length > 1, `${id} ${breathId} did not split`);
    for (const block of blocks) {
      assert.match(block.text, new RegExp(`^${speaker}: `));
      assert.doesNotMatch(block.text, /^\s/);
    }
    assert.equal(recoverSpeech(blocks, speaker), text);
    const cold = unmeasuredBlocks(text, "speech");
    assert.deepEqual(cold, packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD, "speech"));
    assert.ok(cold.length > 1, `${id} ${breathId} unmeasured stayed whole`);
    for (const block of cold) {
      assert.match(block.text, new RegExp(`^${speaker}: `));
      assert.doesNotMatch(block.text, /^\s/);
    }
    assert.equal(recoverSpeech(cold, speaker), text);
  }
  const maitreya = breathById("the-little-clay-cart", "s2-1");
  const busy = parts(maitreya).find((slice) => slice.includes("other Brahman"));
  assert.match(busy ?? "", /Brahman\. I am busy\./);
  const note = "Note: Keep this remark aside. It has another sentence. And a third one besides.";
  const notes = packDisplayBlocks(note, () => 400, 1, "speech");
  assert.ok(notes.length > 1);
  assert.match(notes[0]?.text ?? "", /^Note: /);
  assert.doesNotMatch(notes[1]?.text ?? "", /^Note: /);
});

const NESTED_QUOTE =
  "He leaned back. “My father used to say to me, ‘Never lend money to a friend. You will lose the money. You will lose the friend. And worst of all you will lose your good opinion of yourself.’ I did not listen to him, of course. Nobody listens to fathers. That is what fathers are for, I suppose, to be ignored until it is too late to matter.” He laughed.";

const NESTED_STRAIGHT =
  "He leaned back. \"My father used to say to me, 'Never lend money to a friend. You will lose the money. You will lose the friend. And worst of all you will lose your good opinion of yourself.' I did not listen to him, of course. Nobody listens to fathers. That is what fathers are for, I suppose, to be ignored until it is too late to matter.\" He laughed.";

test("the phone estimate is a third of 844 at 29.5 characters a line", () => {
  assert.equal(PHONE_THIRD, 281);
  assert.equal(phoneLineMeasure("n".repeat(29)), 29);
  assert.equal(phoneLineMeasure("n".repeat(30)), 58);
});

test("a closer glued to a period still ends the sentence", () => {
  for (const text of [
    'Finished." Then she left. He sat.',
    "Finished.” Then she left. He sat.",
    "Finished.’ Then she left. He sat.",
    "Wait... Then he left. He sat.",
    "What?! He ran. She stayed.",
    "A. B. Smith came home. He sat.",
  ]) {
    const slices = parts(text);
    assert.ok(slices.length >= 2, `${text} -> ${slices.join(" | ")}`);
    assert.match(slices[0] ?? "", /(?:Finished|Wait|What|Smith)/);
    assert.doesNotMatch(slices[0] ?? "", /Then she left|He ran|He sat/);
  }
});

test("Mr. Mrs. Dr. and St. do not end a sentence, in or out of quotes", () => {
  const outside = [
    "I met Mrs. Reed in town. She waved.",
    "I met Dr. Reed in town. She waved.",
    "I met St. Paul from the train. She waved.",
    "I met Mr. Smith in town. He waved.",
  ];
  for (const text of outside) {
    const slices = parts(text);
    assert.equal(slices.length, 2, text);
    assert.match(slices[0] ?? "", /(?:Mr|Mrs|Dr|St)\. \p{L}/u);
    assert.doesNotMatch(slices[0] ?? "", /(?:Mr|Mrs|Dr|St)\.\s*$/);
  }
  const inside = [
    "She said “Mrs. Reed is here. Come in.” He nodded.",
    "She said “Dr. Reed is here. Come in.” He nodded.",
    "She said “St. Paul is far. Come in.” He nodded.",
    "She said “Mr. Home is here. Come in.” He nodded.",
    "Ask “Mr.” Home about the door. Then leave.",
    "Ask “Mrs.” Reed about the door. Then leave.",
    "Ask “Dr.” Reed about the door. Then leave.",
    "Ask “St.” Paul about the door. Then leave.",
  ];
  for (const text of inside) {
    assert.equal(interiorQuoteBreaks(text), 0, text);
    const held = parts(text).find((slice) => /(?:Mr|Mrs|Dr|St)\./.test(slice));
    assert.ok(held, text);
    assert.match(held ?? "", /(?:Mr|Mrs|Dr|St)\.(?:”|\s+\p{L})/u);
    assert.doesNotMatch(held ?? "", /(?:Mr|Mrs|Dr|St)\.\s*$/);
  }
  const villette = breathById("villette", "s0-32");
  assert.ok(legacyInteriorQuoteBreaks(villette) > 0);
  assert.equal(interiorQuoteBreaks(villette), 0);
  const home = parts(villette).find((slice) => slice.includes("Mr."));
  assert.match(home ?? "", /Mr\. Home/);
  assert.doesNotMatch(home ?? "", /Mr\.\s*$/);
  const blocks = assertPacked(villette);
  for (const block of blocks) assert.doesNotMatch(block.text, /^\s/);
  const bound = splitSentences("See “Mr. Home today. He left the room.");
  assert.ok(bound.some((chunk) => /Mr\.$/.test(chunk)));
});

test("a title joined to the previous word by a dash is not a sentence end", () => {
  const joined = [
    "He waited—Mr. Home came in.",
    "He waited–Mr. Home came in.",
    "He waited--Mr. Home came in.",
  ];
  for (const text of joined) {
    for (const mode of ["closed", "in-quotes"] as const) {
      const spans = sentenceSpans(text, mode);
      const slices = spans.map((span) => text.slice(span.start, span.end));
      assert.equal(slices.length, 1, `${mode} ${text}`);
      assert.equal(slices.join(""), text);
      assert.match(slices[0] ?? "", /Mr\. Home/);
    }
  }
  const followed = "He waited—Mr. Home came in. She left.";
  const followedParts = parts(followed);
  assert.equal(followedParts.length, 2);
  assert.match(followedParts[0] ?? "", /Mr\. Home came in\./);
  assert.equal(followedParts[1], "She left.");
  const hyphen = parts("The hall-like room was quiet. She left.");
  assert.equal(hyphen.length, 2);
  assert.match(hyphen[0] ?? "", /hall-like room was quiet\./);
  const quoted = "She said “He waited—Dr. John came in. Then sit.” He nodded.";
  for (const mode of ["closed", "in-quotes"] as const) {
    const slices = sentenceSpans(quoted, mode).map((span) => quoted.slice(span.start, span.end));
    const held = slices.find((slice) => slice.includes("Dr."));
    assert.match(held ?? "", /Dr\. John came in\./, mode);
    assert.doesNotMatch(held ?? "", /Dr\.\s*$/);
  }
  for (const [breathId, title, name] of [
    ["s19-41", "Dr.", "John"],
    ["s24-18", "Mrs.", "Bretton"],
  ] as const) {
    const text = breathById("villette", breathId);
    for (const mode of ["closed", "in-quotes"] as const) {
      const spans = sentenceSpans(text, mode);
      const slices = spans.map((span) => text.slice(span.start, span.end));
      assert.equal(slices.length, 1, `${breathId} ${mode}`);
      assert.equal(slices.join(""), text);
      assert.match(slices[0] ?? "", new RegExp(`${title.replace(".", "\\.")} ${name}`));
      assert.doesNotMatch(slices[0] ?? "", new RegExp(`${title.replace(".", "\\.")}\\s*$`));
    }
  }
});

test("a nested quotation keeps the inner quote together and splits the outer one", () => {
  for (const text of [NESTED_QUOTE, NESTED_STRAIGHT]) {
    assert.equal(interiorQuoteBreaks(text), 0);
    assert.ok(legacyInteriorQuoteBreaks(text) > 0, "the older splitter did not cut this quote");
    const speech = parts(text).find((slice) => slice.includes("Never lend"));
    assert.match(speech ?? "", /You will lose the money/);
    assert.match(speech ?? "", /good opinion of yourself/);
    assert.match(speech ?? "", /too late to matter/);
    const blocks = assertPacked(text);
    const holding = blocks.filter((block) => block.text.includes("Never lend"));
    assert.equal(holding.length, 1);
    assert.match(holding[0]?.text ?? "", /good opinion of yourself/);
    const later = blocks.find((block) => block.text.includes("too late to matter"));
    assert.ok(later);
    const outer = quoteIntervals(text).find((range) => text.slice(range.start, range.end).includes("Nobody listens"));
    assert.ok(outer);
    if (lineMeasure(text.slice(outer.start, outer.end)) <= PHONE_THIRD) {
      assert.equal(later, holding[0], "a nested quotation that fits stays one block");
    } else {
      assert.notEqual(later, holding[0]);
      // The phone estimate paints this outer quote at 348. Cormorant on a
      // 390-wide WebKit column paints it at 235, under the third, so the
      // same rule keeps "Nobody listens" with "That is what fathers are for".
      const scale = PHONE_THIRD / lineMeasure(text.slice(outer.start, outer.end));
      const fitted = packDisplayBlocks(text, (sample) => lineMeasure(sample) * scale * 0.9, PHONE_THIRD);
      assert.equal(fitted.length, 1, "a nested quotation that fits is not cut");
      assert.match(fitted[0]?.text ?? "", /Nobody listens to fathers\. That is what fathers are for/);
    }
    for (const block of blocks) assert.doesNotMatch(block.text, /^\s/);
    assert.deepEqual(unmeasuredBlocks(text), packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD));
  }
});

test("moby-dick s3-32 does not flash one block per sentence", () => {
  const text = breathById("moby-dick", "s3-32");
  const cold = unmeasuredBlocks(text);
  assert.deepEqual(cold, packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD));
  assert.notEqual(cold.length, 3);
  assert.equal(cold.filter((block) => block.text.includes("worm. But")).length, 1);
  const many = Array.from({ length: 12 }, (_, index) => `Sentence ${index} is short.`).join(" ");
  const coldMany = unmeasuredBlocks(many);
  assert.ok(sentenceSpans(many).length >= 12);
  assert.ok(coldMany.length < sentenceSpans(many).length);
  assert.deepEqual(coldMany, packDisplayBlocks(many, phoneLineMeasure, PHONE_THIRD));
});

test("phone-height repros keep quotes, verse, and speakers whole", () => {
  const quotes = [
    ["moby-dick", "s3-32"],
    ["moby-dick", "s3-6"],
    ["cranford", "s0-14"],
    ["cranford", "s2-4"],
  ] as const;
  for (const [id, breathId] of quotes) {
    const text = breathById(id, breathId);
    assert.equal(interiorQuoteBreaks(text), 0, `${id} ${breathId}`);
    const blocks = assertPacked(text);
    for (const block of blocks) assert.doesNotMatch(block.text, /^\s/);
    assert.deepEqual(unmeasuredBlocks(text), blocks);
  }
  for (const [id, opening] of VERSE_REPROS) {
    const text = breathByText(id, opening);
    const blocks = packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD, "verse");
    assert.equal(blocks.length, 1, id);
    assert.equal(blocks[0]?.sentences, 1);
    assert.equal(blocks[0]?.text, text);
    assert.deepEqual(unmeasuredBlocks(text, "verse"), blocks);
  }
  for (const [id, breathId, speaker] of [
    ["the-father", "s0-51", "Captain"],
    ["the-little-clay-cart", "s2-1", "Maitreya"],
    ["the-little-clay-cart", "s1-30", "Director"],
  ] as const) {
    const text = breathById(id, breathId);
    const blocks = packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD, "speech");
    assert.deepEqual(unmeasuredBlocks(text, "speech"), blocks);
    for (const block of blocks) {
      assert.match(block.text, new RegExp(`^${speaker}: `));
      assert.doesNotMatch(block.text, /^\s/);
    }
    assert.equal(recoverSpeech(blocks, speaker), text);
  }
});

test("a long play keeps the first painted breath measured", () => {
  const metrics: DisplayMetrics = {
    width: 320,
    viewport: 844,
    limit: 281,
    fontFamily: "serif",
    fontSize: "16px",
    fontWeight: "400",
    fontStyle: "normal",
    lineHeight: "24px",
    letterSpacing: "normal",
    faceReady: false,
  };
  const first = resolveDisplayBlocks("Speaker: first line of the play.", metrics, "speech");
  for (let i = 0; i < 600; i += 1) {
    resolveDisplayBlocks(`Speaker: line ${i} of a long act.`, metrics, "speech");
  }
  const again = resolveDisplayBlocks("Speaker: first line of the play.", metrics, "speech");
  assert.equal(again, first);
});

test("a straight quotation that fits stays whole when the sentence around it does not", () => {
  const text = breathById("a-book-of-ghosts", "s1-254");
  const quote = quoteIntervals(text).find((range) => text.slice(range.start, range.end).includes("right as a trivet"));
  assert.ok(quote, "the trivet speech was not found");
  assert.ok(lineMeasure(text.slice(quote.start, quote.end)) <= PHONE_THIRD);
  assert.ok(lineMeasure(text) > PHONE_THIRD);
  const blocks = assertPacked(text);
  assert.equal(blocks.length, 1);
  assert.match(blocks[0]?.text ?? "", /"Oh!" said the girl, "I am as right as a trivet/);
  assert.match(blocks[0]?.text ?? "", /postpone our return\."$/);
});

test("an unmatched straight closer does not invert the quotes after it", () => {
  const text = "They say, He has brought a note.' 'Give me the note,' I say. So it is from a patient.";
  const quotes = quoteIntervals(text).map((range) => text.slice(range.start, range.end));
  assert.deepEqual(quotes, ["'Give me the note,'"]);
  const crossed = '"She began.\n\n"He answered on the next page. The road ran on.';
  const crossedQuotes = quoteIntervals(crossed).map((range) => crossed.slice(range.start, range.end));
  assert.equal(crossedQuotes.length, 0);
});

test("a mis-paired straight quote is not one block taller than a third", () => {
  for (const [id, breathId] of [
    ["best-russian-short-stories", "s5-147"],
    ["the-professor", "s18-16"],
    ["the-professor", "s18-40"],
    ["the-professor", "s17-56"],
  ] as const) {
    const text = breathById(id, breathId);
    const blocks = assertPacked(text);
    for (const block of blocks) {
      if (block.sentences <= 1) continue;
      assert.ok(
        lineMeasure(block.text) <= PHONE_THIRD,
        `${id} ${breathId} ${lineMeasure(block.text)}px ${block.text.slice(0, 60)}`,
      );
    }
    assert.ok(blocks.length > 1, `${id} ${breathId}`);
  }
});

test("a quote block is sized by the measured height, and a stub rebalances", () => {
  const body = Array.from({ length: 8 }, (_, index) => `Sentence ${index} of the quotation stays here.`).join(" ");
  const text = `Before the remark. “My dear fellow,” he might say, “do you suppose ${body}” The man would be abundantly right.`;
  const spans = sentenceSpans(text, "in-quotes");
  assert.equal(spans.length, 10);
  const heights = [40, 40, 40, 40, 40, 40, 40, 40, 20, 29];
  const known = new Map<string, number>();
  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i; j < spans.length; j += 1) {
      const slice = text.slice(spans[i]!.start, spans[j]!.end);
      const sum = heights.slice(i, j + 1).reduce((total, height) => total + height, 0);
      known.set(slice, sum);
    }
  }
  const quote = quoteIntervals(text).find((range) => text.slice(range.start, range.end).includes("do you suppose"));
  assert.ok(quote);
  assert.ok(phoneLineMeasure(text.slice(quote.start, quote.end)) > PHONE_THIRD);
  known.set(text.slice(quote.start, quote.end), 264);
  known.set(text.slice(spans[1]!.start, quote.end), 294);
  const blocks = packDisplayBlocks(text, (sample) => known.get(sample) ?? 999, PHONE_THIRD);
  assert.equal(blocks.map((block) => block.text).join(""), text);
  for (const block of blocks) {
    assert.ok(block.sentences >= 1, block.text.slice(0, 40));
    const height = known.get(block.text) ?? 999;
    if (block.sentences > 1) assert.ok(height <= PHONE_THIRD, `${height}px ${block.text.slice(0, 40)}`);
  }
  const fellow = blocks.find((block) => block.text.includes("My dear fellow"));
  assert.ok(fellow);
  assert.ok((known.get(fellow.text) ?? 999) <= PHONE_THIRD, "opener and quote must not paint as one 294px block");
  assert.doesNotMatch(fellow.text, /abundantly right/);
  const tail = blocks[blocks.length - 1]?.text ?? "";
  assert.match(tail, /abundantly right/);
  assert.ok((known.get(tail) ?? 0) > 29, "a 29px tail rebalances with the block above");
  assert.ok((known.get(tail) ?? 999) <= PHONE_THIRD);
});

test("a short tail that cannot merge is split evenly with the block above", () => {
  const parts = ["AAAA. ", "BBBB. ", "CCCC. ", "DDDD. ", "EE."];
  const text = parts.join("");
  const heights = [50, 50, 50, 50, 40];
  const known = new Map<string, number>();
  let cursor = 0;
  const spans = parts.map((part, index) => {
    const start = cursor;
    cursor += part.length;
    return { start, end: cursor, height: heights[index]! };
  });
  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i; j < spans.length; j += 1) {
      const slice = text.slice(spans[i]!.start, spans[j]!.end);
      const sum = heights.slice(i, j + 1).reduce((total, height) => total + height, 0);
      known.set(slice, sum);
    }
  }
  const limit = 200;
  const blocks = packDisplayBlocks(text, (sample) => known.get(sample) ?? 999, limit);
  assert.equal(blocks.map((block) => block.text).join(""), text);
  assert.deepEqual(
    blocks.map((block) => block.text),
    ["AAAA. BBBB. ", "CCCC. DDDD. EE."],
  );
  assert.equal(known.get(blocks[0]?.text ?? ""), 100);
  assert.equal(known.get(blocks[1]?.text ?? ""), 140);
});

test("a quotation that fits in the third is not broken", () => {
  const text = "She said “Go home now. Then stay with me. Leave in the morning.” He nodded.";
  assert.ok(lineMeasure(text) <= PHONE_THIRD);
  assert.ok(sentenceSpans(text, "in-quotes").length > sentenceSpans(text).length);
  const blocks = assertPacked(text);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]?.text, text);
});

test("one long sentence inside a quotation stays one block", () => {
  const text = `“${"word ".repeat(400)}end.”`;
  assert.equal(sentenceSpans(text, "in-quotes").length, 1);
  assert.ok(lineMeasure(text) > PHONE_THIRD);
  const blocks = assertPacked(text);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]?.sentences, 1);
  assert.equal(blocks[0]?.text, text);
});

const PHONE_REPROS = [
  ["moby-dick", "s3-32"],
  ["moby-dick", "s3-6"],
  ["cranford", "s0-14"],
  ["cranford", "s2-4"],
  ["new-grub-street", "s7-85"],
  ["villette", "s0-32"],
  ["the-father", "s0-51"],
  ["the-little-clay-cart", "s2-1"],
  ["the-little-clay-cart", "s1-30"],
] as const;

test("phone repros stay within a third except for a single sentence", () => {
  for (const [id, breathId] of PHONE_REPROS) {
    const text = breathById(id, breathId);
    const kind = displayKindForForm(shelfWork(id)?.form);
    const blocks = packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD, kind);
    const shown = blocks
      .map((block, index) => (index === 0 || kind !== "speech" ? block.text : block.text.replace(/^[^:]+: /, "")))
      .join("");
    assert.equal(shown, text, `${id} ${breathId}`);
    for (const block of blocks) {
      if (block.sentences > 1 && phoneLineMeasure(block.text) > PHONE_THIRD) {
        assert.ok(overLimitAllowed(block.text), `${id} ${breathId} split a quotation that fits`);
      }
      assert.doesNotMatch(block.text, /^\s/);
    }
    if (id === "villette" && breathId === "s0-32") {
      assert.equal(blocks.length, 1);
      assert.equal(blocks[0]?.sentences, 1);
      assert.equal(interiorQuoteBreaks(text), 0);
    }
  }
  for (const [id, opening] of VERSE_REPROS) {
    const text = breathByText(id, opening);
    const blocks = packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD, "verse");
    assert.equal(blocks.length, 1, `${id} ${opening}`);
    assert.equal(blocks[0]?.text, text);
    assert.equal(blocks[0]?.sentences, 1);
  }
});

test("the catalog no longer splits inside an open quote", () => {
  const dir = new URL("./catalog/texts/", import.meta.url);
  let before = 0;
  let after = 0;
  let books = 0;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    const work = JSON.parse(readFileSync(new URL(name, dir), "utf8")) as {
      breaths?: { text?: string }[];
    };
    books += 1;
    for (const breath of work.breaths ?? []) {
      const text = breath.text;
      if (!text) continue;
      before += legacyInteriorQuoteBreaks(text);
      after += interiorQuoteBreaks(text);
    }
  }
  console.log(`quote splits inside an open quote: before ${before}, after ${after}, books ${books}`);
  assert.ok(books > 1000, `catalog has ${books} books`);
  assert.equal(after, 0);
  assert.ok(before > after);
});

test("the catalog has no multi-sentence block taller than a third of the phone", () => {
  const dir = new URL("./catalog/texts/", import.meta.url);
  let before = 0;
  let after = 0;
  let books = 0;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -5);
    const work = JSON.parse(readFileSync(new URL(name, dir), "utf8")) as {
      breaths?: { text?: string }[];
    };
    books += 1;
    const kind = displayKindForForm(shelfWork(id)?.form);
    if (kind === "verse") continue;
    for (const breath of work.breaths ?? []) {
      const text = breath.text;
      if (!text) continue;
      for (const span of sentenceSpans(text)) {
        const slice = text.slice(span.start, span.end);
        if (sentenceSpans(slice, "in-quotes").length > 1 && phoneLineMeasure(slice) > PHONE_THIRD) before += 1;
      }
      const closed = sentenceSpans(text);
      const speaker = kind === "speech" ? text.match(/^([^:]{1,80}): /)?.[1] : undefined;
      const prefix = speaker ? `${speaker}: ` : "";
      let offset = 0;
      for (const [index, block] of packDisplayBlocks(text, phoneLineMeasure, PHONE_THIRD, kind).entries()) {
        const raw =
          index > 0 && prefix && block.text.startsWith(prefix) ? block.text.slice(prefix.length) : block.text;
        const start = offset;
        const end = offset + raw.length;
        offset = end;
        const closedStarts = closed.filter((span) => span.start >= start && span.start < end).length;
        if (closedStarts > 1 && phoneLineMeasure(block.text) > PHONE_THIRD) {
          after += 1;
        }
      }
    }
  }
  console.log(`phone blocks over a third, more than one sentence: before ${before}, after ${after}, books ${books}`);
  assert.ok(books > 1000, `catalog has ${books} books`);
  assert.ok(before > 0);
  assert.equal(after, 0);
});
