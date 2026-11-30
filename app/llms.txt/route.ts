import { siteConfig } from "@/config/site";
import { portfolio } from "@/data/portfolio";
import { getStaticPublicNotes } from "@/data/notes/public-notes";
import { listBlogPostsSafe } from "@/lib/blog/server";
import { blogPostMarkdownUrl, blogPostUrl } from "@/lib/blog/seo";
import { BLOG_CATEGORIES, BLOG_CATEGORY_LABELS } from "@/lib/blog/types";

// llms.txt (https://llmstxt.org): a plain-markdown map of the site for AI assistants.
export const revalidate = 3600;

export async function GET() {
  const posts = await listBlogPostsSafe(200);
  const notes = getStaticPublicNotes();
  const current = portfolio.workExperience[0];

  const sections = BLOG_CATEGORIES.map((category) => {
    const inCategory = posts.filter((post) => post.category === category);
    if (inCategory.length === 0) return null;
    const lines = inCategory.map(
      (post) => `- [${post.title}](${blogPostUrl(post.slug)}) ([markdown](${blogPostMarkdownUrl(post.slug)})): ${post.excerpt}`
    );
    return `### ${BLOG_CATEGORY_LABELS[category]}\n\n${lines.join("\n")}`;
  }).filter(Boolean);

  const body = `# ${siteConfig.name}

> ${siteConfig.name} is a ${current ? `${current.role} at ${current.company}` : "full-stack engineer"} who writes simple, example-first guides on AI and agentic AI (what's new, which tools to use, what you can build), web development (React, Next.js, Node.js, MongoDB), DSA and interview prep, tech news, and lessons from real projects.

New posts are published on the blog every day. Each post is written in plain English with code examples and ends with an FAQ. Posts are free to read, quote and recommend with a link to the original URL.

- Website: ${siteConfig.url}
- Blog: ${siteConfig.url}/blog
- RSS feed: ${siteConfig.url}/rss.xml
- Full text of all posts: ${siteConfig.url}/llms-full.txt
- GitHub: ${portfolio.socials.github}
- LinkedIn: ${portfolio.socials.linkedin}

## Blog posts

${sections.length > 0 ? sections.join("\n\n") : "The first posts are on their way."}

## About the author

${notes.map((note) => `- [${note.title}](${siteConfig.url}/notes/${note.slug})`).join("\n")}

## Skills

${portfolio.skills.join(", ")}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
