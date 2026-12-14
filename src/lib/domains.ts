import { env } from "@/lib/env";

export type SubdomainRole = "apex" | "tenant" | "jobs" | "client" | "admin";

export function stripPort(rawHost: string): string {
  return rawHost.split(":")[0].trim().toLowerCase();
}

/**
 * Extracts normalized hostname & protocol while respecting X-Forwarded-Host / X-Forwarded-Proto.
 */
export function extractRequestHost(headers: {
  get(name: string): string | null;
}): {
  hostname: string;
  hostWithPort: string;
  proto: "http" | "https";
} {
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const directHost = headers.get("host")?.split(",")[0]?.trim();
  const hostWithPort = forwardedHost || directHost || "localhost:3010";
  const hostname = stripPort(hostWithPort);

  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const proto = forwardedProto === "https" ? "https" : "http";

  return { hostname, hostWithPort, proto };
}

/**
 * Maps a hostname (port already stripped) to its portal role.
 * Supports both production/hosts-mapped root domains (e.g. tenant.kuotakerja.com)
 * and local *.localhost subdomains (e.g. tenant.localhost).
 */
export function classifySubdomain(
  hostname: string,
  rootDomainInput?: string
): SubdomainRole {
  const host = stripPort(hostname);
  const root = stripPort(
    rootDomainInput ||
      process.env.NEXT_PUBLIC_ROOT_DOMAIN ||
      "kuotakerja.com"
  );

  if (host === `tenant.${root}` || host === "tenant.localhost") {
    return "tenant";
  }
  if (host === `jobs.${root}` || host === "jobs.localhost") {
    return "jobs";
  }
  if (host === `client.${root}` || host === "client.localhost") {
    return "client";
  }
  if (host === `admin.${root}` || host === "admin.localhost") {
    return "admin";
  }
  return "apex";
}

/**
 * Computes cookie domain so session cookies work across apex & subdomains
 * when served under NEXT_PUBLIC_ROOT_DOMAIN, and stays host-only on localhost/IPs.
 */
export function getSessionCookieDomain(
  hostname: string,
  rootDomainInput?: string
): string | undefined {
  const host = stripPort(hostname);
  const root = stripPort(
    rootDomainInput ||
      process.env.NEXT_PUBLIC_ROOT_DOMAIN ||
      "kuotakerja.com"
  );
  if (host === root || host.endsWith(`.${root}`)) {
    return `.${root}`;
  }
  return undefined;
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/$/, "");
}

export function getPortalUrls() {
  return {
    rootDomain: stripPort(env.NEXT_PUBLIC_ROOT_DOMAIN),
    apex: trimTrailingSlash(env.NEXT_PUBLIC_APP_URL),
    tenant: trimTrailingSlash(env.NEXT_PUBLIC_TENANT_URL),
    jobs: trimTrailingSlash(env.NEXT_PUBLIC_JOBS_URL),
    client: trimTrailingSlash(env.NEXT_PUBLIC_CLIENT_URL),
    admin: trimTrailingSlash(env.NEXT_PUBLIC_ADMIN_URL),
  };
}

export function buildJobsMagicLink(magicLinkToken: string): string {
  return `${getPortalUrls().jobs}/apply/${magicLinkToken}`;
}

export function buildClientShortlistUrl(shortlistToken: string): string {
  return `${getPortalUrls().client}/shortlist/${shortlistToken}`;
}
