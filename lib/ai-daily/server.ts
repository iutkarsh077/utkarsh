import { createHash, randomBytes } from "node:crypto";
import { MongoClient, type Collection } from "mongodb";
import type { AiDailyDigest, AiDailyDigestInput, AiDailyDigestSummary } from "./types";

/**
 * Server-only MongoDB access for the AI Daily app.
 *
 * Uses the same MONGODB_URI / MONGODB_DB as the blog. Collections:
 * - ai_daily_digests      one document per IST date
 * - ai_daily_subscribers  email subscribers (tokens stored as SHA-256 hashes)
 */

type DigestDocument = Omit<AiDailyDigest, "publishedAt" | "updatedAt"> & {
  publishedAt: Date;
  updatedAt: Date;
  emailedAt?: Date;
  /** Stored so the public list never has to load edition content. */
  newsCount: number;
  jobCount: number;
};

export interface SubscriberDocument {
  email: string;
  status: "pending" | "active" | "unsubscribed";
  /** Hashes of the long-lived tokens kept in subscribers' browser cookies (one per device, newest 10). */
  accessTokenHashes: string[];
  /** Hash of the token in the confirmation email (reusable until it expires). */
  confirmTokenHash?: string;
  confirmExpiresAt?: Date;
  /** Plain token used in unsubscribe links (only lets someone unsubscribe). */
  unsubscribeToken: string;
  createdAt: Date;
  confirmedAt?: Date;
  unsubscribedAt?: Date;
}

const CONFIRM_TOKEN_TTL_MS = 3 * 24 * 60 * 60 * 1000;

const globalForMongo = globalThis as typeof globalThis & {
  __aiDailyMongoClient?: Promise<MongoClient>;
  __aiDailyIndexesReady?: Promise<unknown>;
};

export function isAiDailyDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI);
}

function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) return Promise.reject(new Error("MONGODB_URI is not configured"));
  if (!globalForMongo.__aiDailyMongoClient) {
    globalForMongo.__aiDailyMongoClient = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 8_000,
    })
      .connect()
      .catch((error) => {
        globalForMongo.__aiDailyMongoClient = undefined;
        throw error;
      });
  }
  return globalForMongo.__aiDailyMongoClient;
}

