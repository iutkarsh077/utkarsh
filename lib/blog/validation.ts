import {
  BLOG_CATEGORIES,
  type BlogCategory,
  type BlogPost,
  type BlogPostInput,
} from "./types";

export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const BLOG_LIMITS = {
  titleMax: 140,
  excerptMax: 300,
  contentMin: 200,
  contentMax: 60_000,
  slugMax: 96,
  tagsMax: 6,
  tagMax: 32,
} as const;

const DEFAULT_EMOJI = "📝";
const WORDS_PER_MINUTE = 220;

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, BLOG_LIMITS.slugMax)
    .replace(/-+$/g, "");
}

export function isValidBlogSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= BLOG_LIMITS.slugMax && BLOG_SLUG_PATTERN.test(slug);
}

export function estimateReadingMinutes(markdown: string): number {
  const words = markdown
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\s]+/g, "w"))
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** Plain-text summary from markdown, used when no excerpt is supplied. */
export function excerptFromMarkdown(markdown: string, max: number = BLOG_LIMITS.excerptMax): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/[|#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function isBlogCategory(value: string): value is BlogCategory {
  return (BLOG_CATEGORIES as readonly string[]).includes(value);
}

export type BlogValidationResult =
  | { ok: true; post: Omit<BlogPost, "updatedAt"> }
  | { ok: false; errors: string[] };

/** Validate and normalise an incoming post. Pure: no I/O, safe to unit test. */
export function validateBlogPostInput(raw: unknown, now: Date = new Date()): BlogValidationResult {
  const errors: string[] = [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, errors: ["Body must be a JSON object"] };
  }
  const input = raw as Partial<Record<keyof BlogPostInput, unknown>>;

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) errors.push("title is required");
  else if (title.length > BLOG_LIMITS.titleMax) errors.push(`title must be at most ${BLOG_LIMITS.titleMax} characters`);

  const content = typeof input.content === "string" ? input.content.replace(/\r\n/g, "\n").trim() : "";
  if (!content) errors.push("content is required");
  else if (content.length < BLOG_LIMITS.contentMin) errors.push(`content must be at least ${BLOG_LIMITS.contentMin} characters`);
  else if (content.length > BLOG_LIMITS.contentMax) errors.push(`content must be at most ${BLOG_LIMITS.contentMax} characters`);

  let slug = "";
  if (input.slug !== undefined) {
    if (typeof input.slug !== "string" || !isValidBlogSlug(input.slug.trim())) {
      errors.push("slug must be lowercase letters, numbers and single hyphens");
    } else {
      slug = input.slug.trim();
    }
  } else if (title) {
    slug = slugify(title);
    if (!slug) errors.push("could not derive a slug from the title; send one explicitly");
  }

  let category: BlogCategory = "web-dev";
  if (input.category !== undefined) {
    if (typeof input.category !== "string" || !isBlogCategory(input.category)) {
      errors.push(`category must be one of: ${BLOG_CATEGORIES.join(", ")}`);
    } else {
      category = input.category;
    }
  }

  let tags: string[] = [];
  if (input.tags !== undefined) {
    if (!Array.isArray(input.tags) || !input.tags.every((tag) => typeof tag === "string")) {
      errors.push("tags must be an array of strings");
    } else {
      tags = Array.from(
        new Set(
          (input.tags as string[])
            .map((tag) => tag.trim().toLowerCase().slice(0, BLOG_LIMITS.tagMax))
            .filter(Boolean)
        )
      ).slice(0, BLOG_LIMITS.tagsMax);
    }
  }

  let excerpt = "";
  if (input.excerpt !== undefined) {
    if (typeof input.excerpt !== "string") errors.push("excerpt must be a string");
    else excerpt = input.excerpt.trim().slice(0, BLOG_LIMITS.excerptMax);
  }
  if (!excerpt && content) excerpt = excerptFromMarkdown(content);

  let emoji = DEFAULT_EMOJI;
  if (input.emoji !== undefined) {
    if (typeof input.emoji !== "string" || input.emoji.trim().length === 0 || input.emoji.trim().length > 16) {
      errors.push("emoji must be a short string");
    } else {
      emoji = input.emoji.trim();
    }
  }

  let publishedAt = now.toISOString();
  if (input.publishedAt !== undefined) {
    const parsed = typeof input.publishedAt === "string" ? new Date(input.publishedAt) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) errors.push("publishedAt must be an ISO date string");
    else publishedAt = parsed.toISOString();
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    post: {
      slug,
      title,
      excerpt,
      content,
      category,
      tags,
      emoji,
      readingMinutes: estimateReadingMinutes(content),
      publishedAt,
    },
  };
}
