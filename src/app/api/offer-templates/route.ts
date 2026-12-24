import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:offer_templates`, 120, async () => {
      return db.offerTemplate.findMany({
        where: { organizationId: user.organizationId },
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const name = str(body.name).trim();
    const bodyHtml = str(body.bodyHtml).trim();
    if (!name || !bodyHtml) throw new ApiError(400, "Name and template content are required");
    const isDefault = Boolean(body.isDefault);

    const item = await db.$transaction(async (tx) => {
      if (isDefault) {
        await tx.offerTemplate.updateMany({ where: { organizationId: user.organizationId }, data: { isDefault: false } });
      }
      return tx.offerTemplate.create({
        data: {
          organizationId: user.organizationId,
          name,
          designation: str(body.designation).trim(),
          bodyHtml,
          employmentTerms: str(body.employmentTerms).trim(),
          isDefault,
        },
      });
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_offer_template",
      entityType: "offer_template",
      entityId: item.id,
      details: { name: item.name, isDefault },
    });
    invalidateOrgCache(user.organizationId, ["meta", "offers"]);
    return json(item, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const id = str(body.id);
    if (!id) throw new ApiError(400, "Template ID is required");

    const existing = await db.offerTemplate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Offer template not found");

    const nextDefault = typeof body.isDefault === "boolean" ? body.isDefault : existing.isDefault;

    const updated = await db.$transaction(async (tx) => {
      if (nextDefault) {
        await tx.offerTemplate.updateMany({
          where: { organizationId: user.organizationId, id: { not: id } },
          data: { isDefault: false },
        });
      }
      return tx.offerTemplate.update({
        where: { id },
        data: {
          name: body.name !== undefined ? str(body.name).trim() || existing.name : existing.name,
          designation: body.designation !== undefined ? str(body.designation).trim() : existing.designation,
          bodyHtml: body.bodyHtml !== undefined ? str(body.bodyHtml).trim() || existing.bodyHtml : existing.bodyHtml,
          employmentTerms: body.employmentTerms !== undefined ? str(body.employmentTerms).trim() : existing.employmentTerms,
          isDefault: nextDefault,
        },
      });
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_offer_template",
      entityType: "offer_template",
      entityId: id,
      details: { name: updated.name, isDefault: updated.isDefault },
    });
    invalidateOrgCache(user.organizationId, ["meta", "offers"]);
    return json(updated);
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.offerTemplate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Offer template not found");

    await db.offerTemplate.delete({ where: { id } });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "delete_offer_template",
      entityType: "offer_template",
      entityId: id,
      details: { name: existing.name },
    });
    invalidateOrgCache(user.organizationId, ["meta", "offers"]);
    return json({ ok: true });
  });