async function getCollections(): Promise<{
  digests: Collection<DigestDocument>;
  subscribers: Collection<SubscriberDocument>;
}> {
  const client = await getClient();
  const db = client.db(process.env.MONGODB_DB || "portfolio_blog");
  const digests = db.collection<DigestDocument>("ai_daily_digests");
  const subscribers = db.collection<SubscriberDocument>("ai_daily_subscribers");

  if (!globalForMongo.__aiDailyIndexesReady) {
    globalForMongo.__aiDailyIndexesReady = Promise.all([
      digests.createIndex({ date: 1 }, { unique: true }),
      subscribers.createIndex({ email: 1 }, { unique: true }),
      subscribers.createIndex({ accessTokenHashes: 1 }),
      subscribers.createIndex({ confirmTokenHash: 1 }, { sparse: true }),
      subscribers.createIndex({ unsubscribeToken: 1 }),
    ]).catch((error) => {
      globalForMongo.__aiDailyIndexesReady = undefined;
      throw error;
    });
  }
  await globalForMongo.__aiDailyIndexesReady;
  return { digests, subscribers };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

// ------------------------------------------------------------------ digests

function toDigest(doc: DigestDocument): AiDailyDigest {
  return {
    date: doc.date,
    headline: doc.headline,
    summary: doc.summary,
    news: doc.news ?? [],
    jobs: doc.jobs ?? [],
    publishedAt: new Date(doc.publishedAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export async function listDigestSummaries(limit = 60): Promise<AiDailyDigestSummary[]> {
  const { digests } = await getCollections();
  const docs = await digests
    .find({}, { projection: { _id: 0, date: 1, headline: 1, publishedAt: 1, newsCount: 1, jobCount: 1 } })
    .sort({ date: -1 })
    .limit(limit)
    .toArray();
  return docs.map((doc) => ({
    date: doc.date,
    headline: doc.headline,
    newsCount: doc.newsCount ?? 0,
    jobCount: doc.jobCount ?? 0,
    publishedAt: new Date(doc.publishedAt).toISOString(),
  }));
}

export async function listDigestSummariesSafe(limit?: number): Promise<AiDailyDigestSummary[]> {
  if (!isAiDailyDatabaseConfigured()) return [];
  try {
    return await listDigestSummaries(limit);
  } catch (error) {
    console.error("[ai-daily] failed to list digests", error);
    return [];
  }
}

export async function getDigest(date: string): Promise<AiDailyDigest | null> {
  const { digests } = await getCollections();
  const doc = await digests.findOne({ date }, { projection: { _id: 0 } });
  return doc ? toDigest(doc) : null;
}

/** Insert or replace the digest for `input.date`. Returns whether it was new and already emailed. */
export async function upsertDigest(
  input: AiDailyDigestInput
): Promise<{ digest: AiDailyDigest; created: boolean; alreadyEmailed: boolean }> {
  const { digests } = await getCollections();
  const now = new Date();
  const before = await digests.findOneAndUpdate(
    { date: input.date },
    {
      $set: { ...input, newsCount: input.news.length, jobCount: input.jobs.length, updatedAt: now },
      $setOnInsert: { publishedAt: now },
    },
    { upsert: true, returnDocument: "before" }
  );
  const doc: DigestDocument = {
    ...input,
    newsCount: input.news.length,
    jobCount: input.jobs.length,
    publishedAt: before?.publishedAt ?? now,
    updatedAt: now,
  };
  return { digest: toDigest(doc), created: !before, alreadyEmailed: Boolean(before?.emailedAt) };
}

export async function markDigestEmailed(date: string): Promise<void> {
  const { digests } = await getCollections();
  await digests.updateOne({ date }, { $set: { emailedAt: new Date() } });
}

export async function deleteDigest(date: string): Promise<boolean> {
  const { digests } = await getCollections();
  const result = await digests.deleteOne({ date });
  return result.deletedCount === 1;
}

// -------------------------------------------------------------- subscribers

/**
 * Start (or restart) a subscription. Always issues a fresh confirmation token,
 * so the same flow works for a returning subscriber on a new device.
 */
export async function requestSubscription(email: string): Promise<{ confirmToken: string; alreadyActive: boolean }> {
  const { subscribers } = await getCollections();
  const confirmToken = newToken();
  const now = new Date();
  const existing = await subscribers.findOne({ email });

  if (existing) {
    await subscribers.updateOne(
      { email },
      {
        $set: {
          confirmTokenHash: hashToken(confirmToken),
          confirmExpiresAt: new Date(now.getTime() + CONFIRM_TOKEN_TTL_MS),
        },
      }
    );
    return { confirmToken, alreadyActive: existing.status === "active" };
  }

  await subscribers.insertOne({
    email,
    status: "pending",
    accessTokenHashes: [],
    confirmTokenHash: hashToken(confirmToken),
    confirmExpiresAt: new Date(now.getTime() + CONFIRM_TOKEN_TTL_MS),
    unsubscribeToken: newToken(),
    createdAt: now,
  });
  return { confirmToken, alreadyActive: false };
}

/**
 * Redeem a confirmation token: activates the subscriber and returns a new
 * access token for this browser. Each device gets its own token, so unlocking
 * a new device doesn't lock out an earlier one.
 */
export async function confirmSubscription(confirmToken: string): Promise<{ accessToken: string; email: string } | null> {
  const { subscribers } = await getCollections();
  const now = new Date();
  const subscriber = await subscribers.findOne({
    confirmTokenHash: hashToken(confirmToken),
    confirmExpiresAt: { $gt: now },
  });
  if (!subscriber) return null;

  const accessToken = newToken();
  await subscribers.updateOne(
    { email: subscriber.email },
    {
      $set: {
        status: "active",
        confirmedAt: subscriber.confirmedAt ?? now,
      },
      // The confirm link stays usable until it expires: mail scanners often open
      // links before the reader does, so a single-use link would arrive dead.
      $unset: { unsubscribedAt: "" },
      $push: { accessTokenHashes: { $each: [hashToken(accessToken)], $slice: -10 } },
    }
  );
  return { accessToken, email: subscriber.email };
}

export async function findActiveSubscriberByAccessToken(accessToken: string): Promise<SubscriberDocument | null> {
  if (!accessToken || !isAiDailyDatabaseConfigured()) return null;
  const { subscribers } = await getCollections();
  return subscribers.findOne({ accessTokenHashes: hashToken(accessToken), status: "active" });
}

export async function unsubscribe(unsubscribeToken: string): Promise<boolean> {
  const { subscribers } = await getCollections();
  const result = await subscribers.updateOne(
    { unsubscribeToken, status: { $ne: "unsubscribed" } },
    { $set: { status: "unsubscribed", unsubscribedAt: new Date(), accessTokenHashes: [] } }
  );
  return result.matchedCount === 1;
}

export async function listActiveSubscribers(): Promise<Pick<SubscriberDocument, "email" | "unsubscribeToken">[]> {
  const { subscribers } = await getCollections();
  return subscribers
    .find({ status: "active" }, { projection: { _id: 0, email: 1, unsubscribeToken: 1 } })
    .toArray();
}

export async function countActiveSubscribers(): Promise<number> {
  const { subscribers } = await getCollections();
  return subscribers.countDocuments({ status: "active" });
}
