import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { extractRequestHost, getSessionCookieDomain } from "@/lib/domains";
import { getAuthSessionSecret } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "kuotakerja_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export type TenantSessionPayload = {
  tenantId: string;
  slug: string;
  email: string;
  exp: number;
};

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getAuthSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(
  input: Omit<TenantSessionPayload, "exp">
): string {
  const payload: TenantSessionPayload = {
    ...input,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null
): TenantSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  let expectedSig: string;
  try {
    expectedSig = signPayload(encoded);
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<TenantSessionPayload>;

    if (
      typeof parsed.tenantId !== "string" ||
      typeof parsed.slug !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Date.now()) {
      return null;
    }

    return parsed as TenantSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Resolves the currently authenticated Tenant from the signed HTTP-only session cookie.
 * Returns null if unauthenticated, expired, or tenant no longer exists in PostgreSQL.
 */
export async function getAuthenticatedTenant() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(rawToken);
  if (!session) return null;

  return prisma.tenant.findUnique({
    where: { id: session.tenantId },
  });
}

export function attachSessionCookie(
  response: NextResponse,
  tenant: { id: string; slug: string; email: string | null },
  requestHeaders?: { get(name: string): string | null }
): void {
  const token = createSessionToken({
    tenantId: tenant.id,
    slug: tenant.slug,
    email: tenant.email ?? `${tenant.slug}@kuotakerja.com`,
  });

  const hostInfo = requestHeaders ? extractRequestHost(requestHeaders) : null;
  const domain = hostInfo ? getSessionCookieDomain(hostInfo.hostname) : undefined;
  const isSecure = hostInfo
    ? hostInfo.proto === "https"
    : process.env.NODE_ENV === "production";

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    secure: isSecure,
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(
  response: NextResponse,
  requestHeaders?: { get(name: string): string | null }
): void {
  const hostInfo = requestHeaders ? extractRequestHost(requestHeaders) : null;
  const domain = hostInfo ? getSessionCookieDomain(hostInfo.hostname) : undefined;
  const isSecure = hostInfo
    ? hostInfo.proto === "https"
    : process.env.NODE_ENV === "production";

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    secure: isSecure,
    maxAge: 0,
  });
}
