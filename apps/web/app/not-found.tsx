import { LinkButton, PageShell } from '@/components/ui';

export default function NotFound() {
  return (
    <PageShell size="default">
      <div className="py-10 text-center lg:py-16">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#8a6a1f]">
          404 · Return to sender
        </p>
        {/* Empty envelope, seal unbroken */}
        <div
          aria-hidden
          className="relative mx-auto mt-6 aspect-[1.62] w-full max-w-md -rotate-2 overflow-hidden rounded-[4px] bg-[linear-gradient(155deg,#f6e7c2,#ecd7a8_55%,#e6cf9c)] shadow-[0_28px_55px_rgba(122,74,40,.28)]"
        >
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 370" preserveAspectRatio="none">
            <polygon points="0,0 600,0 300,205" fill="#f1deb2" />
            <polygon points="0,370 300,190 600,370" fill="#e9d29e" opacity=".65" />
            <path d="M0 0 L300 205 L600 0 M0 370 L300 190 L600 370" stroke="#b98d4a" strokeWidth="2" fill="none" opacity=".75" />
          </svg>
          <span className="absolute right-[13%] top-[10%] h-16 w-16 rounded-full border border-[#8a6a4a]/45" />
          <span className="absolute right-[4%] top-[7%] grid h-14 w-11 rotate-2 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] font-serif text-xl text-[#e8c678] shadow">
            ?
          </span>
          <span className="absolute left-1/2 top-[54%] grid h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8a2438,#5a0f1e_62%,#430b17)] font-serif text-3xl font-bold text-[#e8c678] shadow-[0_10px_24px_rgba(90,15,30,.35)] ring-1 ring-[#e8c678]/60">
            L
          </span>
          <span className="absolute bottom-[7%] left-[7%] -rotate-2 [font-family:var(--font-caveat)] text-2xl font-semibold text-[#2a1210] sm:text-3xl">
            not at this address…
          </span>
          <span className="absolute inset-x-0 bottom-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]" />
        </div>
        <h1 className="mt-8 font-serif text-3xl font-bold text-[#2a0d12] lg:text-4xl">
          This page is not sealed here
        </h1>
        <p className="mx-auto mt-2 max-w-sm leading-relaxed text-[#6b5750]">
          The page you are looking for does not exist. If you followed a letter link, check
          that the whole link was copied.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <LinkButton href="/" size="lg" className="font-bold active:scale-[.98]">Go home</LinkButton>
          <LinkButton href="/write" variant="secondary" size="lg" className="font-bold active:scale-[.98]">
            Write a letter
          </LinkButton>
        </div>
      </div>
    </PageShell>
  );
}
