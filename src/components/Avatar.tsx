import type { AvatarTone } from '../utils/format';

interface AvatarProps {
  initials: string;
  tone?: AvatarTone;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
}

export function Avatar({ initials, tone = 'sage', size = 'md', online = false }: AvatarProps) {
  const sizeClass = size === 'md' ? '' : ` ${size}`;
  return (
    <span className={`avatar ${tone}${sizeClass}`} aria-hidden="true">
      {initials}
      {online && <i className="online-dot presence-dot" />}
    </span>
  );
}
