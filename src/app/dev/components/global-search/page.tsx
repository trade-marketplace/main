import type { Metadata } from "next";

import { AppShellView } from "@/components/app/AppShellView";
import { guardDevPage } from "@/server/dev-pages";
import { loadHelpArticles } from "@/server/help/articles";
import { COUNTS, DEMO_VIEWERS } from "../app-shell/demo-data";

export const metadata: Metadata = { title: "Global search (dev)", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ viewer?: string; state?: string }> }) {
  guardDevPage();
  const params = await searchParams;
  const trade = params.viewer === "tradie";
  const { viewer } = trade ? DEMO_VIEWERS.tradie : DEMO_VIEWERS.customer;
  const state = (["results", "no-results", "error", "loading", "offline"] as const).find(key => key === params.state);
  const articles = await loadHelpArticles();
  const suggestions = [
    { title: "Sub wiring", jobNumber: 1005, href: trade ? "/dev/components/worker-workspace" : "/dev/components/price-ready" },
    ...articles.map(({ title, slug }) => ({ title, href: `/help/${slug}` })),
  ];
  return (
    <AppShellView viewer={{ ...viewer, counts: COUNTS.many, points: trade ? 12 : undefined }} testMode
      preview={{ at: "/dashboard", base: "/dev/components/global-search", search: { state, suggestions } }}>
      <h1 style={{ padding: "var(--trade-space-6)", fontFamily: "var(--trade-font-heading)" }}>{trade ? "My work" : "My jobs"}</h1>
    </AppShellView>
  );
}
