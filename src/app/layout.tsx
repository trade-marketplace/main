import type { Metadata, Viewport } from "next";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { preload } from "react-dom";

import { ScheduledBanner } from "@/app/maintenance/scheduled-banner";
import { requestMaintenance } from "@/app/maintenance/request-state";
import { FocusVisibility } from "@/components/FocusVisibility";
import { BrowserPushReceiver } from "@/components/BrowserPushReceiver";
import { ConnectionBanner } from "@/components/feedback/ConnectionBanner";
import { FONT_PRELOADS } from "@/lib/fonts";
import { SITE_NAME, SITE_URL, TITLE_TEMPLATE } from "@/lib/metadata";
import { modeForRole, type Role } from "@/lib/mode";
import { tokenColour } from "@/server/brand-colours";
import { getViewer } from "@/server/auth/viewer";

import "@/styles/tokens.css";
import "@/styles/base.css";
import "@/styles/motion.css";

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  // Pages set only their own part ("Messages"); the template adds the rest (src/lib/metadata.ts, #218).
  title: { default: SITE_NAME, template: TITLE_TEMPLATE },
  description: "Post any job free, accept one fair fixed price, and someone local sorts it.",
  applicationName: SITE_NAME,
  appleWebApp: { capable: true, title: "TradeMkt" },
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_NZ" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: tokenColour("forest"),
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The visitor's role, read on the server from their Supabase session and their `profiles` row (signed out →
  // customer palette). Because the attribute is in the server-rendered HTML, the first paint already has the
  // right colours: no flash. Log-in and log-out revalidate the layout so it changes with the next page.
  const { window, now, phase } = requestMaintenance();
  const role = phase === "page" ? null : await viewerRole();

  // React puts these <link rel="preload"> tags at the top of <head>, before the CSS, so the fonts start downloading
  // straight away instead of waiting for the stylesheet to be parsed.
  for (const font of FONT_PRELOADS) {
    preload(font.href, { as: "font", type: "font/woff2", crossOrigin: "anonymous", fetchPriority: font.fetchPriority });
  }

  return (
    <html lang="en-NZ" data-mode={modeForRole(role)}>
      <body><FocusVisibility /><BrowserPushReceiver /><ConnectionBanner>
        {window && now < window.until && <ScheduledBanner schedule={window} observedAt={now} />}
        {children}
      </ConnectionBanner></body>
    </html>
  );
}

/**
 * The palette is never worth a broken page: if the profile can't be read (database blip), show the signed-out
 * colours and let the page itself report the problem. Next.js's own signals (e.g. "this page reads cookies, so
 * render it per request") are passed on untouched.
 */
async function viewerRole(): Promise<Role | null> {
  try {
    return (await getViewer())?.role ?? null;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Layout: couldn't read the signed-in visitor; using the signed-out palette.", error);
    return null;
  }
}
