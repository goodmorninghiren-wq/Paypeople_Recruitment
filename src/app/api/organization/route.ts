import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:organization`, 120, async () => {
      return db.organization.findUnique({ where: { id: user.organizationId } });
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const updated = await db.organization.update({
      where: { id: user.organizationId },
      data: {
        name: str(body.name).trim() || undefined,
        website: body.website !== undefined ? str(body.website).trim() : undefined,
        industry: body.industry !== undefined ? str(body.industry).trim() : undefined,
        timezone: body.timezone !== undefined ? str(body.timezone).trim() : undefined,
        description: body.description !== undefined ? str(body.description).trim() : undefined,
        primaryColor: body.primaryColor !== undefined ? str(body.primaryColor).trim() : undefined,
        dataRetentionDays: body.dataRetentionDays !== undefined ? Math.max(30, num(body.dataRetentionDays, 730)) : undefined,
      },
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_org_settings",
      entityType: "organization",
      entityId: updated.id,
    });
    invalidateOrgCache(user.organizationId, ["meta", "dashboard"]);
    return json(updated);
  });
