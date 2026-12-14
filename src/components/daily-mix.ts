import { useEffect, useMemo, useState } from "react";
import { usePersistHydrated } from "@/components/resume-link";
import { homeMixRows, mixHistoryFromState } from "@/lib/catalog/home-mix";
import { dayKey } from "@/lib/day-key";
import { useTbr } from "@/lib/store";

/**
 * Today's shelf rows. Kept off the curated page module so a failed card
 * chunk cannot stop the home screen from painting.
 */
export function useDailyMix() {
  const hydrated = usePersistHydrated();
  const progress = useTbr((state) => state.progress);
  const favorites = useTbr((state) => state.favorites);
  const sitHistory = useTbr((state) => state.sitHistory);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    setDay(dayKey(Date.now()));
  }, []);

  const ready = Boolean(hydrated && day);
  const rows = useMemo(() => {
    if (!day) return [];
    const history = ready ? mixHistoryFromState({ progress, favorites, sitHistory }) : mixHistoryFromState(null);
    return homeMixRows(history, day);
  }, [day, ready, progress, favorites, sitHistory]);

  return { ready, day, rows };
}
