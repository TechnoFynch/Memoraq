'use client';

import { ReactNode, useState } from 'react';

export interface TooltipProps {
  content: string;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom';
}

export function Tooltip({
  content,
  children,
  side = 'right',
}: TooltipProps) {
  const [visible, setVisible] = useState(false);

  const positionClasses =
    side === 'right'
      ? 'left-full top-1/2 -translate-y-1/2 ml-2.5'
      : side === 'bottom'
        ? 'top-full left-1/2 -translate-x-1/2 mt-2'
        : 'bottom-full left-1/2 -translate-x-1/2 mb-2';

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <div
          role="tooltip"
          className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-md border border-[#2B3142] bg-[#22283A] px-2.5 py-1 text-xs font-medium text-[#F5F5FA] shadow-lg ${positionClasses}`}
        >
          {content}
        </div>
      )}
    </div>
  );
}
