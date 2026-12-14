import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { attachAdminCookie, verifyAdminPassword } from "@/lib/admin-auth";
import { EnvValidationError } from "@/lib/env";

const AdminLoginSchema = z.object({
  password: z.string().min(1, "Password admin wajib diisi"),
});

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AdminLoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Password admin wajib diisi." },
      { status: 400 }
    );
  }

  try {
    if (!verifyAdminPassword(parsed.data.password)) {
      return NextResponse.json(
        { error: "Password admin salah." },
        { status: 401 }
      );
    }
  } catch (err) {
    if (err instanceof EnvValidationError) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
    throw err;
  }

  const response = NextResponse.json({ ok: true });
  attachAdminCookie(response, request.headers);
  return response;
}
