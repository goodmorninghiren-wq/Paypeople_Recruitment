import { db } from "@/lib/db";
import { API_SCOPES, generateApiKey } from "@/lib/api-keys";
import { auditLog, handle, json, readJson, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

const ALLOWED_SCOPES = new Set<string>(API_SCOPES.map((s) => s.key));

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    return cachedJsonResponse(`org:${user.organizationId}:developer:keys`, 60, async () => {
      return db.apiKey.findMany({
        where: { organizationId: user.organizationId },
        select: {
          id: true,
          name: true,
          description: true,
          keyPrefix: true,
          organizationId: true,
          connectedApp: true,
          scopesJson: true,
          allowedIps: true,
          status: true,
          expiresAt: true,
          lastUsedAt: true,
          createdByName: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "API key name is required");

    const rawScopes = Array.isArray(body.scopes) ? (body.scopes as string[]) : [];
    const scopes = rawScopes.filter((s) => ALLOWED_SCOPES.has(s));
    if (scopes.length === 0) throw new ApiError(400, "Select at least one least-privilege API scope");

    const prefix = str(body.prefix).trim() || "rk_live_";
    const { rawKey, keyPrefix, keyHash } = generateApiKey(prefix);
    const expiresDays = Number(body.expiresDays || 0);
    const expiresAt = expiresDays > 0 ? new Date(Date.now() + expiresDays * 86_400_000) : null;

    const created = await db.apiKey.create({
      data: {
        organizationId: user.organizationId,
        name,
        description: str(body.description).trim(),
        keyPrefix,
        keyHash,
        connectedApp: str(body.connectedApp).trim() || "Custom Integration",
        scopesJson: JSON.stringify(scopes),
        allowedIps: str(body.allowedIps).trim(),
        status: "Active",
        expiresAt,
        createdById: user.id,
        createdByName: user.name,
      },
      select: {
        id: true, name: true, description: true, keyPrefix: true, connectedApp: true,
        scopesJson: true, allowedIps: true, status: true, expiresAt: true, createdAt: true,
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_api_key",
      entityType: "api_key",
      entityId: created.id,
      details: { name, keyPrefix, connectedApp: created.connectedApp, scopes },
    });

    // Complete secret key returned ONLY ONCE at creation
    invalidateOrgCache(user.organizationId, ["developer"]);
    return json({ ...created, secretKey: rawKey }, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const id = str(body.id);
    const action = str(body.action);
    const existing = await db.apiKey.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "API key not found");

    if (action === "revoke") {
      await db.apiKey.update({ where: { id }, data: { status: "Revoked" } });
      await auditLog({ organizationId: user.organizationId, userId: user.id, userName: user.name, action: "revoke_api_key", entityType: "api_key", entityId: id });
      invalidateOrgCache(user.organizationId, ["developer"]);
      return json({ ok: true, status: "Revoked" });
    }

    if (action === "regenerate") {
      const { rawKey, keyPrefix, keyHash } = generateApiKey("rk_live_");
      await db.apiKey.update({ where: { id }, data: { keyPrefix, keyHash, status: "Active" } });
      await auditLog({ organizationId: user.organizationId, userId: user.id, userName: user.name, action: "regenerate_api_key", entityType: "api_key", entityId: id });
      invalidateOrgCache(user.organizationId, ["developer"]);
      return json({ ok: true, keyPrefix, secretKey: rawKey });
    }

    throw new ApiError(400, "Unknown action");
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.apiKey.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "API key not found");
    await db.apiKey.delete({ where: { id } });
    invalidateOrgCache(user.organizationId, ["developer"]);
    return json({ ok: true });
  });
