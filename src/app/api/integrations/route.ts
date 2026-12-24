import { db } from "@/lib/db";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:integrations:configs`, 60, async () => {
      const configs = await db.integrationConfig.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { provider: "asc" },
      });
      // NEVER return raw secrets to frontend — mask only!
      return configs.map((c) => {
        const decrypted = decryptSecret(c.encryptedSecret);
        return {
          id: c.id,
          provider: c.provider,
          enabled: c.enabled,
          baseUrl: c.baseUrl,
          authMethod: c.authMethod,
          hasSecret: Boolean(decrypted),
          maskedSecret: maskSecret(decrypted),
          clientId: c.clientId,
          redirectUri: c.redirectUri,
          settingsJson: c.settingsJson,
          connectionStatus: c.connectionStatus,
          lastSyncAt: c.lastSyncAt,
          lastError: c.lastError,
          updatedAt: c.updatedAt,
        };
      });
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const provider = str(body.provider).trim();
    if (!provider) throw new ApiError(400, "Provider is required");

    const existing = await db.integrationConfig.findUnique({
      where: { organizationId_provider: { organizationId: user.organizationId, provider } },
    });

    const newSecret = str(body.secret).trim();
    const encryptedSecret = newSecret
      ? encryptSecret(newSecret)
      : existing?.encryptedSecret || "";

    const updated = await db.integrationConfig.upsert({
      where: { organizationId_provider: { organizationId: user.organizationId, provider } },
      update: {
        enabled: typeof body.enabled === "boolean" ? body.enabled : existing?.enabled ?? false,
        baseUrl: body.baseUrl !== undefined ? str(body.baseUrl).trim() : existing?.baseUrl ?? "",
        authMethod: body.authMethod !== undefined ? str(body.authMethod).trim() : existing?.authMethod ?? "bearer",
        encryptedSecret,
        clientId: body.clientId !== undefined ? str(body.clientId).trim() : existing?.clientId ?? "",
        redirectUri: body.redirectUri !== undefined ? str(body.redirectUri).trim() : existing?.redirectUri ?? "",
        settingsJson:
          body.settings !== undefined
            ? JSON.stringify(body.settings)
            : body.settingsJson !== undefined
            ? str(body.settingsJson)
            : existing?.settingsJson ?? "{}",
      },
      create: {
        organizationId: user.organizationId,
        provider,
        enabled: Boolean(body.enabled),
        baseUrl: str(body.baseUrl).trim(),
        authMethod: str(body.authMethod).trim() || "bearer",
        encryptedSecret,
        clientId: str(body.clientId).trim(),
        redirectUri: str(body.redirectUri).trim(),
        settingsJson: body.settings ? JSON.stringify(body.settings) : "{}",
        connectionStatus: "Not Connected",
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_integration",
      entityType: "integration",
      entityId: provider,
      details: { enabled: updated.enabled, baseUrl: updated.baseUrl },
    });

    invalidateOrgCache(user.organizationId, ["integrations", "developer"]);
    return json({
      ...updated,
      encryptedSecret: undefined,
      hasSecret: Boolean(updated.encryptedSecret),
      maskedSecret: maskSecret(decryptSecret(updated.encryptedSecret)),
    });
  });
