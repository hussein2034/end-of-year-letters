import { Mail } from 'lucide-react';
import { cx } from '@letters/ui/classes';
/** Stamp motif kept for compatibility; Figma admin frames use plain wordmark. */
export function AdminStamp({tone='burgundy',className=''}:{tone?:'burgundy'|'cream';className?:string}){
 return(<span aria-hidden className={cx('admin-stamp flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px]',tone==='cream'&&'admin-stamp-cream',className)}><Mail size={21}/></span>)}
/**
 * Figma 'Web · Admin Sign-in': Letters Admin wordmark top-left, Exit admin
 * pill top-right, centred cream card (gold eyebrow, Playfair title).
 */
export function AdminCentered({title,intro,children}:{title:string;intro?:React.ReactNode;children:React.ReactNode}){
 return(
 <main className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col px-6 py-8 sm:px-10 lg:px-14">
  <header className="flex items-center justify-between gap-4">
   <span className="font-serif text-[26px] font-bold text-[#2a0d12] admin-wordmark">Letters Admin</span>
   <a href="https://revamp.letters-web.pages.dev" className="rounded-full border border-[#5a0f1e]/50 bg-white/50 px-5 py-2.5 text-sm font-bold text-[#5a0f1e] backdrop-blur transition hover:bg-white/80">Exit admin</a>
  </header>
  <div className="flex flex-1 items-start justify-center pt-14 sm:pt-20">
   <section className="admin-signin-card w-full max-w-[480px] rounded-[20px] border border-[#c69c4a]/25 bg-[#fffdf7]/90 p-7 shadow-[0_20px_50px_rgba(122,74,40,.14)] backdrop-blur sm:p-9">
    <p className="admin-eyebrow">Administration</p>
    <h1 className="mt-2 font-serif text-[34px] font-bold leading-tight text-[#2a0d12]">{title}</h1>
    {intro?<div className="mt-2 text-sm leading-6 text-ink-soft">{intro}</div>:null}
    <div className="mt-6">{children}</div>
   </section>
  </div>
 </main>)}
