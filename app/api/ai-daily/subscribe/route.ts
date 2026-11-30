import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIdentity, parseJsonBodyWithLimit } from "@/lib/server/request-security";
import { normalizeEmail } from "@/lib/ai-daily/validation";
import { isAiDailyDatabaseConfigured, requestSubscription } from "@/lib/ai-daily/server";
import { isMailConfigured, sendMail } from "@/lib/ai-daily/mailer";
import { confirmationEmail } from "@/lib/ai-daily/emails";

export const dynamic = "force-dynamic";

const IP_LIMIT = { scope: "ai_daily_subscribe_ip", limit: 5, windowMs: 10 * 60_000 } as const;
const EMAIL_LIMIT = { scope: "ai_daily_subscribe_email", limit: 3, windowMs: 60 * 60_000 } as const;

/**
 * Public: start a subscription. Sends a confirmation link; the content
 * unlocks in the browser that opens it. Works the same for returning
 * subscribers who want to unlock another device.
 */
export async function POST(request: NextRequest) {
  const identity = getClientIdentity(request);
  if (!checkRateLimit(identity.ip, IP_LIMIT).allowed) {
    return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }

  if (!isAiDailyDatabaseConfigured() || !isMailConfigured()) {
    return NextResponse.json({ error: "Subscriptions aren't open yet. Please check back soon." }, { status: 503 });
  }

  const parsed = await parseJsonBodyWithLimit<{ email?: unknown }>(request, 2 * 1024);
  const email = parsed.ok ? normalizeEmail(parsed.body?.email) : null;
  if (!email) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  if (!checkRateLimit(email, EMAIL_LIMIT).allowed) {
    // Same answer as success so the endpoint can't be used to probe or spam an address.
    return NextResponse.json({ ok: true });
  }

  try {
    const { confirmToken } = await requestSubscription(email);
    await sendMail(confirmationEmail(email, confirmToken));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[ai-daily] subscribe failed", error);
    return NextResponse.json({ error: "Couldn't send the confirmation email. Try again later." }, { status: 502 });
  }
}
