"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, X } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { WindowControls } from "@/components/window-controls";
import { WindowNavShell, WindowNavSpacer } from "@/components/window-nav-shell";
import { useWindowNavBehavior } from "@/lib/use-window-nav-behavior";
import {
  loadAiDailySelectedDate,
  loadAiDailyTab,
  saveAiDailySelectedDate,
  saveAiDailyTab,
} from "@/lib/sidebar-persistence";
import type { AiDailyDigest, AiDailyDigestSummary } from "@/lib/ai-daily/types";
import { cn } from "@/lib/utils";
import { DigestView, type AiDailyTab } from "./digest-view";
import { SubscribeGate } from "./subscribe-gate";
import { editionDayNumber, formatEditionDate } from "./format";

interface AiDailyAppProps {
  isMobile?: boolean;
  inShell?: boolean;
}

// Radix wraps viewport content in a `display: table` div that breaks `truncate`.
const FULL_WIDTH_VIEWPORT = "[&>div]:!block";

type ListState = "loading" | "ready" | "error";
type Banner = { tone: "success" | "error"; text: string } | null;

const SUBSCRIPTION_BANNERS: Record<string, Banner> = {
  confirmed: { tone: "success", text: "You're subscribed. Welcome to AI Daily!" },
  invalid: { tone: "error", text: "That link has expired or isn't valid. Enter your email again for a fresh one." },
  error: { tone: "error", text: "Something went wrong confirming your email. Try the link again." },
};

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Read and strip `?subscription=` (set by the confirmation link) so a refresh doesn't repeat the banner. */
function takeSubscriptionBanner(): Banner {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const value = url.searchParams.get("subscription");
  if (!value) return null;
  url.searchParams.delete("subscription");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  return SUBSCRIPTION_BANNERS[value] ?? null;
}

