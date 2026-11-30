import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAuthorizedDigestWriter, isSubscribedRequest } from "@/lib/ai-daily/access";
import { isValidDigestDate } from "@/lib/ai-daily/validation";
import { deleteDigest, getDigest, isAiDailyDatabaseConfigured } from "@/lib/ai-daily/server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ date: string }> };

/** Subscribers only: one full edition. Non-subscribers get 401 so the app shows the subscribe gate. */
export async function GET(request: NextRequest, { params }: RouteContext) {
  const { date } = await params;
  if (!isValidDigestDate(date)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!isAiDailyDatabaseConfigured()) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(await isSubscribedRequest(request))) {
    return NextResponse.json({ error: "Subscribe to read AI Daily" }, { status: 401 });
  }

  try {
    const digest = await getDigest(date);
    if (!digest) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ digest }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[ai-daily] GET digest failed", error);
    return NextResponse.json({ error: "Could not load this edition" }, { status: 502 });
  }
}

/** Private: remove one edition. */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const { date } = await params;
  if (!isAuthorizedDigestWriter(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isValidDigestDate(date) || !isAiDailyDatabaseConfigured()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const deleted = await deleteDigest(date);
  revalidatePath("/ai-daily");
  return deleted
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Not found" }, { status: 404 });
}
