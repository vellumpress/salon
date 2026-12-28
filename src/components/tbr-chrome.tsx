import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import chatSvg from "../../public/icons/chat.svg?raw";
import circleSvg from "../../public/icons/circle.svg?raw";
import homeSvg from "../../public/icons/home.svg?raw";
import readSvg from "../../public/icons/read.svg?raw";
import searchSvg from "../../public/icons/search.svg?raw";

const ICON_FILES = {
  search: searchSvg,
  chat: chatSvg,
  home: homeSvg,
  read: readSvg,
  circle: circleSvg,
} as const;

/** Hand-drawn marks. Stroke paths, slightly off a perfect circle, in currentColor. */
export function TbrIcon({
  name,
  size = 16,
}: {
  name: "search" | "chat" | "home" | "read" | "circle" | "you" | "sit";
  size?: number;
}) {
  const file = ICON_FILES[name as keyof typeof ICON_FILES];
  if (file) {
    const sized = file
      .replace('width="24"', `width="${size}"`)
      .replace('height="24"', `height="${size}"`);
    return (
      <span
        className="tbr-glyph"
        style={{ width: size, height: size }}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: sized }}
      />
    );
  }
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.05,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "search") {
    return (
      <svg {...common}>
        <path d="M11 5.2c2.8-.3 5.4 1.6 5.7 4.4.3 2.9-1.7 5.5-4.6 5.8-2.7.3-5.3-1.6-5.6-4.3C6.2 8 8.2 5.5 11 5.2z" />
        <path d="M15.2 15.4l3.3 3.5" />
      </svg>
    );
  }
  if (name === "chat") {
    return (
      <svg {...common}>
        <path d="M5 6.2h13.2c.4 2.2.2 6.4-.4 8.2-.4 1.2-1.6 1.8-3.2 1.7H9.2L5.4 19v-3.2C4.2 14.2 4 8.4 5 6.2z" />
      </svg>
    );
  }
  if (name === "home") {
    return (
      <svg {...common}>
        <path d="M4.5 11.2L12 4.8l7.6 6.5" />
        <path d="M7 10.6V19h10V10.4" />
      </svg>
    );
  }
  if (name === "read") {
    return (
      <svg {...common}>
        <path d="M5 6.2c2.2-.5 4.4-.2 7 .6 2.6-.8 4.8-1.1 7-.6v11.2c-2.2-.4-4.6 0-7 1-2.4-1-4.8-1.4-7-1V6.2z" />
        <path d="M12 6.8v11.2" />
      </svg>
    );
  }
  if (name === "circle") {
    return (
      <svg {...common}>
        <path d="M8.2 9.2a2.1 2.2 0 1 1 .2 0" />
        <path d="M15.6 9a2.1 2.2 0 1 1 .15.2" />
        <path d="M5.2 17.2c.6-2.4 2.2-3.6 4.2-3.5 1.6.1 2.4 1 2.6 1.2.3-.3 1.2-1.2 2.8-1.2 2 .1 3.6 1.2 4.2 3.6" />
      </svg>
    );
  }
  if (name === "you") {
    return (
      <svg {...common}>
        <path d="M12 5.4a3.1 3.2 0 1 1-.2.1" />
        <path d="M6.2 18.4c.8-3 2.8-4.4 5.8-4.3 3 .1 5 1.4 5.8 4.4" />
      </svg>
    );
  }
  return (
    <svg {...common} width={size} height={size}>
      <path d="M8.2 4.2h7.4c.3 1.6.2 3.2 0 4.6-.4 2.2-1.2 3.6-3.6 5.2-2.4-1.5-3.3-3-3.7-5.2-.2-1.4-.3-3 0-4.6z" />
      <path d="M8.4 19.2c1.2.5 2.4.7 3.6.6 1.2.1 2.4-.1 3.6-.6" />
      <path d="M12 14.2v1.6" />
      <path d="M9.2 8.4h5.4c-.2 2.2-.8 3.6-2.7 4.6-1.8-1-2.4-2.4-2.7-4.6z" fill="var(--tbr-grain, currentColor)" stroke="none" />
    </svg>
  );
}

/* Perimeter loops. They stay in the outer band of the box so a wide
   italic title is circled, not slashed. The ends overlap like a pen. */
