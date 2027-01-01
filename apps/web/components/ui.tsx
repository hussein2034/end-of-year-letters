'use client';

/**
 * Letters design system (web) — Figma 'Web Screen (Responsive)'.
 * Burgundy #5A0F1E, ink #2A0A11, gold #C69C4A/#73530F, lined cream ground,
 * glass cards/inputs (white .55-.7, blur, white border, warm shadow),
 * pill buttons, Playfair/Figtree/Caveat, eyebrow, stamp/envelope motifs.
 * Desktop-first; mobile glass bottom nav always present (PageShell clears it).
 * All pre-existing exports keep their props — new props are additive.
 */
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
} from 'react';
import type {
  ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import Link from 'next/link';
import {
  CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, Info, Loader2, Search,
  TriangleAlert, X, XCircle,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

export type ButtonVariant =
  | 'primary' | 'secondary' | 'tertiary' | 'destructive' | 'danger'
  | 'outline' | 'ghost' | 'icon';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-[#5A0F1E] text-white shadow-[0_14px_30px_rgba(90,15,30,0.3)] hover:bg-burgundy-deep active:bg-burgundy-deep',
  secondary: 'border border-[#C69C4A]/40 bg-white/80 text-[#5A0F1E] shadow-[0_8px_24px_rgba(122,74,40,0.12)] backdrop-blur hover:bg-white',
  tertiary: 'border border-white/85 bg-[#F3DFAE]/80 text-[#2A0D12] shadow-[0_8px_24px_rgba(122,74,40,0.16)] hover:bg-[#F3DFAE]',
  destructive: 'bg-danger text-white shadow-[0_14px_30px_rgba(185,28,28,0.28)] hover:bg-danger-dark',
  danger: 'bg-danger text-white shadow-[0_14px_30px_rgba(185,28,28,0.28)] hover:bg-danger-dark',
  outline: 'border border-[#5A0F1E] bg-white/40 text-[#5A0F1E] backdrop-blur hover:bg-[#5A0F1E] hover:text-white',
  ghost: 'bg-transparent text-[#5A0F1E] hover:bg-burgundy/5',
  icon: 'glass-soft text-[#5A0F1E] hover:bg-white/70',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-4 py-2 text-[13px]',
  md: 'min-h-[46px] px-6 py-2.5 text-[15px]',
  lg: 'min-h-[52px] px-8 py-3 text-base',
  icon: 'h-10 w-10 p-0',
};

function buttonClasses(variant: ButtonVariant, size: ButtonSize, className = '') {
  const resolvedSize = variant === 'icon' && size === 'md' ? 'icon' : size;
  return [
    'pressable inline-flex items-center justify-center gap-2 rounded-full font-bold',
    'disabled:cursor-not-allowed disabled:opacity-50',
    'focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-cream',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[resolvedSize],
    className,
  ].join(' ');
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, sets aria-busy and disables the button. */
  loading?: boolean;
  loadingLabel?: string;
};

export function Button({
  variant = 'primary', size = 'md', loading = false, loadingLabel,
  type = 'button', disabled, className = '', children, ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
    >
      {loading ? <Loader2 className="animate-spin" size={16} aria-hidden /> : null}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
}

export function LinkButton({
  href, variant = 'primary', size = 'md', className = '', children, ariaLabel,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <Link href={href} aria-label={ariaLabel} className={buttonClasses(variant, size, className)}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces & layout                                                   */
/* ------------------------------------------------------------------ */

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`glass-card p-6 sm:p-7 lg:p-8 ${className}`}>
      {children}
    </div>
  );
}

export type PageShellSize = 'narrow' | 'default' | 'wide' | 'full';

const SHELL_WIDTHS: Record<PageShellSize, string> = {
  narrow: 'max-w-[560px]',
  default: 'max-w-[880px]',
  wide: 'max-w-[1200px]',
  full: 'max-w-[1200px]',
};

/**
 * Desktop-first page frame. Below lg the glass bottom nav is always
 * present, so bottom padding clears it (pb-32); at lg+ the top nav
 * takes over and padding relaxes. `wide` is kept for compatibility.
 */
export function PageShell({
  title, subtitle, eyebrow, actions, breadcrumb, children,
  wide = false, size, className = '',
}: {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  size?: PageShellSize;
  className?: string;
}) {
  const width = SHELL_WIDTHS[size ?? (wide ? 'wide' : 'default')];
  return (
    <main
      id="main-content"
      className={`mx-auto w-full px-6 pb-32 pt-6 sm:px-8 lg:px-0 lg:pb-24 lg:pt-10 ${width} ${className}`}
    >
      {breadcrumb ? <div className="mb-4">{breadcrumb}</div> : null}
      {title ? (
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4 lg:mb-10">
          <div className="min-w-0">
            {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
            <h1 className="font-serif text-[34px] font-bold leading-[1.15] text-[#2A0D12] lg:text-[36px]">{title}</h1>
            {subtitle ? <p className="mt-2 max-w-2xl text-[15px] text-ink-soft">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </main>
  );
}

export function SectionHeading({
  title, subtitle, eyebrow, actions, className = '',
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-4 flex flex-wrap items-end justify-between gap-3 ${className}`}>
      <div>
        {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
        <h2 className="font-serif text-xl font-bold text-[#2A0D12]">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-ink-soft">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields                                                         */
/* ------------------------------------------------------------------ */

type FieldMeta = { label?: string; hint?: string; error?: string };

function useFieldIds(idProp: string | undefined, hint?: string, error?: string) {
  const autoId = useId().replace(/:/g, '');
  const id = idProp || `field-${autoId}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return { id, hintId, errorId, describedBy };
}

function FieldLabel({ htmlFor, label, required }: { htmlFor: string; label?: string; required?: boolean }) {
  if (!label) return null;
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-[#2A0D12]">
      {label}
      {required ? <span aria-hidden className="text-danger"> *</span> : null}
    </label>
  );
}

function FieldMessages({ hint, hintId, error, errorId }: {
  hint?: string; hintId?: string; error?: string; errorId?: string;
}) {
  return (
    <>
      {hint ? <span id={hintId} className="mt-1 block text-xs text-ink-mute">{hint}</span> : null}
      {error ? (
        <span id={errorId} role="alert" className="mt-1 block text-xs font-medium text-danger">{error}</span>
      ) : null}
    </>
  );
}

export function Field({
  label, hint, error, id: idProp, className = '', required, ...rest
}: FieldMeta & InputHTMLAttributes<HTMLInputElement>) {
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <div className="block">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <input
        {...rest}
        id={id}
        required={required}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={describedBy ?? rest['aria-describedby']}
        className={`field ${error ? 'field-error' : ''} ${className}`}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

/**
 * Password input with an accessible show/hide toggle. The toggle is
 * type="button" (never submits), keeps focus, and only flips the input
 * type on the same element — the typed value is never cleared.
 */
export function PasswordField({
  label, hint, error, id: idProp, className = '', required, disabled, ...rest
}: FieldMeta & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false);
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <div className="block">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <span className="relative block">
        <input
          {...rest}
          id={id}
          required={required}
          disabled={disabled}
          type={show ? 'text' : 'password'}
          aria-invalid={error ? true : rest['aria-invalid']}
          aria-describedby={describedBy ?? rest['aria-describedby']}
          className={`field pr-12 ${error ? 'field-error' : ''} ${className}`}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          aria-controls={id}
          title={show ? 'Hide password' : 'Show password'}
          onClick={() => setShow((s) => !s)}
          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-mute transition hover:bg-burgundy/5 hover:text-burgundy focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {show ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
        </button>
      </span>
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function TextareaField({
  label, hint, error, id: idProp, className = '', required, ...rest
}: FieldMeta & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <div className="block">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <textarea
        {...rest}
        id={id}
        required={required}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={describedBy ?? rest['aria-describedby']}
        className={`field ${error ? 'field-error' : ''} ${className}`}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function SelectField({
  label, hint, error, id: idProp, className = '', required, children, ...rest
}: FieldMeta & SelectHTMLAttributes<HTMLSelectElement>) {
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <div className="block">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <select
        {...rest}
        id={id}
        required={required}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={describedBy ?? rest['aria-describedby']}
        className={`field ${error ? 'field-error' : ''} ${className}`}
      >
        {children}
      </select>
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function SearchField({
  label = 'Search', hideLabel = true, hint, error, id: idProp,
  className = '', value, onClear, ...rest
}: FieldMeta & { hideLabel?: boolean; onClear?: () => void }
  & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, hint, error);
  const hasValue = value !== undefined && String(value).length > 0;
  return (
    <div className="block">
      {hideLabel
        ? <label htmlFor={id} className="sr-only">{label}</label>
        : <FieldLabel htmlFor={id} label={label} />}
      <span className="relative block">
        <Search
          size={18} aria-hidden
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute"
        />
        <input
          {...rest}
          id={id}
          type="search"
          value={value}
          aria-invalid={error ? true : rest['aria-invalid']}
          aria-describedby={describedBy ?? rest['aria-describedby']}
          className={`field pl-11 ${onClear && hasValue ? 'pr-11' : ''} ${error ? 'field-error' : ''} ${className}`}
        />
        {onClear && hasValue ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={onClear}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-mute transition hover:bg-burgundy/5 hover:text-burgundy focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70"
          >
            <X size={16} aria-hidden />
          </button>
        ) : null}
      </span>
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function Checkbox({
  label, hint, error, id: idProp, className = '', ...rest
}: FieldMeta & { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm text-[#2A0D12]">
        <input
          {...rest}
          id={id}
          type="checkbox"
          aria-invalid={error ? true : rest['aria-invalid']}
          aria-describedby={describedBy ?? rest['aria-describedby']}
          className={`mt-0.5 ${className}`}
        />
        <span>
          <span className="font-medium">{label}</span>
          {hint ? <span id={hintId} className="block text-xs text-ink-mute">{hint}</span> : null}
        </span>
      </label>
      {error ? (
        <span id={errorId} role="alert" className="mt-1 block text-xs font-medium text-danger">{error}</span>
      ) : null}
    </div>
  );
}

export function Radio({
  label, hint, id: idProp, className = '', ...rest
}: { label: string; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const autoId = useId().replace(/:/g, '');
  const id = idProp || `radio-${autoId}`;
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm text-[#2A0D12]">
      <input {...rest} id={id} type="radio" className={`mt-0.5 ${className}`} />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-ink-mute">{hint}</span> : null}
      </span>
    </label>
  );
}

export function RadioGroup({
  legend, hint, error, children, className = '',
}: {
  legend: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  const autoId = useId().replace(/:/g, '');
  const hintId = hint ? `radiogroup-${autoId}-hint` : undefined;
  const errorId = error ? `radiogroup-${autoId}-error` : undefined;
  return (
    <fieldset
      aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
      aria-invalid={error ? true : undefined}
      className={className}
    >
      <legend className="mb-2 text-sm font-semibold text-[#2A0D12]">{legend}</legend>
      <div className="space-y-2">{children}</div>
      {hint ? <p id={hintId} className="mt-1 text-xs text-ink-mute">{hint}</p> : null}
      {error ? <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-danger">{error}</p> : null}
    </fieldset>
  );
}

export function Toggle({
  label, hint, checked, onChange, disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-semibold text-[#2A0D12]">{label}</span>
        {hint ? <span className="block text-xs text-ink-mute">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`pressable relative h-7 w-12 shrink-0 rounded-full border border-white/85 shadow-[inset_0_1px_4px_rgba(90,15,30,0.18)] focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-cream disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-[#5A0F1E]' : 'bg-white/60 backdrop-blur'}`}
      >
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-[#FFF8E7] shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback: notices, badges, loading, empty / error states            */
/* ------------------------------------------------------------------ */

export type NoticeKind = 'info' | 'error' | 'success' | 'warn';

export function Notice({
  kind = 'info', children, className = '',
}: {
  kind?: NoticeKind;
  children: ReactNode;
  className?: string;
}) {
  const styles: Record<NoticeKind, string> = {
    info: 'border-white/85 bg-white/60 text-[#2A0D12] backdrop-blur',
    error: 'border-burgundy/30 bg-burgundy-mist/80 text-burgundy-deep backdrop-blur',
    success: 'border-[#C69C4A]/50 bg-gold-tint/80 text-[#2A0D12] backdrop-blur',
    warn: 'border-[#C69C4A]/60 bg-[#F3DFAE]/80 text-[#2A0D12] backdrop-blur',
  };
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'info' ? Info : TriangleAlert;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`flex gap-2 rounded-[20px] border px-4 py-3 text-sm shadow-[0_10px_28px_rgba(122,74,40,0.14)] ${styles[kind]} ${className}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SetupNotice() {
  return (
    <Notice kind="warn">
      <strong>Setup pending:</strong> the new Letters database schema/RPCs have not been
      applied to the Supabase project yet, so live data cannot load. The page is ready and
      will work as soon as the migration lands.
    </Notice>
  );
}

export type BadgeVariant =
  | 'neutral' | 'burgundy' | 'gold' | 'success' | 'warning' | 'danger' | 'info' | 'outline';

export function Badge({
  variant = 'neutral', children, className = '',
}: {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}) {
  const styles: Record<BadgeVariant, string> = {
    neutral: 'border border-white/85 bg-white/60 text-ink-soft backdrop-blur',
    burgundy: 'bg-[#5A0F1E] text-white',
    gold: 'bg-[#C69C4A]/30 text-[#2A0D12]',
    success: 'bg-gold-tint text-[#8A6A1F]',
    warning: 'bg-[#F3DFAE] text-[#8A6A1F]',
    danger: 'bg-burgundy-mist text-burgundy-deep',
    info: 'border border-white/85 bg-white/60 text-[#5A0F1E] backdrop-blur',
    outline: 'border border-burgundy/30 bg-white/40 text-burgundy backdrop-blur',
  };
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${styles[variant]} ${className}`}>
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2.5 py-16 text-[#5A0F1E]">
      <Loader2 className="animate-spin" size={22} aria-hidden />
      <span className="hand text-2xl leading-none">{label}</span>
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-[12px] ${className}`} />;
}

export function SkeletonCard({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <Card className={className}>
      <div role="status" aria-label="Loading">
        <Skeleton className="h-6 w-2/5" />
        <div className="mt-4 space-y-2">
          {Array.from({ length: lines }).map((_, i) => (
            <Skeleton key={i} className={`h-4 ${i === lines - 1 ? 'w-3/5' : 'w-full'}`} />
          ))}
        </div>
        <Skeleton className="mt-5 h-10 w-32 rounded-full" />
      </div>
    </Card>
  );
}

export function EmptyState({
  title, body, action, icon, className = '',
}: {
  title: string;
  body: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`py-10 text-center ${className}`}>
      {icon ? (
        <div className="mb-3 flex justify-center text-[#8A6A1F]">{icon}</div>
      ) : (
        <div aria-hidden className="envelope relative mx-auto mb-5 flex h-20 w-32 items-center justify-center rounded-[12px]">
          <span className="seal relative z-10 flex h-10 w-10 items-center justify-center rounded-full font-serif text-lg font-bold">L</span>
        </div>
      )}
      <p className="font-serif text-xl font-semibold text-[#2A0D12]">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}

export function ErrorState({
  title = 'Something went wrong', body, action, onRetry,
}: {
  title?: string;
  body: string;
  action?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <Card className="py-10 text-center">
      <XCircle className="mx-auto text-[#5A0F1E]" size={32} aria-hidden />
      <p role="alert" className="mt-3 font-serif text-xl font-semibold text-[#2A0D12]">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft">{body}</p>
      {action || onRetry ? (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {onRetry ? <Button type="button" onClick={onRetry}>Try again</Button> : null}
          {action}
        </div>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Breadcrumb & tooltip                                                */
/* ------------------------------------------------------------------ */

export type BreadcrumbItem = { label: string; href?: string };

export function Breadcrumb({ items, className = '' }: { items: BreadcrumbItem[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-mute">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1.5">
              {i > 0 ? <ChevronRight size={14} aria-hidden className="text-ink-mute" /> : null}
              {item.href && !last ? (
                <Link href={item.href} className="font-medium text-burgundy hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={last ? 'font-semibold text-[#5A0F1E]' : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Lightweight tooltip: shows on hover and keyboard focus of its child. */
export function Tooltip({
  label, children, side = 'top',
}: {
  label: string;
  children: ReactNode;
  side?: 'top' | 'bottom';
}) {
  const [open, setOpen] = useState(false);
  const id = `tooltip-${useId().replace(/:/g, '')}`;
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={open ? id : undefined} className="inline-flex">{children}</span>
      {open ? (
        <span
          role="tooltip"
          id={id}
          className={`pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-burgundy-deep px-3 py-1.5 text-xs font-medium text-cream shadow-lift animate-fade-in ${
            side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          {label}
        </span>
      ) : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export type TabItem = {
  id: string;
  label: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  content?: ReactNode;
};

export function Tabs({
  items, value, defaultValue, onChange, ariaLabel = 'Sections', className = '',
}: {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const baseId = useId().replace(/:/g, '');
  const [internal, setInternal] = useState(defaultValue ?? items[0]?.id);
  const active = value ?? internal;
  const listRef = useRef<HTMLDivElement>(null);

  const select = useCallback((id: string) => {
    if (value === undefined) setInternal(id);
    onChange?.(id);
  }, [value, onChange]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const enabled = items.filter((t) => !t.disabled);
    if (!enabled.length) return;
    e.preventDefault();
    const idx = enabled.findIndex((t) => t.id === active);
    const next =
      e.key === 'Home' ? enabled[0]
      : e.key === 'End' ? enabled[enabled.length - 1]
      : enabled[(idx + (e.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length];
    select(next.id);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)
      ?.focus();
  }

  const activeItem = items.find((t) => t.id === active);

  return (
    <div className={className}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={onKeyDown}
        className="glass-soft inline-flex max-w-full flex-wrap gap-1 rounded-[26px] p-1.5"
      >
        {items.map((item) => {
          const selected = item.id === active;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              data-tab-id={item.id}
              id={`${baseId}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={item.content !== undefined ? `${baseId}-panel-${item.id}` : undefined}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => select(item.id)}
              className={`pressable inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70 disabled:cursor-not-allowed disabled:opacity-50 ${
                selected
                  ? 'border-[#5A0F1E] bg-[#5A0F1E] text-white shadow-[0_10px_24px_rgba(90,15,30,0.3)]'
                  : 'border-transparent bg-transparent text-[#5A0F1E] hover:bg-white/70'
              }`}
            >
              {item.label}
              {item.badge !== undefined ? (
                <span className={`rounded-full px-1.5 text-[11px] font-bold ${selected ? 'bg-white/20 text-white' : 'bg-[#C69C4A]/30 text-[#2A0D12]'}`}>
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {activeItem?.content !== undefined ? (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${activeItem.id}`}
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          className="mt-4"
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal / dialog                                                      */
/* ------------------------------------------------------------------ */

export function Modal({
  open, onClose, title, description, children, footer,
  size = 'md', closeOnBackdrop = true, hideClose = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  closeOnBackdrop?: boolean;
  hideClose?: boolean;
}) {
  const baseId = useId().replace(/:/g, '');
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    (first ?? panel)?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={closeOnBackdrop ? onClose : undefined}
        className="absolute inset-0 cursor-default bg-[#2A0D12]/50 backdrop-blur-sm animate-fade-in"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${baseId}-title`}
        aria-describedby={description ? `${baseId}-desc` : undefined}
        tabIndex={-1}
        className={`relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-[26px] border border-white/90 bg-cream-paper p-5 pt-7 shadow-[0_24px_56px_rgba(90,15,30,0.28)] animate-pop-in sm:p-6 sm:pt-8 ${widths[size]}`}
      >
        <div aria-hidden className="airmail absolute inset-x-0 top-0" />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={`${baseId}-title`} className="font-serif text-2xl font-bold text-[#2A0D12]">{title}</h2>
            {description ? <p id={`${baseId}-desc`} className="mt-1 text-sm text-ink-soft">{description}</p> : null}
          </div>
          {!hideClose ? (
            <Button type="button" variant="icon" aria-label="Close" onClick={onClose} className="-mr-1 -mt-1 shrink-0">
              <X size={20} aria-hidden />
            </Button>
          ) : null}
        </div>
        <div className="mt-4">{children}</div>
        {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

/** Alias — same component, dialog naming. */
export const Dialog = Modal;

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export type ToastKind = 'info' | 'success' | 'error' | 'warn';
export type ToastItem = { id: number; kind: ToastKind; title?: string; message: string };

const TOAST_STYLES: Record<ToastKind, string> = {
  info: 'border-white/85 bg-white/70 text-[#2A0D12] backdrop-blur',
  success: 'border-[#C69C4A]/50 bg-gold-tint/90 text-[#2A0D12] backdrop-blur',
  error: 'border-burgundy/30 bg-burgundy-mist/90 text-burgundy-deep backdrop-blur',
  warn: 'border-[#C69C4A]/60 bg-[#F3DFAE]/90 text-[#2A0D12] backdrop-blur',
};

export function Toast({
  kind = 'info', title, message, onDismiss,
}: {
  kind?: ToastKind;
  title?: string;
  message: string;
  onDismiss?: () => void;
}) {
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'error' ? XCircle : kind === 'info' ? Info : TriangleAlert;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-[20px] border px-4 py-3 text-sm shadow-[0_18px_42px_rgba(122,74,40,0.22)] animate-toast-in ${TOAST_STYLES[kind]}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <p>{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className="shrink-0 rounded-full p-1 transition hover:bg-black/5 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70"
        >
          <X size={15} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

type ToastApi = {
  toast: (message: string, options?: { kind?: ToastKind; title?: string; duration?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback<ToastApi['toast']>((message, options) => {
    const id = nextId.current++;
    setToasts((prev) => [...prev.slice(-3), { id, kind: options?.kind ?? 'info', title: options?.title, message }]);
    const duration = options?.duration ?? 4500;
    if (duration > 0) window.setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  const api: ToastApi = {
    toast,
    success: (message, title) => toast(message, { kind: 'success', title }),
    error: (message, title) => toast(message, { kind: 'error', title }),
    info: (message, title) => toast(message, { kind: 'info', title }),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6"
      >
        {toasts.map((t) => (
          <Toast key={t.id} kind={t.kind} title={t.title} message={t.message} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Table                                                               */
/* ------------------------------------------------------------------ */

export type TableColumn<Row> = {
  key: string;
  header: ReactNode;
  align?: 'left' | 'center' | 'right';
  className?: string;
  render: (row: Row) => ReactNode;
};

export function Table<Row>({
  columns, rows, rowKey, caption, empty, className = '',
}: {
  columns: TableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  caption?: string;
  empty?: ReactNode;
  className?: string;
}) {
  const align = { left: 'text-left', center: 'text-center', right: 'text-right' } as const;
  return (
    <div className={`glass-card overflow-x-auto ${className}`}>
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-burgundy/15 bg-[#F3DFAE]/60">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`eyebrow px-4 py-3 ${align[col.align ?? 'left']} ${col.className ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-burgundy/10">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-ink-mute">
                {empty ?? 'Nothing here yet.'}
              </td>
            </tr>
          ) : rows.map((row) => (
            <tr key={rowKey(row)} className="transition hover:bg-white/50">
              {columns.map((col) => (
                <td key={col.key} className={`px-4 py-3 align-top ${align[col.align ?? 'left']} ${col.className ?? ''}`}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Alias for call sites that prefer the data-table name. */
export const DataTable = Table;

/* ------------------------------------------------------------------ */
/* Pagination                                                          */
/* ------------------------------------------------------------------ */

export function Pagination({
  page, totalPages, onPageChange, className = '',
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  const current = Math.min(Math.max(page, 1), totalPages);

  const pages: (number | 'ellipsis')[] = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || Math.abs(p - current) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== 'ellipsis') pages.push('ellipsis');
  }

  const btn = 'pressable flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-sm font-semibold focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/70 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <nav aria-label="Pagination" className={`flex flex-wrap items-center justify-center gap-1.5 ${className}`}>
      <button
        type="button"
        aria-label="Previous page"
        disabled={current <= 1}
        onClick={() => onPageChange(current - 1)}
        className={`${btn} text-burgundy hover:bg-burgundy/5`}
      >
        <ChevronLeft size={17} aria-hidden />
      </button>
      {pages.map((p, i) => p === 'ellipsis' ? (
        <span key={`ellipsis-${i}`} aria-hidden className="px-1 text-ink-mute">…</span>
      ) : (
        <button
          key={p}
          type="button"
          aria-label={`Page ${p}`}
          aria-current={p === current ? 'page' : undefined}
          onClick={() => onPageChange(p)}
          className={`${btn} ${p === current
            ? 'bg-[#5A0F1E] text-white shadow-[0_10px_24px_rgba(90,15,30,0.3)]'
            : 'glass-soft text-[#5A0F1E] hover:bg-white/70'}`}
        >
          {p}
        </button>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={current >= totalPages}
        onClick={() => onPageChange(current + 1)}
        className={`${btn} text-burgundy hover:bg-burgundy/5`}
      >
        <ChevronRight size={17} aria-hidden />
      </button>
    </nav>
  );
}
