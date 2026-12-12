import { useCallback, useRef, useState } from "react";
import type { Side } from "./types";

/**
 * Tracks the hovered/clicked five-zone position, the picked side and which
 * artwork should drive the palette. Kept free of API calls so the voting and
 * feed hooks can share it without coupling.
 */
export function useRankInteraction(isWideLayout: boolean) {
  const [picked, setPicked] = useState<Side | null>(null);
  const [activeZone, setActiveZone] = useState<number | null>(null);
  const [themeSide, setThemeSide] = useState<Side>("left");
  const lastPickedSide = useRef<Side>("left");
  const startedAt = useRef(Date.now());

  const resetForPair = useCallback(() => {
    setThemeSide(lastPickedSide.current);
    setPicked(null);
    setActiveZone(null);
    startedAt.current = Date.now();
  }, []);

  const ratingFromPoint = useCallback(
    (clientX: number, clientY: number, element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      // Desktop results are side-by-side, so columns map to 1–5.
      // Mobile results are stacked, so rows map to 1–5.
      const ratio = isWideLayout
        ? (clientX - rect.left) / rect.width
        : (clientY - rect.top) / rect.height;
      return Math.min(5, Math.max(1, Math.floor(ratio * 5) + 1));
    },
    [isWideLayout],
  );

  // Hovering 1/2 previews the left artwork, 4/5 the right one. 3 (a draw)
  // deliberately keeps the current palette.
  const previewZone = useCallback((zone: number | null) => {
    setActiveZone(zone);
    if (zone === null || zone === 3) return;
    setThemeSide(zone < 3 ? "left" : "right");
  }, []);

  const markSoftPick = useCallback((side: Side) => {
    lastPickedSide.current = side;
    setThemeSide(side);
    setPicked(side);
    setActiveZone(side === "left" ? 2 : 4);
  }, []);

  const markRating = useCallback((rating: number) => {
    if (rating !== 3) {
      const side: Side = rating < 3 ? "left" : "right";
      lastPickedSide.current = side;
      setThemeSide(side);
    }
    setPicked(rating === 3 ? null : rating < 3 ? "left" : "right");
    setActiveZone(rating);
  }, []);

  const clearPick = useCallback(() => setPicked(null), []);

  const elapsedMs = useCallback(() => Date.now() - startedAt.current, []);

  const activeSide: Side | null =
    activeZone === null || activeZone === 3 ? null : activeZone < 3 ? "left" : "right";

  return {
    picked,
    activeZone,
    themeSide,
    activeSide,
    ratingFromPoint,
    previewZone,
    markSoftPick,
    markRating,
    clearPick,
    resetForPair,
    elapsedMs,
  };
}
