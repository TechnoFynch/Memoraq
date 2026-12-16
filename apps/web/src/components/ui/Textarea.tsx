import { forwardRef, TextareaHTMLAttributes, useId } from 'react';

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const textareaId = id ?? generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={textareaId}
            className="block text-xs font-medium text-[#9299AB]"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          aria-invalid={Boolean(error)}
          className={`w-full min-h-24 rounded-lg bg-[#141824] border px-3.5 py-2.5 text-sm text-[#F5F5FA] placeholder:text-[#9299AB]/60 transition-colors focus:outline-none focus:ring-2 focus:ring-[#8B6CFF]/50 ${
            error
              ? 'border-[#FB7185] focus:border-[#FB7185]'
              : 'border-[#2B3142] focus:border-[#8B6CFF]'
          } disabled:opacity-50 ${className}`}
          {...props}
        />
        {error && <p className="text-xs text-[#FB7185]">{error}</p>}
        {!error && hint && <p className="text-xs text-[#9299AB]">{hint}</p>}
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';
