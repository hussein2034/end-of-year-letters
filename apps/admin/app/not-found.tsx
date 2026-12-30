import Link from 'next/link';
import { buttonClassName } from '@letters/ui/classes';
import { AdminCentered } from '@/components/AdminCentered';

export default function AdminNotFound() {
  return (
    <AdminCentered title="Page not found">
        <p className="text-sm leading-6 text-ink-soft">
          This admin page does not exist. It may have been moved, or the link may be out of date.
        </p>
        <div className="mt-5">
          <Link href="/" className={buttonClassName()}>
            Back to overview
          </Link>
        </div>
    </AdminCentered>
  );
}
