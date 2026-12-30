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
  primary: 'bg-burgundy text-white shadow-sm hover:bg-burgundy-dark active:bg-burgundy-dark',
  secondary:
    'border border-burgundy/25 bg-white/85 text-burgundy hover:border-burgundy/50 hover:bg-white',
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
