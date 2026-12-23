// paypeople recruitment — Secure API Key Management, Dual Auth & Logging
// Stores ONLY SHA-256 hash of generated keys. Never logs or exposes plaintext secrets.

import crypto from "crypto";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { ApiError } from "@/lib/api";

export const API_SCOPES = [
  { key: "candidates:read", label: "Read candidates", group: "Candidates" },
  { key: "candidates:create", label: "Create candidates", group: "Candidates" },
  { key: "candidates:update", label: "Update candidates", group: "Candidates" },
  { key: "jobs:read", label: "Read jobs", group: "Jobs" },
  { key: "jobs:create", label: "Create jobs", group: "Jobs" },
  { key: "jobs:update", label: "Update jobs", group: "Jobs" },
  { key: "applications:read", label: "Read applications", group: "Applications" },
  { key: "applications:update", label: "Update application stages", group: "Applications" },
  { key: "interviews:read", label: "Read interviews", group: "Interviews" },
  { key: "interviews:create", label: "Create interviews", group: "Interviews" },
  { key: "feedback:submit", label: "Submit feedback", group: "Interviews" },
  { key: "offers:read", label: "Read offers", group: "Offers" },
  { key: "offers:create", label: "Create offers", group: "Offers" },
  { key: "joining:read", label: "Read joining information", group: "Joining" },
  { key: "employees:transfer", label: "Transfer employees", group: "Joining" },
  { key: "reports:read", label: "Read recruitment reports", group: "Reports" },
] as const;

export type ApiScope = (typeof API_SCOPES)[number]["key"];

