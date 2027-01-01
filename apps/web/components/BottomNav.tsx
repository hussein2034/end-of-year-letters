'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useAuth } from '@/components/useAuth';
const ITEMS=[
 {href:'/',label:'Home',match:(p:string)=>p==='/'},
 {href:'/letters',label:'Letters',match:(p:string)=>p.startsWith('/letters')||p.startsWith('/inbox')},
 {href:'/write',label:'Create',match:(p:string)=>p.startsWith('/write')},
 {href:'/business',label:'Business',match:(p:string)=>p.startsWith('/business')},
 {href:'/profile',label:'Profile',match:(p:string)=>p.startsWith('/profile')||p.startsWith('/u/')},
];
/* Figma 'Mobile Screen': glass bar, text labels, raised burgundy + centre.
   Dashboard only: never on the signed-out landing (or any signed-out page),
   and not while auth is still loading, so it cannot flash on landing. */
export default function BottomNav(){const pathname=usePathname()||'/';const{user,loading}=useAuth(false);
if(loading||!user)return null;
return(
<nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),14px)] lg:hidden">
<div className="glass mx-auto flex max-w-[440px] items-center justify-between rounded-[28px] px-2 py-3">
{ITEMS.map(({href,label,match})=>{const active=match(pathname);const create=label==='Create';return(
<Link key={href} href={href} aria-current={active?'page':undefined} aria-label={create?'Write a letter':label} className={`flex flex-1 items-center justify-center text-[13px] ${active?'font-bold text-[#5a0f1e]':'font-medium text-[#7c665e]'}`}>
{create?<span className="-mt-9 grid h-[54px] w-[54px] place-items-center rounded-full bg-[#5a0f1e] text-white shadow-[0_16px_32px_rgba(90,15,30,.4)]"><Plus size={26}/></span>:label}</Link>)})}
</div></nav>)}
