"use server";

import { z } from "zod";
import { withRole } from "@/server/auth/guard";
import { getDb } from "@/server/db";
import { PING_EVENTS } from "@/lib/job-ping";
import { nextJobPing } from "./job-ping";

export const nextJobPingAction = withRole(["TRADIE"], async (viewer, ownerId: string, skipId?: string) => {
  if (viewer.userId !== ownerId || (skipId !== undefined && !z.uuid().safeParse(skipId).success)) return { ok: false } as const;
  try {
    const db = getDb(), now = new Date();
    if (skipId) await db.notification.updateMany({
      where: { id: skipId, userId: viewer.userId, type: { in: PING_EVENTS }, readAt: null }, data: { readAt: now },
    });
    return { ok: true, ping: await nextJobPing(db, viewer.userId, now) } as const;
  } catch {
    return { ok: false } as const;
  }
});
