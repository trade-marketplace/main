import "server-only";
import { z } from "zod";

import { BOARD_TRADES, BOARD_WHEN } from "@/lib/job-board";

// Keep request validation and pagination codecs on the server. The shared board module
// also renders filters and map cards, so it must stay light on phones.
export const boardQuerySchema = z.object({ kind: z.enum(["all", "ready", "estimate", "bounty"]), trades: z.array(z.enum(BOARD_TRADES)).max(5).nullable(),
  distance: z.number().finite().positive().max(5000).nullable(), when: z.array(z.enum(BOARD_WHEN)).max(3).nullable(), sort: z.enum(["nearest", "newest", "earn"]),
  saved: z.boolean(), estimated: z.boolean(), entry: z.enum(["find-work", "all"]).default("find-work"), view: z.enum(["grid", "map"]) });

const cursorSchema = z.object({ version: z.literal(1), scope: z.string().min(1).max(128), before: z.iso.datetime(), anchor: z.object({ id: z.uuid(), value: z.number().finite() }) });
export type BoardCursor = z.infer<typeof cursorSchema>;
export function encodeBoardCursor(cursor: BoardCursor): string { return btoa(JSON.stringify(cursor)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""); }
export function decodeBoardCursor(raw: string | null | undefined): BoardCursor | null {
  if (!raw || raw.length > 2048) return null;
  try { const parsed = cursorSchema.safeParse(JSON.parse(atob(raw.replaceAll("-", "+").replaceAll("_", "/")))); return parsed.success ? parsed.data : null; }
  catch { return null; }
}
