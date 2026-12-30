import Link from 'next/link';
import { Card } from '@letters/ui';
import { buttonClassName } from '@letters/ui/classes';

export default function AdminNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-burgundy">End-of-Year Letters</p>
      <h1 className="mt-1 font-serif text-3xl font-bold text-burgundy-dark">Page not found</h1>
      <Card className="mt-6">
        <p className="text-sm leading-6 text-stone-600">
          This admin page does not exist. It may have been moved, or the link may be out of date.
        </p>
        <div className="mt-5">
          <Link href="/" className={buttonClassName()}>
            Back to overview
          </Link>
        </div>
      </Card>
    </main>
  );
}
