import { useCallback, useEffect, useState } from "react";
import { emptyRankFilters, type RankFiltersDraft } from "../types";

/** Keeps the dialog draft local and refreshes it from the applied filters on open. */
export function useRankFiltersDialog(open: boolean, applied: RankFiltersDraft) {
  const [draft, setDraft] = useState<RankFiltersDraft>(applied);

  useEffect(() => {
    if (open) setDraft({ ...applied });
  }, [open, applied]);

  const update = useCallback(
    <K extends keyof RankFiltersDraft>(key: K, value: RankFiltersDraft[K]) => {
      setDraft((previous) => ({ ...previous, [key]: value }));
    },
    [],
  );

  const resetDraft = useCallback(() => setDraft(emptyRankFilters()), []);

  return { draft, update, resetDraft };
}
