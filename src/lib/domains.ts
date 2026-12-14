import { env } from "@/lib/env";

export type SubdomainRole = "apex" | "tenant" | "jobs" | "client" | "admin";

export function stripPort(rawHost: string): string {
  return rawHost.split(":")[0].trim().toLowerCase();
}

function parseCfVisitorScheme(cfVisitorHeader: string | null): "http" | "https" | null {
  if (!cfVisitorHeader) return null;
  try {
    const parsed = JSON.parse(cfVisitorHeader) as { scheme?: unknown };
    if (parsed.scheme === "https") return "https";
    if (parsed.scheme === "http") return "http";
  } catch {
    if (cfVisitorHeader.includes('"https"')) return "https";
    if (cfVisitorHeader.includes('"http"')) return "http";
  }
  return null;
}

function getConfiguredRoleScheme(role: SubdomainRole): "http" | "https" | null {
  const urlByRole: Record<SubdomainRole, string | undefined> = {
    apex: process.env.NEXT_PUBLIC_APP_URL,
    tenant: process.env.NEXT_PUBLIC_TENANT_URL,
    jobs: process.env.NEXT_PUBLIC_JOBS_URL,
    client: process.env.NEXT_PUBLIC_CLIENT_URL,
    admin: process.env.NEXT_PUBLIC_ADMIN_URL,
  };
  const configured = urlByRole[role];
  if (!configured) return null;
  if (configured.startsWith("https://")) return "https";
  if (configured.startsWith("http://")) return "http";
  return null;
}

/**
 * Extracts normalized hostname, hostWithPort, and browser-facing protocol.
 * Supports Cloudflare Flexible SSL (`CF-Visitor: {"scheme":"https"}` + `X-Forwarded-Proto`),
 * reverse proxies (`sf_nginx`), and local `:3010` development without HTTP->HTTPS loops.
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

  const cfScheme = parseCfVisitorScheme(headers.get("cf-visitor"));
  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  const role = classifySubdomain(hostname);
  const configuredScheme = getConfiguredRoleScheme(role);
  const isLocalHostOrPort =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostWithPort.includes(":3010");

  let proto: "http" | "https" = "http";
  if (cfScheme === "https" || forwardedProto === "https") {
    proto = "https";
  } else if (cfScheme === "http") {
    proto = "http";
  } else if (
    !isLocalHostOrPort &&
    configuredScheme === "https"
  ) {
    // Handles reverse proxies (e.g. nginx) that overwrite X-Forwarded-Proto to $scheme ("http")
    // when terminating Flexible SSL from Cloudflare on port 80 before proxying to :3010.
    proto = "https";
  } else if (forwardedProto === "http") {
    proto = "http";
  } else if (configuredScheme === "https") {
    proto = "https";
  }

  return { hostname, hostWithPort, proto };
}

/**
 * Builds an external URL matching the browser-facing protocol and host (avoiding internal
 * origin schemes like http://0.0.0.0:3010 in redirect Location headers behind Cloudflare).
 */
export function buildExternalUrl(
  pathAndSearch: string,
  headers: { get(name: string): string | null }
): URL {
  const { proto, hostWithPort } = extractRequestHost(headers);
  return new URL(pathAndSearch, `${proto}://${hostWithPort}`);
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
