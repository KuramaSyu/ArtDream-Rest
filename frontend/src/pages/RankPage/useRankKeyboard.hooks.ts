import { useEffect } from "react";

type Options = {
  disabled: boolean;
  onPick: (side: "left" | "right") => void;
  onRate: (rating: number) => void;
};

/** Arrow keys soft-pick a side; number keys 1–5 rate the current pair. */
export function useRankKeyboard({ disabled, onPick, onRate }: Options) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (disabled) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      // Never steal keys from text and select controls.
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select, [role="combobox"], [role="listbox"]')
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onPick("left");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onPick("right");
      } else if (event.key >= "1" && event.key <= "5") {
        event.preventDefault();
        onRate(Number(event.key));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
}
