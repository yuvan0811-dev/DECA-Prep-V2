import type { Metadata } from 'next';
import { IBM_Plex_Mono, Manrope, Outfit } from 'next/font/google';
import './globals.css';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ThemeProvider } from '@/context/ThemeContext';
import { StudyProvider } from '@/context/StudyContext';
import { AppShell } from '@/components/AppShell';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-outfit',
  display: 'swap',
});

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-manrope',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Next Js DECA Prep — DECAlab',
  description:
    'Turn permitted DECA practice PDFs into private, interactive exams with transparent extraction and deterministic grading.',
  openGraph: {
    title: 'Next Js DECA Prep — DECAlab',
    description:
      'Turn permitted DECA practice PDFs into private, interactive exams with transparent extraction and deterministic grading.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Next Js DECA Prep — DECAlab',
    description:
      'Turn permitted DECA practice PDFs into private, interactive exams with transparent extraction and deterministic grading.',
  },
};

const themeInitScript = `
(function () {
  try {
    var saved = localStorage.getItem('deca_prep_theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${outfit.variable} ${manrope.variable} ${ibmPlexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased selection:bg-[#0068C9]/20 selection:text-[#0054A6] dark:selection:bg-[#4F6EF7]/35 dark:selection:text-indigo-100">
        <ErrorBoundary>
          <ThemeProvider>
            <StudyProvider>
              <AppShell>{children}</AppShell>
            </StudyProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
