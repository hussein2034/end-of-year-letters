import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Letters Admin',
  description: 'End-of-Year Letters administration',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
