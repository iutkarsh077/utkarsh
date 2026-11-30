import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

// AI crawlers and assistants we want to read (and cite) the site:
// OpenAI (training, ChatGPT search, user-triggered browsing), Anthropic
// (training, Claude search, user-triggered fetches), Perplexity, Google
// (Gemini / AI Overviews), Apple, Meta, Common Crawl, DuckDuckGo, Mistral.
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "CCBot",
  "DuckAssistBot",
  "MistralAI-User",
];

const DISALLOW = ["/api/", "/notes/revalidate", "/blog-md/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, allow: ["/", "/llms.txt", "/llms-full.txt"], disallow: DISALLOW },
      { userAgent: "*", allow: "/", disallow: DISALLOW },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
