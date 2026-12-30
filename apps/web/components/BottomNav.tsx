'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Briefcase, Home, Mail, Plus, User } from 'lucide-react';
const ITEMS=[
 {href:'/',label:'Home',icon:Home,match:(p:string)=>p==='/'},
 {href:'/letters',label:'Letters',icon:Mail,match:(p:string)=>p.startsWith('/letters')||p.startsWith('/inbox')},
 {href:'/write',label:'Create',icon:Plus,match:(p:string)=>p.startsWith('/write')},
 {href:'/business',label:'Business',icon:Briefcase,match:(p:string)=>p.startsWith('/business')},
 {href:'/profile',label:'Profile',icon:User,match:(p:string)=>p.startsWith('/profile')||p.startsWith('/u/')},
];
export default function BottomNav(){const pathname=usePathname()||'/';return(
<nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),14px)] lg:hidden">
<div className="glass mx-auto flex max-w-[440px] items-end justify-between rounded-full px-3 py-2">
{ITEMS.map(({href,label,icon:Icon,match})=>{const active=match(pathname);const create=label==='Create';return(
<Link key={href} href={href} aria-current={active?'page':undefined} aria-label={label} className={`flex flex-1 flex-col items-center gap-0.5 text-[11px] font-semibold ${active?'text-[#5a0f1e]':'text-[#7c665e]'}`}>
{create?<span className="-mt-8 grid h-[54px] w-[54px] place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8a2438,#5a0f1e_65%,#430b17)] text-white shadow-[0_16px_32px_rgba(90,15,30,.4)] ring-4 ring-[#fff6e8]"><Icon size={24}/></span>:<Icon size={20} strokeWidth={active?2.4:2}/>}
{create?'':label}</Link>)})}
</div></nav>)}
