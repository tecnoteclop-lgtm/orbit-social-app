type SkeletonProps = { variant?: 'line' | 'avatar' | 'card'; width?: string; height?: string; className?: string };

export function Skeleton({ variant = 'line', width, height, className = '' }: SkeletonProps) {
  return <span className={['orbit-skeleton', `orbit-skeleton--${variant}`, className].filter(Boolean).join(' ')} style={{ width, height }} />;
}

export function SkeletonPost() {
  return (
    <div className="orbit-skeleton-post" aria-hidden="true">
      <Skeleton variant="avatar" />
      <div className="orbit-skeleton-post__lines">
        <Skeleton width="42%" />
        <Skeleton width="92%" />
        <Skeleton width="68%" />
      </div>
    </div>
  );
}
