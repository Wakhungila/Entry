import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import "./home.css";
import "./event.css";
import "./flows.css";
import "./organizer.css";
import "./admin.css";
import "./status.css";
import { ThemeProvider } from "@/components/theme-provider";
import AppProvider from "@/components/app-provider";
import OfflineSupport from "@/components/offline-support";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: {
    default: "Entry — Good nights start here.",
    template: "%s · Entry",
  },
  description:
    "Find independent events, book tickets in seconds, and run your own nights with simple tools for sales, tickets, and door check-in.",
};

export const viewport: Viewport = {
  themeColor: "#F3F0E8",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <AppProvider initialUser={user}>
            <SiteHeader />
            <main id="main" className="site-main">
              {children}
            </main>
            <SiteFooter />
            <OfflineSupport />
          </AppProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
