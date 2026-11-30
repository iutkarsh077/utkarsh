import type { Metadata } from "next";
import { AppShellPage } from "@/lib/desktop/app-shell-page";
import { listDigestSummariesSafe } from "@/lib/ai-daily/server";

export const revalidate = 300;

const description =
  "AI Daily by Utkarsh Singh: new AI models and tools, tech news and fresh IT job openings in India and remote, with a new edition every 3 days. Free for subscribers.";

export const metadata: Metadata = {
  title: "AI Daily",
  description,
  alternates: { canonical: "/ai-daily" },
  openGraph: {
    title: "AI Daily | Utkarsh Singh",
    description,
    url: "/ai-daily",
    type: "website",
    images: ["/notes/api/og/?title=AI%20Daily&emoji=%F0%9F%A4%96"],
  },
  twitter: { card: "summary_large_image", title: "AI Daily | Utkarsh Singh", description },
};

export default async function AiDailyPage() {
  const editions = await listDigestSummariesSafe(30);

  return (
    <>
      {/* Server-rendered outline for search engines; edition content stays behind the subscribe gate. */}
      <main className="sr-only" aria-label="AI Daily editions">
        <h1>AI Daily — Utkarsh Singh</h1>
        <p>{description}</p>
        <ul>
          {editions.map((edition) => (
            <li key={edition.date}>
              <time dateTime={edition.date}>{edition.date}</time>: {edition.headline} ({edition.newsCount} stories,{" "}
              {edition.jobCount} jobs)
            </li>
          ))}
        </ul>
      </main>
      <AppShellPage appId="ai-daily" />
    </>
  );
}
