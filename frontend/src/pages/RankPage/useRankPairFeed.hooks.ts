import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../api/client";
import type { ImageItem, ImageRequestFilters } from "../../api/types";

/**
 * Loads random pairs, keeps the recently shown image ids to avoid repeats and
 * exposes explicit retry/skip actions.
 */
export function useRankPairFeed(
  filters: ImageRequestFilters,
  onPairLoaded?: () => void,
) {
  const [pair, setPair] = useState<ImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const recent = useRef<string[]>([]);

  const loadPair = useCallback(
    async (exclude: string[]) => {
      setLoading(true);
      setError("");
      try {
        let items = await api.randomImages(2, exclude, undefined, filters);
        if (items.length < 2 && exclude.length > 0) {
          items = await api.randomImages(2, [], undefined, filters);
        }
        setPair(items);
        onPairLoaded?.();
        if (items.length < 2) {
          setError("ArtDream needs at least two artworks to start a duel.");
        }
      } catch (loadError) {
        setError(
          loadError instanceof ApiError
            ? loadError.message
            : "Could not find two artworks. Try again in a moment.",
        );
        setPair([]);
      } finally {
        setLoading(false);
      }
    },
    [filters, onPairLoaded],
  );

  useEffect(() => {
    void loadPair(recent.current);
  }, [loadPair, reloadTick]);

  const rememberPair = useCallback((items: ImageItem[]) => {
    const ids = items.map((item) => item.id);
    recent.current = [
      ...ids,
      ...recent.current.filter((id) => !ids.includes(id)),
    ].slice(0, 12);
  }, []);

  const retry = useCallback(() => setReloadTick((tick) => tick + 1), []);

  const skip = useCallback(
    (items: ImageItem[]) => {
      rememberPair(items);
      setReloadTick((tick) => tick + 1);
    },
    [rememberPair],
  );

  return {
    pair,
    loading,
    error,
    recent,
    loadPair,
    retry,
    skip,
    rememberPair,
  };
}
