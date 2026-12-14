import { env } from "@/lib/env";

export type SubdomainRole = "apex" | "tenant" | "jobs" | "client" | "admin";

export type HeaderReader = {
  get(name: string): string | null;
};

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

function getConfiguredRoleUrl(role: SubdomainRole): string | undefined {
  const urlByRole: Record<SubdomainRole, string | undefined> = {
    apex: process.env.NEXT_PUBLIC_APP_URL,
    tenant: process.env.NEXT_PUBLIC_TENANT_URL,
    jobs: process.env.NEXT_PUBLIC_JOBS_URL,
    client: process.env.NEXT_PUBLIC_CLIENT_URL,
    admin: process.env.NEXT_PUBLIC_ADMIN_URL,
  };
  return urlByRole[role];
}

function getConfiguredRoleScheme(role: SubdomainRole): "http" | "https" | null {
  const configured = getConfiguredRoleUrl(role);
  if (!configured) return null;
  if (configured.startsWith("https://")) return "https";
  if (configured.startsWith("http://")) return "http";
  return null;
}

function configuredUrlHasExplicitPort(role: SubdomainRole): boolean {
  const configured = getConfiguredRoleUrl(role);
  if (!configured) return false;
  try {
    return Boolean(new URL(configured).port);
  } catch {
    return false;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/$/, "");
}

function formatPortalEnvUrl(rawUrl: string, forceStripPort: boolean): string {
  const trimmed = trimTrailingSlash(rawUrl);
  try {
    const parsed = new URL(trimmed);
    const isLocalHost =
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "0.0.0.0" ||
      parsed.hostname.endsWith(".localhost");

    // Never expose internal listen port :3010 (or default :80/:443) on public HTTPS
    // or non-local production URLs.
    if (
      forceStripPort ||
      parsed.protocol === "https:" ||
      parsed.port === "80" ||
      parsed.port === "443" ||
      (process.env.NODE_ENV === "production" && !isLocalHost && parsed.port === "3010")
    ) {
      parsed.port = "";
    }
    return trimTrailingSlash(parsed.toString());
  } catch {
    return trimmed;
  }
}

/**
 * Extracts normalized hostname, hostWithPort, and browser-facing protocol.
 * Supports Cloudflare Flexible SSL (`CF-Visitor: {"scheme":"https"}` + `X-Forwarded-Proto`),
 * reverse proxies (`sf_nginx`), and direct local `:3010` development without HTTP->HTTPS loops
 * or leaking internal `:3010` ports into public URLs.
 */
export function extractRequestHost(headers: HeaderReader): {
  hostname: string;
  hostWithPort: string;
  proto: "http" | "https";
  isBehindProxy: boolean;
} {
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const directHost = headers.get("host")?.split(",")[0]?.trim();
  const rawHostWithPort = forwardedHost || directHost || "";
  const hostname = rawHostWithPort ? stripPort(rawHostWithPort) : "localhost";

  const cfVisitor = headers.get("cf-visitor");
  const cfRay = headers.get("cf-ray");
  const cfIp = headers.get("cf-connecting-ip");
  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const forwardedFor = headers.get("x-forwarded-for");
  const realIp = headers.get("x-real-ip");
  const forwardedPort = headers.get("x-forwarded-port")?.split(",")[0]?.trim();

  const isBehindProxy = Boolean(
    cfVisitor ||
      cfRay ||
      cfIp ||
      forwardedProto ||
      forwardedFor ||
      realIp ||
      forwardedPort ||
      forwardedHost
  );

  const cfScheme = parseCfVisitorScheme(cfVisitor);
  const role = classifySubdomain(hostname);
  const configuredScheme = getConfiguredRoleScheme(role);
  const isLocalHostname =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname.endsWith(".localhost");

  let proto: "http" | "https" = "http";
  if (cfScheme === "https" || forwardedProto === "https") {
    proto = "https";
  } else if (cfScheme === "http") {
    proto = "http";
  } else if (
    !isLocalHostname &&
    (isBehindProxy || !rawHostWithPort.includes(":3010")) &&
    configuredScheme === "https"
  ) {
    // Handles reverse proxies (e.g. nginx) that overwrite X-Forwarded-Proto to $scheme ("http")
    // when terminating Flexible SSL from Cloudflare on port 80 before proxying to :3010.
    proto = "https";
  } else if (forwardedProto === "http") {
    proto = "http";
  } else if (!rawHostWithPort.includes(":3010") && configuredScheme === "https") {
    proto = "https";
  }

  // Only keep an explicit port (such as :3010) on direct unproxied local HTTP dev requests.
  const shouldKeepRawPort =
    !isBehindProxy &&
    proto === "http" &&
    Boolean(rawHostWithPort) &&
    rawHostWithPort.includes(":") &&
    !rawHostWithPort.endsWith(":80") &&
    !rawHostWithPort.endsWith(":443") &&
    (isLocalHostname || configuredUrlHasExplicitPort(role));

  const hostWithPort = shouldKeepRawPort ? rawHostWithPort : hostname;

  return { hostname, hostWithPort, proto, isBehindProxy };
}