const SCRAWL_PATHS = [
  "M38 4C18 3 8 4 4 5C2 7 1 30 1 58C1 82 2 94 6 97C18 101 55 101 80 99C94 98 99 96 99 90C99 62 99 22 98 8C97 4 72 2 40 3C26 3 16 4 30 5",
  "M34 5C16 3 7 4 3 6C1 8 2 34 1 60C1 84 2 95 7 98C20 102 58 101 82 99C95 97 99 95 99 88C99 60 98 20 97 7C96 3 70 2 36 3C22 4 12 4 28 6",
  "M42 4C20 2 9 3 4 5C2 7 1 36 1 62C1 86 3 95 8 98C22 102 60 101 84 99C96 97 99 94 99 86C99 58 99 18 97 6C96 3 68 2 40 3C24 3 14 4 32 6",
];

/** A loose pen loop around inline content. It does not take space or taps. */
export function Scrawl({ children, variant = 0 }: { children: ReactNode; variant?: number }) {
  const d = SCRAWL_PATHS[Math.abs(variant) % SCRAWL_PATHS.length] ?? SCRAWL_PATHS[0];
  return (
    <span className="tbr-scrawl">
      {children}
      <svg className="tbr-scrawl-loop" viewBox="0 0 100 102" preserveAspectRatio="none" aria-hidden="true">
        <path pathLength="1" d={d} />
      </svg>
    </span>
  );
}

export function TbrPen({ width }: { width: number }) {
  const w = Math.max(26, width);
  return (
    <svg className="tbr-pen" width={w} height={6} viewBox={`0 0 ${w} 6`} aria-hidden="true">
      <path
        d={`M1 3.6 C${(w * 0.3).toFixed(1)} 2.2 ${(w * 0.6).toFixed(1)} 4.4 ${(w - 1).toFixed(1)} 2.8`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TbrIndex({ cell }: { cell: 1 | 2 | 3 | 4 }) {
  const on = (n: number) => (n === cell ? "tbr-index-on" : "tbr-index-off");
  return (
    <svg className="tbr-index" viewBox="0 0 13 13" width="13" height="13" aria-hidden="true">
      <rect className={on(1)} x="0.5" y="0.5" width="5" height="5" />
      <rect className={on(2)} x="7.5" y="0.5" width="5" height="5" />
      <rect className={on(3)} x="0.5" y="7.5" width="5" height="5" />
      <rect className={on(4)} x="7.5" y="7.5" width="5" height="5" />
    </svg>
  );
}

export function TbrTally() {
  return (
    <svg className="tbr-tally" viewBox="0 0 26 18" width="26" height="18" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M${3 + i * 5.5} 2.5 L${3.4 + i * 5.5} 15.5`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      ))}
      <path d="M0.5 12.5 C8 9 15 6.5 24 3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

const NAV = [
  { id: "home", n: "1", label: "Home", to: "/", icon: "home" as const },
  { id: "read", n: "2", label: "Read", to: "/curated", icon: "read" as const },
  { id: "circle", n: "3", label: "Circle", to: "/clubs", icon: "circle" as const },
  { id: "you", n: "4", label: "You", to: "/profile", icon: "you" as const },
];

export function TbrNav({
  current,
  read,
  onTab,
}: {
  current: "home" | "read" | "circle" | "you";
  read?: { id: string; at: number };
  /** When set, Home, Circle, and You stay in the folded pages. Read still opens the book. */
  onTab?: (id: "home" | "circle" | "you") => void;
}) {
  return (
    <>
      {/* Board pages shrink to their content. This paper fill grows on a
          short board so the tab bar still sits on the viewport edge. */}
      <div className="tbr-board-fill" aria-hidden="true" />
      <nav className="tbr-nav" aria-label="Sections">
        {NAV.map((item) => {
          const on = item.id === current;
          const className = on ? "tbr-nav-item is-on" : "tbr-nav-item";
          const body = (
            <>
              <span className="tbr-nav-row">
                <TbrIcon name={item.icon} />
                <span>
                  {item.n} {item.label}
                </span>
              </span>
            </>
          );
          if (item.id === "read" && read) {
            return (
              <Link
                key={item.id}
                to="/read/$workId"
                params={{ workId: read.id }}
                search={{ at: read.at }}
                className={className}
                aria-current={on ? "page" : undefined}
              >
                {body}
              </Link>
            );
          }
          const foldTab = item.id === "home" || item.id === "circle" || item.id === "you" ? item.id : null;
          return (
            <Link
              key={item.id}
              to={item.to}
              className={className}
              aria-current={on ? "page" : undefined}
              onClick={
                onTab && foldTab
                  ? (event) => {
                      event.preventDefault();
                      onTab(foldTab);
                    }
                  : undefined
              }
            >
              {body}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function TbrAction({ children }: { children: ReactNode }) {
  return <span className="tbr-action">{children}</span>;
}
