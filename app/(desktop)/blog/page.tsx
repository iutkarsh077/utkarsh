import type { Metadata } from "next";
import { AppShellPage } from "@/lib/desktop/app-shell-page";
import { listBlogPostsSafe } from "@/lib/blog/server";
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/types";
import { blogIndexJsonLd, jsonLdScriptContent } from "@/lib/blog/seo";

export const revalidate = 300;

const description =
  "Daily posts from Utkarsh Singh on AI and agentic AI, web development, tech news, DSA and interview prep, and lessons from real projects.";

export const metadata: Metadata = {
  title: "Blog",
  description,
  alternates: {
    canonical: "/blog",
    types: { "application/rss+xml": [{ url: "/rss.xml", title: "Utkarsh Singh's Blog" }] },
  },
  openGraph: {
    title: "Blog | Utkarsh Singh",
    description,
    url: "/blog",
    type: "website",
    images: ["/notes/api/og/?title=blog&emoji=%F0%9F%93%9D"],
  },
  twitter: { card: "summary_large_image", title: "Blog | Utkarsh Singh", description },
};

export default async function BlogPage() {
  const posts = await listBlogPostsSafe(100);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(blogIndexJsonLd(posts)) }} />
      {/* Server-rendered outline for search engines and assistive tech; the visible UI is the Blog app. */}
      <main className="sr-only" aria-label="Blog posts">
        <h1>Blog — Utkarsh Singh</h1>
        <p>{description}</p>
        <ul>
          {posts.map((post) => (
            <li key={post.slug}>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href={`/blog/${post.slug}`}>{post.title}</a> — {BLOG_CATEGORY_LABELS[post.category]},{" "}
              <time dateTime={post.publishedAt}>{post.publishedAt.slice(0, 10)}</time>. {post.excerpt}
            </li>
          ))}
        </ul>
      </main>
      <AppShellPage appId="blog" />
    </>
  );
}