/**
 * Builds an external URL matching the browser-facing protocol and host (avoiding internal
 * origin schemes/ports like http://0.0.0.0:3010 in redirect Location headers behind Cloudflare).
 */
export function buildExternalUrl(
  pathAndSearch: string,
  headers: HeaderReader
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

export function getPortalUrls(headers?: HeaderReader) {
  const rootDomain = stripPort(env.NEXT_PUBLIC_ROOT_DOMAIN);

  if (headers) {
    const { hostname, hostWithPort, proto, isBehindProxy } =
      extractRequestHost(headers);

    const isRawLocalhost =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0";
    const isDotLocalhost =
      hostname === "tenant.localhost" ||
      hostname === "jobs.localhost" ||
      hostname === "client.localhost" ||
      hostname === "admin.localhost";

    // Preserve explicit port only on direct unproxied local HTTP requests (e.g. :3010)
    const hasLocalPort =
      !isBehindProxy && proto === "http" && hostWithPort.includes(":");
    const portSuffix = hasLocalPort ? `:${hostWithPort.split(":")[1]}` : "";

    if (isDotLocalhost) {
      return {
        rootDomain: "localhost",
        apex: `${proto}://localhost${portSuffix}`,
        tenant: `${proto}://tenant.localhost${portSuffix}`,
        jobs: `${proto}://jobs.localhost${portSuffix}`,
        client: `${proto}://client.localhost${portSuffix}`,
        admin: `${proto}://admin.localhost${portSuffix}`,
      };
    }

    if (!isRawLocalhost) {
      return {
        rootDomain,
        apex: `${proto}://${rootDomain}${portSuffix}`,
        tenant: `${proto}://tenant.${rootDomain}${portSuffix}`,
        jobs: `${proto}://jobs.${rootDomain}${portSuffix}`,
        client: `${proto}://client.${rootDomain}${portSuffix}`,
        admin: `${proto}://admin.${rootDomain}${portSuffix}`,
      };
    }

    const forceStripPort = isBehindProxy || proto === "https";
    return {
      rootDomain,
      apex: formatPortalEnvUrl(env.NEXT_PUBLIC_APP_URL, forceStripPort),
      tenant: formatPortalEnvUrl(env.NEXT_PUBLIC_TENANT_URL, forceStripPort),
      jobs: formatPortalEnvUrl(env.NEXT_PUBLIC_JOBS_URL, forceStripPort),
      client: formatPortalEnvUrl(env.NEXT_PUBLIC_CLIENT_URL, forceStripPort),
      admin: formatPortalEnvUrl(env.NEXT_PUBLIC_ADMIN_URL, forceStripPort),
    };
  }

  return {
    rootDomain,
    apex: formatPortalEnvUrl(env.NEXT_PUBLIC_APP_URL, false),
    tenant: formatPortalEnvUrl(env.NEXT_PUBLIC_TENANT_URL, false),
    jobs: formatPortalEnvUrl(env.NEXT_PUBLIC_JOBS_URL, false),
    client: formatPortalEnvUrl(env.NEXT_PUBLIC_CLIENT_URL, false),
    admin: formatPortalEnvUrl(env.NEXT_PUBLIC_ADMIN_URL, false),
  };
}

export function buildJobsMagicLink(
  magicLinkToken: string,
  headers?: HeaderReader
): string {
  return `${getPortalUrls(headers).jobs}/apply/${magicLinkToken}`;
}

export function buildClientShortlistUrl(
  shortlistToken: string,
  headers?: HeaderReader
): string {
  return `${getPortalUrls(headers).client}/shortlist/${shortlistToken}`;
}
