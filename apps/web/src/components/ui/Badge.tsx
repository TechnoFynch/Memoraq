import { ReactNode } from 'react';

export type BadgeVariant =
  | 'default'
  | 'accent'
  | 'success'
  | 'warning'
  | 'error'
  | 'info';

const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-[#22283A] text-[#9299AB] border-[#2B3142]',
  accent: 'bg-[#8B6CFF]/15 text-[#B4A0FF] border-[#8B6CFF]/30',
  success: 'bg-[#34D399]/12 text-[#34D399] border-[#34D399]/25',
  warning: 'bg-[#FBBF24]/12 text-[#FBBF24] border-[#FBBF24]/25',
  error: 'bg-[#FB7185]/12 text-[#FB7185] border-[#FB7185]/25',
  info: 'bg-sky-400/12 text-sky-300 border-sky-400/25',
};

export interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({
  variant = 'default',
  children,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
