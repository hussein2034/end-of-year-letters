/**
 * Server-safe class helpers for @letters/ui.
 *
 * index.tsx is a client module (PasswordField/Modal use hooks), so plain
 * functions exported from it cannot be called by React Server Components.
 * Anything that only builds a class string lives here instead and is
 * re-exported from index.tsx for client code. Server components should
 * import these from '@letters/ui/classes'.
 */

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Shared focus ring: visible on keyboard focus, gold on cream. */
export const focusRingClass =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-cream';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'text-white bg-[linear-gradient(160deg,#6d1626,#4a0c1c)] shadow-[0_14px_30px_rgba(74,12,28,.28)] hover:bg-[linear-gradient(160deg,#7a1a2e,#560f22)] active:scale-[.98]',
  secondary: 'border border-white/80 bg-[rgba(255,252,246,.5)] text-burgundy shadow-[0_8px_22px_rgba(122,74,40,.10)] backdrop-blur-[10px] hover:bg-[rgba(255,252,246,.75)]',
  ghost: 'bg-transparent text-burgundy hover:bg-burgundy/5',
  danger: 'bg-red-700 text-white shadow-sm hover:bg-red-800',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'gap-1.5 px-3.5 py-1.5 text-xs',
  md: 'gap-2 px-5 py-2.5 text-sm',
  lg: 'gap-2 px-6 py-3 text-base',
};

/** Class string for styling an <a>/Link exactly like a Button. */
export function buttonClassName({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cx(
    'inline-flex items-center justify-center rounded-full font-semibold transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
    focusRingClass,
    buttonVariants[variant] ?? buttonVariants.primary,
    buttonSizes[size],
    fullWidth && 'w-full',
    className,
  );
}

/* Dec-28 glass system (inventory exact values) */
export const glassCardClass =
  'rounded-[26px] border border-white/75 bg-[rgba(255,252,246,.55)] shadow-[0_16px_38px_rgba(122,74,40,.12),inset_0_1px_0_rgba(255,255,255,.85)] backdrop-blur-[14px] backdrop-saturate-150';
export const glassPillClass =
  'rounded-full border border-white/85 bg-[rgba(255,250,242,.62)] p-1.5 shadow-[0_18px_42px_rgba(122,74,40,.20),inset_0_1px_0_#fff] backdrop-blur-[16px] backdrop-saturate-[160%]';
export const eyebrowClass = 'text-left text-[11px] font-bold uppercase tracking-[.22em] text-[#8a6a1f]';
export const pageHClass =
  'text-left font-serif text-[clamp(38px,10.5vw,54px)] font-bold leading-[1.08] text-[#2a1210]';
export const subClass = 'text-left leading-[1.55] text-[#7c665e]';
