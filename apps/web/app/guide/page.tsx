import Link from 'next/link';
import {
  PenLine, Link2, AtSign, Images, Sparkles, Briefcase, Bell, ShieldCheck, Cake,
  Lock,
} from 'lucide-react';
import { Card, LinkButton, PageShell } from '@/components/ui';

/* PDF motifs: gold eyebrow, stamp chips, airmail stripe, Caveat labels. */
const airmail = 'pointer-events-none absolute inset-x-0 top-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]';

const SECTIONS = [
  {
    icon: PenLine, title: 'Writing a letter',
    body: 'Tap Create, add the recipient name exactly as they will type it, and write your message. Choose how it opens — wax seal, trifold, scroll or modern — then publish a link or send it direct. Save a draft any time and finish it later from Letters.',
  },
  {
    icon: Link2, title: 'Opening by link (no account, no PIN)',
    body: 'Anyone with your link opens the letter by typing the recipient name. Only a hash of the link is stored on the server, so copy your link when it is shown. You can mint a fresh link, set an expiry (7/30/90 days), or revoke every link instantly from My Letters.',
  },
  {
    icon: AtSign, title: 'Usernames & direct letters',
    body: 'Claim a username in Profile so people can send letters straight to your inbox. Senders can sign their name or stay anonymous — unless you turn anonymous letters off. Private profiles are hidden from search. Direct letters wait in your Inbox for you to accept, open, or block the sender.',
  },
  {
    icon: Images, title: 'Memory book photos',
    body: 'Add up to five photos, each with a caption and a note. They appear as a memory book inside the letter and are erased 24 hours after the letter is first opened. The words of the letter stay.',
  },
  {
    icon: Sparkles, title: 'AI drafting with 30 tones',
    body: 'Stuck for words? Pick one to four tones — warm, playful, apologetic, poetic and 26 more — add what you want to say, and get a draft. Nothing is sent until you edit and publish it yourself.',
  },
  {
    icon: Briefcase, title: 'Letters for business',
    body: 'Businesses get ten free customer sends a month with templates for thank-yous, welcomes, apologies, offers, feedback and more. Send by link or direct to a username, and see which letters customers opened.',
  },
  {
    icon: Bell, title: 'Notifications & installing the app',
    body: 'Turn on push in Profile to hear about direct letters the moment they arrive. On iPhone, first tap Share → Add to Home Screen, open Letters from your home screen, then enable push. In-app notifications live in Profile either way.',
  },
  {
    icon: ShieldCheck, title: 'Safety: blocks & reports',
    body: 'Block any direct sender from your Inbox, and manage your block list in Profile. Received a letter by link that should not have been sent? Use Report this letter on the letter page and it will be reviewed.',
  },
  {
    icon: Cake, title: 'Birthdays — coming soon', locked: true,
    body: 'Birthday letters are locked while we finish them. The section will unlock here when it is ready; end-of-year letters work fully today.',
  },
];

export default function GuidePage() {
  return (
    <PageShell
      wide
      eyebrow="Letters · Guide"
      title="How Letters works"
      subtitle="Everything you need to send a sealed letter someone will remember."
    >
      <div className="grid gap-4 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
        {SECTIONS.map(({ icon: Icon, title, body, locked }) => (
          <Card
            key={title}
            className={locked ? 'relative overflow-hidden border-dashed' : 'relative overflow-hidden'}
          >
            <span aria-hidden className={airmail} />
            <div className="flex items-start gap-3 pt-2">
              <span
                aria-hidden
                className="grid h-12 w-10 shrink-0 -rotate-2 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] text-[#e8c678] shadow"
              >
                <Icon size={19} />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-semibold leading-snug text-[#2a0d12]">
                  {title}
                </h2>
                {locked ? (
                  <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#5a0f1e]/30 bg-white/60 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5a0f1e] backdrop-blur">
                    <Lock size={12} aria-hidden /> Coming soon · Locked
                  </span>
                ) : null}
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#6b5750]">{body}</p>
          </Card>
        ))}
        <Card className="relative overflow-hidden text-center md:col-span-2 xl:col-span-3">
          <span aria-hidden className={airmail} />
          <p className="pt-2 [font-family:var(--font-caveat)] text-2xl font-semibold text-[#8a6a1f]">
            before the year ends…
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#2a0d12]">
            Ready when you are.
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#6b5750]">
            Someone out there needs to hear it before the year ends.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <LinkButton href="/write" size="lg" className="font-bold active:scale-[.98]">
              Create your letter
            </LinkButton>
            <LinkButton href="/contact" variant="secondary" size="lg" className="font-bold active:scale-[.98]">
              Contact the developer
            </LinkButton>
          </div>
          <p className="mt-4 text-xs text-[#7c665e]">
            Old links still work — including legacy <span className="font-mono">/#/l/…</span> links,
            which now redirect automatically. Questions? See{' '}
            <Link href="/contact" className="font-bold text-[#5a0f1e] underline decoration-[#c69c4a] decoration-2 underline-offset-4">Contact</Link>.
          </p>
        </Card>
      </div>
    </PageShell>
  );
}
