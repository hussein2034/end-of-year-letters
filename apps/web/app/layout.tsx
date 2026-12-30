import type { Metadata, Viewport } from 'next';
import './globals.css';
import BottomNav from '@/components/BottomNav';
import ClientShell from '@/components/ClientShell';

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
    <html lang="en">
      <body>
        <ClientShell />
        {children}
        <BottomNav />
      </body>
    </html>
  );
}
