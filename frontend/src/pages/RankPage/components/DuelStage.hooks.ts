import type { MouseEvent, PointerEvent } from "react";

type Options = {
  disabled: boolean;
  ratingFromPoint: (clientX: number, clientY: number, element: HTMLElement) => number;
  onPreview: (zone: number | null) => void;
  onRate: (rating: number) => void;
};

/** Pointer handlers for the invisible five-zone area across both artworks. */
export function useDuelPointer({ disabled, ratingFromPoint, onPreview, onRate }: Options) {
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    if ((event.target as HTMLElement).closest('button, a, [role="button"]')) {
      return;
    }
    onRate(ratingFromPoint(event.clientX, event.clientY, event.currentTarget));
  };

  const handleMouseMove = (event: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    onPreview(ratingFromPoint(event.clientX, event.clientY, event.currentTarget));
  };

  const handleMouseLeave = () => onPreview(null);

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (disabled || event.pointerType === "mouse") return;
    onPreview(ratingFromPoint(event.clientX, event.clientY, event.currentTarget));
  };

  return { handleClick, handleMouseMove, handleMouseLeave, handlePointerDown };
}
