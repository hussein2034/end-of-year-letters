import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Playfair_Display, Figtree, Caveat } from 'next/font/google';
const playfair=Playfair_Display({subsets:['latin'],variable:'--font-playfair'});
const figtree=Figtree({subsets:['latin'],variable:'--font-figtree'});
const caveat=Caveat({subsets:['latin'],variable:'--font-caveat'});
import BottomNav from '@/components/BottomNav';
import TopNav from '@/components/TopNav';
import ClientShell from '@/components/ClientShell';
import { ToastProvider } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Letters — Say it before the year ends',
  description:
    'Sealed digital letters with photos and a memory book. Send by link or username, and get replies on the same link.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Letters' },
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#6b1229',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${playfair.variable} ${figtree.variable} ${caveat.variable}`}>
      <head>
        {/* Figma dark variants: restore the local UI theme before paint. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('letters-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}" }} />
      </head>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-full focus:bg-burgundy focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>
        <ClientShell />
        <ToastProvider>
          {/* Logged-in dashboard only: desktop top nav + mobile glass bottom
              nav. Signed-out landing gets its plain landing header instead. */}
          <TopNav />
          {children}
          <BottomNav />
        </ToastProvider>
      </body>
    </html>
  );
}
