# Web Screen (Responsive) UI overhaul

Source: Figma file `fGjIRI6OiVnN5NjHtMzoFX`, page **Web Screen (Responsive)**
(114 frames) + **Mobile Screen** (86 frames), inspected 2027-01-01.

## Frames represented
Desktop/Web light + dark: Home, Landing (+ Returning User / Light Mode),
Write, My Letters, Inbox, Business, Profile, Birthdays — Coming Soon
(locked), Login, Sign Up, Forgot/Reset Password, Check Email, Password
Updated/Changed, Change Password, Recipient (+ PIN/Error/Link Unavailable),
Guide, Letter Sealed/Opened/Opening, Photos/Photo Board/Photo Note,
Empty Letters, Letter Details/Preview, Photo Upload Error, Inbox Thread,
Reply Composer/Sent, Resealed Letter, Privacy, Business
Draft/Customers/Results/Limit, Notifications, Sign-in Error, Expired Reset
Link, Profile Setup/Complete, Birthday Notified, Admin Overview,
Admin Sign-in, Desk System (Global patterns / Forms & type / Buttons /
Password keyboard preview).
Mobile light + dark mirror the same screens at 375×812.

## How it maps to the existing revamp structure
- Same Next monorepo (`apps/web`, `apps/admin`), same routes, handlers,
  Supabase calls and data logic. This change is UI/layout/styling only.
- Design tokens from Figma: burgundy `#5A0F1E`, ink `#2A0A11`, gold
  `#C69C4A`/`#73530F`, lined cream ground `#FAF3E6`, envelope `#F2DEAD`,
  Playfair Display headings (36px desktop), Figtree interface, Caveat labels.
- Desktop: Letters wordmark, centre glass pill nav
  (Desk/Letters/Birthdays/Business), Write pill, inbox + avatar circles,
  1200px content column (120px margins at 1440px).
- Mobile/tablet (375px): glass bottom nav, text labels, raised burgundy `+`.
- Dark variants: `data-theme="dark"` tokens (ground `#24151A`, card
  `#37252B`, accent `#EFB5B8`, gold `#EFCA84`), toggled in the top nav,
  landing and Profile → Appearance; preference stored locally only.
- Birthdays remains **Coming Soon / locked** everywhere; no write CTA.
- States without a dedicated route (sealed/opened, empty, errors, reply
  sent, business results/limit, notifications, privacy, profile
  setup/complete, check-email, password updated) render inside the
  existing pages that own those flows, using the same card/pill system.
- Admin Overview keeps its existing data/sample logic; only tokens and
  the "Letters Admin" brand lockup were aligned.

## Backend safety
No files under `apps/web/app/api`, `apps/web/app/auth`,
`apps/web/functions`, `apps/web/lib`, `apps/admin/lib`, `supabase/` or
`scripts/` were changed by this overhaul. Main/live untouched; revamp only.

## Landing vs dashboard nav (2027-01-01)
Signed-out landing has only the landing header (wordmark + Dark mode):
no mobile bottom bar and no desktop centre dashboard pill / Write /
inbox / avatar. Bottom bar and dashboard top nav render only when
logged in (and not while auth is loading, so they never flash on
landing). UI only; backend untouched.

## Admin UI from Figma Admin frames (2027-01-01)
Desktop/Mobile Admin Overview + Admin Sign-in (light/dark): flat dark
burgundy sidebar with plain Letters Admin wordmark, text-only nav with
translucent active pill, Sign out pill top-right, gold-label glass stat
cards, Newest accounts glass list, centred sign-in card with Exit admin
pill. Dark follows the stored letters-theme preference. All admin data
queries, guards, sample mode and actions unchanged.
