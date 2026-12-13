/**
 * Day, dusk, and night for the chrome.
 * Day 6:00–17:59, dusk 18:00–20:29, night 20:30–5:59.
 * The 20-minute crossfade is centered on each boundary.
 * Ink snaps at the midpoint so a blend never passes through an unreadable gray.
 * applyTbrTime is self-contained so a head script can call it before React.
 */

export type TbrPhase = "day" | "dusk" | "night";

export function applyTbrTime(root: HTMLElement, now?: Date): TbrPhase {
  const tokens = {
    day: {
      ground: "#28508e",
      groundInk: "#f7f0e0",
      groundMuted: "#c1c6cb",
      groundRule: "#5673a0",
      groundGreen: "#8fd0b8",
      paper: "#b9a97f",
      paperInk: "#17140f",
      paperMuted: "#413b2c",
      paperRule: "#958866",
      paperGreen: "#1d5a4a",
      circle: "#8c2b25",
      circleInk: "#f7f0e0",
      circleMuted: "#d9b9ac",
      circleRule: "#a4564e",
      circleGreen: "#8fd0b8",
      grain: "#8c2b25",
    },
    dusk: {
      ground: "#203c68",
      groundInk: "#f7f0e0",
      groundMuted: "#a5acb2",
      groundRule: "#4f6482",
      groundGreen: "#8fd0b8",
      paper: "#948866",
      paperInk: "#17140f",
      paperMuted: "#242018",
      paperRule: "#786e53",
      paperGreen: "#163a30",
      circle: "#6d231e",
      circleInk: "#f7f0e0",
      circleMuted: "#c3a296",
      circleRule: "#8b5049",
      circleGreen: "#8fd0b8",
      grain: "#6e1a10",
    },
    night: {
      ground: "#152033",
      groundInk: "#f7f0e0",
      groundMuted: "#8b8c8d",
      groundRule: "#474e59",
      groundGreen: "#8cc9b1",
      paper: "#625a44",
      paperInk: "#f7f0e0",
      paperMuted: "#dcd5c4",
      paperRule: "#837b66",
      paperGreen: "#8cc9b1",
      circle: "#411815",
      circleInk: "#f7f0e0",
      circleMuted: "#a0887f",
      circleRule: "#694842",
      circleGreen: "#8cc9b1",
      grain: "#ffb27a",
    },
  } as const;
  const radius = 10;
  let nightAt = 20 * 60 + 30;
  try {
    const raw = globalThis.localStorage?.getItem("tbr-wind-down");
    if (raw) {
      const parsed = JSON.parse(raw) as { on?: boolean; from?: number };
      if (parsed?.on && typeof parsed.from === "number") {
        nightAt = Math.max(18 * 60 + 30, Math.min(20 * 60 + 30, Math.round(parsed.from)));
      }
    }
  } catch {
    /* private mode */
  }
  const bounds = [
    { at: 6 * 60, from: "night" as const, to: "day" as const },
    { at: 18 * 60, from: "day" as const, to: "dusk" as const },
    { at: nightAt, from: "dusk" as const, to: "night" as const },
  ];
  const clock = now ?? new Date();
  const minute = clock.getHours() * 60 + clock.getMinutes();
  let phase: "day" | "dusk" | "night" = "night";
  let from: "day" | "dusk" | "night" = "night";
  let to: "day" | "dusk" | "night" = "night";
  let blend = 0;
  for (const boundary of bounds) {
    const delta = minute - boundary.at;
    if (delta < -radius || delta > radius) continue;
    const t = (delta + radius) / (radius * 2);
    const x = Math.min(1, Math.max(0, t));
    blend = x * x * (3 - 2 * x);
    from = boundary.from;
    to = boundary.to;
    phase = blend < 0.5 ? from : to;
    break;
  }
  if (blend === 0 && from === to) {
    if (minute >= 6 * 60 + radius && minute < 18 * 60 - radius) phase = "day";
    else if (minute >= 18 * 60 + radius && minute < nightAt - radius) phase = "dusk";
    else phase = "night";
    from = phase;
    to = phase;
  }
  const reduce =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = reduce || blend <= 0 ? tokens[phase] : blend < 0.5 ? tokens[from] : tokens[to];
  const mix = (a: string, b: string) => {
    if (reduce || blend <= 0) return a;
    const channels = [0, 1, 2].map((index) => {
      const left = Number.parseInt(a.slice(1 + index * 2, 3 + index * 2), 16);
      const right = Number.parseInt(b.slice(1 + index * 2, 3 + index * 2), 16);
      return Math.round(left + (right - left) * blend);
    });
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  };
  const start = tokens[from];
  const finish = tokens[to];
  const painted = {
    ...end,
    ground: mix(start.ground, finish.ground),
    groundRule: mix(start.groundRule, finish.groundRule),
    paper: mix(start.paper, finish.paper),
    paperRule: mix(start.paperRule, finish.paperRule),
    circle: mix(start.circle, finish.circle),
    circleRule: mix(start.circleRule, finish.circleRule),
    grain: mix(start.grain, finish.grain),
  };
  root.dataset.time = phase;
  const style = root.style;
  const vars: Array<[keyof typeof painted, string]> = [
    ["ground", "--tbr-ground"],
    ["groundInk", "--tbr-ground-ink"],
    ["groundMuted", "--tbr-ground-muted"],
    ["groundRule", "--tbr-ground-rule"],
    ["groundGreen", "--tbr-ground-green"],
    ["paper", "--tbr-paper"],
    ["paperInk", "--tbr-paper-ink"],
    ["paperMuted", "--tbr-paper-muted"],
    ["paperRule", "--tbr-paper-rule"],
    ["paperGreen", "--tbr-paper-green"],
    ["circle", "--tbr-circle"],
    ["circleInk", "--tbr-circle-ink"],
    ["circleMuted", "--tbr-circle-muted"],
    ["circleRule", "--tbr-circle-rule"],
    ["circleGreen", "--tbr-circle-green"],
    ["grain", "--tbr-grain"],
  ];
  for (const [key, name] of vars) style.setProperty(name, painted[key]);
  style.setProperty("--color-paper", painted.paper);
  style.setProperty("--color-ink", painted.paperInk);
  style.setProperty("--color-muted", painted.paperMuted);
  style.setProperty("--color-paper-deep", painted.paperRule);
  return phase;
}
