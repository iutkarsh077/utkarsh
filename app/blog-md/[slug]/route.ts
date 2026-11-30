import { getBlogPostSafe } from "@/lib/blog/server";
import { blogPostAsMarkdown, blogPostUrl } from "@/lib/blog/seo";
import { isValidBlogSlug } from "@/lib/blog/validation";

// Served at /blog/{slug}.md via a rewrite in next.config.mjs.
export const revalidate = 3600;

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { slug } = await params;
  const post = isValidBlogSlug(slug) ? await getBlogPostSafe(slug) : null;
  if (!post) {
    return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  return new Response(blogPostAsMarkdown(post), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      Link: `<${blogPostUrl(post.slug)}>; rel="canonical"`,
      "X-Robots-Tag": "noindex",
    },
  });
}
