import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useDailyMix } from "@/components/daily-mix";
import { DoorCarousel } from "@/components/door-carousel";
import { WorksCard } from "@/components/works-card";
import { GUEST_CURATORS } from "@/lib/catalog/curated";
import { type MixRow } from "@/lib/catalog/home-mix";
import { curatedDoorSlides, DOOR_LOOP_SECONDS } from "@/lib/home-doors";
import { mosaicFills, type Fill } from "@/lib/mondrian";
import { Scrawl } from "@/components/tbr-chrome";
import { cn } from "@/lib/utils";

export { useDailyMix } from "@/components/daily-mix";

export function mixTeaser(rows: MixRow[]) {
  const lead = rows[0];
  if (!lead) return "A few shelves for today.";
  const names = lead.cards
    .slice(0, 3)
    .map((card) => card.work.title.trim())
    .filter(Boolean);
  if (names.length === 0) return lead.title;
  return `${lead.title}. ${names.join(", ")}.`;
}

const CURATED_PALETTE: Fill[] = ["yellow", "red", "blue", "forest", "paper", "ink"];
const BOLD_FILLS = new Set<Fill>(["yellow", "red", "blue", "forest"]);

export type CuratedBlockSize = "hero" | "wide" | "pair-a" | "pair-b" | "unit";

export function isPersonalRow(id: string) {
  return id.startsWith("because:") || id === "start" || id === "finish";
}

/** Personal rows lead, and the first of them is the largest block. */
export function curatedBlockSizes(rows: readonly { id: string }[]): CuratedBlockSize[] {
  const catalogCount = rows.filter((row) => !isPersonalRow(row.id)).length;
  let catalogSeen = 0;
  return rows.map((row, index) => {
    if (isPersonalRow(row.id) && index === 0) return "hero";
    if (isPersonalRow(row.id)) return "wide";
    const remaining = catalogCount - catalogSeen;
    catalogSeen += 1;
    if (remaining === 1) return "unit";
    return catalogSeen % 2 === 1 ? "pair-a" : "pair-b";
  });
}

/** The lead block is a saturated color, and neighbors never share a fill. */
export function curatedBlockFills(count: number, seed: string): Fill[] {
  const fills = mosaicFills(count, seed, CURATED_PALETTE);
  if (fills.length === 0) return fills;
  const next = [...fills];
  if (!BOLD_FILLS.has(next[0]!)) {
    const boldAt = next.findIndex((fill) => BOLD_FILLS.has(fill));
    if (boldAt > 0) {
      const [picked] = next.splice(boldAt, 1);
      next.unshift(picked!);
    } else {
      next[0] = "yellow";
    }
  }
  for (let i = 1; i < next.length; i++) {
    if (next[i] !== next[i - 1]) continue;
    const swap = next.findIndex(
      (fill, index) => index > i && fill !== next[i - 1] && (next[i + 1] == null || fill !== next[i + 1]),
    );
    if (swap > i) {
      const hold = next[i]!;
      next[i] = next[swap]!;
      next[swap] = hold;
      continue;
    }
    const alt = CURATED_PALETTE.find(
      (fill) => fill !== next[i - 1] && (next[i + 1] == null || fill !== next[i + 1]),
    );
    if (alt) next[i] = alt;
  }
  return next;
}

export function CuratedStrip({ fill }: { fill: Fill }) {
  const { ready, day, rows } = useDailyMix();
  const teaser = mixTeaser(rows);
  const slides = useMemo(() => curatedDoorSlides(rows), [rows]);

  return (
    <DoorCarousel
      door="curated"
      label="Curated"
      aria={`Curated. ${teaser}`}
      fill={fill}
      seconds={DOOR_LOOP_SECONDS.curated}
      slides={slides}
      cta={{ kind: "curated", label: "See today's picks" }}
      mark={{
        "data-home-curated": "",
        "data-mix-ready": ready ? "1" : "0",
        "data-mix-day": day ?? "",
      }}
    />
  );
}

function curatedTone(index: number, rows: readonly { title: string }[]) {
  const navyAt = Math.max(0, rows.findIndex((row) => row.title === "Start here"));
  if (index === navyAt) return "navy";
  const orangeAt = rows.findIndex((_, i) => i !== navyAt);
  if (index === orangeAt) return "orange";
  return "paper";
}

/** Every daily row, as a numbered tile. Guest lists stay on this page. */
export function CuratedRows() {
  const { ready, day, rows } = useDailyMix();
  const shown = rows
    .map((row) => ({
      ...row,
      cards: row.cards.filter((card) => card.work.title.trim() && card.blurb.trim() && card.time.trim()),
    }))
    .filter((row) => row.cards.length > 0);
  const sizes = curatedBlockSizes(shown);

  return (
    <section
      className="curated-mosaic"
      aria-label="Curated"
      data-curated-rows=""
      data-mix-ready={ready ? "1" : "0"}
      data-mix-day={day ?? ""}
    >
      {GUEST_CURATORS.length > 0 ? (
        <Link to="/curated/lists" preload="intent" className="curated-lists-block tbr-tile">
          <span className="tbr-tile-label">Today</span>
          <span className="tbr-tile-action">guest lists →</span>
        </Link>
      ) : null}
      {shown.map((row, index) => {
        const headingId = `mix-${row.id.replace(/[^a-z0-9]+/gi, "-")}`;
        const tone = curatedTone(index, shown);
        const size = sizes[index] ?? "unit";
        return (
          <div
            key={row.id}
            className={cn("curated-block tbr-tile", tone === "navy" && "is-navy", tone === "orange" && "is-orange", `is-${size}`)}
            data-mix-row={row.id}
            data-block-fill={tone}
            data-block-size={size}
          >
            <p className="tbr-tile-label">{index + 1} {row.title}</p>
            <h2 id={headingId} className="curated-block-title tbr-tile-title">
              {tone === "navy" ? <Scrawl>{row.title}</Scrawl> : row.title}
            </h2>
            <div className="cell-works curated-lane">
              <div className="works-scroller is-snap" role="list" aria-labelledby={headingId}>
                {row.cards.map((card) => (
                  <WorksCard
                    key={card.work.id}
                    work={card.work}
                    blurb={card.blurb}
                    time={card.time}
                  />
                ))}
              </div>
            </div>
            <Link to="/curated/lists" className="tbr-tile-action">+ curated</Link>
          </div>
        );
      })}
    </section>
  );
}
