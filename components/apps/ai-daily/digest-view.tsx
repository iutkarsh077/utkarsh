"use client";

import { memo, useMemo, useState } from "react";
import { ArrowUpRight, MapPin, Search, X } from "lucide-react";
import {
  AI_DAILY_NEWS_CATEGORIES,
  AI_DAILY_NEWS_CATEGORY_LABELS,
  type AiDailyDigest,
} from "@/lib/ai-daily/types";
import { cn } from "@/lib/utils";
import { formatEditionDate } from "./format";

export type AiDailyTab = "news" | "jobs";

interface DigestViewProps {
  digest: AiDailyDigest;
  tab: AiDailyTab;
  isMobile: boolean;
}

function NewsList({ digest }: { digest: AiDailyDigest }) {
  const groups = AI_DAILY_NEWS_CATEGORIES.map((category) => ({
    category,
    items: digest.news.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0);

  if (groups.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No news in this edition.</p>;
  }

  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <section key={group.category}>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {AI_DAILY_NEWS_CATEGORY_LABELS[group.category]}
          </h3>
          <ul className="space-y-4">
            {group.items.map((item) => (
              <li key={item.url}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block rounded-xl border border-muted-foreground/15 p-4 can-hover:hover:border-[#0A7CFF]/50"
                >
                  <span className="mb-1 block text-xs text-[#0A7CFF]">{item.source}</span>
                  <span className="flex items-start gap-1 font-semibold leading-snug">
                    <span className="flex-1">{item.title}</span>
                    <ArrowUpRight size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
                  </span>
                  {item.summary && <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{item.summary}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function JobsList({ digest, isMobile }: { digest: AiDailyDigest; isMobile: boolean }) {
  const [query, setQuery] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);

  const jobs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return digest.jobs.filter((job) => {
      if (remoteOnly && !job.remote) return false;
      if (!needle) return true;
      return [job.title, job.company, job.location, job.experience ?? ""].some((field) =>
        field.toLowerCase().includes(needle)
      );
    });
  }, [digest.jobs, query, remoteOnly]);

  if (digest.jobs.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No jobs in this edition.</p>;
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter by role, company or city"
            aria-label="Filter jobs"
            className={cn(
              "w-full rounded-lg bg-[#E8E8E7] pl-8 pr-8 placeholder:text-muted-foreground focus:outline-none dark:bg-[#353533]",
              isMobile ? "py-1.5 text-base" : "py-1 text-sm"
            )}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground can-hover:hover:text-foreground"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          type="button"
          aria-pressed={remoteOnly}
          onClick={() => setRemoteOnly((value) => !value)}
          className={cn(
            "shrink-0 rounded-full px-3 py-1 text-xs font-medium",
            remoteOnly ? "bg-[#0A7CFF] text-white" : "bg-muted text-muted-foreground can-hover:hover:text-foreground"
          )}
        >
          Remote
        </button>
      </div>
      {jobs.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No jobs match.</p>}
      <ul className="divide-y divide-muted-foreground/15">
        {jobs.map((job) => (
          <li key={job.url}>
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 py-3 can-hover:hover:text-[#0A7CFF]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-semibold text-muted-foreground">
                {job.company.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{job.title}</span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground desktop:text-xs">
                  <span>{job.company}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin size={11} />
                    {job.location}
                  </span>
                  {job.experience && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{job.experience}</span>
                    </>
                  )}
                  {job.salary && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{job.salary}</span>
                    </>
                  )}
                </span>
              </span>
              {job.remote && (
                <span className="shrink-0 rounded-full bg-[#0A7CFF]/10 px-2 py-0.5 text-xs font-medium text-[#0A7CFF]">
                  Remote
                </span>
              )}
              <ArrowUpRight size={16} className="shrink-0 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-muted-foreground">
        Links go to the employer&apos;s or the original listing. Openings can close at any time.
      </p>
    </div>
  );
}

export const DigestView = memo(function DigestView({ digest, tab, isMobile }: DigestViewProps) {
  return (
    <article className={cn("mx-auto w-full max-w-[760px] pb-16", isMobile ? "px-5 pt-2" : "px-10 pt-4")}>
      <header className="mb-6">
        <p className="mb-1 text-sm text-muted-foreground">{formatEditionDate(digest.date, "long")}</p>
        <h1 className="text-2xl font-bold leading-tight">{digest.headline}</h1>
        {digest.summary && <p className="mt-2 leading-relaxed text-muted-foreground">{digest.summary}</p>}
      </header>
      {tab === "news" ? <NewsList digest={digest} /> : <JobsList digest={digest} isMobile={isMobile} />}
    </article>
  );
});
