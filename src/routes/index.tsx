import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { PagesShell } from "@/components/pages-shell";
import { documentIsWordmarkShell } from "@/lib/wordmark-shell";
import { DailyScoreChip } from "@/components/daily-score-chip";
import { useLastRead, usePersistHydrated } from "@/components/resume-link";
import { useDailyMix } from "@/components/curated-strip";
import { HomeScreenHint } from "@/components/home-screen-hint";
import {
  ShelfSearchBar,
  ShelfSearchHits,
  useShelfSearch,
} from "@/components/shelf-search";
import { TbrIcon, TbrIndex, TbrNav, TbrTally } from "@/components/tbr-chrome";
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
  const hostedSits = useTbr((state) => state.hostedSits);
  const [now, setNow] = useState<Date | null>(null);
  const [open, setOpen] = useState<1 | 2 | 3 | 4 | null>(null);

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

  const resumeTitle = resumeWork?.title?.trim() || last?.title || "";

  return (
    <main
      className={cn("board board-alive board-doors tbr-home", (finder || searching) && "is-searching")}
      data-hydrated={hydrated ? "1" : "0"}
      data-home-open={open ?? ""}
    >
      <header className="tbr-top">
        <Wordmark />
        <div className="tbr-top-actions">
          <button type="button" className="tbr-icon-btn" onClick={() => setFinder(true)} aria-label="search">
            <TbrIcon name="search" />
            <span>search</span>
          </button>
          <Link to="/friends" className="tbr-icon-btn" aria-label="chat">
            <TbrIcon name="chat" />
            <span>chat</span>
          </Link>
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
        <span>{now ? `${formatWhen(now)} · ${laneName(now)}` : "time · lane"}</span>
        <span>{now ? formatDay(now) : ""}</span>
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
      ) : (
        <div className="tbr-grid" data-open={open ?? undefined}>
          <section className="tbr-block tbr-paper" data-home-continue="">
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

          <section className="tbr-block tbr-ground">
            <div className="tbr-block-label">
              <span>2 This week</span>
              <TbrIndex cell={2} />
            </div>
            <button
              type="button"
              className="tbr-block-hit"
              onClick={() => unfold(2, () => router.navigate({ to: "/profile" }))}
            >
              <span className="tbr-stat">{hydrated ? `${weekMinutes} min` : ""}</span>
              <span className="tbr-meta">{hydrated ? `${weekDays} days` : ""}</span>
              <span className="tbr-tally-row">
                <TbrTally />
              </span>
            </button>
            <DailyScoreChip placement="continue" />
            <Link to="/rituals" className="tbr-action" preload="intent">
              + routine
            </Link>
          </section>

          <section className="tbr-block tbr-ground">
            <div className="tbr-block-label">
              <span>3 For you</span>
              <TbrIndex cell={3} />
            </div>
            {mixReady && pick ? (
              <button
                type="button"
                className="tbr-block-hit"
                onClick={() =>
                  unfold(3, () => router.navigate({ to: "/book/$workId", params: { workId: pick.id } }))
                }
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

          <section className="tbr-block tbr-circle">
            <div className="tbr-block-label">
              <span>4 Circle</span>
              <TbrIndex cell={4} />
            </div>
            {liveSit ? (
              <button
                type="button"
                className="tbr-block-hit"
                onClick={() => unfold(4, () => router.navigate({ to: "/together" }))}
              >
                <span className="tbr-title">{liveSit.workTitle}</span>
                <span className="tbr-meta">@{liveSit.hostHandle}</span>
              </button>
            ) : (
              <p className="tbr-title">no circle yet</p>
            )}
            <Link to="/clubs" className="tbr-action" preload="intent">
              + start a circle
            </Link>
            <Link to="/together" className="tbr-action" preload="intent">
              read together
            </Link>
          </section>
        </div>
      )}

      <TbrNav current="home" read={last ? { id: last.id, at: last.breathIndex } : undefined} />
    </main>
  );
}
