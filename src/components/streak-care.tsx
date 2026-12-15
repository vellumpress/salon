import { useState } from "react";
import {
  clockValue,
  enableReminderPermission,
  parseClock,
  reminderLine,
  RITUAL_NAME_MAX,
  ritualName,
  scheduleCapacitorReminder,
  showStreakNotification,
  subscribeWebPush,
  type ReminderClock,
} from "@/lib/streak-notify";
import { useTbr } from "@/lib/store";
import { MinuteClock } from "@/components/minute-clock";

export function StreakCare() {
  const reminder = useTbr((s) => s.streakReminder);
  const setStreakReminder = useTbr((s) => s.setStreakReminder);
  const [clock, setClock] = useState(clockValue(reminder?.hour ?? 21, reminder?.minute ?? 0));
  const [name, setName] = useState(ritualName(reminder?.name));
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<{ title: string; body: string } | null>(null);

  function parts() {
    return parseClock(clock) ?? { hour: 21, minute: 0 };
  }

  function draft(enabled: boolean): ReminderClock {
    const { hour, minute } = parts();
    return { enabled, hour, minute, name: ritualName(name) };
  }

  function rememberName() {
    const clean = ritualName(name);
    setName(clean);
    if (!reminder?.enabled) return;
    const { hour, minute } = parts();
    setStreakReminder({ enabled: true, hour, minute, name: clean });
  }

  async function save(enabled: boolean) {
    const next = draft(enabled);
    setName(next.name ?? ritualName(name));
    if (enabled) {
      const permission = await enableReminderPermission();
      const native = await scheduleCapacitorReminder(next, reminderLine());
      let push = false;
      if (permission === "granted") {
        try {
          push = Boolean(await subscribeWebPush());
        } catch {
          push = false;
        }
      }
      if (permission === "denied" && !native.scheduled) {
        setNote("Reminders are off in the browser. Your time is saved for the app.");
      } else if (native.scheduled) {
        setNote("We'll remind you then, even if you're away.");
      } else if (push) {
        setNote("Reminders aren't ready yet.");
      } else {
        setNote("We'll remind you then, while you're here.");
      }
    } else {
      await scheduleCapacitorReminder({ ...next, enabled: false }, reminderLine());
      setNote("");
    }
    setStreakReminder(enabled ? next : null);
  }

  async function tryIt() {
    const title = ritualName(name);
    const body = reminderLine();
    setName(title);
    setPreview({ title, body });
    await showStreakNotification(title, body);
  }

  return (
    <section className="tbr-tile cell-nudge">
      <p className="tbr-tile-label">Your ritual</p>
      <p className="tbr-tile-title">Make reading a ritual.</p>
      <p className="tbr-tile-meta">
        Pick a time and we'll remind you. Miss a day? We'll save your streak once.
      </p>
      <div className="flex w-full flex-col">
        <label className="flex h-12 w-full items-center border-t border-ink">
          <span className="sr-only">Ritual name</span>
          <input
            type="text"
            value={name}
            maxLength={RITUAL_NAME_MAX}
            onChange={(event) => setName(event.target.value.slice(0, RITUAL_NAME_MAX))}
            onBlur={rememberName}
            className="min-w-0 flex-1 border-0 bg-transparent font-sans text-base text-ink focus-visible:outline-none"
          />
        </label>
        <div className="flex w-full items-stretch border-t border-ink">
          <label className="flex h-12 min-w-0 flex-1 items-center">
            <span className="sr-only">Reminder time</span>
            <MinuteClock
              value={clock}
              onChange={setClock}
              className="min-w-0 flex-1 border-0 bg-transparent font-sans text-base text-ink"
            />
          </label>
          <button
            type="button"
            onClick={() => void save(!reminder?.enabled)}
            className="h-12 border-l border-ink bg-transparent px-4 font-sans text-sm text-ink"
          >
            {reminder?.enabled ? "On" : "Remind me"}
          </button>
          <button
            type="button"
            onClick={() => void tryIt()}
            className="h-12 border-l border-ink bg-transparent px-4 font-sans text-sm text-ink"
          >
            Try it
          </button>
        </div>
        {preview ? (
          <div className="mt-4 border border-ink px-3 py-3">
            <p className="font-sans text-sm text-ink">{preview.title}</p>
            <p className="mt-1 font-sans text-sm text-ink/70">{preview.body}</p>
          </div>
        ) : null}
        {note ? <p className="mt-3 font-sans text-sm text-ink/70">{note}</p> : null}
      </div>
    </section>
  );
}
