import { siteConfig } from "@/config/site";
import { portfolio } from "@/data/portfolio";
import { BLOG_CATEGORY_LABELS, type BlogPost, type BlogPostSummary } from "./types";

/**
 * Helpers that make posts easy for search engines and AI answer engines
 * (ChatGPT, Claude, Perplexity, Google AI Overviews) to find, read and cite.
 */

export function blogPostUrl(slug: string): string {
  return `${siteConfig.url}/blog/${slug}`;
}

export function blogPostMarkdownUrl(slug: string): string {
  return `${siteConfig.url}/blog/${slug}.md`;
}

export function countWords(markdown: string): number {
  return markdown.split(/\s+/).filter(Boolean).length;
}

export interface FaqEntry {
  question: string;
  answer: string;
}

function toPlainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Pull Q&A pairs from a "## FAQ" (or "Frequently asked questions") section.
 * Questions are the ### headings (or bold lines ending in "?") inside it.
 */
export function extractFaq(markdown: string): FaqEntry[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => /^##\s+(faq|faqs|frequently asked questions)\b/i.test(line.trim()));
  if (start === -1) return [];

  const entries: FaqEntry[] = [];
  let question: string | null = null;
  let answerLines: string[] = [];

  const flush = () => {
    if (question) {
      const answer = toPlainText(answerLines.join("\n"));
      if (answer) entries.push({ question, answer });
    }
    question = null;
    answerLines = [];
  };

  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim();
    if (/^##\s+/.test(line)) break; // next H2 ends the FAQ
    const heading = line.match(/^###\s+(.+)$/);
    const boldQuestion = line.match(/^\*\*(.+\?)\*\*$/);
    if (heading || boldQuestion) {
      flush();
      question = toPlainText((heading ?? boldQuestion)![1]);
    } else if (question) {
      answerLines.push(raw);
    }
  }
  flush();
  return entries.slice(0, 10);
}

const author = {
  "@type": "Person",
  name: siteConfig.name,
  url: siteConfig.url,
  jobTitle: "Full-Stack Engineer",
  sameAs: [portfolio.socials.linkedin, portfolio.socials.github, portfolio.socials.twitter, portfolio.socials.youtube],
};

export function blogPostJsonLd(post: BlogPost): Record<string, unknown>[] {
  const url = blogPostUrl(post.slug);
  const image = `${siteConfig.url}/notes/api/og/?title=${encodeURIComponent(post.title)}&emoji=${encodeURIComponent(post.emoji)}`;
  const graph: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      image,
      url,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
      inLanguage: "en",
      articleSection: BLOG_CATEGORY_LABELS[post.category],
      keywords: post.tags.join(", "),
      wordCount: countWords(post.content),
      timeRequired: `PT${post.readingMinutes}M`,
      author,
      publisher: author,
      isPartOf: { "@type": "Blog", name: `${siteConfig.name}'s Blog`, url: `${siteConfig.url}/blog` },
      encoding: { "@type": "MediaObject", encodingFormat: "text/markdown", contentUrl: blogPostMarkdownUrl(post.slug) },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${siteConfig.url}/blog` },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    },
  ];

  const faq = extractFaq(post.content);
  if (faq.length > 0) {
    graph.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((entry) => ({
        "@type": "Question",
        name: entry.question,
        acceptedAnswer: { "@type": "Answer", text: entry.answer },
      })),
    });
  }
  return graph;
}

export function blogIndexJsonLd(posts: BlogPostSummary[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: `${siteConfig.name}'s Blog`,
    description:
      "Simple, example-first posts on AI and agentic AI, web development, tech news, DSA and interview prep, and lessons from real projects.",
    url: `${siteConfig.url}/blog`,
    inLanguage: "en",
    author,
    blogPost: posts.slice(0, 50).map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      url: blogPostUrl(post.slug),
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
      keywords: post.tags.join(", "),
    })),
  };
}

export function jsonLdScriptContent(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** A post as a standalone markdown document (for /blog/{slug}.md and llms-full.txt). */
export function blogPostAsMarkdown(post: BlogPost): string {
  return [
    `# ${post.title}`,
    "",
    `> ${post.excerpt}`,
    "",
    `- Author: ${siteConfig.name} (${siteConfig.url})`,
    `- Published: ${post.publishedAt.slice(0, 10)}`,
    `- Updated: ${post.updatedAt.slice(0, 10)}`,
    `- Category: ${BLOG_CATEGORY_LABELS[post.category]}`,
    post.tags.length ? `- Tags: ${post.tags.join(", ")}` : null,
    `- URL: ${blogPostUrl(post.slug)}`,
    "",
    post.content.trim(),
    "",
  ]
    .filter((line) => line !== null)
    .join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function blogRssXml(posts: BlogPostSummary[]): string {
  const items = posts
    .slice(0, 50)
    .map(
      (post) => `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${blogPostUrl(post.slug)}</link>
      <guid isPermaLink="true">${blogPostUrl(post.slug)}</guid>
      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
      <category>${escapeXml(BLOG_CATEGORY_LABELS[post.category])}</category>
      <description>${escapeXml(post.excerpt)}</description>
    </item>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(`${siteConfig.name}'s Blog`)}</title>
    <link>${siteConfig.url}/blog</link>
    <atom:link href="${siteConfig.url}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Simple, example-first posts on AI, web development, tech news, DSA and real projects.</description>
    <language>en</language>
${posts[0] ? `    <lastBuildDate>${new Date(posts[0].publishedAt).toUTCString()}</lastBuildDate>\n` : ""}${items}
  </channel>
</rss>
`;
}
