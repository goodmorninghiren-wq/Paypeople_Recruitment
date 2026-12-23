import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const items = await db.joiningChecklistItem.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { order: "asc" },
    });
    return json(items);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const label = str(body.label).trim();
    if (!label) throw new ApiError(400, "Checklist label is required");
    const count = await db.joiningChecklistItem.count({ where: { organizationId: user.organizationId } });
    const item = await db.joiningChecklistItem.create({
      data: {
        organizationId: user.organizationId,
        label,
        description: str(body.description).trim(),
        isMandatory: body.isMandatory !== false,
        order: num(body.order, count + 1),
      },
    });
    return json(item, 201);
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.joiningChecklistItem.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Item not found");
    await db.joiningChecklistItem.delete({ where: { id } });
    return json({ ok: true });
  });
