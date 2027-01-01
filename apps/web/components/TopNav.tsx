'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Mail } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { useAuth } from '@/components/useAuth';
const ITEMS=[
 {href:'/',label:'Desk',match:(p:string)=>p==='/'},
 {href:'/letters',label:'Letters',match:(p:string)=>p.startsWith('/letters')||p.startsWith('/inbox')},
 {href:'/birthdays',label:'Birthdays',match:(p:string)=>p.startsWith('/birthdays')},
 {href:'/business',label:'Business',match:(p:string)=>p.startsWith('/business')},
];
/* Figma 'Web Screen (Responsive)': Letters wordmark, centre glass pill
   (Desk/Letters/Birthdays/Business), Write pill, inbox + avatar circles.
   Dashboard nav is logged-in only: the signed-out landing (and auth pages)
   get the plain landing header — wordmark + Dark mode / Back, no centre
   pill, no Write/inbox/avatar. While auth loads we also show the landing
   header so the dashboard nav never flashes on the landing page. */
export default function TopNav(){const pathname=usePathname()||'/';const{user,profile,loading}=useAuth(false);
const initial=((profile?.display_name||user?.email||'H')[0]||'H').toUpperCase();
const authRoute=['/login','/signup','/forgot','/reset'].some(r=>pathname.startsWith(r));
if(authRoute||loading||!user)return(
<header className="sticky top-0 z-50 hidden lg:block">
<nav aria-label="Main" className="mx-auto flex h-[104px] w-full max-w-[1440px] items-center justify-between px-14">
<Link href="/" className="font-serif text-[28px] font-bold text-[#2a0d12]">Letters</Link>
{authRoute?<Link href="/" className="rounded-full border border-[#c69c4a]/40 bg-white/80 px-5 py-2.5 text-[15px] font-bold text-[#5a0f1e] shadow backdrop-blur hover:bg-white">← Back</Link>:<ThemeToggle labelled/>}
</nav></header>);
return(
<header className="sticky top-0 z-50 hidden lg:block">
<nav aria-label="Main" className="mx-auto grid h-[104px] w-full max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-14">
<Link href="/" className="font-serif text-[28px] font-bold text-[#2a0d12]">Letters</Link>
<ul className="flex items-center gap-1 rounded-full border border-white/85 bg-white/70 p-1.5 shadow-[0_16px_38px_rgba(122,74,40,.14)] backdrop-blur-xl">
{ITEMS.map(({href,label,match})=>{const active=match(pathname);return(
<li key={href}><Link href={href} aria-current={active?'page':undefined} className={`block w-[112px] rounded-full py-3 text-center text-[15px] font-bold transition ${active?'bg-[#5a0f1e] text-white shadow':'text-[#5a0f1e] hover:bg-white'}`}>{label}</Link></li>)})}
</ul>
<div className="flex items-center justify-end gap-3">
<Link href="/write" className="w-[110px] rounded-full bg-[#5a0f1e] py-3.5 text-center text-[15px] font-bold text-white shadow-[0_14px_30px_rgba(90,15,30,.28)] transition hover:bg-[#430b17]">Write</Link>
<ThemeToggle/>
<Link href="/inbox" aria-label="Inbox" className="grid h-12 w-12 place-items-center rounded-full border border-white/85 bg-white/70 text-[#5a0f1e] shadow backdrop-blur hover:bg-white"><Mail size={19}/></Link>
<Link href="/profile" aria-label="Profile" className="grid h-12 w-12 place-items-center rounded-full bg-[#5a0f1e] font-bold text-white shadow">{initial}</Link>
</div></nav></header>)}
