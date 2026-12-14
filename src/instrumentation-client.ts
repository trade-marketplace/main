// The browser may offer installation before React hydrates, or several routes before the first claim.
import { INSTALL_OFFER } from "@/lib/install-app";
import { onceStore } from "@/lib/motion/once";

declare global {
  interface Window {
    tradeInstallPrompt?: Event & { prompt: () => Promise<unknown> };
  }
}

window.addEventListener("beforeinstallprompt", event => {
  if (!("prompt" in event) || typeof event.prompt !== "function") return;
  event.preventDefault();
  if (!onceStore.hasRun(INSTALL_OFFER)) window.tradeInstallPrompt = event as Window["tradeInstallPrompt"];
});
window.addEventListener("appinstalled", () => {
  delete window.tradeInstallPrompt;
  onceStore.claim(INSTALL_OFFER);
});
