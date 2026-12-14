"use server";

import { withRole } from "@/server/auth/guard";
import { getDb } from "@/server/db";
import { globalSearch } from "@/server/global-search";

export const searchAction = withRole(["CUSTOMER", "TRADIE"], async (viewer, query: unknown) => {
  try {
    return { ok: true, suggestions: await globalSearch(getDb(), viewer, query) } as const;
  } catch {
    return { ok: false, error: "unavailable" } as const;
  }
});
