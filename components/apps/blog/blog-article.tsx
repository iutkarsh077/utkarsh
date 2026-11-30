"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { BLOG_CATEGORY_LABELS, type BlogPost } from "@/lib/blog/types";
import { formatBlogDate } from "./format";
import { cn } from "@/lib/utils";

const markdownComponents: Components = {
  a: ({ href, children, ...props }) => {
    const isExternal = typeof href === "string" && /^https?:\/\//.test(href);
    return (
      <a
        {...props}
        href={href}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
      >
        {children}
      </a>
    );
  },
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  img: ({ src, alt }) => <img src={typeof src === "string" ? src : undefined} alt={alt ?? ""} loading="lazy" />,
};

interface BlogArticleProps {
  post: BlogPost;
  isMobile: boolean;
}

export const BlogArticle = memo(function BlogArticle({ post, isMobile }: BlogArticleProps) {
  return (
    <article className={cn("blog-article mx-auto w-full max-w-[720px] pb-16", isMobile ? "px-5 pt-2" : "px-10 pt-4")}>
      <header className="mb-6">
        <div className="mb-3 flex items-center gap-2 text-sm">
          <span className="text-2xl leading-none" aria-hidden="true">
            {post.emoji}
          </span>
          <span className="font-medium text-[#0A7CFF]">{BLOG_CATEGORY_LABELS[post.category]}</span>
        </div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-foreground desktop:text-[32px]">
          {post.title}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          <time dateTime={post.publishedAt}>{formatBlogDate(post.publishedAt, "long")}</time>
          {" · "}
          {post.readingMinutes} min read
        </p>
        {post.tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tags">
            {post.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                #{tag}
              </li>
            ))}
          </ul>
        )}
      </header>
      <div className="markdown-body text-base desktop:text-[15px]">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
          {post.content}
        </ReactMarkdown>
      </div>
      <footer className="mt-10 border-t border-muted-foreground/20 pt-4 text-sm text-muted-foreground">
        Written by Utkarsh Singh
      </footer>
    </article>
  );
});
