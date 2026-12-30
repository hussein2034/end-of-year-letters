'use client';
/* Home — PDF DeskHomeLight (p74) desktop, Main (p3) mobile. Stop for approval. */
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useAuth } from '@/components/useAuth';
const eyebrow='text-[11px] font-bold uppercase tracking-[0.22em] text-[#8a6a1f]';
const btn='inline-flex items-center justify-center rounded-full bg-[#5a0f1e] px-7 py-3.5 text-sm font-bold text-white shadow-[0_14px_30px_rgba(90,15,30,.28)] transition hover:bg-[#430b17] active:scale-[.98]';
const btnGhost='inline-flex items-center justify-center rounded-full border border-[#5a0f1e]/50 bg-white/40 px-6 py-3.5 text-sm font-bold text-[#5a0f1e] backdrop-blur transition hover:bg-white/70 active:scale-[.98]';
function Seal({size=64}:{size?:number}){return(<span aria-hidden className="grid place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8a2438,#5a0f1e_62%,#430b17)] text-[#e8c678] shadow-[0_10px_24px_rgba(90,15,30,.35)] ring-1 ring-[#e8c678]/60" style={{width:size,height:size}}><svg width={size*.48} height={size*.48} viewBox="0 0 24 24" fill="currentColor"><path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z"/></svg></span>)}
function EnvelopeArt({label,stamp,seal=64}:{label:string;stamp:string;seal?:number}){return(
<div aria-hidden className="relative aspect-[1.62] w-full overflow-hidden rounded-[4px] bg-[linear-gradient(155deg,#f6e7c2,#ecd7a8_55%,#e6cf9c)] shadow-[0_28px_55px_rgba(122,74,40,.28)]">
<svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 370" preserveAspectRatio="none"><polygon points="0,0 600,0 300,205" fill="#f1deb2"/><polygon points="0,370 300,190 600,370" fill="#e9d29e" opacity=".65"/><path d="M0 0 L300 205 L600 0 M0 370 L300 190 L600 370" stroke="#b98d4a" strokeWidth="2" fill="none" opacity=".75"/></svg>
<span className="absolute right-[13%] top-[10%] h-16 w-16 rounded-full border border-[#8a6a4a]/45"/><span className="absolute right-[9%] top-[16%] h-12 w-12 rounded-full border border-[#8a6a4a]/35"/>
<span className="absolute right-[4%] top-[7%] grid h-16 w-[52px] rotate-2 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] font-serif text-2xl text-[#e8c678] shadow">{stamp}</span>
<span className="absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2"><Seal size={seal}/></span>
{label?<span className="absolute bottom-[7%] left-[7%] -rotate-2 [font-family:var(--font-caveat)] text-[clamp(20px,2.4vw,34px)] font-semibold text-[#2a1210]">{label}</span>:null}
<span className="absolute inset-x-0 bottom-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]"/>
</div>)}
function dateEyebrow(){return new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}).toUpperCase()}
export default function Home(){const{user}=useAuth(false);return(
<main id="main-content" className="mx-auto w-full max-w-[1440px] px-5 pb-[122px] pt-6 lg:px-16 lg:pb-20 lg:pt-14">
<section className="hidden lg:grid lg:grid-cols-[minmax(380px,.9fr)_1.35fr] lg:items-center lg:gap-10">
<div className="pb-24 pt-10"><p className={eyebrow}>{dateEyebrow()}</p>
<h1 className="mt-4 font-serif text-[72px] font-bold leading-[1.02] tracking-[-0.02em] text-[#2a0d12]">Some words<br/>deserve a letter.</h1>
<p className="mt-6 text-[17px] text-[#6b5750]">One envelope is waiting on your desk.</p>
<div className="mt-8 flex gap-3"><Link href={user?'/inbox':'/write'} className={btn}>Break the seal</Link><Link href="/letters" className={btnGhost}>Later</Link></div></div>
<div className="relative min-h-[560px]">
<div className="absolute left-0 top-16 w-[76%] -rotate-3"><EnvelopeArt label="For Zara, from Kareem" stamp="K" seal={84}/></div>
<figure className="absolute right-0 top-0 w-[27%] rotate-6 bg-white p-3 pb-4 shadow-[0_24px_50px_rgba(122,74,40,.25)]"><div className="grid aspect-[.92] place-items-center bg-[#e7d3ae] text-sm text-[#6b5750]">Photo</div><figcaption className="pt-2 text-center [font-family:var(--font-caveat)] text-2xl font-semibold">that evening</figcaption></figure>
<aside className="absolute bottom-2 right-[3%] w-[30%] -rotate-1 border border-dashed border-[#5a0f1e]/35 bg-[#fffaf0]/90 p-6 shadow-[0_24px_50px_rgba(122,74,40,.22)] backdrop-blur"><p className={eyebrow}>Birthdays · Locked</p><p className="mt-2 font-serif text-[22px] font-semibold">Zara&rsquo;s birthday</p><span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#5a0f1e]/30 bg-white/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5a0f1e]"><Lock size={12} aria-hidden/>Coming soon</span><p className="mt-3 text-sm font-semibold text-[#6b5750]">Birthday letters are locked while we finish them.</p><Link href="/birthdays" className={`${btnGhost} mt-5 w-full`}>See Birthdays</Link></aside>
</div></section>
<section className="hidden lg:block"><h2 className="font-serif text-[28px] font-bold text-[#2a0d12]">Still on your desk</h2>
<div className="mt-7 grid grid-cols-4 gap-8">
<Link href="/letters" className="-rotate-2 transition hover:-translate-y-1"><EnvelopeArt label="Zara · ready" stamp="Z" seal={48}/></Link>
<Link href="/letters" className="rotate-1 transition hover:-translate-y-1"><EnvelopeArt label="Amara · draft" stamp="A" seal={48}/></Link>
<Link href="/letters" className="-rotate-1 transition hover:-translate-y-1"><EnvelopeArt label="Mum · draft" stamp="M" seal={48}/></Link>
<Link href="/write" className="grid aspect-[1.62] place-items-center rounded-md border-2 border-dashed border-[#8a6a4a]/50 text-sm font-bold text-[#2a0d12] transition hover:bg-white/40">+ Start a new letter</Link>
</div></section>
<section className="lg:hidden"><p className={eyebrow}>{dateEyebrow()}</p>
<h1 className="mt-3 font-serif text-[42px] font-bold leading-[1.05] text-[#2a0d12]">Some words<br/>deserve a letter.</h1>
<div className="mt-5 flex items-center gap-3 rounded-[22px] border border-dashed border-[#5a0f1e]/35 bg-white/55 p-4 shadow-[0_16px_38px_rgba(122,74,40,.12)] backdrop-blur-xl">
<div className="min-w-0 flex-1"><p className={eyebrow}>Birthdays · Locked</p><p className="mt-1 font-serif font-bold">Zara&rsquo;s birthday</p><p className="mt-0.5 text-xs font-semibold text-[#6b5750]">Birthday letters are locked while we finish them.</p><Link href="/birthdays" className="mt-1.5 inline-block text-xs font-bold text-[#8a6a1f] underline decoration-[#c69c4a] decoration-2 underline-offset-4">See Birthdays</Link></div>
<span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#5a0f1e]/30 bg-white/70 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5a0f1e]"><Lock size={12} aria-hidden/>Coming soon</span>
</div>
<div className="mt-4 overflow-hidden rounded-[26px] border border-white/80 bg-white/55 shadow-[0_20px_44px_rgba(122,74,40,.16)] backdrop-blur-xl">
<div className="relative bg-[radial-gradient(120%_130%_at_20%_0%,#7a1a2e,#4a0c1c_62%,#380816)] px-8 py-8"><div className="-rotate-2"><EnvelopeArt label="" stamp="L" seal={52}/></div></div>
<div className="p-5"><p className="font-serif text-[22px] font-bold">Something arrived in the post</p><p className="mt-1 text-sm text-[#7c665e]">From Kareem · sealed for you</p>
<Link href={user?'/inbox':'/write'} className={`${btn} mt-4 w-full py-4 text-base`}>Break the seal</Link></div></div>
<p className={`${eyebrow} mt-7`}>Continue writing</p>
<div className="mt-3 grid grid-cols-2 gap-3">
<Link href="/letters" className="rounded-[20px] bg-[#4a0c1c] p-5 pt-10 text-[#fdf3e3] shadow-lg"><span className="font-serif text-lg font-bold">For Zara</span><span className="block text-xs opacity-80">Ready to send</span></Link>
<Link href="/letters" className="rounded-[20px] border border-white/80 bg-white/70 p-5 pt-10 shadow backdrop-blur"><span className="font-serif text-lg font-bold">For Amara</span><span className="block text-xs text-[#7c665e]">Draft</span></Link>
</div></section></main>)}
