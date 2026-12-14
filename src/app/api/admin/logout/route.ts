import { NextRequest, NextResponse } from "next/server";
import { clearAdminCookie } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ ok: true });
  clearAdminCookie(response, request.headers);
  return response;
}
