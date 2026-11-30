import { cache } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShellPage } from "@/lib/desktop/app-shell-page";
import { getBlogPostSafe } from "@/lib/blog/server";
import { isValidBlogSlug } from "@/lib/blog/validation";
import { siteConfig } from "@/config/site";

export const revalidate = 300;
export const dynamicParams = true;

type PageProps = { params: Promise<{ slug: string }> };

const getPost = cache(async (slug: string) => (isValidBlogSlug(slug) ? getBlogPostSafe(slug) : null));

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  // Posts are rendered on first request and cached (ISR); nothing to prebuild.
  return [];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "Post not found", robots: { index: false, follow: false } };

  const url = `/blog/${post.slug}`;
  const image = `/notes/api/og/?title=${encodeURIComponent(post.title)}&emoji=${encodeURIComponent(post.emoji)}`;

  return {
    title: post.title,
    description: post.excerpt,
    keywords: post.tags,
    alternates: { canonical: url },
    openGraph: {
      title: `${post.title} | Utkarsh Singh`,
      description: post.excerpt,
      url,
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: [siteConfig.name],
      tags: post.tags,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: `${post.title} | Utkarsh Singh`,
      description: post.excerpt,
      images: [image],
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) redirect("/blog");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    keywords: post.tags.join(", "),
    author: { "@type": "Person", name: siteConfig.name, url: siteConfig.url },
    mainEntityOfPage: `${siteConfig.url}/blog/${post.slug}`,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      {/* Server-rendered copy for search engines and assistive tech; the visible UI is the Blog app. */}
      <article className="sr-only">
        <h1>{post.title}</h1>
        <p>
          <time dateTime={post.publishedAt}>{post.publishedAt.slice(0, 10)}</time> · {post.readingMinutes} min read
        </p>
        <div style={{ whiteSpace: "pre-wrap" }}>{post.content}</div>
      </article>
      <AppShellPage appId="blog" />
    </>
  );
}
