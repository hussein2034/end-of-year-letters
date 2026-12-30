import { Instagram, Mail, MessageCircleHeart } from 'lucide-react';
import { Card, LinkButton, PageShell } from '@/components/ui';
import { DEVELOPER_EMAIL, INSTAGRAM_HANDLE } from '@/lib/constants';

export default function ContactPage() {
  return (
    <PageShell
      wide
      title="Contact the developer"
      subtitle="Letters is built by Iconic Kreation. Real human, real replies."
    >
      <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-burgundy-dark">
            <Mail size={20} className="text-gold" /> Email
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            Account help, deletion requests, a letter link that will not open, or an idea that
            would make Letters better — email is best for anything detailed.
          </p>
          <a
            href={`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent('Letters — help / feedback')}`}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-burgundy px-5 py-2.5 text-sm font-semibold text-white hover:bg-burgundy-dark"
          >
            <Mail size={16} /> {DEVELOPER_EMAIL}
          </a>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-burgundy-dark">
            <Instagram size={20} className="text-gold" /> Instagram
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            Updates, new features and letter inspiration live on Instagram. DM us there for
            quick questions.
          </p>
          <a
            href={`https://instagram.com/${INSTAGRAM_HANDLE}`}
            target="_blank" rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-full border border-burgundy/25 bg-white/80 px-5 py-2.5 text-sm font-semibold text-burgundy hover:bg-white"
          >
            <Instagram size={16} /> @{INSTAGRAM_HANDLE}
          </a>
        </Card>
        <Card className="text-center md:col-span-2">
          <MessageCircleHeart className="mx-auto text-gold" size={28} />
          <p className="mt-2 font-serif text-lg font-semibold text-burgundy-dark">
            Thank you for using Letters.
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-stone-600">
            Every letter sent here is someone saying the thing before the year ends. That
            matters to us.
          </p>
          <LinkButton href="/write" className="mt-4">Write a letter</LinkButton>
        </Card>
      </div>
    </PageShell>
  );
}
