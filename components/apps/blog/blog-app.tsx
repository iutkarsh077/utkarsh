"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Search, X } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { WindowControls } from "@/components/window-controls";
import { WindowNavShell, WindowNavSpacer } from "@/components/window-nav-shell";
import { useWindowNavBehavior } from "@/lib/use-window-nav-behavior";
import { useWindowFocus } from "@/lib/window-focus-context";
import { setUrl } from "@/lib/set-url";
import { getBlogRoute, getBlogSlugFromPathname } from "@/lib/shell-routing";
import {
  loadBlogPostsCache,
  loadBlogSelectedSlug,
  saveBlogPostsCache,
  saveBlogSelectedSlug,
} from "@/lib/sidebar-persistence";
import {
  BLOG_CATEGORIES,
  BLOG_CATEGORY_LABELS,
  type BlogCategory,
  type BlogPost,
  type BlogPostSummary,
} from "@/lib/blog/types";
import { cn } from "@/lib/utils";
import { BlogArticle } from "./blog-article";
import { formatBlogDate } from "./format";

interface BlogAppProps {
  isMobile?: boolean;
  inShell?: boolean;
}

// Radix wraps viewport content in a `display: table` div that grows to fit
// its widest child, which breaks `truncate`. Force it to a normal block.
const FULL_WIDTH_VIEWPORT = "[&>div]:!block";

type ListState = "loading" | "ready" | "error";
type CategoryFilter = "all" | BlogCategory;

function getInitialSlug(): string | null {
  if (typeof window === "undefined") return null;
  return getBlogSlugFromPathname(window.location.pathname) ?? loadBlogSelectedSlug();
}

