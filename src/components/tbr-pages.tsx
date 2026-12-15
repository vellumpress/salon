import { Link } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useDailyMix } from "@/components/daily-mix";
import { useLastRead, usePersistHydrated } from "@/components/resume-link";
import { shelfWork } from "@/lib/catalog/shelf";
import { weekMinutesSeries } from "@/lib/reading-stats";
import { SIT_PRESETS, asSittingMinutes } from "@/lib/sitting";
import { useTbr } from "@/lib/store";
import {
  NIGHT_DEFAULT,
  NIGHT_EARLIEST,
  readWindDown,
  writeWindDown,
  type WindDown,
} from "@/lib/tbr-wind";
import { applyTbrTime } from "@/lib/tbr-time";

export type FoldId =
  | "stats"
  | "routine"
  | "curated"
  | "book"
  | "feed"
  | "circles"
  | "reading"
  | "chats"
  | "shelf"
  | "colophon";

const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function formatClock(minutes: number) {
  let hour = Math.floor(minutes / 60);
  const minute = String(minutes % 60).padStart(2, "0");
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
}

function PageHead({ kicker, action }: { kicker: string; action?: ReactNode }) {
  return (
    <div className="tbr-block-label">
      <span>{kicker}</span>
      {action}
    </div>
  );
}

export function TbrFolded({
  id,
  workId,
  onOpen,
}: {
  id: FoldId;
  workId?: string;
  onOpen: (id: FoldId, workId?: string) => void;
}) {
  return (
    <div className="tbr-sheet" data-fold={id}>
      <div className="tbr-creases" aria-hidden="true" />
      {id === "stats" ? <StatsPage /> : null}
      {id === "routine" ? <RoutinePage /> : null}
      {id === "curated" ? <CuratedPage onOpen={onOpen} /> : null}
      {id === "book" ? <BookPage workId={workId} /> : null}
      {id === "feed" ? <FeedPage onOpen={onOpen} /> : null}
      {id === "circles" ? <CirclesPage /> : null}
      {id === "reading" ? <ReadingPage /> : null}
      {id === "chats" ? <ChatsPage /> : null}
      {id === "shelf" ? <ShelfPage onOpen={onOpen} /> : null}
      {id === "colophon" ? <ColophonPage onOpen={onOpen} /> : null}
    </div>
  );
}

function StatsPage() {
  const hydrated = usePersistHydrated();
  const byDay = useTbr((s) => s.readingMinutesByDay);
  const sits = useTbr((s) => s.sitHistory);
  const week = useMemo(() => (hydrated ? weekMinutesSeries(byDay) : []), [hydrated, byDay]);
  const total = Math.round(week.reduce((sum, day) => sum + day.minutes, 0));
  const days = week.filter((day) => day.minutes > 0).length;
  const longest = Math.round(Math.max(0, ...((sits ?? []).map((sit) => sit.minutes) )));
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const readDays = Object.entries(byDay ?? {}).filter(([key, minutes]) => key.startsWith(monthKey) && minutes > 0);
  const today = now.getDay();
  return (
    <div className="tbr-sheet-grid">
      <section className="tbr-span tbr-ground">
        <PageHead kicker="4.2 this week" />
        <p className="tbr-stat">{hydrated ? `${total} min` : ""}</p>
        <p className="tbr-meta">Mon to Sun</p>
        {hydrated && total === 0 ? <p className="tbr-body">no sittings yet this week</p> : null}
        <div className="tbr-bars" aria-label="minutes this week">
          {week.map((day, index) => {
            const on = new Date(day.key).getDay() === today && index === week.length - 1;
            return (
              <span key={day.key} className="tbr-bar-col">
                <span
                  className={on ? "tbr-bar is-today" : "tbr-bar"}
                  style={{ height: day.minutes > 0 ? `${Math.min(80, 8 + day.minutes * 4)}px` : "1px" }}
                />
                <span className="tbr-meta">{day.label}</span>
              </span>
            );
          })}
        </div>
      </section>
      <section className="tbr-ground">
        <PageHead kicker="reading days" />
        <p className="tbr-stat">{days}</p>
        <p className="tbr-meta">days with a sitting</p>
      </section>
      <section className="tbr-ground">
        <PageHead kicker={now.toLocaleString("en-US", { month: "long" })} />
        <p className="tbr-stat">{readDays.length}</p>
        <p className="tbr-meta">days read</p>
        <div className="tbr-squares" aria-hidden="true">
          {readDays.slice(0, 16).map(([key]) => (
            <span key={key} className="tbr-square" />
          ))}
        </div>
      </section>
      <section className="tbr-span tbr-paper">
        <PageHead kicker="most often" />
        <p className="tbr-body">{longest > 0 ? `longest sitting ${longest} min` : "no sittings yet"}</p>
        <Link to="/profile" className="tbr-action">
          your account →
        </Link>
      </section>
    </div>
  );
}

