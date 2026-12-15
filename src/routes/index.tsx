import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PagesShell } from "@/components/pages-shell";
import { documentIsWordmarkShell } from "@/lib/wordmark-shell";
import { DailyScoreChip } from "@/components/daily-score-chip";
import { useLastRead, usePersistHydrated } from "@/components/resume-link";
import { useDailyMix } from "@/components/daily-mix";
import { HomeScreenHint } from "@/components/home-screen-hint";
import {
  ShelfSearchBar,
  ShelfSearchHits,
  useShelfSearch,
} from "@/components/shelf-search";
import { Scrawl, TbrIcon, TbrIndex, TbrNav, TbrTally } from "@/components/tbr-chrome";
import { TbrFolded, type FoldId } from "@/components/tbr-pages";
import { catalogCount } from "@/lib/catalog";
import { shelfWork } from "@/lib/catalog/shelf";
import { prefetchOpening } from "@/lib/prefetch-work";
import { Wordmark } from "@/components/wordmark";
import { weekMinutesSeries } from "@/lib/reading-stats";
import { useTbr } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const [booted, setBooted] = useState(
    () => typeof document !== "undefined" && !documentIsWordmarkShell(document),
  );
  useLayoutEffect(() => {
    setBooted(true);
  }, []);
  if (!booted) return <PagesShell />;
  return <HomeBody />;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function laneName(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return "Waking up";
  if (hour >= 11 && hour < 16) return "On a walk";
  if (hour >= 16 && hour < 21) return "Unwind";
  return "Before sleep";
}

function formatWhen(date: Date) {
  let hour = date.getHours();
  const minute = String(date.getMinutes()).padStart(2, "0");
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
}

function formatDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${WEEKDAYS[date.getDay()]} ${month}-${day}-${date.getFullYear()}`;
}

function HomeBody() {
  const router = useRouter();
  const last = useLastRead();
  const hydrated = usePersistHydrated();
  const { query, setQuery, searching, matches } = useShelfSearch("local");
  const [finder, setFinder] = useState(false);
  const { ready: mixReady, rows } = useDailyMix();
  const readingMinutesByDay = useTbr((state) => state.readingMinutesByDay);
  const sittingMinutes = useTbr((state) => state.sittingMinutes);
  const handle = useTbr((state) => state.handle);
  const chatCount = (useTbr((state) => state.following) ?? []).length;
  const hostedSits = useTbr((state) => state.hostedSits);
  const [now, setNow] = useState<Date | null>(null);
  const [open, setOpen] = useState<1 | 2 | 3 | 4 | null>(null);
  const [fold, setFold] = useState<FoldId | null>(null);
  const [foldWork, setFoldWork] = useState<string | undefined>(undefined);

  const pick = rows[0]?.cards[0]?.work;
  const resumeWork = last ? shelfWork(last.id) : undefined;
  const liveSit = hostedSits.find((sit) => !sit.endedAt);

  const week = useMemo(
    () => (hydrated ? weekMinutesSeries(readingMinutesByDay) : []),
    [hydrated, readingMinutesByDay],
  );
  const weekMinutes = Math.round(week.reduce((sum, day) => sum + day.minutes, 0));
  const weekDays = week.filter((day) => day.minutes > 0).length;

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancel = false;
    const timers: number[] = [];
    const warm = () => {
      if (cancel) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const jobs = [
        () => router.preloadRoute({ to: "/rituals" }),
        () => router.preloadRoute({ to: "/together" }),
        () => router.preloadRoute({ to: "/friends" }),
        () => router.preloadRoute({ to: "/profile" }),
        () => router.preloadRoute({ to: "/curated" }),
        () => router.preloadRoute({ to: "/clubs" }),
        () => router.preloadRoute({ to: "/import" }),
        () => router.preloadRoute({ to: "/login" }),
        () => {
          if (last) prefetchOpening(last.id);
        },
      ];
      for (const [index, job] of jobs.entries()) {
        timers.push(
          window.setTimeout(() => {
            if (!cancel) void Promise.resolve(job()).catch(() => undefined);
          }, index * 80),
        );
      }
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm, { timeout: 1600 });
      return () => {
        cancel = true;
        cancelIdleCallback(id);
        for (const timer of timers) window.clearTimeout(timer);
      };
    }
    const id = window.setTimeout(warm, 700);
    return () => {
      cancel = true;
      window.clearTimeout(id);
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [router, last]);

  function unfold(cell: 1 | 2 | 3 | 4, go: () => void) {
    setOpen(cell);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(go, reduce ? 120 : 280);
  }

  function openFold(cell: 1 | 2 | 3 | 4, id: FoldId, workId?: string) {
    unfold(cell, () => {
      setFold(id);
      setFoldWork(workId);
      setOpen(null);
    });
  }

  function foldBack() {
    setFold(null);
    setFoldWork(undefined);
  }

  const resumeTitle = resumeWork?.title?.trim() || last?.title || "";
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = gridRef.current;
    if (!node || fold) return;
    const points = new Map<number, { x: number; y: number }>();
    let start = 0;
    let fired = false;
    const span = () => {
      const all = [...points.values()];
      if (all.length < 2) return 0;
      return Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
    };
    const down = (event: PointerEvent) => {
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (points.size === 2) {
        start = span();
        fired = false;
      }
    };
    const move = (event: PointerEvent) => {
      if (!points.has(event.pointerId)) return;
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (points.size < 2 || fired || start < 24) return;
      if (span() - start < 36) return;
      fired = true;
      const all = [...points.values()];
      const hit = document.elementFromPoint((all[0].x + all[1].x) / 2, (all[0].y + all[1].y) / 2);
      const cell = Number(hit?.closest("[data-cell]")?.getAttribute("data-cell"));
      if (cell === 1 || cell === 2 || cell === 3 || cell === 4) {
        node.dispatchEvent(new CustomEvent("tbr-spread", { detail: cell }));
      }
    };
    const up = (event: PointerEvent) => {
      points.delete(event.pointerId);
    };
    const spread = (event: Event) => {
      const cell = (event as CustomEvent<number>).detail;
      if (cell === 1) {
        if (last) {
          unfold(1, () =>
            router.navigate({
              to: "/read/$workId",
              params: { workId: last.id },
              search: { at: last.breathIndex },
            }),
          );
        } else setFinder(true);
      } else if (cell === 2) openFold(2, "stats");
      else if (cell === 3) openFold(3, pick ? "book" : "curated", pick?.id);
      else openFold(4, "feed");
    };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    node.addEventListener("tbr-spread", spread);
    return () => {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      node.removeEventListener("tbr-spread", spread);
    };
  }, [fold, last, pick, router]);

  useEffect(() => {
    if (!fold) return;
    const node = document.querySelector(".tbr-sheet");
    if (!(node instanceof HTMLElement)) return;
    const points = new Map<number, { x: number; y: number }>();
    let start = 0;
    let fired = false;
    const span = () => {
      const all = [...points.values()];
      if (all.length < 2) return 0;
      return Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
    };
    const down = (event: PointerEvent) => {
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (points.size === 2) {
        start = span();
        fired = false;
      }
    };
    const move = (event: PointerEvent) => {
      if (!points.has(event.pointerId)) return;
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (points.size < 2 || fired || start < 24) return;
      if (start - span() < 36) return;
      fired = true;
      setFold(null);
      setFoldWork(undefined);
    };
    const up = (event: PointerEvent) => points.delete(event.pointerId);
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    return () => {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
    };
  }, [fold]);

  return (
    <main
      className={cn("board board-alive board-doors tbr-home", (finder || searching) && "is-searching")}
      data-hydrated={hydrated ? "1" : "0"}
      data-home-open={open ?? ""}
    >
      <header className="tbr-top">
        <div className="tbr-top-left">
          <Wordmark />
          <div className="tbr-top-actions">
            <button type="button" className="tbr-icon-btn" onClick={() => setFinder(true)} aria-label="search">
              <TbrIcon name="search" />
              <span>search</span>
            </button>
            <Scrawl>
              <Link to="/friends" className="tbr-icon-btn" aria-label="chat">
                <TbrIcon name="chat" />
                <span>chat</span>
                <span className="tbr-badge">{chatCount}</span>
              </Link>
            </Scrawl>
          </div>
        </div>
        <div className="tbr-id">
          {handle ? (
            <Link to="/profile" className="tbr-place">
              @{handle}
            </Link>
          ) : (
            <Link to="/login" className="tbr-place">
              sign in
            </Link>
          )}
        </div>
      </header>

      <p className="tbr-sub">
        <span>
          {fold
            ? fold
            : now
              ? `${formatWhen(now)} · ${laneName(now)}`
              : "time"}
        </span>
        {fold ? (
          <button type="button" className="tbr-action" onClick={foldBack}>
            fold back ↖
          </button>
        ) : (
          <span>{now ? formatDay(now) : ""}</span>
        )}
      </p>

      <HomeScreenHint />

      {finder || searching ? (
        <div className="tbr-search">
          <div className="tbr-search-bar">
            <ShelfSearchBar
              id="home-shelf-search"
              query={query.trim() ? query : ""}
              setQuery={setQuery}
              count={matches.length || catalogCount()}
            />
            <button
              type="button"
              className="tbr-action"
              onClick={() => {
                setFinder(false);
                setQuery("");
              }}
            >
              cancel
            </button>
          </div>
          <ShelfSearchHits matches={matches} query={query.trim()} />
          <Link to="/import" preload="intent" className="tbr-action tbr-import">
            import a pdf →
          </Link>
        </div>
      ) : fold ? (
        <TbrFolded
          id={fold}
          workId={foldWork}
          onOpen={(id, workId) => {
            setFold(id);
            setFoldWork(workId);
          }}
        />
      ) : (
        <div className="tbr-grid" ref={gridRef} data-open={open ?? undefined}>
          <section className="tbr-block tbr-paper" data-home-continue="" data-cell="1">
            <div className="tbr-block-label">
              <span>1 Resume</span>
              <TbrIndex cell={1} />
            </div>
            {last ? (
              <>
                <button
                  type="button"
                  className="tbr-block-hit"
                  onClick={() =>
                    unfold(1, () =>
                      router.navigate({
                        to: "/read/$workId",
                        params: { workId: last.id },
                        search: { at: last.breathIndex },
                      }),
                    )
                  }
                >
                  <span className="tbr-title">{resumeTitle}</span>
                  {last.author ? <span className="tbr-meta">{last.author}</span> : null}
                  <span className="tbr-sand">
                    <TbrIcon name="sit" size={18} />
                    <span>~{sittingMinutes} min left</span>
                  </span>
                </button>
                <span
                  className="tbr-progress"
                  style={{ ["--tbr-read" as string]: `${Math.max(0, Math.min(100, last.percent ?? 0))}%` }}
                />
                <button
                  type="button"
                  className="tbr-action"
                  onClick={() =>
                    unfold(1, () =>
                      router.navigate({
                        to: "/read/$workId",
                        params: { workId: last.id },
                        search: { at: last.breathIndex },
                      }),
                    )
                  }
                >
                  unfold to read →
                </button>
              </>
            ) : (
              <>
                <p className="tbr-title">nothing open</p>
                <button type="button" className="tbr-action" onClick={() => setFinder(true)}>
                  find a book →
                </button>
              </>
            )}
          </section>

          <section className="tbr-block tbr-paper" data-cell="2">
            <div className="tbr-block-label">
              <span>2 This week</span>
            </div>
            <button type="button" className="tbr-block-hit" onClick={() => openFold(2, "stats")}>
              <span className="tbr-stat">{hydrated ? `${weekMinutes} min` : "0 min"}</span>
              <span className="tbr-days">
                <TbrTally />
                <span className="tbr-meta">{hydrated ? `${weekDays} days` : "0 days"}</span>
              </span>
              {now ? (
                <span className="tbr-when">{`${formatWhen(now)} · ${laneName(now).toLowerCase()}`}</span>
              ) : null}
            </button>
            <DailyScoreChip placement="continue" />
            <button type="button" className="tbr-action" onClick={() => openFold(2, "routine")}>
              + routine
            </button>
            <Link to="/rituals" className="tbr-sr" preload="intent">
              rituals
            </Link>
          </section>

          <section className="tbr-block tbr-ground" data-cell="3">
            <div className="tbr-block-label">
              <span>3 For you</span>
              <TbrIndex cell={3} />
            </div>
            {mixReady && pick ? (
              <button
                type="button"
                className="tbr-block-hit"
                onClick={() => openFold(3, "book", pick.id)}
              >
                <span className="tbr-title">{pick.title}</span>
                <span className="tbr-meta">{pick.author}</span>
                <span className="tbr-meta">
                  {pick.year ? `${pick.year} · ` : ""}~{pick.minutes} min
                </span>
              </button>
            ) : (
              <p className="tbr-body">nothing picked this week</p>
            )}
            <Link to="/curated" className="tbr-action" preload="intent">
              + curated
            </Link>
          </section>

          <section className="tbr-block tbr-circle" data-cell="4">
            <div className="tbr-block-label">
              <span>4 Circle</span>
              <TbrIndex cell={4} />
            </div>
            {liveSit ? (
              <button
                type="button"
                className="tbr-block-hit"
                onClick={() => openFold(4, "feed")}
              >
                <span className="tbr-title">{liveSit.workTitle}</span>
                <span className="tbr-meta">@{liveSit.hostHandle}</span>
              </button>
            ) : (
              <p className="tbr-title">no circle yet</p>
            )}
            <Link to="/together" className="tbr-action" preload="intent">
              join
            </Link>
          </section>
        </div>
      )}

      {finder || fold ? null : <div className="tbr-rest" />}
      <div className="tbr-scroll-mark" aria-hidden="true" />
      <TbrNav
        current={
          fold === "feed" || fold === "circles" || fold === "reading" || fold === "chats"
            ? "circle"
            : fold === "stats" || fold === "routine" || fold === "shelf" || fold === "colophon"
              ? "you"
              : "home"
        }
        read={last ? { id: last.id, at: last.breathIndex } : undefined}
        onTab={(tab) => {
          if (tab === "home") foldBack();
          else if (tab === "circle") openFold(4, "feed");
          else openFold(2, "shelf");
        }}
      />
    </main>
  );
}
