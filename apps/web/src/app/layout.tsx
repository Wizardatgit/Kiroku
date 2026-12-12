import type { Metadata } from 'next';
import { Instrument_Serif } from 'next/font/google';
import './globals.css';
import { KirokuProvider } from '@/lib/store';
import { TopNav } from '@/components/TopNav';
import { SearchModal } from '@/components/SearchModal';
import { QuickTrackModal } from '@/components/QuickTrackModal';
import { ToastHost } from '@/components/ToastHost';

const instrumentSerif = Instrument_Serif({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-instrument-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Kiroku — Personal Anime Tracker',
  description:
    'Personal anime tracker with shareable taste stats, curated collections, and live airing countdowns.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={instrumentSerif.variable}>
      <body className="min-h-screen bg-[var(--k-bg)] text-[var(--k-text)] antialiased">
        <KirokuProvider>
          <TopNav />
          <main className="max-w-[1360px] mx-auto px-4 sm:px-6 pb-16 pt-2">{children}</main>
          <SearchModal />
          <QuickTrackModal />
          <ToastHost />
        </KirokuProvider>
      </body>
    </html>
  );
}
