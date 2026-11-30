import { MongoClient, MongoServerError, type Collection } from "mongodb";
import type { BlogPost, BlogPostSummary } from "./types";

/**
 * Server-only MongoDB access for the Blog app.
 *
 * Env:
 * - MONGODB_URI      connection string (required for the blog to show posts)
 * - MONGODB_DB       database name (default "portfolio_blog")
 */

type BlogDocument = Omit<BlogPost, "publishedAt" | "updatedAt"> & {
  publishedAt: Date;
  updatedAt: Date;
};

const COLLECTION = "posts";

const globalForMongo = globalThis as typeof globalThis & {
  __blogMongoClient?: Promise<MongoClient>;
  __blogIndexesReady?: Promise<unknown>;
};

export function isBlogDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI);
}

function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) return Promise.reject(new Error("MONGODB_URI is not configured"));

  if (!globalForMongo.__blogMongoClient) {
    globalForMongo.__blogMongoClient = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 8_000,
    })
      .connect()
      .catch((error) => {
        // Don't cache a failed connection; the next request retries.
        globalForMongo.__blogMongoClient = undefined;
        throw error;
      });
  }
  return globalForMongo.__blogMongoClient;
}

async function getCollection(): Promise<Collection<BlogDocument>> {
  const client = await getClient();
  const collection = client.db(process.env.MONGODB_DB || "portfolio_blog").collection<BlogDocument>(COLLECTION);

  if (!globalForMongo.__blogIndexesReady) {
    globalForMongo.__blogIndexesReady = Promise.all([
      collection.createIndex({ slug: 1 }, { unique: true }),
      collection.createIndex({ publishedAt: -1 }),
    ]).catch((error) => {
      globalForMongo.__blogIndexesReady = undefined;
      throw error;
    });
  }
  await globalForMongo.__blogIndexesReady;
  return collection;
}

function toPost(doc: BlogDocument): BlogPost {
  return {
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    content: doc.content,
    category: doc.category,
    tags: doc.tags ?? [],
    emoji: doc.emoji,
    readingMinutes: doc.readingMinutes,
    publishedAt: new Date(doc.publishedAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toSummary(doc: BlogDocument): BlogPostSummary {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { content, ...summary } = toPost(doc);
  return summary;
}

/** Published posts (publishedAt <= now), newest first, without bodies. */
export async function listBlogPosts(limit = 500): Promise<BlogPostSummary[]> {
  const collection = await getCollection();
  const docs = await collection
    .find({ publishedAt: { $lte: new Date() } }, { projection: { _id: 0 } })
    .sort({ publishedAt: -1 })
    .limit(limit)
    .toArray();
  return docs.map(toSummary);
}

export async function getBlogPost(slug: string): Promise<BlogPost | null> {
  const collection = await getCollection();
  const doc = await collection.findOne(
    { slug, publishedAt: { $lte: new Date() } },
    { projection: { _id: 0 } }
  );
  return doc ? toPost(doc) : null;
}

/** Same as listBlogPosts but never throws: the site keeps working without a database. */
export async function listBlogPostsSafe(limit?: number): Promise<BlogPostSummary[]> {
  if (!isBlogDatabaseConfigured()) return [];
  try {
    return await listBlogPosts(limit);
  } catch (error) {
    console.error("[blog] failed to list posts", error);
    return [];
  }
}

export async function getBlogPostSafe(slug: string): Promise<BlogPost | null> {
  if (!isBlogDatabaseConfigured()) return null;
  try {
    return await getBlogPost(slug);
  } catch (error) {
    console.error("[blog] failed to load post", error);
    return null;
  }
}

export class BlogSlugConflictError extends Error {
  constructor(public readonly slug: string) {
    super(`A post with slug "${slug}" already exists`);
  }
}

/**
 * Insert a post. When `allowSlugSuffix` is true (slug derived from the title),
 * a clash gets "-2", "-3"… appended instead of failing.
 */
export async function createBlogPost(
  post: Omit<BlogPost, "updatedAt">,
  { allowSlugSuffix }: { allowSlugSuffix: boolean }
): Promise<BlogPost> {
  const collection = await getCollection();
  const now = new Date();

  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const slug = attempt === 1 ? post.slug : `${post.slug}-${attempt}`;
    const doc: BlogDocument = {
      ...post,
      slug,
      publishedAt: new Date(post.publishedAt),
      updatedAt: now,
    };
    try {
      await collection.insertOne({ ...doc });
      return toPost(doc);
    } catch (error) {
      const isDuplicate = error instanceof MongoServerError && error.code === 11000;
      if (!isDuplicate) throw error;
      if (!allowSlugSuffix) throw new BlogSlugConflictError(slug);
    }
  }
  throw new BlogSlugConflictError(post.slug);
}

export async function deleteBlogPost(slug: string): Promise<boolean> {
  const collection = await getCollection();
  const result = await collection.deleteOne({ slug });
  return result.deletedCount === 1;
}
