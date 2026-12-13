import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { SEARCH_LIMIT, type SearchSuggestion } from "@/lib/global-search";
import { searchHelp } from "@/lib/help";
import { redactContactDetails } from "@/lib/problem-threads";
import { loadHelpArticles } from "@/server/help/articles";
import { canReadJob, CLAIMED_JOB_STATUSES, workerHasPrivateAccess, type JobViewer } from "@/server/views";

/** Only My jobs / My work, never the public board or a past assignment. */
export async function globalSearch(db: Pick<PrismaClient, "job">, viewer: JobViewer, input: unknown): Promise<SearchSuggestion[]> {
  if (!viewer.userId || (viewer.role !== "CUSTOMER" && viewer.role !== "TRADIE")) return [];
  if (typeof input !== "string" || input.length > SEARCH_LIMIT || input.includes("\0")) return [];
  const query = input.trim();
  if (!query) return [];

  const number = /^(?:TM-)?(\d+)$/i.exec(query)?.[1];
  const byNumber = number && Number(number) <= 2147483647 ? [{ jobNumber: Number(number) }] : [];
  const [jobs, articles] = await Promise.all([
    db.job.findMany({
      where: {
        ...(viewer.role === "CUSTOMER" ? { customerId: viewer.userId } :
          { workerId: viewer.userId, status: { in: [...CLAIMED_JOB_STATUSES] } }),
        OR: [...byNumber, { title: { contains: query.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" } }],
      },
      select: { id: true, title: true, jobNumber: true, customerId: true, workerId: true, status: true },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: 4,
    }),
    loadHelpArticles(),
  ]);

  const suggestions: SearchSuggestion[] = [];
  for (const job of jobs) {
    if (!canReadJob(viewer, job) || (viewer.role === "TRADIE" && !workerHasPrivateAccess(viewer, job))) continue;
    suggestions.push({ title: redactContactDetails(job.title, false), jobNumber: job.jobNumber, href: `/jobs/${job.id}` });
  }
  for (const article of searchHelp(articles, query).slice(0, 3)) {
    suggestions.push({ title: article.title, href: `/help/${article.slug}` });
  }
  return suggestions;
}
