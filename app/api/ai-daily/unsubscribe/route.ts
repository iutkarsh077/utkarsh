import { NextRequest, NextResponse } from "next/server";
import { clearAccessCookie } from "@/lib/ai-daily/access";
import { isAiDailyDatabaseConfigured, unsubscribe } from "@/lib/ai-daily/server";

export const dynamic = "force-dynamic";

function page(title: string, body: string, status = 200): NextResponse {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f7;color:#1d1d1f;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:16px">
<main style="background:#fff;border-radius:14px;padding:28px;max-width:420px;width:100%;text-align:center">${body}</main></body></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function readToken(value: string | null | undefined): string | null {
  const token = value?.trim() ?? "";
  return token && token.length <= 128 && /^[A-Za-z0-9_-]+$/.test(token) ? token : null;
}

/**
 * GET shows a confirm button rather than unsubscribing right away, because
 * mail scanners open links in emails automatically.
 */
export async function GET(request: NextRequest) {
  const token = readToken(request.nextUrl.searchParams.get("token"));
  if (!token) return page("Invalid link", "<h1 style=\"font-size:20px\">This link isn't valid.</h1>", 400);
  return page(
    "Unsubscribe from AI Daily",
    `<h1 style="font-size:20px;margin:0 0 8px">Unsubscribe from AI Daily?</h1>
<p style="color:#6e6e73;margin:0 0 20px">You'll stop getting the daily email and the site will ask you to subscribe again.</p>
<form method="post"><input type="hidden" name="token" value="${token}">
<button type="submit" style="background:#0A7CFF;color:#fff;border:0;border-radius:10px;padding:12px 22px;font-size:15px;font-weight:600;cursor:pointer">Unsubscribe</button></form>`
  );
}

/** Form submit from the page above, or a one-click List-Unsubscribe POST from the mail client. */
export async function POST(request: NextRequest) {
  let token = readToken(request.nextUrl.searchParams.get("token"));
  if (!token) {
    try {
      const form = await request.formData();
      token = readToken(form.get("token")?.toString());
    } catch {
      token = null;
    }
  }
  if (!token || !isAiDailyDatabaseConfigured()) {
    return page("Invalid link", "<h1 style=\"font-size:20px\">This link isn't valid.</h1>", 400);
  }

  try {
    await unsubscribe(token);
  } catch (error) {
    console.error("[ai-daily] unsubscribe failed", error);
    return page("Something went wrong", "<h1 style=\"font-size:20px\">Something went wrong. Try again later.</h1>", 502);
  }
  const response = page(
    "Unsubscribed",
    `<h1 style="font-size:20px;margin:0 0 8px">You're unsubscribed.</h1><p style="color:#6e6e73;margin:0">You won't get AI Daily emails anymore.</p>`
  );
  clearAccessCookie(response);
  return response;
}
