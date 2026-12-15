import { Link } from "@tanstack/react-router";
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { searchShelf, type ShelfWork } from "@/lib/catalog/shelf";
import {
  FULL_TEXT_WORKS,
  LOCAL_WORKS,
  withFullPdf,
  withLocalBound,
} from "@/lib/catalog/full-pdf";
import { PlaceChip } from "@/components/place-chip";
import { Scrawl } from "@/components/tbr-chrome";
import { prefetchWork } from "@/lib/prefetch-work";
import { cn } from "@/lib/utils";

export type ShelfSearchGate = "fullPdf" | "local";

export function useShelfSearch(gate: ShelfSearchGate = "fullPdf") {
  const [query, setQuery] = useState("");
  const searching = Boolean(query.trim());
  const matches = useMemo(() => {
    const found = searchShelf(query);
    return gate === "local" ? withLocalBound(found) : withFullPdf(found);
  }, [query, gate]);
  const poolSize = gate === "local" ? LOCAL_WORKS.length : FULL_TEXT_WORKS.length;
  return { query, setQuery, searching, matches, poolSize };
}

export function ShelfSearchBar({
  id,
  query,
  setQuery,
  count,
  className,
}: {
  id: string;
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  count: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "cell-search cell-search-quiet flex items-stretch bg-paper",
        className,
      )}
    >
      <label
        htmlFor={id}
        className="tbr-tile-label flex shrink-0 items-center px-3"
      >
        <Scrawl>1 Search</Scrawl>
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Title, author, year"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className="h-12 min-w-0 flex-1 border-0 bg-transparent font-sans text-base text-ink placeholder:text-muted/70 focus-visible:outline-none"
      />
      <span className="type-kicker flex shrink-0 items-center px-3 tabular-nums text-muted">
        {count}
      </span>
    </div>
  );
}

export function ShelfSearchHits({
  matches,
  query,
}: {
  matches: ShelfWork[];
  query: string;
}) {
  if (matches.length === 0) {
    return (
      <div className="tbr-tile">
        <span className="tbr-tile-label">1 Shelf</span>
        <span className="tbr-tile-title">Nothing matches</span>
        <span className="tbr-tile-meta">No title, author, or year for “{query.trim()}”.</span>
      </div>
    );
  }

  return (
    <>
      {matches.map((item, index) => (
        <ShelfSearchHit key={item.id} item={item} index={index} />
      ))}
    </>
  );
}

function ShelfSearchHit({ item, index }: { item: ShelfWork; index: number }) {
  return (
    <Link
      to="/read/$workId"
      params={{ workId: item.id }}
      onPointerDown={() => prefetchWork(item.id)}
      onFocus={() => prefetchWork(item.id)}
      className={cn("tbr-tile cell-search-hit", index === 0 && "is-navy")}
    >
      <span className="tbr-tile-label">
        {index + 1} {item.author}
        {item.year != null ? ` · ${item.year}` : ""}
      </span>
      <span className="tbr-tile-title">{item.title}</span>
      <PlaceChip work={item} tone="accent" />
      <span className="tbr-tile-action">open →</span>
    </Link>
  );
}
