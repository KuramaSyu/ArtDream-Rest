import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The scoring-zone preview sheet opens once as soon as a pair is ready, on
 * desktop and mobile alike. It stays open until the visitor acknowledges it.
 */
export function useRankGuide(ready: boolean) {
  const [open, setOpen] = useState(false);
  const autoShown = useRef(false);

  useEffect(() => {
    if (autoShown.current || !ready) return;
    autoShown.current = true;
    setOpen(true);
  }, [ready]);

  const show = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  return { open, show, close };
}
