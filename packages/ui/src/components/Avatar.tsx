import type { HTMLAttributes } from 'react';

type AvatarProps = HTMLAttributes<HTMLDivElement> & {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  status?: 'online' | 'idle' | 'offline';
};

export function Avatar({ name, src, size = 'md', status, className = '', ...props }: AvatarProps) {
  const initials = name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className={['orbit-avatar-wrap', className].filter(Boolean).join(' ')} {...props}>
      <div className={`orbit-avatar orbit-avatar--${size}`} aria-label={name}>
        {src ? <img src={src} alt="" /> : <span>{initials}</span>}
      </div>
      {status && <span className={`orbit-avatar__status orbit-avatar__status--${status}`} aria-label={status} />}
    </div>
  );
}
