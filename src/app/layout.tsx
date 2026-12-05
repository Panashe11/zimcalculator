
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

// =============================================
// FONT CONFIGURATION
// =============================================

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
});

// =============================================
// APPLICATION METADATA
// =============================================

export const metadata: Metadata = {
  title: {
    default: 'zimCalculator | SafeSpace',
    template: '%s | zimCalculator',
  },

  description:
    'zimCalculator – SafeSpace is a privacy-focused platform providing discreet access to safety planning, secure evidence storage, support resources and AI-guided assistance.',

  applicationName: 'zimCalculator',

  keywords: [
    'zimCalculator',
    'SafeSpace',
    'Zimbabwe',
    'GBV support',
    'safety planning',
    'privacy',
    'secure evidence storage',
    'support resources',
  ],

  manifest: '/manifest.json',

  appleWebApp: {
    capable: true,
    title: 'zimCalculator',
    statusBarStyle: 'black-translucent',
  },

  formatDetection: {
    telephone: false,
  },

  robots: {
    index: false,
    follow: false,
  },
};

// =============================================
// VIEWPORT CONFIGURATION
// =============================================

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#020617',
  colorScheme: 'dark',
};

// =============================================
// ROOT APPLICATION LAYOUT
// =============================================

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
