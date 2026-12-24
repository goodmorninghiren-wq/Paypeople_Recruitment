import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:email_templates`, 120, async () => {
      return db.emailTemplate.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { name: "asc" },
      });
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const id = str(body.id);
    const existing = await db.emailTemplate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Template not found");
    const updated = await db.emailTemplate.update({
      where: { id },
      data: {
        name: body.name !== undefined ? str(body.name).trim() || existing.name : existing.name,
        subject: body.subject !== undefined ? str(body.subject).trim() : existing.subject,
        body: body.body !== undefined ? str(body.body) : existing.body,
        isActive: typeof body.isActive === "boolean" ? body.isActive : existing.isActive,
      },
    });
    invalidateOrgCache(user.organizationId, ["meta"]);
    return json(updated);
  });
