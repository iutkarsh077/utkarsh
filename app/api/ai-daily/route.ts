import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { checkRateLimit, getClientIdentity, parseJsonBodyWithLimit } from "@/lib/server/request-security";
import { getAiDailyApiKey, isAuthorizedDigestWriter, isSubscribedRequest } from "@/lib/ai-daily/access";
import { validateDigestInput } from "@/lib/ai-daily/validation";
import {
  isAiDailyDatabaseConfigured,
  listActiveSubscribers,
  listDigestSummaries,
  markDigestEmailed,
  upsertDigest,
} from "@/lib/ai-daily/server";
import { isMailConfigured, sendMail } from "@/lib/ai-daily/mailer";
import { digestEmail } from "@/lib/ai-daily/emails";

export const dynamic = "force-dynamic";
// Emailing every subscriber happens inside the publish request.
export const maxDuration = 300;

const MAX_BODY_BYTES = 256 * 1024;
const WRITE_RATE_LIMIT = { scope: "ai_daily_write_ip", limit: 10, windowMs: 60_000 } as const;

/** Public: list of editions (no content) plus whether this visitor is a subscriber. */
export async function GET(request: NextRequest) {
  if (!isAiDailyDatabaseConfigured()) {
    return NextResponse.json({ digests: [], subscribed: false, configured: false });
  }
  try {
    const [digests, subscribed] = await Promise.all([listDigestSummaries(), isSubscribedRequest(request)]);
    return NextResponse.json(
      { digests, subscribed, configured: true, mailConfigured: isMailConfigured() },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[ai-daily] GET /api/ai-daily failed", error);
    return NextResponse.json({ error: "Could not load AI Daily" }, { status: 502 });
  }
}

/**
 * Private: publish (or replace) one day's edition. Subscribers are NOT emailed
 * unless the request sets "notify": true (then once per date). Requires `Authorization: Bearer <AI_DAILY_API_KEY or BLOG_API_KEY>`.
 */
export async function POST(request: NextRequest) {
  const identity = getClientIdentity(request);
  const rateLimit = checkRateLimit(identity.ip, WRITE_RATE_LIMIT);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  if (!getAiDailyApiKey()) {
    return NextResponse.json({ error: "AI_DAILY_API_KEY (or BLOG_API_KEY) is not configured" }, { status: 503 });
  }
  if (!isAuthorizedDigestWriter(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAiDailyDatabaseConfigured()) {
    return NextResponse.json({ error: "MONGODB_URI is not configured on the server" }, { status: 503 });
  }

  const parsed = await parseJsonBodyWithLimit<Record<string, unknown>>(request, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.reason === "too_large" ? "Body too large" : "Body must be valid JSON" },
      { status: parsed.reason === "too_large" ? 413 : 400 }
    );
  }

  const validation = validateDigestInput(parsed.body);
  if (!validation.ok) {
    return NextResponse.json({ error: "Invalid digest", details: validation.errors }, { status: 400 });
  }

  let result: Awaited<ReturnType<typeof upsertDigest>>;
  try {
    result = await upsertDigest(validation.digest);
  } catch (error) {
    console.error("[ai-daily] POST /api/ai-daily failed", error);
    return NextResponse.json({ error: "Could not save digest" }, { status: 502 });
  }
  revalidatePath("/ai-daily");
  revalidatePath("/sitemap.xml");

  // Emailing is opt-in per request: "notify": true emails active subscribers once per date,
  // "resendEmail": true sends that date again. By default nothing is emailed.
  const notify = parsed.body.notify === true;
  const resend = parsed.body.resendEmail === true;
  const email = { attempted: 0, sent: 0, failed: 0, skippedReason: undefined as string | undefined };

  if (!notify) email.skippedReason = "emailing is off (send \"notify\": true to email subscribers)";
  else if (result.alreadyEmailed && !resend) email.skippedReason = "this date was already emailed";
  else if (!isMailConfigured()) email.skippedReason = "SMTP_USER / SMTP_PASS are not configured";
  else {
    try {
      const subscribers = await listActiveSubscribers();
      for (const subscriber of subscribers) {
        email.attempted += 1;
        try {
          await sendMail(digestEmail(result.digest, subscriber.email, subscriber.unsubscribeToken));
          email.sent += 1;
        } catch (error) {
          email.failed += 1;
          console.error("[ai-daily] digest email failed", error);
        }
      }
      if (email.sent > 0 || subscribers.length === 0) await markDigestEmailed(result.digest.date);
    } catch (error) {
      console.error("[ai-daily] could not email subscribers", error);
      email.skippedReason = "could not load subscribers";
    }
  }

  return NextResponse.json(
    {
      ok: true,
      date: result.digest.date,
      created: result.created,
      news: result.digest.news.length,
      jobs: result.digest.jobs.length,
      skippedItems: validation.skipped,
      email,
      url: "/ai-daily",
    },
    { status: result.created ? 201 : 200 }
  );
}
