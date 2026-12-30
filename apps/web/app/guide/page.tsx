import Link from 'next/link';
import {
  PenLine, Link2, AtSign, Images, Sparkles, Briefcase, Bell, ShieldCheck, Cake,
} from 'lucide-react';
import { Card, LinkButton, PageShell } from '@/components/ui';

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
    icon: Cake, title: 'Birthdays — coming soon',
    body: 'Birthday letters are locked while we finish them. The section will unlock here when it is ready; end-of-year letters work fully today.',
  },
];

export default function GuidePage() {
  return (
    <PageShell
      wide
      title="How Letters works"
      subtitle="Everything you need to send a sealed letter someone will remember."
    >
      <div className="grid gap-4 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
        {SECTIONS.map(({ icon: Icon, title, body }) => (
          <Card key={title}>
            <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-burgundy-dark">
              <Icon size={20} className="shrink-0 text-gold" /> {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">{body}</p>
          </Card>
        ))}
        <Card className="text-center md:col-span-2 xl:col-span-3">
          <p className="font-serif text-xl font-semibold text-burgundy-dark">
            Ready when you are.
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-stone-600">
            Someone out there needs to hear it before the year ends.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <LinkButton href="/write">Create your letter</LinkButton>
            <LinkButton href="/contact" variant="secondary">Contact the developer</LinkButton>
          </div>
          <p className="mt-4 text-xs text-stone-500">
            Old links still work — including legacy <span className="font-mono">/#/l/…</span> links,
            which now redirect automatically. Questions? See{' '}
            <Link href="/contact" className="underline">Contact</Link>.
          </p>
        </Card>
      </div>
    </PageShell>
  );
}
