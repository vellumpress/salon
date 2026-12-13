/** Wind-down moves night earlier than 8:30 PM. Off keeps the handoff clock. */

export const WIND_KEY = "tbr-wind-down";
export const NIGHT_DEFAULT = 20 * 60 + 30;
/** Earliest night, so dusk still has a gap after 6:00 PM. */
export const NIGHT_EARLIEST = 18 * 60 + 30;

export type WindDown = {
  on: boolean;
  /** Minutes from midnight when night colours begin. */
  from: number;
  nudge: boolean;
};

export const WIND_DEFAULT: WindDown = { on: false, from: NIGHT_DEFAULT, nudge: false };

export function clampNightFrom(minute: number): number {
  if (!Number.isFinite(minute)) return NIGHT_DEFAULT;
  return Math.max(NIGHT_EARLIEST, Math.min(NIGHT_DEFAULT, Math.round(minute)));
}

export function readWindDown(): WindDown {
  if (typeof localStorage === "undefined") return WIND_DEFAULT;
  try {
    const raw = localStorage.getItem(WIND_KEY);
    if (!raw) return WIND_DEFAULT;
    const parsed = JSON.parse(raw) as Partial<WindDown>;
    return {
      on: Boolean(parsed.on),
      from: clampNightFrom(typeof parsed.from === "number" ? parsed.from : NIGHT_DEFAULT),
      nudge: Boolean(parsed.nudge),
    };
  } catch {
    return WIND_DEFAULT;
  }
}

export function writeWindDown(next: WindDown) {
  const value = { ...next, from: clampNightFrom(next.from) };
  localStorage.setItem(WIND_KEY, JSON.stringify(value));
  window.dispatchEvent(new Event("tbr-wind"));
}

/** Minute the reader and chrome should treat as the start of night. */
export function nightBoundaryMinute(wind = readWindDown()): number {
  return wind.on ? wind.from : NIGHT_DEFAULT;
}
