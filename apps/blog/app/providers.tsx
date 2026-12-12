'use client';

import { ThemeProvider } from 'next-themes';
import { PageTransitions } from '@/components/page-transitions';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
      <PageTransitions>{children}</PageTransitions>
    </ThemeProvider>
  );
}
