'use client';

/**
 * @letters/ui — shared design system for the Letters web + admin apps.
 *
 * Visual language (kept in step with apps/web): cream ground (#fff8e7),
 * burgundy primary (#6b1229 / dark #5a0f1e), gold accent (#c69c4a), white
 * translucent cards, pill buttons, serif display headings in the apps.
 * Both apps define burgundy/cream/gold in their Tailwind config and scan
 * this package, so classes here resolve in either app.
 *
 * Backward compatible with the original exports: Button (button attrs +
 * variant), PasswordField (label + input attrs) and Card (children) keep
 * working; everything else is additive.
 */

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { CheckCircle2, Eye, EyeOff, Info, Inbox, Loader2, TriangleAlert, X } from 'lucide-react';

import {
  buttonClassName,
  cx,
  focusRingClass,
  type ButtonSize,
  type ButtonVariant,
} from './classes';

export { buttonClassName, cx, focusRingClass, type ButtonSize, type ButtonVariant };
export const glassCardClass = _glass; export const eyebrowClass = _eyebrow;
export { tokens } from './tokens';
import { eyebrowClass as _eyebrow, glassCardClass as _glass, glassPillClass, pageHClass, subClass } from './classes';
export { glassPillClass, pageHClass, subClass };
export function Eyebrow({children,className=''}:{children:ReactNode;className?:string}){return <p className={`${_eyebrow} ${className}`}>{children}</p>;}
export function GlassCard({children,className=''}:{children:ReactNode;className?:string}){return <div className={`${_glass} ${className}`}>{children}</div>;}
export function Seal({size=76,label='L'}:{size?:number;label?:string}){return <span aria-hidden style={{width:size,height:size,fontSize:size*.4}} className="grid place-items-center rounded-full bg-[radial-gradient(circle_at_35%_28%,#8c2036,#4a0c1c_68%)] font-serif text-[#f6d9a8] shadow-[0_8px_18px_rgba(80,10,20,.4)]">{label}</span>;}

/* ------------------------------------------------------------------ Button */

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, sets aria-busy and disables the button. */
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, fullWidth = false, disabled, className = '', children, type, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClassName({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="shrink-0 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

/* -------------------------------------------------------------------- Card */

export function Card({
  children,
  className = '',
  padding = 'md',
}: {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}) {
  const pads = { none: '', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' } as const;
  return (
    <div
      className={cx(
        'rounded-3xl border border-[#ecdfc2] bg-white/85 shadow-[0_8px_30px_rgba(107,18,41,0.07)]',
        pads[padding],
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ Fields */

function fieldClassName(error?: string, extra = ''): string {
  return cx(
    'w-full rounded-xl border bg-white/90 px-3.5 py-2.5 text-sm text-[#2b0a12] placeholder:text-stone-400',
    'transition-colors disabled:cursor-not-allowed disabled:opacity-55',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/70',
    error ? 'border-red-400 focus-visible:border-red-500' : 'border-burgundy/20 focus-visible:border-burgundy',
    extra,
  );
}

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  htmlFor: string;
  hintId?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}

function FieldShell({ label, hint, error, required, htmlFor, hintId, errorId, className = '', children }: FieldShellProps) {
  return (
    <div className={cx('block', className)}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-burgundy-dark">
        {label}
        {required ? (
          <span aria-hidden className="text-burgundy">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-xs text-stone-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, error, containerClassName, id, className = '', required, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint && !error ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={inputId}
      hintId={hintId}
      errorId={errorId}
      className={containerClassName}
    >
      <input
        ref={ref}
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId ?? hintId}
        className={fieldClassName(error, className)}
        {...rest}
      />
    </FieldShell>
  );
});

export interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

/** Password input with a show/hide eye toggle (aria-pressed, labelled). */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
  { label, hint, error, containerClassName, id, className = '', required, disabled, ...rest },
  ref,
) {
  const [show, setShow] = useState(false);
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint && !error ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={inputId}
      hintId={hintId}
      errorId={errorId}
      className={containerClassName}
    >
      <span className="relative block">
        <input
          ref={ref}
          id={inputId}
          type={show ? 'text' : 'password'}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId ?? hintId}
          className={fieldClassName(error, cx('pr-12', className))}
          {...rest}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          aria-controls={inputId}
          onClick={() => setShow((v) => !v)}
          className={cx(
            'absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-stone-500 transition-colors hover:text-burgundy disabled:cursor-not-allowed disabled:opacity-50',
            focusRingClass,
          )}
        >
          {show ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
        </button>
      </span>
    </FieldShell>
  );
});

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, hint, error, containerClassName, id, className = '', required, children, ...rest },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = hint && !error ? `${selectId}-hint` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={selectId}
      hintId={hintId}
      errorId={errorId}
      className={containerClassName}
    >
      <select
        ref={ref}
        id={selectId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId ?? hintId}
        className={fieldClassName(error, cx('capitalize', className))}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
});

