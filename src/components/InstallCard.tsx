"use client";

import { useEffect, useId, useState } from "react";
import { BoltMark } from "@/components/BoltMark";
import { Button } from "@/components/Button";
import { TextLink } from "@/components/TextLink";
import { INSTALL_OFFER, installMethod, isReturnVisit, supportsJobAlerts, type InstallMethod } from "@/lib/install-app";
import { onceStore } from "@/lib/motion/once";
import styles from "./install-card.module.css";

export type InstallPreview = "ready" | "apple" | "trade" | "error";
type Offer = { method: InstallMethod; alerts: boolean };

/** G08. Mount after the claim receipt closes, or on the customer's home screen. */
export function InstallCard({ claimed = false, preview }: { claimed?: boolean; preview?: InstallPreview }) {
  const heading = useId();
  const [offer, setOffer] = useState<Offer | null>(preview ? {
    method: preview === "apple" ? "apple" : "native", alerts: preview !== "apple",
  } : null);
  const [detail, setDetail] = useState<"instructions" | "error" | null>(preview === "error" ? "error" : null);

  useEffect(() => {
    if (preview || onceStore.hasRun(INSTALL_OFFER)) return;
    let active = true;
    const check = () => {
      if (!active || !navigator.onLine) return;
      const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
      const method = installMethod({
        returning: isReturnVisit(onceStore), claimed,
        standalone: Boolean(standalone || matchMedia("(display-mode: standalone)").matches),
        apple: standalone === false, native: Boolean(window.tradeInstallPrompt),
      });
      if (method && onceStore.claim(INSTALL_OFFER)) setOffer({ method, alerts: supportsJobAlerts(window) });
    };
    const installed = () => setOffer(null);
    queueMicrotask(check);
    window.addEventListener("beforeinstallprompt", check);
    window.addEventListener("online", check);
    window.addEventListener("appinstalled", installed);
    return () => {
      active = false;
      window.removeEventListener("beforeinstallprompt", check);
      window.removeEventListener("online", check);
      window.removeEventListener("appinstalled", installed);
    };
  }, [claimed, preview]);

  if (!offer) return null;
  async function add() {
    if (offer?.method === "apple") { setDetail("instructions"); return; }
    if (preview) { setOffer(null); return; }
    const prompt = window.tradeInstallPrompt;
    delete window.tradeInstallPrompt;
    try {
      if (!prompt) throw new Error("Install prompt expired");
      // Keep the native prompt in the click handler, while user activation is still available.
      await prompt.prompt();
      setOffer(null);
    } catch { setDetail("error"); }
  }

  return <section className={styles.card} aria-labelledby={heading}>
    <span className={styles.icon}><BoltMark /></span>
    <div className={styles.copy}>
      <h2 id={heading}>Add Trade Marketplace to your home screen</h2>
      <p>{offer.alerts ? "Faster, and you’ll get job alerts." : <>Push isn’t available. <TextLink href="/profile/notifications" inline>Choose email alerts</TextLink></>}</p>
      {detail && <p role="status">{detail === "instructions"
        ? "Tap Share, then Add to Home Screen and Add."
        : "Couldn’t open the install prompt. Try your browser’s install menu."}</p>}
    </div>
    {detail ? <Button size="sm" width="auto" onClick={() => setOffer(null)}>Got it</Button>
      : <Button size="sm" width="auto" onClick={() => void add()}>Add</Button>}
  </section>;
}
