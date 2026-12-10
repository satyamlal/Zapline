import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { TradingProvider } from '@/components/TradingProvider';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Zapline — Trade Smarter, Faster, Safer',
  description:
    'Multi-screen stock and crypto trading terminal featuring live NIFTY 50 and 50 crypto charts, 12+ technical drawing tools, and virtual ZAP currency paper trading.',
  openGraph: {
    title: 'Zapline — Trade Smarter, Faster, Safer',
    description:
      'Multi-screen stock and crypto trading terminal featuring live NIFTY 50 and 50 crypto charts, 12+ technical drawing tools, and virtual ZAP currency paper trading.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Zapline — Trade Smarter, Faster, Safer',
    description:
      'Multi-screen stock and crypto trading terminal featuring live NIFTY 50 and 50 crypto charts, 12+ technical drawing tools, and virtual ZAP currency paper trading.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-black text-[#f7f7f8] antialiased selection:bg-[#9312ff]/40 selection:text-white overflow-x-hidden"
        style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}
      >
        <TradingProvider>{children}</TradingProvider>
      </body>
    </html>
  );
}
