import type { Metadata } from "next";
import { InstallCard, type InstallPreview } from "@/components/InstallCard";
import { guardDevPage } from "@/server/dev-pages";

export const metadata: Metadata = { title: "Install as app (dev)", robots: { index: false, follow: false } };

export default async function Preview({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  guardDevPage();
  const { state } = await searchParams;
  const preview: InstallPreview = state === "apple" || state === "trade" || state === "error" ? state : "ready";
  return <main data-mode={preview === "trade" ? "trade" : "customer"}
    style={{ minHeight: "100dvh", padding: "var(--trade-space-4)", background: "var(--trade-paper)" }}>
    <h1 style={{ fontSize: "var(--trade-fs-section)" }}>Install as an app (PWA)</h1>
    <InstallCard preview={preview} />
  </main>;
}
