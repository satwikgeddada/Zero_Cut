import { NextRequest, NextResponse } from "next/server";

export async function POST(_request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", _request.url));
  response.cookies.delete("zerocut_access");
  response.cookies.delete("zerocut_refresh");
  return response;
}
