/** Both the service worker and the page accept only the dedicated map and job destinations. */
export function pushDestination(href: string, origin: string): URL | null {
  try {
    const target = new URL(href, origin);
    if (target.origin !== origin || target.username || target.password || target.hash) return null;
    if (target.pathname === "/jobs" && target.search === "?view=map") return target;
    return /^\/jobs\/[\da-f-]{36}$/i.test(target.pathname) && !target.search ? target : null;
  } catch { return null; }
}

/** Used by both foreground messages and the background worker; the server owns the once-only display claim. */
export async function displayBrowserPush(registration: Pick<ServiceWorkerRegistration, "showNotification">, deliveryId: unknown) {
  if (typeof deliveryId !== "string" || !/^[\da-f-]{36}$/i.test(deliveryId)) return;
  const response = await fetch(`/api/notifications/push/${deliveryId}/display`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
  if (response.status !== 200) return;
  const message = await response.json();
  if (typeof message.title !== "string" || message.title.length > 200 || typeof message.body !== "string" || message.body.length > 200 || typeof message.href !== "string" || typeof message.tag !== "string") return;
  const target = pushDestination(message.href, globalThis.location.origin);
  if (!target) return;
  await registration.showNotification(message.title, { body: message.body, tag: message.tag, icon: "/icons/icon-192.png", data: { href: target.href } });
}
