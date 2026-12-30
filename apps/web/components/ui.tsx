'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2, TriangleAlert, Info, CheckCircle2 } from 'lucide-react';

export function Button({
  variant = 'primary',
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  const styles: Record<string, string> = {
    primary: 'bg-burgundy text-white hover:bg-burgundy-dark shadow-sm',
    secondary: 'bg-white/80 border border-burgundy/20 text-burgundy hover:bg-white',
    ghost: 'bg-transparent text-burgundy hover:bg-burgundy/5',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  };
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-gold ${styles[variant]} ${className}`}
    />
  );
}

export function LinkButton({
  href, variant = 'primary', className = '', children,
}: {
  href: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  className?: string;
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    primary: 'bg-burgundy text-white hover:bg-burgundy-dark shadow-sm',
    secondary: 'bg-white/80 border border-burgundy/20 text-burgundy hover:bg-white',
    ghost: 'bg-transparent text-burgundy hover:bg-burgundy/5',
  };
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-gold ${styles[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-white/60 bg-white/75 p-5 shadow-[0_8px_30px_rgba(107,18,41,0.08)] backdrop-blur ${className}`}>
      {children}
    </div>
  );
}

export function Field({
  label, hint, ...rest
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-burgundy-dark">{label}</span>
      <input {...rest} className={`field ${rest.className || ''}`} />
      {hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
    </label>
  );
}

export function PasswordField({
  label, hint, ...rest
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-burgundy-dark">{label}</span>
      <span className="relative block">
        <input {...rest} type={show ? 'text' : 'password'} className="field pr-12" />
        <button
          type="button"
          aria-label={show ? 'Hide password' : 'Show password'}
          onClick={() => setShow((s) => !s)}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-500 hover:text-burgundy"
        >
          {show ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </span>
      {hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
    </label>
  );
}

export function Notice({
  kind = 'info', children,
}: {
  kind?: 'info' | 'error' | 'success' | 'warn';
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    error: 'border-red-200 bg-red-50 text-red-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warn: 'border-amber-200 bg-amber-50 text-amber-900',
  };
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'info' ? Info : TriangleAlert;
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex gap-2 rounded-2xl border px-4 py-3 text-sm ${styles[kind]}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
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

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-burgundy">
      <Loader2 className="animate-spin" size={22} />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function PageShell({
  title, subtitle, children, wide = false,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <main className={`mx-auto w-full px-4 pb-32 pt-8 sm:px-6 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
      {title ? (
        <header className="mb-6">
          <h1 className="font-serif text-3xl font-bold text-burgundy-dark sm:text-4xl">{title}</h1>
          {subtitle ? <p className="mt-2 text-stone-600">{subtitle}</p> : null}
        </header>
      ) : null}
      {children}
    </main>
  );
}

export function EmptyState({
  title, body, action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="py-10 text-center">
      <p className="font-serif text-xl font-semibold text-burgundy-dark">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-stone-600">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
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
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium text-burgundy-dark">{label}</span>
        {hint ? <span className="block text-xs text-stone-500">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? 'bg-burgundy' : 'bg-stone-300'}`}
      >
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </label>
  );
}
