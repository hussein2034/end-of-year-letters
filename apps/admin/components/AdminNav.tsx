'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx, focusRingClass } from '@letters/ui/classes';
const NAV=[
 {href:'/',label:'Overview'},{href:'/accounts',label:'Accounts'},
 {href:'/letters',label:'Letters'},{href:'/reports',label:'Reports'},
 {href:'/locations',label:'Locations'},{href:'/audit',label:'Audit log'},
] as const;
function isCurrent(p:string|null,href:string){return !!p&&(href==='/'?p==='/':p===href||p.startsWith(href+'/'))}
/* Figma Admin Overview: text-only nav, active = translucent cream pill. */
export function AdminNav({variant}:{variant:'sidebar'|'top'}){
 const pathname=usePathname(); const sidebar=variant==='sidebar';
 return(<nav aria-label={sidebar?'Admin':'Admin sections'}>
 <ul className={sidebar?'flex flex-col gap-2':'admin-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6'}>
 {NAV.map(item=>{const current=isCurrent(pathname,item.href);return(
 <li key={item.href} className={sidebar?undefined:'shrink-0'}>
 <Link href={item.href} aria-current={current?'page':undefined} className={cx('block rounded-full px-5 py-3 text-[15px] transition active:scale-[0.98] motion-reduce:transition-none',focusRingClass,current?'bg-white/[0.18] font-bold text-cream':'font-medium text-cream/85 hover:bg-white/10 hover:text-cream')}>{item.label}</Link>
 </li>)})}
 </ul></nav>)}
