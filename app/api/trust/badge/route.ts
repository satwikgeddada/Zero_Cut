import { NextRequest, NextResponse } from "next/server";
import { getTrustBadge } from "@/lib/trust";

export async function GET(request: NextRequest) {
  const score = Number(request.nextUrl.searchParams.get("score"));
  if (!Number.isFinite(score)) {
    return NextResponse.json({ error: "Valid score is required" }, { status: 400 });
  }
  return NextResponse.json({
    score,
    badge: getTrustBadge(score),
  });
}
