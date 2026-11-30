import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { checkRateLimit, getClientIdentity, parseJsonBodyWithLimit } from "@/lib/server/request-security";
import { isAuthorizedBlogWriter } from "@/lib/blog/auth";
import { validateBlogPostInput } from "@/lib/blog/validation";
import {
  BlogSlugConflictError,
  createBlogPost,
  isBlogDatabaseConfigured,
  listBlogPosts,
} from "@/lib/blog/server";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 128 * 1024;
const WRITE_RATE_LIMIT = { scope: "blog_write_ip", limit: 10, windowMs: 60_000 } as const;

/** Public: list published posts (no bodies), newest first. */
export async function GET() {
  if (!isBlogDatabaseConfigured()) {
    return NextResponse.json({ posts: [], configured: false });
  }
  try {
    const posts = await listBlogPosts();
    return NextResponse.json(
      { posts, configured: true },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600" } }
    );
  } catch (error) {
    console.error("[blog] GET /api/blog failed", error);
    return NextResponse.json({ error: "Could not load posts" }, { status: 502 });
  }
}

/** Private: publish a post. Requires `Authorization: Bearer <BLOG_API_KEY>`. */
export async function POST(request: NextRequest) {
  const identity = getClientIdentity(request);
  const rateLimit = checkRateLimit(identity.ip, WRITE_RATE_LIMIT);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": Math.ceil(rateLimit.retryAfterMs / 1000).toString() } }
    );
  }

  if (!process.env.BLOG_API_KEY) {
    return NextResponse.json({ error: "BLOG_API_KEY is not configured on the server" }, { status: 503 });
  }
  if (!isAuthorizedBlogWriter(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isBlogDatabaseConfigured()) {
    return NextResponse.json({ error: "MONGODB_URI is not configured on the server" }, { status: 503 });
  }

  const parsed = await parseJsonBodyWithLimit<unknown>(request, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.reason === "too_large" ? "Body too large" : "Body must be valid JSON" },
      { status: parsed.reason === "too_large" ? 413 : 400 }
    );
  }

  const validation = validateBlogPostInput(parsed.body);
  if (!validation.ok) {
    return NextResponse.json({ error: "Invalid post", details: validation.errors }, { status: 400 });
  }

  const slugWasProvided =
    typeof (parsed.body as { slug?: unknown }).slug === "string";

  try {
    const post = await createBlogPost(validation.post, { allowSlugSuffix: !slugWasProvided });
    revalidatePath("/blog");
    revalidatePath(`/blog/${post.slug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms-full.txt");
    revalidatePath("/rss.xml");
    return NextResponse.json(
      { ok: true, slug: post.slug, url: `/blog/${post.slug}`, publishedAt: post.publishedAt },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof BlogSlugConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("[blog] POST /api/blog failed", error);
    return NextResponse.json({ error: "Could not save post" }, { status: 502 });
  }
}
