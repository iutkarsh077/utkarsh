import { siteConfig } from "@/config/site";
import { AI_DAILY_NEWS_CATEGORY_LABELS, type AiDailyDigest } from "./types";
import type { OutgoingMail } from "./mailer";

export function siteUrl(): string {
  return (process.env.AI_DAILY_SITE_URL || siteConfig.url).replace(/\/$/, "");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(body: string, footer: string): string {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1d1d1f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;padding:28px">
<tr><td>${body}</td></tr></table>
<p style="max-width:600px;font-size:12px;color:#86868b;margin:16px auto 0;line-height:1.5">${footer}</p>
</td></tr></table></body></html>`;
}

export function formatDigestDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function confirmationEmail(email: string, confirmToken: string): OutgoingMail {
  const link = `${siteUrl()}/api/ai-daily/confirm?token=${encodeURIComponent(confirmToken)}`;
  const body = `
<p style="font-size:28px;margin:0 0 8px">🤖</p>
<h1 style="font-size:22px;margin:0 0 12px">Confirm your AI Daily subscription</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 20px">Tap the button to unlock today's AI &amp; tech news and IT job openings on ${escapeHtml(
    siteConfig.name
  )}'s site. A new edition is posted there every morning.</p>
<a href="${link}" style="display:inline-block;background:#0A7CFF;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">Confirm and unlock</a>
<p style="font-size:13px;color:#86868b;line-height:1.5;margin:20px 0 0">The link works for 3 days. Open it in the browser where you want to read AI Daily.</p>`;
  return {
    to: email,
    subject: "Confirm your AI Daily subscription",
    html: layout(body, "You're getting this because someone entered this address on AI Daily. If it wasn't you, ignore this email."),
    text: `Confirm your AI Daily subscription:\n${link}\n\nThe link works for 3 days. If you didn't ask for this, ignore this email.`,
  };
}

export function digestEmail(digest: AiDailyDigest, to: string, unsubscribeToken: string): OutgoingMail {
  const base = siteUrl();
  const unsubscribeUrl = `${base}/api/ai-daily/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
  const topNews = digest.news.slice(0, 8);
  const topJobs = digest.jobs.slice(0, 8);

  const newsHtml = topNews
    .map(
      (item) => `<tr><td style="padding:0 0 16px">
<p style="font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#0A7CFF;margin:0 0 4px">${escapeHtml(
        AI_DAILY_NEWS_CATEGORY_LABELS[item.category]
      )} · ${escapeHtml(item.source)}</p>
<a href="${escapeHtml(item.url)}" style="font-size:16px;font-weight:600;color:#1d1d1f;text-decoration:none">${escapeHtml(item.title)}</a>
${item.summary ? `<p style="font-size:14px;line-height:1.5;color:#424245;margin:4px 0 0">${escapeHtml(item.summary)}</p>` : ""}
</td></tr>`
    )
    .join("");

  const jobsHtml = topJobs
    .map(
      (job) => `<tr><td style="padding:0 0 12px">
<a href="${escapeHtml(job.url)}" style="font-size:15px;font-weight:600;color:#1d1d1f;text-decoration:none">${escapeHtml(job.title)}</a>
<p style="font-size:13px;color:#6e6e73;margin:2px 0 0">${escapeHtml(
        [job.company, job.location, job.experience, job.salary].filter(Boolean).join(" · ")
      )}</p></td></tr>`
    )
    .join("");

  const body = `
<p style="font-size:13px;color:#86868b;margin:0 0 6px">${escapeHtml(formatDigestDate(digest.date))}</p>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 10px">${escapeHtml(digest.headline)}</h1>
${digest.summary ? `<p style="font-size:15px;line-height:1.6;color:#424245;margin:0 0 24px">${escapeHtml(digest.summary)}</p>` : ""}
${topNews.length ? `<h2 style="font-size:17px;margin:0 0 14px">AI &amp; Tech News</h2><table role="presentation" width="100%">${newsHtml}</table>` : ""}
${topJobs.length ? `<h2 style="font-size:17px;margin:12px 0 14px">IT Jobs</h2><table role="presentation" width="100%">${jobsHtml}</table>` : ""}
<a href="${base}/ai-daily" style="display:inline-block;margin-top:8px;background:#0A7CFF;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">Read the full edition (${
    digest.news.length
  } stories, ${digest.jobs.length} jobs)</a>`;

  const text = [
    `${formatDigestDate(digest.date)} — ${digest.headline}`,
    digest.summary,
    "",
    "AI & TECH NEWS",
    ...topNews.map((item) => `- ${item.title} (${item.source})\n  ${item.url}`),
    "",
    "IT JOBS",
    ...topJobs.map((job) => `- ${job.title} — ${job.company}, ${job.location}\n  ${job.url}`),
    "",
    `Full edition: ${base}/ai-daily`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");

  return {
    to,
    subject: `AI Daily · ${digest.headline}`,
    html: layout(
      body,
      `You subscribed to AI Daily on ${escapeHtml(siteConfig.name)}'s site. <a href="${unsubscribeUrl}" style="color:#86868b">Unsubscribe</a>`
    ),
    text,
    unsubscribeUrl,
  };
}
