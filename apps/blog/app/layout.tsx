import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Providers } from './providers';
import { ShortcutsOverlay } from '@/components/shortcuts-overlay';
import { CommandPalette, type PaletteEntry } from '@/components/command-palette';
import { posts } from '@/content/posts';
import { notebookMarkdown } from '@/lib/notebooks';
import { site } from '@/lib/site';
import './globals.css';

const displayFont = localFont({
  src: '../assets/fonts/instrument-serif.woff2',
  variable: '--font-display',
  weight: '400',
  display: 'swap',
});
const readingFont = localFont({
  src: '../assets/fonts/source-serif-4.woff2',
  variable: '--font-reading',
  weight: '200 900',
  display: 'swap',
});
const codeFont = localFont({
  src: '../assets/fonts/ibm-plex-mono.woff2',
  variable: '--font-code',
  weight: '400',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — ${site.title}`,
    template: `%s · ${site.name}`,
  },
  description:
    'A personal journal about learning, following curiosity, and exploring ideas through notes and hands-on experiments.',
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  openGraph: {
    type: 'website',
    url: site.url,
    title: `${site.name} — ${site.title}`,
    siteName: site.name,
  },
  twitter: { card: 'summary_large_image', title: `${site.name} — ${site.title}` },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }] },
  alternates: { canonical: site.url },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f1e8' },
    { media: '(prefers-color-scheme: dark)', color: '#191a18' },
  ],
};

// Everything the command palette can jump to, gathered at build time.
function paletteEntries(): PaletteEntry[] {
  const pages: PaletteEntry[] = [
    { group: 'Pages', title: 'Home', detail: 'Start here', href: '/' },
    {
      group: 'Pages',
      title: 'Journal',
      detail: 'Every note',
      href: '/blog/',
      keywords: 'blog posts',
    },
    { group: 'Pages', title: 'About', detail: 'About this space', href: '/#about' },
  ];
  const notes = posts.map<PaletteEntry>((post) => ({
    group: 'Notes',
    title: post.title,
    detail: post.topic,
    href: `/blog/${post.slug}/`,
    keywords: `${post.description} ${post.label}`,
  }));
  const sections = posts.flatMap((post) =>
    notebookMarkdown(post.notebook).headings.map<PaletteEntry>((heading) => ({
      group: 'Sections',
      title: heading.title,
      detail: post.title,
      href: `/blog/${post.slug}/#${heading.id}`,
    })),
  );
  return [...notes, ...sections, ...pages];
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${displayFont.variable} ${readingFont.variable} ${codeFont.variable}`}
    >
      <body className="min-h-screen">
        <Providers>
          <a
            href="#main"
            className="focus:bg-bg-elev sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
          >
            Skip to content
          </a>
          {children}
          <ShortcutsOverlay />
          <CommandPalette entries={paletteEntries()} />
        </Providers>
      </body>
    </html>
  );
}
