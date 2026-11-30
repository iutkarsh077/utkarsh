import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { checkRateLimit, getClientIdentity } from "@/lib/server/request-security";
import { isAuthorizedBlogWriter } from "@/lib/blog/auth";
import { isValidBlogSlug } from "@/lib/blog/validation";
import { deleteBlogPost, getBlogPost, isBlogDatabaseConfigured } from "@/lib/blog/server";

export const dynamic = "force-dynamic";

const WRITE_RATE_LIMIT = { scope: "blog_write_ip", limit: 10, windowMs: 60_000 } as const;

type RouteContext = { params: Promise<{ slug: string }> };

/** Public: one published post including its markdown body. */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { slug } = await params;
  if (!isValidBlogSlug(slug)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!isBlogDatabaseConfigured()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    const post = await getBlogPost(slug);
    if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(
      { post },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } }
    );
  } catch (error) {
    console.error("[blog] GET /api/blog/[slug] failed", error);
    return NextResponse.json({ error: "Could not load post" }, { status: 502 });
  }
}

/** Private: delete a post. Requires `Authorization: Bearer <BLOG_API_KEY>`. */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const identity = getClientIdentity(request);
  const rateLimit = checkRateLimit(identity.ip, WRITE_RATE_LIMIT);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  if (!isAuthorizedBlogWriter(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  if (!isValidBlogSlug(slug) || !isBlogDatabaseConfigured()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const deleted = await deleteBlogPost(slug);
    if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
    revalidatePath("/blog");
    revalidatePath(`/blog/${slug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms-full.txt");
    revalidatePath("/rss.xml");
    return NextResponse.json({ ok: true, slug });
  } catch (error) {
    console.error("[blog] DELETE /api/blog/[slug] failed", error);
    return NextResponse.json({ error: "Could not delete post" }, { status: 502 });
  }
}
