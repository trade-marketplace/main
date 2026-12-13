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
