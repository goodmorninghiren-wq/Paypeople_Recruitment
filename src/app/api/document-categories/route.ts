import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const items = await db.documentCategory.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { order: "asc" },
    });
    return json(items);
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
    return json(item, 201);
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.documentCategory.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Category not found");
    await db.documentCategory.delete({ where: { id } });
    return json({ ok: true });
  });
