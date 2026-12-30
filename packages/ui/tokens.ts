/**
 * Letters design tokens — approved 2026-12-30.
 * Identity: live Dec-28 redesign. Structure/components: Figma.
 * Source: docs/DESIGN_FIDELITY_INVENTORY.md. Do not restyle from here;
 * change the inventory + approval first.
 */
export const tokens = {
  color: {
    cream: '#f8ecdc', paperGlass: 'rgba(255,252,246,.62)', ink: '#2a1210',
    muted: '#7c665e', burgundy: '#5a0f1e', burgundy2: '#7a1a2e', gold: '#8a6a1f',
    goldBright: '#e8c678', line: 'rgba(255,255,255,.65)',
    bgGradient: 'linear-gradient(128deg,#f2d3cc 0%,#f7e3d3 34%,#f9eed9 62%,#f3e0b8 100%)',
    btnGradient: 'linear-gradient(160deg,#6d1626,#4a0c1c)',
    darkGradient: 'linear-gradient(155deg,#6d1626,#430a18)',
    heroPanel: 'radial-gradient(120% 130% at 20% 0%,#7a1a2e,#4a0c1c 62%,#380816)',
    seal: 'radial-gradient(circle at 35% 28%,#8c2036,#4a0c1c 68%)',
  },
  glass: {
    card: { fill:'rgba(255,252,246,.55)', border:'1px solid rgba(255,255,255,.75)', radius:26,
      blur:'blur(14px) saturate(150%)', shadow:'0 16px 38px rgba(122,74,40,.12),inset 0 1px 0 rgba(255,255,255,.85)' },
    nav: { fill:'rgba(255,250,242,.62)', border:'1px solid rgba(255,255,255,.85)', radius:999, padding:6,
      blur:'blur(16px) saturate(160%)', shadow:'0 18px 42px rgba(122,74,40,.20),inset 0 1px 0 #fff' },
    ghost: { fill:'rgba(255,252,246,.5)', border:'1px solid rgba(255,255,255,.8)', blur:'blur(10px)',
      shadow:'0 8px 22px rgba(122,74,40,.10)' },
    indicator: { fill:'rgba(90,15,30,.10)', border:'1px solid rgba(90,15,30,.14)' },
  },
  type: { eyebrow:{size:11,spacing:'.22em'}, pageH:'clamp(38px,10.5vw,54px)', pageTitle:34, heroTitle:24 },
  radius: { card:26, hero:30, input:18, pill:999 },
  motion: { modalPop:'.35s cubic-bezier(.16,1,.3,1)', fade:'.18s' },
} as const;
export type Tokens = typeof tokens;
