import { ReactNode } from 'react';

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2B3142] bg-[#1B2030]/60 px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#F5F5FA]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#9299AB]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
