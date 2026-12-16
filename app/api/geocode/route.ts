import { NextRequest, NextResponse } from "next/server";
import { geocodeLocation } from "@/lib/geocode";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() || "";
  if (q.length < 2) {
    return NextResponse.json(
      { error: "Provide at least 2 characters in query parameter q" },
      { status: 400 }
    );
  }

  try {
    const result = await geocodeLocation(q);
    if (!result) {
      return NextResponse.json(
        { error: `Could not find coordinates for "${q}"` },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error: "Geocoding request failed",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    );
  }
}
