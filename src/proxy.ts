import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  buildExternalUrl,
  classifySubdomain,
  extractRequestHost,
  getPortalUrls,
} from "@/lib/domains";
import { getAuthSessionSecret } from "@/lib/env";

const TENANT_COOKIE_NAME = "kuotakerja_session";
const ADMIN_COOKIE_NAME = "kuotakerja_admin_session";

function base64UrlToUint8Array(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyHmacToken(
  token: string | undefined,
  prefix: string
): Promise<Record<string, unknown> | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const secret = getAuthSessionSecret();
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const sigBytes = base64UrlToUint8Array(sig);
    const sigBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;

    const validSig = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      encoder.encode(`${prefix}${encoded}`)
    );
    if (!validSig) return null;

    const payloadBytes = base64UrlToUint8Array(encoded);
    const payload = JSON.parse(
      new TextDecoder().decode(payloadBytes)
    ) as Record<string, unknown>;

    if (typeof payload.exp !== "number" || payload.exp <= Date.now()) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

async function hasValidTenantSession(request: NextRequest): Promise<boolean> {
  const payload = await verifyHmacToken(
    request.cookies.get(TENANT_COOKIE_NAME)?.value,
    ""
  );
  return payload !== null && typeof payload.tenantId === "string";
}

async function hasValidAdminSession(request: NextRequest): Promise<boolean> {
  const payload = await verifyHmacToken(
    request.cookies.get(ADMIN_COOKIE_NAME)?.value,
    "admin:"
  );
  return payload !== null && payload.role === "admin";
}

function isTenantProtectedPath(pathname: string): boolean {
  return (
    pathname === "/overview" ||
    pathname.startsWith("/projects") ||
    pathname.startsWith("/candidates") ||
    pathname.startsWith("/talent-pool") ||
    pathname.startsWith("/billing") ||
    pathname.startsWith("/settings")
  );
}

export async function proxy(request: NextRequest) {
  const { hostname } = extractRequestHost(request.headers);
  const role = classifySubdomain(hostname);
  const { pathname, search } = request.nextUrl;
  const urls = getPortalUrls(request.headers);

  // -------------------------------------------------------------------------
  // 1. APEX DOMAIN (kuotakerja.com / www.kuotakerja.com / localhost)
  // -------------------------------------------------------------------------
  if (role === "apex") {
    const isRawLocalhost =
      hostname === "localhost" || hostname === "127.0.0.1";

    if (pathname === "/") {
      return NextResponse.next();
    }

    if (!isRawLocalhost) {
      if (pathname === "/login" || isTenantProtectedPath(pathname)) {
        return NextResponse.redirect(
          new URL(`${pathname}${search}`, urls.tenant)
        );
      }
      if (pathname.startsWith("/apply/")) {
        return NextResponse.redirect(new URL(`${pathname}${search}`, urls.jobs));
      }
      if (pathname.startsWith("/shortlist/")) {
        return NextResponse.redirect(
          new URL(`${pathname}${search}`, urls.client)
        );
      }
      if (pathname.startsWith("/admin")) {
        return NextResponse.redirect(
          new URL(`${pathname}${search}`, urls.admin)
        );
      }
    }

    // Raw localhost convenience fallbacks still enforce auth
    if (isTenantProtectedPath(pathname)) {
      if (!(await hasValidTenantSession(request))) {
        const loginUrl = buildExternalUrl("/login", request.headers);
        loginUrl.searchParams.set("next", `${pathname}${search}`);
        return NextResponse.redirect(loginUrl);
      }
    }
    if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
      if (!(await hasValidAdminSession(request))) {
        return NextResponse.redirect(
          buildExternalUrl("/admin/login", request.headers)
        );
      }
    }

    return NextResponse.next();
  }

  // -------------------------------------------------------------------------
  // 2. TENANT SUBDOMAIN (tenant.kuotakerja.com / tenant.localhost)
  // -------------------------------------------------------------------------
  if (role === "tenant") {
    if (pathname.startsWith("/apply/")) {
      return NextResponse.redirect(new URL(`${pathname}${search}`, urls.jobs));
    }
    if (pathname.startsWith("/shortlist/")) {
      return NextResponse.redirect(new URL(`${pathname}${search}`, urls.client));
    }
    if (pathname.startsWith("/admin")) {
      return NextResponse.redirect(new URL(`${pathname}${search}`, urls.admin));
    }

    if (pathname === "/login" || pathname.startsWith("/dev/")) {
      return NextResponse.next();
    }

    const validTenant = await hasValidTenantSession(request);
    if (!validTenant) {
      const loginUrl = buildExternalUrl("/login", request.headers);
      const nextPath = `${pathname}${search}`;
      if (nextPath !== "/") {
        loginUrl.searchParams.set("next", nextPath);
      }
      return NextResponse.redirect(loginUrl);
    }

    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/overview", request.url));
    }

    return NextResponse.next();
  }

  // -------------------------------------------------------------------------
  // 3. JOBS SUBDOMAIN (jobs.kuotakerja.com / jobs.localhost)
  // -------------------------------------------------------------------------
  if (role === "jobs") {
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/jobs", request.url));
    }
    if (pathname.startsWith("/apply/") || pathname.startsWith("/jobs")) {
      return NextResponse.next();
    }
    if (pathname === "/login" || isTenantProtectedPath(pathname)) {
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, urls.tenant)
      );
    }
    return NextResponse.next();
  }

  // -------------------------------------------------------------------------
  // 4. CLIENT SUBDOMAIN (client.kuotakerja.com / client.localhost)
  // -------------------------------------------------------------------------
  if (role === "client") {
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/client", request.url));
    }
    if (pathname.startsWith("/shortlist/") || pathname === "/client") {
      return NextResponse.next();
    }
    if (pathname === "/login" || isTenantProtectedPath(pathname)) {
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, urls.tenant)
      );
    }
    return NextResponse.next();
  }

  // -------------------------------------------------------------------------
  // 5. ADMIN SUBDOMAIN (admin.kuotakerja.com / admin.localhost)
  // -------------------------------------------------------------------------
  if (role === "admin") {
    if (pathname === "/login") {
      return NextResponse.rewrite(new URL("/admin/login", request.url));
    }
    if (pathname === "/admin/login") {
      return NextResponse.next();
    }

    const validAdmin = await hasValidAdminSession(request);
    if (!validAdmin) {
      return NextResponse.redirect(
        buildExternalUrl("/admin/login", request.headers)
      );
    }

    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/admin", request.url));
    }

    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|images/|icon\\.svg|favicon\\.ico|sitemap\\.xml|robots\\.txt).*)",
  ],
};
