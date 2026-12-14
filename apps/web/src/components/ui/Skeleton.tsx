export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-[#22283A] ${className}`}
      aria-hidden="true"
    />
  );
}
