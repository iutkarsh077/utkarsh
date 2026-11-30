import { cache } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AppShellPage } from "@/lib/desktop/app-shell-page";
import { getBlogPostSafe } from "@/lib/blog/server";
import { isValidBlogSlug } from "@/lib/blog/validation";
import { siteConfig } from "@/config/site";
import { blogPostJsonLd, jsonLdScriptContent } from "@/lib/blog/seo";
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/types";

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
    alternates: {
      canonical: url,
      types: {
        "text/markdown": `${url}.md`,
        "application/rss+xml": [{ url: "/rss.xml", title: "Utkarsh Singh's Blog" }],
      },
    },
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

  return (
    <>
      {blogPostJsonLd(post).map((data, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
        />
      ))}
      {/* Server-rendered copy for search engines, AI assistants and screen readers; the visible UI is the Blog app. */}
      <article className="sr-only" itemScope itemType="https://schema.org/BlogPosting">
        <nav aria-label="Breadcrumb">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">Home</a> › <a href="/blog">Blog</a> › <span>{post.title}</span>
        </nav>
        <header>
          <h1 itemProp="headline">{post.title}</h1>
          <p itemProp="description">{post.excerpt}</p>
          <p>
            By <span itemProp="author">{siteConfig.name}</span> ·{" "}
            <time dateTime={post.publishedAt} itemProp="datePublished">
              {post.publishedAt.slice(0, 10)}
            </time>{" "}
            · {BLOG_CATEGORY_LABELS[post.category]} · {post.readingMinutes} min read
          </p>
        </header>
        <div itemProp="articleBody">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
        </div>
      </article>
      <AppShellPage appId="blog" />
    </>
  );
}
