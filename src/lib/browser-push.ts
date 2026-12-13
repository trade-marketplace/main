export type { FirebaseWebConfig } from "@/server/notifications/push-config";

export const PUSH_WORKER_PATH = "/firebase-messaging-sw.js";
export const PUSH_ENABLED_EVENT = "trade:push-enabled";
export type PushCardState = "loading" | "ready" | "requesting" | "enabled" | "denied" | "unsupported" | "unavailable" | "error";
export type BrowserPushStatus = "active" | "revoked" | "inactive" | "opted-out" | "unavailable";
/** A previous explicit opt-in can reconnect without asking native permission again. Explicit dismissals win. */
export function shouldOfferBrowserPush({ asked, dismissed, consented, permission, status }: {
  asked: boolean; dismissed: boolean; consented: boolean; permission: NotificationPermission; status: BrowserPushStatus;
}) {
  if (dismissed || status === "active" || status === "opted-out" || status === "unavailable") return false;
  return !asked || permission === "granted" && (consented || status === "revoked");
}
export const PUSH_NOTICE = { unavailable: "Browser notifications aren’t available.", denied: "Browser notifications are blocked.", error: "Couldn’t turn on notifications." } as const;
