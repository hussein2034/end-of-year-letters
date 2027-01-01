import type { Metadata, Viewport } from 'next';
import { Caveat, Figtree, Playfair_Display } from 'next/font/google';
import './globals.css';

const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' });
const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree' });
const caveat = Caveat({ subsets: ['latin'], variable: '--font-caveat' });

export const metadata: Metadata = {
  title: 'Letters Admin',
  description: 'End-of-Year Letters administration',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#430b17',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${playfair.variable} ${figtree.variable} ${caveat.variable}`}>
      <head><script dangerouslySetInnerHTML={{__html:"try{if(localStorage.getItem('letters-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}"}} /></head>
      <body className="font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
