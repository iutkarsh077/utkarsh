export const AI_DAILY_NEWS_CATEGORIES = [
  "models",
  "tools",
  "research",
  "business",
  "tech",
] as const;

export type AiDailyNewsCategory = (typeof AI_DAILY_NEWS_CATEGORIES)[number];

export const AI_DAILY_NEWS_CATEGORY_LABELS: Record<AiDailyNewsCategory, string> = {
  models: "New Models",
  tools: "Tools & Launches",
  research: "Research",
  business: "Funding & Business",
  tech: "Tech News",
};

export interface AiDailyNewsItem {
  title: string;
  /** One or two sentences in our own words. */
  summary: string;
  url: string;
  source: string;
  category: AiDailyNewsCategory;
}

export interface AiDailyJob {
  title: string;
  company: string;
  location: string;
  url: string;
  experience?: string;
  salary?: string;
  remote?: boolean;
}

/** One day's edition, as stored in MongoDB and returned to subscribers. */
export interface AiDailyDigest {
  /** IST calendar date, YYYY-MM-DD. One digest per date. */
  date: string;
  headline: string;
  summary: string;
  news: AiDailyNewsItem[];
  jobs: AiDailyJob[];
  publishedAt: string;
  updatedAt: string;
}

/** Public, ungated view used in the sidebar. */
export interface AiDailyDigestSummary {
  date: string;
  headline: string;
  newsCount: number;
  jobCount: number;
  publishedAt: string;
}

export type AiDailyDigestInput = Omit<AiDailyDigest, "publishedAt" | "updatedAt">;
