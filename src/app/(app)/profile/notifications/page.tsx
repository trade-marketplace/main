import type { Metadata } from "next";

import { PushOptIn } from "@/components/jobs/PushOptIn";
import { firebaseWebConfig } from "@/server/notifications/push-config";
import { AccountSettings } from "@/components/account/AccountSettings";
import { NotificationPreferences } from "@/components/account/NotificationPreferences";
import { TextLink } from "@/components/TextLink";
import { boardAlertsRoute } from "@/lib/job-board";
import { privateMetadata } from "@/lib/metadata";
import { requireRole } from "@/server/auth/guard";
import { loadPreferencesAction } from "@/server/notifications/preference-actions";

export const metadata: Metadata = { ...privateMetadata, title: "Notifications" };

export default async function NotificationPreferencesPage({ searchParams }: { searchParams: Promise<{ next?: unknown }> }) {
  const destination = boardAlertsRoute((await searchParams).next);
  const viewer = await requireRole(["CUSTOMER", "TRADIE"], { next: destination.href });
  const push = viewer.role === "TRADIE" ? firebaseWebConfig() : null;
  return <AccountSettings role={viewer.role === "TRADIE" ? "TRADIE" : "CUSTOMER"} active="/profile/notifications" next={viewer.role === "TRADIE" ? destination.back : null}>
    {viewer.role === "TRADIE" && destination.back && <TextLink href={destination.back}>Back to jobs</TextLink>}
    {push && <PushOptIn audience="tradie" ownerId={viewer.userId} config={push} />}
    <NotificationPreferences initial={await loadPreferencesAction()} />
  </AccountSettings>;
}
