import { forwardRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import clsx from 'clsx';
import Input from './Input';

/** A password field with a show/hide button and a Caps Lock warning. */
const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>>(
  ({ className, onKeyDown, onKeyUp, onBlur, ...props }, ref) => {
    const [shown, setShown] = useState(false);
    const [capsLock, setCapsLock] = useState(false);
    const checkCaps = (e: KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);

    return (
      <div className="w-full min-w-0">
        <div className="relative">
          <Input
            ref={ref}
            type={shown ? 'text' : 'password'}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className={clsx('pr-12', className)}
            onKeyDown={(e) => {
              checkCaps(e);
              onKeyDown?.(e);
            }}
            onKeyUp={(e) => {
              checkCaps(e);
              onKeyUp?.(e);
            }}
            onBlur={(e) => {
              setCapsLock(false);
              onBlur?.(e);
            }}
            {...props}
          />
          <button
            type="button"
            aria-label={shown ? 'Hide password' : 'Show password'}
            title={shown ? 'Hide password' : 'Show password'}
            // Keeps the cursor in the field.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShown(!shown)}
            className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-sm text-ink-tertiary hover:bg-surface-hover hover:text-ink"
          >
            {shown ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {capsLock ? (
          <p role="status" className="mt-1.5 text-xs text-warning">
            Caps Lock is on
          </p>
        ) : null}
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';

export default PasswordInput;
