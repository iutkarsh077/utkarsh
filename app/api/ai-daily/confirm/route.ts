import { NextRequest, NextResponse } from "next/server";
import { setAccessCookie } from "@/lib/ai-daily/access";
import { confirmSubscription, isAiDailyDatabaseConfigured } from "@/lib/ai-daily/server";

export const dynamic = "force-dynamic";

/** Link from the confirmation email: activate, set the access cookie, open the app. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";
  const target = new URL("/ai-daily", request.nextUrl.origin);

  if (!token || token.length > 128 || !isAiDailyDatabaseConfigured()) {
    target.searchParams.set("subscription", "invalid");
    return NextResponse.redirect(target, 303);
  }

  try {
    const confirmed = await confirmSubscription(token);
    if (!confirmed) {
      target.searchParams.set("subscription", "invalid");
      return NextResponse.redirect(target, 303);
    }
    target.searchParams.set("subscription", "confirmed");
    const response = NextResponse.redirect(target, 303);
    setAccessCookie(response, confirmed.accessToken);
    return response;
  } catch (error) {
    console.error("[ai-daily] confirm failed", error);
    target.searchParams.set("subscription", "error");
    return NextResponse.redirect(target, 303);
  }
}
