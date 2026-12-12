import { useCallback, useMemo, useState } from "react";
import type { ImageRequestFilters, User } from "../../api/types";
import { emptyRankFilters, type RankFiltersDraft } from "./types";

/**
 * Holds the applied pair-source filters and the dialog visibility. The draft
 * lives in the dialog component so the page does not keep two copies around.
 */
export function useRankFilters(user: User | null) {
  const [applied, setApplied] = useState<RankFiltersDraft>(emptyRankFilters);
  const [open, setOpen] = useState(false);

  const requestFilters = useMemo<ImageRequestFilters>(
    () => ({
      visibility: applied.visibility || undefined,
      mine: (applied.onlyMine && Boolean(user)) || undefined,
      uploadedBy: applied.friends.trim() || undefined,
      service: applied.service.trim() || undefined,
      includeAuthors: applied.includeAuthors.trim() || undefined,
      excludeAuthors: applied.excludeAuthors.trim() || undefined,
      includeTitles: applied.includeTitles.trim() || undefined,
      excludeTitles: applied.excludeTitles.trim() || undefined,
    }),
    [applied, user],
  );

  const filtersActive = useMemo(
    () =>
      Boolean(
        applied.visibility ||
          applied.onlyMine ||
          applied.friends.trim() ||
          applied.service.trim() ||
          applied.includeAuthors.trim() ||
          applied.excludeAuthors.trim() ||
          applied.includeTitles.trim() ||
          applied.excludeTitles.trim(),
      ),
    [applied],
  );

  const openDialog = useCallback(() => setOpen(true), []);
  const closeDialog = useCallback(() => setOpen(false), []);

  const apply = useCallback((next: RankFiltersDraft) => {
    setApplied(next);
    setOpen(false);
  }, []);

  const reset = useCallback(() => {
    setApplied(emptyRankFilters());
    setOpen(false);
  }, []);

  return {
    applied,
    open,
    requestFilters,
    filtersActive,
    openDialog,
    closeDialog,
    apply,
    reset,
  };
}
