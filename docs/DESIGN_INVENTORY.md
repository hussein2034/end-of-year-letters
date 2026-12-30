# Design inventory — revamp design phase (2026-12-30)

Rule: desktop-first layout, then tablet, then mobile 375px Figma parity.
Brand: cream `#fff8e7`, burgundy `#6b1229` / dark `#5a0f1e`, gold `#c69c4a`,
serif display headings, Inter/system body, glass pill nav on mobile
(Home / Letters / Create / Business / Profile, always present), business
visible, no emoji UI icons (Lucide SVG). Removed features stay removed:
voice notes, scheduling, PIN, privacy section. Birthdays = locked Coming Soon.

## Web (`apps/web`) — pages
| Route | Page | Key states |
|---|---|---|
| `/` | Landing / welcome animation, hero, features, how-it-works | guest CTA, signed-in CTA, loading auth |
| `/login` | Login | checking session, setup-pending, error, busy, password show/hide |
| `/signup` | Sign up | setup-pending, error, verify-email success, busy, password toggle |
| `/forgot` | Forgot password | error, sent success, busy |
| `/reset` | Reset password | verifying link, invalid/expired, success redirect, error, 2× password toggle |
| `/write` | Create letter: recipient, opening style (wax/trifold/scroll/modern), AI 30 tones pick 1–4, ≤5 photos+notes, publish link+expiry, direct-by-username named/anonymous | loading desk, setup-pending, draft saved, published+share/copy, direct sent, username not found, AI busy/notice/fallback, validation warnings, busy per action |
| `/letters` | My Letters list | loading, setup, error, empty, draft/published/revoked/expired badges, fresh-link panel, copy |
| `/inbox` | Direct inbox + replies | loading, setup, error, empty direct, empty replies, sealed/opened, blocked notice |
| `/business` | Business templates, 10 free sends/month, quota, send link/direct | loading, setup, quota exhausted, empty templates, published/sent, copy link |
| `/profile` | Profile: username claim/release, visibility, anon/direct opt-outs, search people, blocks, push opt-in, change password, delete account | loading, setup, claim taken/on-hold/invalid, saved, search empty, push on/off/unsupported, password changed, delete confirm |
| `/guide` | 7-step guide | static, install/notification steps (iPhone Add to Home Screen) |
| `/birthdays` | Birthdays Coming Soon (locked) | locked, notify-me success/error |
| `/contact` | Contact Developer | static (public WhatsApp/Gmail exception) |
| `/u/[username]` | Public profile | loading, setup, not found/private, error |
| `/l/[token]` | Recipient open: name-only check, opening styles, memory book shelf/swipe, photos erased 24h after open, reply, report | sealed name form, checking seal, generic not-found/wrong-name, opened, photo-erased notice, reply sent/invalid, reported, setup |
| `not-found` | 404 | — |
| legacy `#/…` | Hash routes redirect to real routes | `/l/<token>`, `/write`, etc. |

## Web — modals / confirmations / overlays
- Confirm dialogs (native `confirm`, to be replaced by design-system Modal):
  revoke letter, delete letter, block sender, delete account.
- OpeningReveal overlay: wax / trifold / scroll / modern animations.
- Memory book: photo shelf, tap-to-open, swipe flip, notes.
- Notices/toasts: info / success / warn / error on every form page;
  SetupNotice while schema unapplied (honest, never "not found").
- Spinner/skeleton loading on every data page; EmptyState with CTA.
- Glass bottom nav (mobile/tablet), desktop top nav (>=lg).

## Admin (`apps/admin`) — pages
| Route | Page | Key states |
|---|---|---|
| `/login` | Admin login | error, busy, password toggle, non-admin denied |
| `/denied` | Access denied | — |
| `/` | Overview stats + recent accounts | setup-pending, partial error, empty |
| `/accounts` | Accounts table, search, pagination, CSV export | setup, error, empty/no-match, paginated |
| `/letters` | Letters oversight (metadata only, no bodies) | setup, error, empty, paginated |
| `/reports` | Reports resolve/dismiss | setup, error, empty, action feedback |
| `/locations` | Aggregate locations | setup, error, empty |
| `/audit` | Audit log | setup, error, empty, paginated |

Admin shell: sidebar >=lg, top nav tablet, stacked mobile; tables scroll
horizontally on small screens, never crush columns; `aria-current` nav.

## Design system components
Buttons (primary/secondary/tertiary/destructive/outline/ghost/icon,
hover/focus/active/disabled/loading), LinkButton, Card, Field, TextArea,
Select, Checkbox, Radio, SearchField, PasswordField (eye/eye-off,
type=button, value preserved, aria-label, keyboard focus), Toggle switch,
Notice, Toast, Modal/Dialog, Tabs, Badge, Skeleton, Spinner, EmptyState,
ErrorState, Table, Pagination, Breadcrumb. All inputs: consistent height,
padding, radius, label, hint, error (`aria-invalid` + describedby), focus ring.

## Breakpoints
- Desktop >=1024px: top nav / admin sidebar, wide shells (max-w-6xl/7xl),
  multi-column grids, tables full width.
- Tablet 640–1023px: 2-column grids, glass bottom nav (web), top nav (admin).
- Mobile <640px (375px checked): single column, glass bottom nav always,
  16–20px margins, touch targets >=44px, no horizontal overflow.

## Verification
Typecheck + production build both apps; screenshots desktop 1440 + mobile
375 for web home/login/write and admin login/overview (setup-pending state
until schema applied — screenshots prove layout, not live data).
