import { MetadataRoute } from "next";
import { getStaticPublicNotes } from "@/data/notes/public-notes";
import { siteConfig } from "@/config/site";
import { listBlogPostsSafe } from "@/lib/blog/server";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const notes = getStaticPublicNotes();
  const blogPosts = await listBlogPostsSafe();
  const siteUrl = siteConfig.url;

  const notesUrls: MetadataRoute.Sitemap = notes.map((note) => ({
    url: `${siteUrl}/notes/${note.slug}`,
    lastModified: new Date(note.created_at),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const blogUrls: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${siteUrl}/blog/${post.slug}`,
    lastModified: new Date(post.updatedAt),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${siteUrl}/notes`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...notesUrls,
    {
      url: `${siteUrl}/blog`,
      lastModified: blogPosts[0] ? new Date(blogPosts[0].publishedAt) : new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...blogUrls,
    {
      url: `${siteUrl}/ai-daily`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];
}