export function AiDailyApp({ isMobile = false, inShell = false }: AiDailyAppProps) {
  const nav = useWindowNavBehavior({ isDesktop: inShell && !isMobile, isMobile });

  const [editions, setEditions] = useState<AiDailyDigestSummary[]>([]);
  const [subscribed, setSubscribed] = useState(false);
  const [listState, setListState] = useState<ListState>("loading");
  const [selectedDate, setSelectedDate] = useState<string | null>(() => loadAiDailySelectedDate());
  const [tab, setTab] = useState<AiDailyTab>(() => loadAiDailyTab());
  const [bodies, setBodies] = useState<Record<string, AiDailyDigest>>({});
  const [banner, setBanner] = useState<Banner>(null);
  const [isContentScrolled, setIsContentScrolled] = useState(false);

  useEffect(() => {
    setBanner(takeSubscriptionBanner());
  }, []);

  // Editions list + subscription status.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai-daily", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as { digests: AiDailyDigestSummary[]; subscribed: boolean };
      })
      .then((data) => {
        if (cancelled) return;
        setEditions(data.digests);
        setSubscribed(data.subscribed);
        setListState("ready");
      })
      .catch(() => {
        if (!cancelled) setListState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectEdition = useCallback((date: string | null) => {
    setSelectedDate(date);
    saveAiDailySelectedDate(date);
    setIsContentScrolled(false);
  }, []);

  const changeTab = useCallback((next: AiDailyTab) => {
    setTab(next);
    saveAiDailyTab(next);
  }, []);

  // Desktop always shows an edition: default to the newest, drop a stale selection.
  useEffect(() => {
    if (isMobile || listState !== "ready" || editions.length === 0) return;
    if (!selectedDate || !editions.some((edition) => edition.date === selectedDate)) {
      selectEdition(editions[0].date);
    }
  }, [isMobile, listState, editions, selectedDate, selectEdition]);

  // Full edition (subscribers only).
  useEffect(() => {
    if (!subscribed || !selectedDate || bodies[selectedDate]) return;
    let cancelled = false;
    const date = selectedDate;
    fetch(`/api/ai-daily/${date}`, { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          if (!cancelled) setSubscribed(false);
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { digest } = (await response.json()) as { digest: AiDailyDigest };
        if (!cancelled) setBodies((current) => ({ ...current, [date]: digest }));
      })
      .catch(() => {
        // Keep the loading state; picking another edition retries.
      });
    return () => {
      cancelled = true;
    };
  }, [subscribed, selectedDate, bodies]);

  const selectedSummary = editions.find((edition) => edition.date === selectedDate);
  const selectedDigest = selectedDate ? bodies[selectedDate] : undefined;

  const bannerView = banner && (
    <div
      role="status"
      className={cn(
        "mx-3 mb-2 flex items-start gap-2 rounded-lg px-3 py-2 text-sm",
        banner.tone === "success" ? "bg-[#0A7CFF] text-white" : "bg-red-500/10 text-red-600 dark:text-red-400"
      )}
    >
      <span className="flex-1">{banner.text}</span>
      <button type="button" aria-label="Dismiss" onClick={() => setBanner(null)} className="shrink-0 opacity-80">
        <X size={14} />
      </button>
    </div>
  );

  const tabSwitcher = subscribed && selectedDigest && (
    <div
      className="inline-flex rounded-lg bg-[#E8E8E7] p-0.5 dark:bg-[#353533]"
      role="tablist"
      aria-label="Sections"
      onMouseDown={(event) => event.stopPropagation()}
    >
      {(["news", "jobs"] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={tab === value}
          onClick={() => changeTab(value)}
          className={cn(
            "rounded-md px-3 py-0.5 text-xs font-medium",
            tab === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
          )}
        >
          {value === "news" ? `AI & Tech News (${selectedDigest.news.length})` : `IT Jobs (${selectedDigest.jobs.length})`}
        </button>
      ))}
    </div>
  );

  const editionList = (
    <>
      {listState === "loading" && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>}
      {listState === "error" && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Couldn&apos;t load AI Daily. Try again later.</p>
      )}
      {listState === "ready" && editions.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">The first edition arrives tomorrow morning.</p>
      )}
      <ul className="px-2 pb-2">
        {editions.map((edition) => {
          const isSelected = !isMobile && edition.date === selectedDate;
          return (
            <li key={edition.date} className="relative">
              <button
                type="button"
                onClick={() => selectEdition(edition.date)}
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
                    "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg leading-none",
                    isSelected ? "bg-white/20" : isMobile ? "bg-muted" : "bg-background"
                  )}
                  aria-hidden="true"
                >
                  <span className={cn("text-[9px] font-semibold uppercase", isSelected ? "text-white/80" : "text-[#0A7CFF]")}>
                    {formatEditionDate(edition.date).split(" ")[0].replace(",", "")}
                  </span>
                  <span className="text-base font-semibold">{editionDayNumber(edition.date)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-base desktop:text-sm">{edition.headline}</span>
                  <span className={cn("block truncate text-sm desktop:text-xs", isSelected ? "text-white/80" : "text-muted-foreground")}>
                    {formatEditionDate(edition.date)} · {plural(edition.newsCount, "story", "stories")} · {plural(edition.jobCount, "job", "jobs")}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  const content = !selectedDate ? (
    <div className="flex h-full items-center justify-center py-24 text-muted-foreground">
      <p>{listState === "ready" && editions.length === 0 ? "No editions yet" : "Select an edition"}</p>
    </div>
  ) : !subscribed ? (
    <SubscribeGate isMobile={isMobile} newsCount={selectedSummary?.newsCount} jobCount={selectedSummary?.jobCount} />
  ) : selectedDigest ? (
    <DigestView digest={selectedDigest} tab={tab} isMobile={isMobile} />
  ) : (
    <div className="flex h-full items-center justify-center py-24 text-sm text-muted-foreground">
      <p>Loading…</p>
    </div>
  );

  // ---------------------------------------------------------------- mobile
  if (isMobile) {
    if (selectedDate) {
      return (
        <div data-app="ai-daily" className="flex h-full flex-col bg-background text-foreground">
          <WindowNavShell
            isMobile
            isScrolled={isContentScrolled}
            left={
              <button type="button" onClick={() => selectEdition(null)} className="flex items-center gap-1 text-[#0A7CFF]">
                <ChevronLeft size={24} />
                <span>AI Daily</span>
              </button>
            }
            right={<WindowNavSpacer isMobile />}
          />
          {tabSwitcher && <div className="flex justify-center px-4 pb-2">{tabSwitcher}</div>}
          <ScrollArea
            className="flex-1"
            viewportClassName={FULL_WIDTH_VIEWPORT}
            isMobile
            onScrollCapture={(event) => setIsContentScrolled((event.target as HTMLElement).scrollTop > 0)}
          >
            {content}
          </ScrollArea>
        </div>
      );
    }

    return (
      <div data-app="ai-daily" className="flex h-full flex-col bg-background text-foreground">
        <div className="px-4 pb-3 pt-4">
          <h1 className="text-3xl font-bold">AI Daily</h1>
          <p className="text-sm text-muted-foreground">AI &amp; tech news and IT jobs, every morning</p>
        </div>
        {bannerView}
        <ScrollArea className="flex-1" isMobile viewportClassName={FULL_WIDTH_VIEWPORT}>
          {editionList}
        </ScrollArea>
      </div>
    );
  }

  // --------------------------------------------------------------- desktop
  return (
    <div data-app="ai-daily" className="flex h-full bg-background text-foreground">
      <aside className="flex h-full w-[300px] shrink-0 flex-col border-r border-muted-foreground/20 bg-muted">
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
          center={<span className="block truncate text-center text-sm font-semibold">AI Daily</span>}
          right={<WindowNavSpacer isMobile={false} />}
        />
        <div onMouseDown={(event) => event.stopPropagation()}>{bannerView}</div>
        <ScrollArea className="flex-1" viewportClassName={FULL_WIDTH_VIEWPORT}>
          {editionList}
        </ScrollArea>
      </aside>
      <section className="flex h-full min-w-0 flex-1 flex-col">
        <WindowNavShell
          isMobile={false}
          isScrolled={isContentScrolled}
          className="bg-background"
          onMouseDown={nav.onDragStart}
          left={<WindowNavSpacer isMobile={false} />}
          center={tabSwitcher || undefined}
          right={<WindowNavSpacer isMobile={false} />}
        />
        <ScrollArea
          className="flex-1"
          viewportClassName={FULL_WIDTH_VIEWPORT}
          onScrollCapture={(event) => setIsContentScrolled((event.target as HTMLElement).scrollTop > 0)}
        >
          {content}
        </ScrollArea>
      </section>
    </div>
  );
}
