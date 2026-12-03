import type { Metadata, Viewport } from "next";
import { Onest, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { getAppUrl } from "@/lib/app-url";
import { LINK_CARDS, linkCardMetadata } from "@/lib/link-cards";
import { AuthProvider } from "@/components/providers/auth-provider";
import { KeyboardShortcutsProvider } from "@/components/providers/keyboard-shortcuts-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { requestLang } from "@/lib/i18n/server";

// The one typeface of the Title Wall world.
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

// Mono only for codes, keys and IDs (2FA secrets, template variables, kbd hints).
const mono = JetBrains_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  // One dark theme: browser chrome and the PWA status bar sit on the ground.
  themeColor: BRAND.groundColor,
  colorScheme: "dark",
};

const ICON_VERSION = "v=4";

export const metadata: Metadata = {
  title: {
    default: BRAND.productName,
    template: "%s · " + BRAND.productName,
  },
  description: LINK_CARDS.default.description,
  // Absolute URLs for the link-preview pictures (src/app/og)
  metadataBase: new URL(getAppUrl()),
  applicationName: BRAND.productName,
  keywords: ["ccm", "content", "portal", "management", "upload", "creator"],
  creator: BRAND.name,
  // Internal tool: keep it out of search engines
  robots: { index: false, follow: false },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: BRAND.name,
  },
  // What chat apps show for a pasted link; invite pages set their own
  ...linkCardMetadata("default"),
  icons: {
    icon: [
      { url: `/favicon.ico?${ICON_VERSION}`, sizes: "16x16 32x32 48x48" },
      { url: `/favicon.svg?${ICON_VERSION}`, type: "image/svg+xml" },
      { url: `/icons/icon-32x32.png?${ICON_VERSION}`, sizes: "32x32", type: "image/png" },
      { url: `/icons/icon-192x192.png?${ICON_VERSION}`, sizes: "192x192", type: "image/png" },
      { url: `/icons/icon-512x512.png?${ICON_VERSION}`, sizes: "512x512", type: "image/png" },
    ],
    shortcut: `/favicon.ico?${ICON_VERSION}`,
    apple: [
      { url: `/icons/apple-icon-180x180.png?${ICON_VERSION}`, sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.webmanifest",
  other: {
    "mobile-web-app-capable": "yes",
    "msapplication-TileColor": BRAND.groundColor,
    "msapplication-tap-highlight": "no",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Creator screens and sign-in in this device's language (src/lib/i18n);
  // the dashboard pins English
  const lang = await requestLang();
  return (
    <html
      lang={lang}
      className="dark scroll-smooth"
      style={{ colorScheme: "dark" }}
      suppressHydrationWarning
    >
      <body
        className={`${onest.variable} ${mono.variable} font-sans antialiased`}
      >
        <ThemeProvider>
          <LanguageProvider initial={lang}>
            <QueryProvider>
              <AuthProvider>
                <KeyboardShortcutsProvider>
                  {children}
                  <InstallPrompt />
                  <Toaster position="bottom-center" />
                </KeyboardShortcutsProvider>
              </AuthProvider>
            </QueryProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
