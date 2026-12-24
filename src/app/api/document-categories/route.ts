import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:document_categories`, 120, async () => {
      return db.documentCategory.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { order: "asc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Category name is required");
    const count = await db.documentCategory.count({ where: { organizationId: user.organizationId } });
    const item = await db.documentCategory.create({
      data: {
        organizationId: user.organizationId,
        name,
        description: str(body.description).trim(),
        isMandatory: Boolean(body.isMandatory),
        order: num(body.order, count + 1),
      },
    });
    invalidateOrgCache(user.organizationId, ["meta"]);
    return json(item, 201);
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.documentCategory.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Category not found");
    await db.documentCategory.delete({ where: { id } });
    invalidateOrgCache(user.organizationId, ["meta"]);
    return json({ ok: true });
  });
