import { LinkButton, PageShell } from '@/components/ui';

export default function NotFound() {
  return (
    <PageShell size="narrow">
      <div className="py-16 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-burgundy shadow-lg ring-4 ring-gold/50">
          <span className="font-serif text-3xl font-bold text-cream">L</span>
        </div>
        <h1 className="mt-6 font-serif text-3xl font-bold text-burgundy-dark">
          This page is not sealed here
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-stone-600">
          The page you are looking for does not exist. If you followed a letter link, check
          that the whole link was copied.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <LinkButton href="/">Go home</LinkButton>
          <LinkButton href="/write" variant="secondary">Write a letter</LinkButton>
        </div>
      </div>
    </PageShell>
  );
}
