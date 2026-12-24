import { db } from "@/lib/db";
import { encryptWebhookSecret, generateWebhookSecret, validateWebhookUrl } from "@/lib/webhooks";
import { auditLog, handle, json, readJson, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    return cachedJsonResponse(`org:${user.organizationId}:developer:webhooks`, 60, async () => {
      return db.webhookEndpoint.findMany({
        where: { organizationId: user.organizationId },
        select: {
          id: true, name: true, description: true, url: true, eventsJson: true,
          authMethod: true, isActive: true, maxRetries: true, timeoutMs: true,
          createdByName: true, createdAt: true, updatedAt: true,
          _count: { select: { deliveries: true } },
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
    const url = str(body.url).trim();
    if (!name || !url) throw new ApiError(400, "Webhook name and destination URL are required");

    const check = validateWebhookUrl(url);
    if (!check.ok) throw new ApiError(400, check.error || "Invalid webhook URL");

    const events = Array.isArray(body.events) && body.events.length > 0 ? body.events : ["*"];
    const signingSecret = generateWebhookSecret();

    const created = await db.webhookEndpoint.create({
      data: {
        organizationId: user.organizationId,
        name,
        description: str(body.description).trim(),
        url,
        eventsJson: JSON.stringify(events),
        authMethod: str(body.authMethod) || "hmac",
        encryptedSecret: encryptWebhookSecret(signingSecret),
        isActive: body.isActive !== false,
        maxRetries: Math.min(5, Math.max(1, num(body.maxRetries, 3))),
        timeoutMs: Math.min(15000, Math.max(2000, num(body.timeoutMs, 8000))),
        createdByName: user.name,
      },
      select: { id: true, name: true, url: true, eventsJson: true, authMethod: true, isActive: true, maxRetries: true, createdAt: true },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_webhook",
      entityType: "webhook_endpoint",
      entityId: created.id,
      details: { name, url },
    });

    // Signing secret shown ONCE at creation
    invalidateOrgCache(user.organizationId, ["developer"]);
    return json({ ...created, signingSecret }, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const id = str(body.id);
    const existing = await db.webhookEndpoint.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Webhook not found");

    if (body.action === "rotate_secret") {
      const signingSecret = generateWebhookSecret();
      await db.webhookEndpoint.update({ where: { id }, data: { encryptedSecret: encryptWebhookSecret(signingSecret) } });
      invalidateOrgCache(user.organizationId, ["developer"]);
      return json({ ok: true, signingSecret });
    }

    const updated = await db.webhookEndpoint.update({
      where: { id },
      data: {
        isActive: typeof body.isActive === "boolean" ? body.isActive : existing.isActive,
        eventsJson: Array.isArray(body.events) ? JSON.stringify(body.events) : existing.eventsJson,
      },
    });
    invalidateOrgCache(user.organizationId, ["developer"]);
    return json({ ok: true, isActive: updated.isActive });
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.webhookEndpoint.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Webhook not found");
    await db.webhookEndpoint.delete({ where: { id } });
    invalidateOrgCache(user.organizationId, ["developer"]);
    return json({ ok: true });
  });
