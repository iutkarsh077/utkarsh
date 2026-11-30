import { siteConfig } from "@/config/site";
import { getBlogPostSafe, listBlogPostsSafe } from "@/lib/blog/server";
import { blogPostAsMarkdown } from "@/lib/blog/seo";

// Full text of recent posts in one markdown file, for AI assistants and RAG crawlers.
export const revalidate = 3600;

const MAX_POSTS = 60;

export async function GET() {
  const summaries = await listBlogPostsSafe(MAX_POSTS);
  const posts = (await Promise.all(summaries.map((post) => getBlogPostSafe(post.slug)))).filter(
    (post): post is NonNullable<typeof post> => post !== null
  );

  const body = [
    `# ${siteConfig.name}'s Blog: full text`,
    "",
    `> The ${posts.length} most recent posts from ${siteConfig.url}/blog, newest first. Each post's canonical URL is listed under its title.`,
    "",
    ...posts.map((post) => `${blogPostAsMarkdown(post)}\n---\n`),
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