export interface TextareaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(function TextareaField(
  { label, hint, error, containerClassName, id, className = '', required, ...rest },
  ref,
) {
  const autoId = useId();
  const textareaId = id ?? autoId;
  const hintId = hint && !error ? `${textareaId}-hint` : undefined;
  const errorId = error ? `${textareaId}-error` : undefined;
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={textareaId}
      hintId={hintId}
      errorId={errorId}
      className={containerClassName}
    >
      <textarea
        ref={ref}
        id={textareaId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId ?? hintId}
        className={fieldClassName(error, className)}
        {...rest}
      />
    </FieldShell>
  );
});

/* ------------------------------------------------------------------ Notice */

export type NoticeKind = 'info' | 'error' | 'success' | 'warn';

const noticeStyles: Record<NoticeKind, string> = {
  info: 'border-sky-200 bg-sky-50 text-sky-950',
  error: 'border-red-200 bg-red-50 text-red-950',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  warn: 'border-amber-300 bg-amber-50 text-amber-950',
};

export function Notice({
  kind = 'info',
  title,
  children,
  className = '',
}: {
  kind?: NoticeKind;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'info' ? Info : TriangleAlert;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={cx('flex gap-2.5 rounded-2xl border px-4 py-3.5 text-sm leading-6', noticeStyles[kind], className)}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title ? <p className="mb-0.5 font-semibold">{title}</p> : null}
        <div className="break-words">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- Badge */

export type BadgeTone = 'neutral' | 'burgundy' | 'gold' | 'success' | 'warn' | 'danger' | 'info';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-stone-100 text-stone-700 ring-stone-200',
  burgundy: 'bg-burgundy/10 text-burgundy ring-burgundy/20',
  gold: 'bg-gold/15 text-[#7a5c1e] ring-gold/40',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  warn: 'bg-amber-50 text-amber-900 ring-amber-300',
  danger: 'bg-red-50 text-red-800 ring-red-200',
  info: 'bg-sky-50 text-sky-900 ring-sky-200',
};

export function Badge({
  tone = 'neutral',
  dot = false,
  className = '',
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
        badgeTones[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/* -------------------------------------------------------- Skeleton/Spinner */

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={cx('animate-pulse rounded-xl bg-burgundy/10 motion-reduce:animate-none', className)} />;
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-burgundy">
      <Loader2 className="animate-spin motion-reduce:animate-none" size={22} aria-hidden />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  message,
  action,
  className = '',
}: {
  title?: string;
  body?: string;
  /** Shorthand for body when there is no title. */
  message?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cx('py-10 text-center', className)}>
      <Inbox size={28} className="mx-auto text-gold" aria-hidden />
      {title ? <p className="mt-3 font-serif text-xl font-semibold text-burgundy-dark">{title}</p> : null}
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">{body ?? message}</p>
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </Card>
  );
}

/* ------------------------------------------------------------------- Modal */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeLabel = 'Close dialog',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  closeLabel?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      // Keep Tab inside the dialog.
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2b0a12]/50 p-4 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cx(
          'max-h-[90dvh] w-full overflow-y-auto rounded-3xl border border-[#ecdfc2] bg-cream p-5 shadow-2xl sm:p-6',
          widths[size],
        )}
      >
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-serif text-xl font-bold text-burgundy-dark">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-sm leading-6 text-stone-600">
                {description}
              </p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className={cx(
              'shrink-0 rounded-full border border-burgundy/20 bg-white/85 p-2 text-burgundy transition-colors hover:bg-white',
              focusRingClass,
            )}
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="mt-4">{children}</div>
        {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}
