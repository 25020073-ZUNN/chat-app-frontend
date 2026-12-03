import { useState } from 'react';
import { useAuthorizedMedia } from '../hooks/useAuthorizedMedia';
import type { AvatarTone } from '../utils/format';

interface AvatarProps {
  initials: string;
  src?: string | null;
  alt?: string;
  tone?: AvatarTone;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
}

export function Avatar({
  initials,
  src,
  alt = '',
  tone = 'sage',
  size = 'md',
  online = false,
}: AvatarProps) {
  const blobUrl = useAuthorizedMedia(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const sizeClass = size === 'md' ? '' : ` ${size}`;
  const showImage = Boolean(blobUrl && failedSrc !== blobUrl);

  return (
    <span className={`avatar ${tone}${sizeClass}`} aria-hidden={!alt || undefined}>
      {showImage ? (
        <img
          className="avatar-img"
          src={blobUrl!}
          alt={alt}
          onError={() => setFailedSrc(blobUrl)}
        />
      ) : (
        initials
      )}
      {online && <i className="online-dot presence-dot" />}
    </span>
  );
}
