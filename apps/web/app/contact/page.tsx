import { Instagram, Mail, MessageCircleHeart } from 'lucide-react';
import { Card, LinkButton, PageShell } from '@/components/ui';
import { DEVELOPER_EMAIL, INSTAGRAM_HANDLE } from '@/lib/constants';

/* PDF motifs: gold eyebrow, stamp chips, airmail stripe, Caveat sign-off. */
const airmail = 'pointer-events-none absolute inset-x-0 top-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]';
const stampChip =
  'grid h-12 w-10 shrink-0 -rotate-2 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] text-[#e8c678] shadow';

export default function ContactPage() {
  return (
    <PageShell
      wide
      eyebrow="Letters · Contact"
      title="Contact the developer"
      subtitle="Letters is built by Iconic Kreation. Real human, real replies."
    >
      <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
        <Card className="relative overflow-hidden">
          <span aria-hidden className={airmail} />
          <h2 className="flex items-center gap-3 pt-2 font-serif text-2xl font-bold text-[#2a0d12]">
            <span aria-hidden className={stampChip}><Mail size={19} /></span> Email
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6b5750]">
            Account help, deletion requests, a letter link that will not open, or an idea that
            would make Letters better — email is best for anything detailed.
          </p>
          <a
            href={`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent('Letters — help / feedback')}`}
            className="mt-4 inline-flex max-w-full flex-wrap items-center gap-2 rounded-full bg-[#5a0f1e] px-6 py-3 text-sm font-bold text-white shadow-[0_14px_30px_rgba(90,15,30,.28)] transition hover:bg-[#430b17] active:scale-[.98]"
          >
            <Mail size={16} /> {DEVELOPER_EMAIL}
          </a>
        </Card>
        <Card className="relative overflow-hidden">
          <span aria-hidden className={airmail} />
          <h2 className="flex items-center gap-3 pt-2 font-serif text-2xl font-bold text-[#2a0d12]">
            <span aria-hidden className={stampChip}><Instagram size={19} /></span> Instagram
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6b5750]">
            Updates, new features and letter inspiration live on Instagram. DM us there for
            quick questions.
          </p>
          <a
            href={`https://instagram.com/${INSTAGRAM_HANDLE}`}
            target="_blank" rel="noreferrer"
            className="mt-4 inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-[#5a0f1e]/40 bg-white/50 px-6 py-3 text-sm font-bold text-[#5a0f1e] backdrop-blur transition hover:bg-white/80 active:scale-[.98]"
          >
            <Instagram size={16} /> @{INSTAGRAM_HANDLE}
          </a>
        </Card>
        <Card className="relative overflow-hidden text-center md:col-span-2">
          <span aria-hidden className={airmail} />
          <span
            aria-hidden
            className="mx-auto mt-2 grid h-16 w-16 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8a2438,#5a0f1e_62%,#430b17)] text-[#e8c678] shadow-[0_10px_24px_rgba(90,15,30,.35)] ring-1 ring-[#e8c678]/60"
          >
            <MessageCircleHeart size={28} />
          </span>
          <p className="mt-4 font-serif text-2xl font-bold text-[#2a0d12]">
            Thank you for using Letters.
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#6b5750]">
            Every letter sent here is someone saying the thing before the year ends. That
            matters to us.
          </p>
          <LinkButton href="/write" size="lg" className="mt-5 font-bold active:scale-[.98]">
            Write a letter
          </LinkButton>
          <p className="mt-4 -rotate-1 [font-family:var(--font-caveat)] text-2xl font-semibold text-[#8a6a1f]">
            — Iconic Kreation
          </p>
        </Card>
      </div>
    </PageShell>
  );
}
