export const BLOG_CATEGORIES = [
  "ai",
  "web-dev",
  "tech-news",
  "dsa",
  "projects",
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export const BLOG_CATEGORY_LABELS: Record<BlogCategory, string> = {
  ai: "AI & Agents",
  "web-dev": "Web Dev",
  "tech-news": "Tech News",
  dsa: "DSA & Interviews",
  projects: "Projects",
};

/** A post as stored in MongoDB and returned by the API (dates as ISO strings). */
export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  /** Markdown body (GitHub-flavoured). */
  content: string;
  category: BlogCategory;
  tags: string[];
  emoji: string;
  readingMinutes: number;
  publishedAt: string;
  updatedAt: string;
}

/** List view: everything except the body. */
export type BlogPostSummary = Omit<BlogPost, "content">;

/** Body accepted by POST /api/blog. */
export interface BlogPostInput {
  title: string;
  content: string;
  excerpt?: string;
  slug?: string;
  category?: string;
  tags?: string[];
  emoji?: string;
  publishedAt?: string;
}
