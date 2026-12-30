import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Letters Admin',
  description: 'End-of-Year Letters administration',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#fff8e7',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-cream text-[#2b0a12] antialiased">{children}</body>
    </html>
  );
}
