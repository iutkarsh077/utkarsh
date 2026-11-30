import {
  AI_DAILY_NEWS_CATEGORIES,
  type AiDailyDigestInput,
  type AiDailyJob,
  type AiDailyNewsCategory,
  type AiDailyNewsItem,
} from "./types";

export const AI_DAILY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const AI_DAILY_LIMITS = {
  headlineMax: 160,
  summaryMax: 600,
  newsMax: 40,
  jobsMax: 60,
  titleMax: 200,
  itemSummaryMax: 500,
  shortFieldMax: 120,
  urlMax: 600,
} as const;

// Deliberately simple: one @, no spaces, a dot in the domain.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

export function isValidDigestDate(value: string): boolean {
  if (!AI_DAILY_DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Today's date in India (the digest's home time zone), YYYY-MM-DD. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > AI_DAILY_LIMITS.urlMax) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

type ValidationResult =
  | { ok: true; digest: AiDailyDigestInput; skipped: string[] }
  | { ok: false; errors: string[] };

export function validateDigestInput(body: unknown): ValidationResult {
  const errors: string[] = [];
  // Bad items are dropped (and reported) so one broken link doesn't sink the day's edition.
  const skipped: string[] = [];
  if (!body || typeof body !== "object") return { ok: false, errors: ["Body must be an object"] };
  const input = body as Record<string, unknown>;

  const date = typeof input.date === "string" ? input.date.trim() : todayInIndia();
  if (!isValidDigestDate(date)) errors.push("date must be YYYY-MM-DD");

  const headline = cleanString(input.headline, AI_DAILY_LIMITS.headlineMax);
  if (!headline) errors.push("headline is required");
  const summary = cleanString(input.summary, AI_DAILY_LIMITS.summaryMax) ?? "";

  const news: AiDailyNewsItem[] = [];
  if (!Array.isArray(input.news)) {
    errors.push("news must be an array");
  } else {
    input.news.slice(0, AI_DAILY_LIMITS.newsMax).forEach((raw, index) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      const title = cleanString(item.title, AI_DAILY_LIMITS.titleMax);
      const url = cleanUrl(item.url);
      if (!title || !url) {
        skipped.push(`news[${index}] needs a title and an http(s) url`);
        return;
      }
      const category = AI_DAILY_NEWS_CATEGORIES.includes(item.category as AiDailyNewsCategory)
        ? (item.category as AiDailyNewsCategory)
        : "tech";
      news.push({
        title,
        url,
        category,
        summary: cleanString(item.summary, AI_DAILY_LIMITS.itemSummaryMax) ?? "",
        source: cleanString(item.source, AI_DAILY_LIMITS.shortFieldMax) ?? new URL(url).hostname.replace(/^www\./, ""),
      });
    });
  }

  const jobs: AiDailyJob[] = [];
  if (input.jobs !== undefined && !Array.isArray(input.jobs)) {
    errors.push("jobs must be an array");
  } else {
    ((input.jobs as unknown[]) ?? []).slice(0, AI_DAILY_LIMITS.jobsMax).forEach((raw, index) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      const title = cleanString(item.title, AI_DAILY_LIMITS.titleMax);
      const company = cleanString(item.company, AI_DAILY_LIMITS.shortFieldMax);
      const url = cleanUrl(item.url);
      if (!title || !company || !url) {
        skipped.push(`jobs[${index}] needs a title, company and an http(s) url`);
        return;
      }
      const job: AiDailyJob = {
        title,
        company,
        url,
        location: cleanString(item.location, AI_DAILY_LIMITS.shortFieldMax) ?? "India",
      };
      const experience = cleanString(item.experience, AI_DAILY_LIMITS.shortFieldMax);
      const salary = cleanString(item.salary, AI_DAILY_LIMITS.shortFieldMax);
      if (experience) job.experience = experience;
      if (salary) job.salary = salary;
      if (item.remote === true) job.remote = true;
      jobs.push(job);
    });
  }

  if (news.length === 0 && jobs.length === 0) errors.push("a digest needs at least one news item or job");
  if (errors.length > 0) return { ok: false, errors };

  return { ok: true, digest: { date, headline: headline!, summary, news, jobs }, skipped };
}
