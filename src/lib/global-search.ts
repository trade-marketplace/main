import { customerJobReturn } from "./customer-job";
import { myWorkReturn } from "./my-work";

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

/** Both roles use /dashboard. Only carry filters recognized by the viewer’s own list. */
export function searchSuggestionHref(item: SearchSuggestion, customer: boolean, currentPath: string): string {
  if (item.jobNumber === undefined) return item.href;
  const from = customer ? customerJobReturn(currentPath) : myWorkReturn(currentPath);
  return !from || from === "/" ? item.href : `${item.href}?${new URLSearchParams({ from })}`;
}
