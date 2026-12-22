import type { Metadata, Viewport } from "next";
import "allo-font/allo.css";
import "./globals.css";
import { Suspense } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { PWAInstallBanner } from "@/components/layout/PWAInstallBanner";
import { NavigationProgressBar } from "@/components/layout/NavigationProgressBar";
import { PickleballCourtBackground } from "@/components/layout/PickleballCourtBackground";
import { FloatingChatbox } from "@/features/chat/components/FloatingChatbox";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ThemeColorSync } from "@/components/theme/ThemeColorSync";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata: Metadata = {
  title: "DCTECH | Pickleball",
  description: "Join sessions, follow the queue and track your rating at DCTECH pickleball open play.",
  manifest: "/manifest.json",
  // "default" keeps the status bar outside the page, so nothing hides under the clock.
  appleWebApp: { capable: true, title: "Pickleball", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  // Light is the default theme; ThemeColorSync follows the in-app toggle.
  themeColor: "#ffffff",
  // Lets env(safe-area-inset-*) work on iPhone.
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="min-h-full"
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col bg-background text-foreground antialiased font-sans"
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <Suspense fallback={null}>
            <NavigationProgressBar />
          </Suspense>
          <Suspense fallback={null}>
            <ThemeColorSync />
          </Suspense>
          <PickleballCourtBackground />
          <Navbar />
          <main className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</main>
          <MobileBottomNav />
          <FloatingChatbox />
          <PWAInstallBanner />
          <footer
            data-app-footer="true"
            className="border-t border-slate-200 dark:border-slate-800/80 bg-slate-100 dark:bg-[#070a10] py-6 text-center text-xs italic text-slate-600 dark:text-slate-400"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
              <span>© 2026 DCTECH | Pickleball</span>
            </div>
          </footer>
          <Analytics />
          <SpeedInsights />
        </ThemeProvider>
      </body>
    </html>
  );
}