export const CONNECTED_APP_TYPES = [
  "Employee Management",
  "Payroll System",
  "n8n Automation",
  "Claude AI",
  "External Application",
  "Custom Integration",
] as const;

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey(prefix = "rk_live_"): { rawKey: string; keyPrefix: string; keyHash: string } {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_]/g, "") || "rk_live_";
  const secret = crypto.randomBytes(24).toString("base64url");
  const rawKey = `${safePrefix}${secret}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, Math.min(16, safePrefix.length + 6)),
    keyHash: hashApiKey(rawKey),
  };
}

export type ApiPrincipal = {
  type: "api_key" | "session";
  organizationId: string;
  organizationName: string;
  actorName: string;
  actorId: string;
  callingApp: string;
  scopes: string[];
  apiKeyId?: string;
  role?: string;
};

function extractApiKey(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer rk_")) {
    return auth.slice(7).trim();
  }
  const xKey = req.headers.get("x-api-key") || "";
  if (xKey.trim().startsWith("rk_")) {
    return xKey.trim();
  }
  return "";
}

function getClientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
}

/** Authenticates /api/v1/* callers via API key (preferred) OR portal session cookie. */
export async function requireApiPrincipal(req: Request, requiredScope?: ApiScope): Promise<ApiPrincipal> {
  const rawKey = extractApiKey(req);

  if (rawKey) {
    const keyHash = hashApiKey(rawKey);
    const key = await db.apiKey.findUnique({
      where: { keyHash },
      include: { organization: { select: { name: true } } },
    });

    if (!key) throw new ApiError(401, "Invalid API key");
    if (key.status !== "Active") throw new ApiError(401, `API key is ${key.status.toLowerCase()}`);
    if (key.expiresAt && key.expiresAt.getTime() < Date.now()) {
      await db.apiKey.update({ where: { id: key.id }, data: { status: "Expired" } });
      throw new ApiError(401, "API key has expired");
    }

    // Optional IP allowlist check
    if (key.allowedIps.trim()) {
      const allowed = key.allowedIps.split(",").map((ip) => ip.trim()).filter(Boolean);
      const clientIp = getClientIp(req);
      if (allowed.length > 0 && clientIp && !allowed.includes(clientIp)) {
        throw new ApiError(403, "Client IP is not permitted for this API key");
      }
    }

    // Per-key rate limit (120 req/min)
    if (!checkRateLimit(`apikey:${key.id}`, 120, 60_000).allowed) {
      throw new ApiError(429, "API key rate limit exceeded (120 requests/minute)");
    }

    let scopes: string[] = [];
    try {
      scopes = JSON.parse(key.scopesJson || "[]");
    } catch {
      scopes = [];
    }

    if (requiredScope && !scopes.includes(requiredScope)) {
      throw new ApiError(403, `Missing required API scope: ${requiredScope}`);
    }

    // Non-blocking lastUsedAt update
    void db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

    return {
      type: "api_key",
      organizationId: key.organizationId,
      organizationName: key.organization.name,
      actorName: `API Key: ${key.name}`,
      actorId: key.id,
      callingApp: key.connectedApp,
      scopes,
      apiKeyId: key.id,
    };
  }

  // Fallback: authenticated portal session user (for Developer Portal explorer testing)
  const user = await getAuthUser(req);
  if (!user) {
    throw new ApiError(401, "Authentication required. Supply Authorization: Bearer rk_live_... or X-API-Key header.");
  }

  if (requiredScope) {
    const isRead = requiredScope.endsWith(":read");
    const isCreate = requiredScope.endsWith(":create") || requiredScope === "feedback:submit";
    const isTransfer = requiredScope === "employees:transfer";
    if (isTransfer && !hasPermission(user.role, "transfer_employee")) {
      throw new ApiError(403, `Forbidden — missing permission for ${requiredScope}`);
    }
    if (!isRead && !isCreate && !isTransfer && !hasPermission(user.role, "edit")) {
      throw new ApiError(403, `Forbidden — missing permission for ${requiredScope}`);
    }
    if (isCreate && !hasPermission(user.role, "create") && requiredScope !== "feedback:submit") {
      throw new ApiError(403, `Forbidden — missing permission for ${requiredScope}`);
    }
  }

  return {
    type: "session",
    organizationId: user.organizationId,
    organizationName: user.organizationName,
    actorName: user.name,
    actorId: user.id,
    callingApp: "Developer Portal",
    scopes: API_SCOPES.map((s) => s.key),
    role: user.role,
  };
}

export async function logIntegrationEvent(params: {
  organizationId: string;
  channel: "api_v1" | "webhook" | "claude" | "n8n" | "ems";
  direction: "inbound" | "outbound";
  method?: string;
  path?: string;
  statusCode: number;
  durationMs: number;
  callingApp?: string;
  apiKeyId?: string;
  summary?: string;
  errorMessage?: string;
}) {
  try {
    // Scrub accidental secret patterns before logging
    const scrub = (s?: string) =>
      (s || "")
        .replace(/rk_[a-zA-Z0-9_]+/g, "rk_***REDACTED***")
        .replace(/sk-ant-[a-zA-Z0-9_-]+/g, "sk-ant-***REDACTED***")
        .replace(/GOCSPX-[a-zA-Z0-9_-]+/g, "GOCSPX-***REDACTED***")
        .slice(0, 400);

    await db.integrationLog.create({
      data: {
        organizationId: params.organizationId,
        channel: params.channel,
        direction: params.direction,
        method: params.method || "",
        path: scrub(params.path),
        statusCode: params.statusCode,
        durationMs: params.durationMs,
        callingApp: params.callingApp || "",
        apiKeyId: params.apiKeyId || "",
        summary: scrub(params.summary),
        errorMessage: scrub(params.errorMessage),
      },
    });
  } catch {
    // Never let logging break API responses
  }
}

/** Wraps a /api/v1/* handler with consistent envelope, timing, error handling & integration logs. */
export async function v1Handle(
  req: Request,
  scope: ApiScope | undefined,
  fn: (principal: ApiPrincipal) => Promise<Response>
): Promise<Response> {
  const started = Date.now();
  const path = new URL(req.url).pathname;
  let principal: ApiPrincipal | null = null;
  try {
    principal = await requireApiPrincipal(req, scope);
    const res = await fn(principal);
    void logIntegrationEvent({
      organizationId: principal.organizationId,
      channel: "api_v1",
      direction: "inbound",
      method: req.method,
      path,
      statusCode: res.status,
      durationMs: Date.now() - started,
      callingApp: principal.callingApp,
      apiKeyId: principal.apiKeyId,
      summary: `${req.method} ${path}`,
    });
    return res;
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Internal server error";
    if (principal) {
      void logIntegrationEvent({
        organizationId: principal.organizationId,
        channel: "api_v1",
        direction: "inbound",
        method: req.method,
        path,
        statusCode: status,
        durationMs: Date.now() - started,
        callingApp: principal.callingApp,
        apiKeyId: principal.apiKeyId,
        errorMessage: message,
      });
    }
    return Response.json(
      { ok: false, apiVersion: "v1", error: { code: status, message } },
      { status }
    );
  }
}

export function v1Ok(data: unknown, meta?: Record<string, unknown>, status = 200) {
  return Response.json(
    { ok: true, apiVersion: "v1", data, ...(meta ? { meta } : {}) },
    { status }
  );
}
