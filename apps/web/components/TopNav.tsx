'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell } from 'lucide-react';
const ITEMS=[
 {href:'/',label:'Desk',match:(p:string)=>p==='/'},
 {href:'/letters',label:'Letters',match:(p:string)=>p.startsWith('/letters')||p.startsWith('/inbox')},
 {href:'/birthdays',label:'Birthdays',match:(p:string)=>p.startsWith('/birthdays')},
 {href:'/business',label:'Business',match:(p:string)=>p.startsWith('/business')},
];
export default function TopNav(){const pathname=usePathname()||'/';return(
<header className="sticky top-0 z-50 hidden lg:block">
<nav aria-label="Main" className="mx-auto grid h-[92px] w-full max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-16">
<Link href="/" className="font-serif text-[34px] text-[#2a0d12]">Letters</Link>
<ul className="flex items-center gap-1 rounded-full border border-white/80 bg-white/70 p-1.5 shadow-[0_16px_38px_rgba(122,74,40,.14)] backdrop-blur-xl">
{ITEMS.map(({href,label,match})=>{const active=match(pathname);return(
<li key={href}><Link href={href} aria-current={active?'page':undefined} className={`block rounded-full px-6 py-3 text-sm font-bold transition ${active?'bg-[#5a0f1e] text-white shadow':'text-[#5a0f1e] hover:bg-white'}`}>{label}</Link></li>)})}
</ul>
<div className="flex items-center justify-end gap-3">
<Link href="/write" className="rounded-full bg-[#5a0f1e] px-6 py-3.5 text-sm font-bold text-white shadow-[0_14px_30px_rgba(90,15,30,.28)] transition hover:bg-[#430b17]">Write a letter</Link>
<Link href="/inbox" aria-label="Notifications" className="grid h-12 w-12 place-items-center rounded-full border border-white/80 bg-white/70 text-[#2a0d12] shadow backdrop-blur"><Bell size={19}/></Link>
<Link href="/profile" aria-label="Profile" className="grid h-12 w-12 place-items-center rounded-full bg-[#5a0f1e] font-bold text-white shadow">Z</Link>
</div></nav></header>)}
