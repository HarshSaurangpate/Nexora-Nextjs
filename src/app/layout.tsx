import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import AppProviders from '@/components/common/AppProviders';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NEXORA — Learn Beyond Boundaries.',
  description: 'An intelligent learning ecosystem powered by AI.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      {
        url: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NEXORA',
  },
};

export const viewport: Viewport = {
  themeColor: '#010408',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('nexora_theme');var r=document.documentElement;if(t==='nexora-light'){r.setAttribute('data-theme','nexora-light');r.style.colorScheme='light';r.classList.remove('dark');}else{r.setAttribute('data-theme','nexora-dark');r.style.colorScheme='dark';r.classList.add('dark');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="nexora-dark"
      className={`${inter.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-[var(--nx-bg-primary)] text-[var(--nx-text-primary)] antialiased min-h-dvh">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