function RoutinePage() {
  const sittingMinutes = useTbr((s) => s.sittingMinutes);
  const setSittingMinutes = useTbr((s) => s.setSittingMinutes);
  const [wind, setWind] = useState<WindDown>(() => readWindDown());
  const [days, setDays] = useState<boolean[]>(() => {
    try {
      const raw = localStorage.getItem("tbr-routine-days");
      const parsed = raw ? (JSON.parse(raw) as boolean[]) : null;
      if (parsed?.length === 7) return parsed;
    } catch {
      /* ignore */
    }
    return [true, true, true, true, true, true, false];
  });

  function saveWind(next: WindDown) {
    setWind(next);
    writeWindDown(next);
    applyTbrTime(document.documentElement);
  }

  function saveDays(next: boolean[]) {
    setDays(next);
    localStorage.setItem("tbr-routine-days", JSON.stringify(next));
  }

  const nudgeAt = Math.max(0, wind.from - 5);
  return (
    <div className="tbr-sheet-grid">
      <section className="tbr-span tbr-paper">
        <PageHead kicker="4.3 before sleep" />
        <p className="tbr-time">{formatClock(21 * 60)}</p>
        <p className="tbr-meta">every marked night</p>
        <div className="tbr-choices">
          {SIT_PRESETS.filter((preset) => preset.minutes > 0 && preset.minutes <= 45).map((preset) => (
            <button
              key={preset.minutes}
              type="button"
              className={sittingMinutes === preset.minutes ? "tbr-choice is-on" : "tbr-choice"}
              onClick={() => setSittingMinutes(asSittingMinutes(preset.minutes))}
            >
              {preset.short}
            </button>
          ))}
        </div>
      </section>
      <section className="tbr-span tbr-ground">
        <PageHead kicker="days" />
        <div className="tbr-days">
          {WEEK.map((label, index) => (
            <button
              key={`${label}-${index}`}
              type="button"
              className={days[index] ? "tbr-choice is-on" : "tbr-choice"}
              onClick={() => saveDays(days.map((on, i) => (i === index ? !on : on)))}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="tbr-paper">
        <PageHead kicker="wind down" />
        <p className="tbr-body">night colours from {formatClock(wind.from)}</p>
        <button
          type="button"
          className="tbr-action"
          aria-pressed={wind.on}
          aria-label={wind.on ? "wind down on" : "wind down off"}
          onClick={() => saveWind({ ...wind, on: !wind.on })}
        >
          {wind.on ? "on" : "off"}
        </button>
        <div className="tbr-choices">
          <button
            type="button"
            className="tbr-choice"
            onClick={() => saveWind({ ...wind, on: true, from: Math.max(NIGHT_EARLIEST, wind.from - 15) })}
          >
            earlier
          </button>
          <button
            type="button"
            className="tbr-choice"
            onClick={() => saveWind({ ...wind, from: Math.min(NIGHT_DEFAULT, wind.from + 15) })}
          >
            later
          </button>
        </div>
      </section>
      <section className="tbr-ground">
        <PageHead kicker="nudge" />
        <p className="tbr-body">
          {wind.nudge ? `at ${formatClock(nudgeAt)}, no sound` : "no nudge"}
        </p>
        <button type="button" className="tbr-action" onClick={() => saveWind({ ...wind, nudge: !wind.nudge })}>
          {wind.nudge ? "nudge on" : "set a nudge"}
        </button>
        <Link to="/rituals" className="tbr-action">
          rituals →
        </Link>
      </section>
    </div>
  );
}

function CuratedPage({ onOpen }: { onOpen: (id: FoldId, workId?: string) => void }) {
  const { ready, rows } = useDailyMix();
  const works = rows.flatMap((row) => row.cards.map((card) => card.work)).slice(0, 4);
  return (
    <div className="tbr-sheet-grid">
      <section className="tbr-span tbr-ground">
        <PageHead kicker="for you · curated" />
        <p className="tbr-body">four from the shelf this week</p>
      </section>
      {works.length === 0 ? (
        <section className="tbr-span tbr-paper">
          <p className="tbr-body">{ready ? "nothing picked this week" : ""}</p>
        </section>
      ) : (
        works.map((work, index) => (
          <section key={work.id} className="tbr-paper">
            <PageHead kicker={`3.${index + 1} ~${work.minutes} min`} />
            <button type="button" className="tbr-block-hit" onClick={() => onOpen("book", work.id)}>
              <span className="tbr-title tbr-title-card">{work.title}</span>
              <span className="tbr-meta">
                {work.author}
                {work.year ? ` · ${work.year}` : ""}
              </span>
            </button>
            <span className="tbr-action">read →</span>
          </section>
        ))
      )}
      <section className="tbr-span tbr-ground">
        <Link to="/curated" className="tbr-action">
          curated lists →
        </Link>
      </section>
    </div>
  );
}

function BookPage({ workId }: { workId?: string }) {
  const work = workId ? shelfWork(workId) : undefined;
  if (!work) {
    return (
      <section className="tbr-paper tbr-span">
        <p className="tbr-body">nothing picked this week</p>
        <Link to="/curated" className="tbr-action">
          curated lists →
        </Link>
      </section>
    );
  }
  return (
    <div className="tbr-sheet-grid">
      <section className="tbr-span tbr-paper">
        <PageHead kicker={work.year ? String(work.year) : "for you"} />
        <h1 className="tbr-title tbr-title-book">{work.title}</h1>
        <p className="tbr-meta">{work.author}</p>
        {work.opening ? <p className="tbr-body">{work.opening}</p> : null}
        <p className="tbr-meta">~{work.minutes} min</p>
      </section>
      <section className="tbr-ground">
        <PageHead kicker="why it’s here" />
        <p className="tbr-body">from this week’s shelf</p>
      </section>
      <section className="tbr-ground">
        <PageHead kicker="on shelves" />
        <Link to="/profile" className="tbr-action">
          your shelf →
        </Link>
      </section>
      <section className="tbr-span tbr-paper">
        <Link
          to="/read/$workId"
          params={{ workId: work.id }}
          search={{ at: 0 }}
          className="tbr-action"
        >
          read the first sitting →
        </Link>
      </section>
    </div>
  );
}

function FeedPage({ onOpen }: { onOpen: (id: FoldId, workId?: string) => void }) {
  const sits = useTbr((s) => s.hostedSits);
  const contacts = useTbr((s) => s.contacts);
  const live = sits.find((sit) => !sit.endedAt);
  return (
    <div className="tbr-sheet-grid">
      <section className="tbr-span tbr-circle">
        <PageHead kicker="3.1" />
        {live ? (
          <>
            <p className="tbr-title tbr-title-card">{live.workTitle}</p>
            <p className="tbr-meta">@{live.hostHandle}</p>
          </>
        ) : (
          <>
            <p className="tbr-title">no circle yet</p>
            <button type="button" className="tbr-action" onClick={() => onOpen("circles")}>
              + start a circle
            </button>
          </>
        )}
      </section>
      <section className="tbr-ground">
        <PageHead kicker="3.2 reading now" />
        <button type="button" className="tbr-action" onClick={() => onOpen("reading")}>
          all →
        </button>
      </section>
      <section className="tbr-ground">
        <PageHead kicker="3.3 here now" />
        <p className="tbr-meta">{contacts.length ? `${contacts.length} saved` : "no one else on this phone"}</p>
        <button type="button" className="tbr-action" onClick={() => onOpen("chats")}>
          chat →
        </button>
      </section>
      <section className="tbr-span tbr-circle">
        <Link to="/clubs" className="tbr-action">
          clubs →
        </Link>
        <Link to="/together" className="tbr-action">
          read together →
        </Link>
      </section>
    </div>
  );
}

function CirclesPage() {
  const sits = useTbr((s) => s.hostedSits);
  const live = sits.filter((sit) => !sit.endedAt);
  return (
    <div className="tbr-sheet-stack">
      {live.length === 0 ? (
        <section className="tbr-ground">
          <p className="tbr-body">no circle yet</p>
        </section>
      ) : (
        live.map((sit, index) => (
          <section key={sit.id} className="tbr-circle">
            <PageHead kicker={`3.${index + 1}`} />
            <p className="tbr-title tbr-title-card">{sit.workTitle}</p>
            <p className="tbr-meta">
              @{sit.hostHandle} · {sit.minutes} min
            </p>
            <Link to="/together" className="tbr-action">
              open →
            </Link>
          </section>
        ))
      )}
      <section className="tbr-ground">
        <Link to="/clubs" className="tbr-action">
          + start a circle
        </Link>
        <p className="tbr-meta">{live.length} of yours</p>
      </section>
    </div>
  );
}

function ReadingPage() {
  const last = useLastRead();
  const contacts = useTbr((s) => s.contacts);
  return (
    <div className="tbr-sheet-grid">
      <section className="tbr-paper">
        <PageHead kicker="3.4 you" />
        {last ? (
          <>
            <p className="tbr-title tbr-title-card">{last.title}</p>
            <p className="tbr-meta">{last.author}</p>
            <span className="tbr-progress" style={{ ["--tbr-read" as string]: `${last.percent ?? 0}%` }} />
            <Link to="/read/$workId" params={{ workId: last.id }} search={{ at: last.breathIndex }} className="tbr-action">
              unfold →
            </Link>
          </>
        ) : (
          <p className="tbr-body">no one is reading right now</p>
        )}
      </section>
      {contacts.slice(0, 3).map((person) => (
        <section key={person.id} className="tbr-circle">
          <PageHead kicker={person.name || person.handle} />
          <p className="tbr-meta">@{person.handle}</p>
          <Link to="/friends/$handle" params={{ handle: person.handle }} className="tbr-action">
            ask →
          </Link>
        </section>
      ))}
      {contacts.length === 0 ? (
        <section className="tbr-ground">
          <p className="tbr-body">no one is reading right now</p>
          <Link to="/friends" className="tbr-action">
            friends →
          </Link>
        </section>
      ) : null}
    </div>
  );
}

function ChatsPage() {
  const contacts = useTbr((s) => s.contacts);
  return (
    <div className="tbr-sheet-stack">
      <section className="tbr-ground">
        <PageHead kicker="here now" />
        <Link to="/friends" className="tbr-action">
          + new
        </Link>
      </section>
      {contacts.length === 0 ? (
        <section className="tbr-paper">
          <p className="tbr-body">no messages yet</p>
        </section>
      ) : (
        contacts.map((person) => (
          <section key={person.id} className="tbr-circle">
            <p className="tbr-title tbr-title-list">{person.name || person.handle}</p>
            <p className="tbr-meta">@{person.handle}</p>
            <Link to="/friends/$handle" params={{ handle: person.handle }} className="tbr-action">
              open →
            </Link>
          </section>
        ))
      )}
    </div>
  );
}

function ShelfPage({ onOpen }: { onOpen: (id: FoldId, workId?: string) => void }) {
  const favorites = useTbr((s) => s.favorites);
  const books = favorites.map((id) => shelfWork(id)).filter((work): work is NonNullable<ReturnType<typeof shelfWork>> => Boolean(work));
  return (
    <div className="tbr-sheet-stack">
      <section className="tbr-paper">
        <PageHead kicker="reading and next" />
        {books.length === 0 ? (
          <p className="tbr-body">
            no books yet · <Link to="/curated">find one →</Link>
          </p>
        ) : (
          <div className="tbr-spines">
            {books.slice(0, 12).map((work) => (
              <button key={work.id} type="button" className="tbr-spine" onClick={() => onOpen("book", work.id)}>
                {work.title}
              </button>
            ))}
          </div>
        )}
        <svg className="tbr-shelf-line" viewBox="0 0 340 6" aria-hidden="true">
          <path d="M1 3.4 C60 2.2 120 4.4 180 2.9 C240 2 300 4 339 3.1" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </section>
      <div className="tbr-sheet-grid">
        <section className="tbr-ground">
          <PageHead kicker="4.2 this week" />
          <button type="button" className="tbr-action" onClick={() => onOpen("stats")}>
            stats →
          </button>
        </section>
        <section className="tbr-ground">
          <PageHead kicker="4.3 routine" />
          <button type="button" className="tbr-action" onClick={() => onOpen("routine")}>
            before sleep →
          </button>
        </section>
      </div>
      <section className="tbr-ground">
        <Link to="/profile" className="tbr-action">
          account, shelf, settings →
        </Link>
        <button type="button" className="tbr-action" onClick={() => onOpen("colophon")}>
          last sitting →
        </button>
        <Link to="/import" className="tbr-action">
          import a pdf →
        </Link>
      </section>
    </div>
  );
}

function ColophonPage({ onOpen }: { onOpen: (id: FoldId, workId?: string) => void }) {
  const sits = useTbr((s) => s.sitHistory);
  const last = sits?.at(-1);
  const work = last ? shelfWork(last.workId) : undefined;
  if (!last || !work) {
    return (
      <section className="tbr-paper">
        <p className="tbr-body">no sitting yet</p>
      </section>
    );
  }
  const when = new Date(last.endedAt);
  const clock = when.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <section className="tbr-paper">
      <p className="tbr-title tbr-title-end">{work.title}</p>
      <p className="tbr-meta">
        {work.author}
        {work.year ? ` · ${work.year}` : ""} · {last.minutes} min · {clock}
      </p>
      <p className="tbr-meta">read</p>
      <div className="tbr-end-actions">
        <button type="button" className="tbr-action" onClick={() => onOpen("book", work.id)}>
          next →
        </button>
        <Link to="/friends" className="tbr-action">
          share the line →
        </Link>
      </div>
      <p className="tbr-meta">Sorts Mill Goudy and Azeret Mono</p>
    </section>
  );
}
