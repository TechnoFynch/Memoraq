export interface ProgressBarProps {
  value?: number;
  indeterminate?: boolean;
  variant?: 'accent' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}

const fillColors = {
  accent: 'bg-[#8B6CFF]',
  success: 'bg-[#34D399]',
  warning: 'bg-[#FBBF24]',
  error: 'bg-[#FB7185]',
};

export function ProgressBar({
  value = 0,
  indeterminate = false,
  variant = 'accent',
  size = 'md',
  label,
  className = '',
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const heightClass = size === 'sm' ? 'h-1.5' : 'h-2';

  return (
    <div className={`w-full ${className}`}>
      <div
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuenow={indeterminate ? undefined : clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`w-full overflow-hidden rounded-full bg-[#22283A] ${heightClass}`}
      >
        {indeterminate ? (
          <div
            className={`h-full w-2/5 rounded-full animate-indeterminate ${fillColors[variant]}`}
          />
        ) : (
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${fillColors[variant]}`}
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
    </div>
  );
}
