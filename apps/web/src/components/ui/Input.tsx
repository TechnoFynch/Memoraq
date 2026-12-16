import { forwardRef, InputHTMLAttributes, ReactNode, useId } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      hint,
      leftIcon,
      rightElement,
      className = '',
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-[#9299AB]"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="pointer-events-none absolute left-3 text-[#9299AB]">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            className={`w-full h-10 rounded-lg bg-[#141824] border text-sm text-[#F5F5FA] placeholder:text-[#9299AB]/60 transition-colors focus:outline-none focus:ring-2 focus:ring-[#8B6CFF]/50 ${
              error
                ? 'border-[#FB7185] focus:border-[#FB7185]'
                : 'border-[#2B3142] focus:border-[#8B6CFF]'
            } ${leftIcon ? 'pl-9.5' : 'pl-3.5'} ${
              rightElement ? 'pr-10' : 'pr-3.5'
            } disabled:opacity-50 ${className}`}
            {...props}
          />
          {rightElement && (
            <span className="absolute right-2.5 flex items-center">
              {rightElement}
            </span>
          )}
        </div>
        {error && <p className="text-xs text-[#FB7185]">{error}</p>}
        {!error && hint && <p className="text-xs text-[#9299AB]">{hint}</p>}
      </div>
    );
  },
);

Input.displayName = 'Input';
