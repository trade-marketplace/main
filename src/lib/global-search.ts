import { customerJobReturn } from "./customer-job";

export const SEARCH_LIMIT = 100;

export type SearchSuggestion = {
  title: string;
  href: string;
  jobNumber?: number;
};

export type SearchPreview = {
  state?: "results" | "no-results" | "error" | "offline" | "loading";
  suggestions: SearchSuggestion[];
};

/** Both roles use /dashboard, but only customer jobs accept the My jobs list context. */
export function searchSuggestionHref(item: SearchSuggestion, customer: boolean, currentPath: string): string {
  if (!customer || item.jobNumber === undefined) return item.href;
  const from = customerJobReturn(currentPath);
  return from === "/" ? item.href : `${item.href}?${new URLSearchParams({ from })}`;
}
