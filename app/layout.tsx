import type { Metadata } from 'next';
import { Inter_Tight } from 'next/font/google';
import './globals.css'; // your existing global styles (Tailwind / shadcn). Remove this line if you have none.

const interTight = Inter_Tight({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter-tight',
});

export const metadata: Metadata = {
  title: 'ContextOS',
  description: 'Every meeting. Remembered.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='en' className={interTight.variable}>
      <body>{children}</body>
    </html>
  );
}
