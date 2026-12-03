import { useEffect, useState } from 'react';
import { fetchAuthorizedBlobUrl, getCachedMediaUrl } from '../api/media';

export function useAuthorizedMedia(endpoint?: string | null): string | null {
  const cached = getCachedMediaUrl(endpoint);
  const [resolved, setResolved] = useState<{ endpoint: string; url: string } | null>(null);

  useEffect(() => {
    if (!endpoint || cached) return;
    let cancelled = false;

    void fetchAuthorizedBlobUrl(endpoint).then((url) => {
      if (!cancelled && url) {
        setResolved({ endpoint, url });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [endpoint, cached]);

  if (!endpoint) return null;
  if (cached) return cached;
  return resolved && resolved.endpoint === endpoint ? resolved.url : null;
}
