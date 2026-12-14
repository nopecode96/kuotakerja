import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { extractRequestHost, getSessionCookieDomain } from "@/lib/domains";
import { getAdminPassword, getAuthSessionSecret } from "@/lib/env";

export const ADMIN_COOKIE_NAME = "kuotakerja_admin_session";
const ADMIN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function signAdminPayload(encoded: string): string {
  return crypto
    .createHmac("sha256", getAuthSessionSecret())
    .update(`admin:${encoded}`)
    .digest("base64url");
}

export function verifyAdminPassword(inputPassword: string): boolean {
  const expected = getAdminPassword();
  const a = crypto.createHash("sha256").update(inputPassword).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createAdminSessionToken(): string {
  const encoded = Buffer.from(
    JSON.stringify({ role: "admin", exp: Date.now() + ADMIN_TTL_MS }),
    "utf8"
  ).toString("base64url");
  return `${encoded}.${signAdminPayload(encoded)}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  try {
    const expectedSig = signAdminPayload(encoded);
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return false;
    }

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { role?: unknown; exp?: unknown };

    return (
      parsed.role === "admin" &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(raw);
}

export function attachAdminCookie(
  response: NextResponse,
  requestHeaders?: { get(name: string): string | null }
): void {
  const hostInfo = requestHeaders ? extractRequestHost(requestHeaders) : null;
  const domain = hostInfo ? getSessionCookieDomain(hostInfo.hostname) : undefined;
  const isSecure = hostInfo
    ? hostInfo.proto === "https"
    : process.env.NODE_ENV === "production";

  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: createAdminSessionToken(),
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    secure: isSecure,
    maxAge: Math.floor(ADMIN_TTL_MS / 1000),
  });
}

export function clearAdminCookie(
  response: NextResponse,
  requestHeaders?: { get(name: string): string | null }
): void {
  const hostInfo = requestHeaders ? extractRequestHost(requestHeaders) : null;
  const domain = hostInfo ? getSessionCookieDomain(hostInfo.hostname) : undefined;
  const isSecure = hostInfo
    ? hostInfo.proto === "https"
    : process.env.NODE_ENV === "production";

  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    secure: isSecure,
    maxAge: 0,
  });
}
