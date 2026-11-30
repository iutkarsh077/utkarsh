import type { NextRequest, NextResponse } from "next/server";
import { isAuthorizedBlogWriter } from "@/lib/blog/auth";
import { findActiveSubscriberByAccessToken } from "./server";

export const AI_DAILY_ACCESS_COOKIE = "ai_daily_access";
const ACCESS_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // browsers cap cookies at 400 days

/** Key for publishing digests. Falls back to BLOG_API_KEY so one secret covers both. */
export function getAiDailyApiKey(): string | undefined {
  return process.env.AI_DAILY_API_KEY || process.env.BLOG_API_KEY;
}

export function isAuthorizedDigestWriter(headers: Headers): boolean {
  return isAuthorizedBlogWriter(headers, getAiDailyApiKey());
}

export async function isSubscribedRequest(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(AI_DAILY_ACCESS_COOKIE)?.value;
  if (!token) return false;
  try {
    return Boolean(await findActiveSubscriberByAccessToken(token));
  } catch (error) {
    console.error("[ai-daily] subscriber lookup failed", error);
    return false;
  }
}

export function setAccessCookie(response: NextResponse, accessToken: string): void {
  response.cookies.set({
    name: AI_DAILY_ACCESS_COOKIE,
    value: accessToken,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACCESS_COOKIE_MAX_AGE_SECONDS,
  });
}

export function clearAccessCookie(response: NextResponse): void {
  response.cookies.set({ name: AI_DAILY_ACCESS_COOKIE, value: "", path: "/", maxAge: 0 });
}
