import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sai Deep K, software, Dublin',
  description: 'Sai Deep K builds and tests software in Dublin.',
  icons: { icon: '/favicon.svg' },
  // set SITE_URL when building for the real address, so shared links find the picture
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:4305'),
  openGraph: {
    type: 'website',
    title: 'Sai Deep K',
    description: 'I build software, then I try to break it. A journey from Bengaluru to Dublin.',
    images: [{ url: '/share.jpg', width: 1200, height: 630, alt: 'A city bus at dusk, at the start of the journey from Bengaluru to Dublin' }],
  },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#10262f' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IE" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
