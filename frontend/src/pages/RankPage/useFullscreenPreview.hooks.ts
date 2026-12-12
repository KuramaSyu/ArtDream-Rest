import { useCallback, useState } from "react";
import type { ImageItem } from "../../api/types";

export function useFullscreenPreview() {
  const [image, setImage] = useState<ImageItem | null>(null);
  const [loaded, setLoaded] = useState(false);

  const open = useCallback((item: ImageItem) => {
    setLoaded(false);
    setImage(item);
  }, []);

  const close = useCallback(() => setImage(null), []);
  const markLoaded = useCallback(() => setLoaded(true), []);

  return { image, loaded, open, close, markLoaded };
}