export function BlogApp({ isMobile = false, inShell = false }: BlogAppProps) {
  const windowFocus = useWindowFocus();
  const nav = useWindowNavBehavior({ isDesktop: inShell && !isMobile, isMobile });
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [posts, setPosts] = useState<BlogPostSummary[]>(() => loadBlogPostsCache<BlogPostSummary>() ?? []);
  const [listState, setListState] = useState<ListState>(() => (posts.length > 0 ? "ready" : "loading"));
  const [selectedSlug, setSelectedSlug] = useState<string | null>(getInitialSlug);
  const [postBodies, setPostBodies] = useState<Record<string, BlogPost>>({});
  const [missingSlugs, setMissingSlugs] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [isContentScrolled, setIsContentScrolled] = useState(false);

  const isFocusedWindow = !inShell || (windowFocus?.isFocused ?? true);

  // Load the post list.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/blog")
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as { posts: BlogPostSummary[] };
      })
      .then(({ posts: nextPosts }) => {
        if (cancelled) return;
        setPosts(nextPosts);
        saveBlogPostsCache(nextPosts);
        setListState("ready");
      })
      .catch(() => {
        if (!cancelled) setListState((current) => (current === "ready" ? current : "error"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPosts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (category !== "all" && post.category !== category) return false;
      if (!needle) return true;
      return (
        post.title.toLowerCase().includes(needle) ||
        post.excerpt.toLowerCase().includes(needle) ||
        post.tags.some((tag) => tag.includes(needle))
      );
    });
  }, [posts, query, category]);

  const selectPost = useCallback(
    (slug: string | null, { updateUrl = true }: { updateUrl?: boolean } = {}) => {
      setSelectedSlug(slug);
      saveBlogSelectedSlug(slug);
      if (updateUrl) setUrl(getBlogRoute(slug));
    },
    []
  );

  // Desktop: always show a post. Default to the newest once the list arrives,
  // and drop a selection that no longer exists.
  useEffect(() => {
    if (isMobile || listState !== "ready") return;
    if (!selectedSlug && posts.length === 0) return;
    const selectionExists = selectedSlug && posts.some((post) => post.slug === selectedSlug);
    if (selectionExists) return;
    if (selectedSlug && !missingSlugs.has(selectedSlug) && !postBodies[selectedSlug]) return; // still resolving
    selectPost(posts[0]?.slug ?? null, { updateUrl: isFocusedWindow });
  }, [isMobile, listState, posts, selectedSlug, missingSlugs, postBodies, selectPost, isFocusedWindow]);

  // Fetch the body for the selected post.
  useEffect(() => {
    if (!selectedSlug || postBodies[selectedSlug] || missingSlugs.has(selectedSlug)) return;
    let cancelled = false;
    const slug = selectedSlug;
    fetch(`/api/blog/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (response.status === 404) {
          if (!cancelled) setMissingSlugs((current) => new Set(current).add(slug));
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { post } = (await response.json()) as { post: BlogPost };
        if (!cancelled) setPostBodies((current) => ({ ...current, [slug]: post }));
      })
      .catch(() => {
        // Leave the loading state; the user can pick another post.
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug, postBodies, missingSlugs]);

  // Mobile: an unknown post URL falls back to the list.
  useEffect(() => {
    if (isMobile && selectedSlug && missingSlugs.has(selectedSlug)) selectPost(null);
  }, [isMobile, selectedSlug, missingSlugs, selectPost]);

  // Browser back/forward between posts.
  useEffect(() => {
    const handlePopState = () => {
      const slug = getBlogSlugFromPathname(window.location.pathname);
      if (window.location.pathname.startsWith("/blog")) {
        setSelectedSlug(slug ?? (isMobile ? null : loadBlogSelectedSlug()));
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isMobile]);

  useEffect(() => {
    setIsContentScrolled(false);
  }, [selectedSlug]);

  const selectedPost = selectedSlug ? postBodies[selectedSlug] : undefined;
  const selectedIsMissing = selectedSlug ? missingSlugs.has(selectedSlug) : false;

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      (document.activeElement as HTMLElement | null)?.blur();
    }
  };

  const searchAndFilters = (
    <div className={cn("flex flex-col gap-2", isMobile ? "px-4 pb-3" : "px-3 pb-2")}>
      <div className="relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Search posts"
          aria-label="Search posts"
          className={cn(
            "w-full pl-8 pr-8 rounded-lg bg-[#E8E8E7] dark:bg-[#353533] placeholder:text-muted-foreground focus:outline-none",
            isMobile ? "py-1.5 text-base" : "py-0.5 text-sm"
          )}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              searchInputRef.current?.focus();
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground can-hover:hover:text-foreground"
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Categories">
        {(["all", ...BLOG_CATEGORIES] as CategoryFilter[]).map((value) => {
          const isActive = category === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setCategory(value)}
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                isActive
                  ? "bg-[#0A7CFF] text-white"
                  : "bg-background text-muted-foreground can-hover:hover:text-foreground"
              )}
            >
              {value === "all" ? "All" : BLOG_CATEGORY_LABELS[value]}
            </button>
          );
        })}
      </div>
    </div>
  );

  const postList = (
    <>
      {listState === "loading" && posts.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading posts…</p>
      )}
      {listState === "error" && posts.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Couldn&apos;t load posts. Try again later.</p>
      )}
      {listState === "ready" && posts.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">The first post is on its way.</p>
      )}
      {posts.length > 0 && filteredPosts.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">No posts match.</p>
      )}
      <ul className={cn(isMobile ? "px-2" : "px-2 pb-2")}>
        {filteredPosts.map((post) => {
          const isSelected = !isMobile && post.slug === selectedSlug;
          return (
            <li key={post.slug} className="relative">
              <button
                type="button"
                onClick={() => selectPost(post.slug)}
                aria-current={isSelected ? "true" : undefined}
                className={cn(
                  "relative flex w-full items-center gap-3 rounded-lg px-2 text-left",
                  isMobile ? "h-[76px] py-2" : "h-[70px] py-1.5",
                  isSelected && "bg-[#0A7CFF] text-white",
                  !isSelected &&
                    "after:content-[''] after:absolute after:bottom-0 after:left-14 after:right-0 after:border-t after:border-muted-foreground/20"
                )}
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl",
                    isSelected ? "bg-white/20" : isMobile ? "bg-muted" : "bg-background"
                  )}
                  aria-hidden="true"
                >
                  {post.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-base desktop:text-sm">{post.title}</span>
                  <span
                    className={cn(
                      "block truncate text-sm desktop:text-xs",
                      isSelected ? "text-white/80" : "text-muted-foreground"
                    )}
                  >
                    {formatBlogDate(post.publishedAt)} · {BLOG_CATEGORY_LABELS[post.category]}
                    {isMobile && post.excerpt ? ` — ${post.excerpt}` : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  const articleBody = selectedPost ? (
    <BlogArticle post={selectedPost} isMobile={isMobile} />
  ) : selectedIsMissing ? (
    <div className="flex h-full items-center justify-center py-24 text-muted-foreground">
      <p>This post doesn&apos;t exist anymore.</p>
    </div>
  ) : selectedSlug ? (
    <div className="flex h-full items-center justify-center py-24 text-sm text-muted-foreground">
      <p>Loading…</p>
    </div>
  ) : (
    <div className="flex h-full items-center justify-center py-24 text-muted-foreground">
      <p>{listState === "ready" && posts.length === 0 ? "No posts yet" : "Select a post"}</p>
    </div>
  );

  // ---------------------------------------------------------------- mobile
  if (isMobile) {
    if (selectedSlug) {
      return (
        <div data-app="blog" className="flex h-full flex-col bg-background text-foreground">
          <WindowNavShell
            isMobile
            isScrolled={isContentScrolled}
            left={
              <button
                type="button"
                onClick={() => selectPost(null)}
                className="flex items-center gap-1 text-[#0A7CFF]"
              >
                <ChevronLeft size={24} />
                <span>Blog</span>
              </button>
            }
            right={<WindowNavSpacer isMobile />}
          />
          <ScrollArea
            className="flex-1"
            viewportClassName={FULL_WIDTH_VIEWPORT}
            isMobile
            onScrollCapture={(event) => setIsContentScrolled((event.target as HTMLElement).scrollTop > 0)}
          >
            {articleBody}
          </ScrollArea>
        </div>
      );
    }

    return (
      <div data-app="blog" className="flex h-full flex-col bg-background text-foreground">
        <div className="px-4 pb-2 pt-4">
          <h1 className="text-3xl font-bold">Blog</h1>
          <p className="text-sm text-muted-foreground">Daily notes on web dev, tech, DSA and what I&apos;m building</p>
        </div>
        {searchAndFilters}
        <ScrollArea className="flex-1" isMobile viewportClassName={FULL_WIDTH_VIEWPORT}>
          {postList}
        </ScrollArea>
      </div>
    );
  }

  // --------------------------------------------------------------- desktop
  return (
    <div data-app="blog" className="flex h-full bg-background text-foreground">
      <aside className="flex h-full w-[320px] shrink-0 flex-col border-r border-muted-foreground/20 bg-muted">
        <WindowNavShell
          isMobile={false}
          onMouseDown={nav.onDragStart}
          left={
            <WindowControls
              inShell={nav.inShell}
              onClose={nav.onClose}
              onMinimize={nav.onMinimize}
              onToggleMaximize={nav.onToggleMaximize}
              isMaximized={nav.isMaximized}
              closeLabel={nav.closeLabel}
            />
          }
          center={<span className="block truncate text-center text-sm font-semibold">Blog</span>}
          right={<WindowNavSpacer isMobile={false} />}
        />
        <div onMouseDown={(event) => event.stopPropagation()}>{searchAndFilters}</div>
        <ScrollArea className="flex-1" viewportClassName={FULL_WIDTH_VIEWPORT}>{postList}</ScrollArea>
      </aside>
      <section className="flex h-full min-w-0 flex-1 flex-col">
        <WindowNavShell
          isMobile={false}
          isScrolled={isContentScrolled}
          className="bg-background"
          onMouseDown={nav.onDragStart}
          left={<WindowNavSpacer isMobile={false} />}
          right={<WindowNavSpacer isMobile={false} />}
        />
        <ScrollArea
          className="flex-1"
          viewportClassName={FULL_WIDTH_VIEWPORT}
          onScrollCapture={(event) => setIsContentScrolled((event.target as HTMLElement).scrollTop > 0)}
        >
          {articleBody}
        </ScrollArea>
      </section>
    </div>
  );
}
