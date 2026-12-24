import { db } from "@/lib/db";
import { isValidRole } from "@/lib/rbac";
import { auditLog, handle, json, readJson, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const actor = await requirePermission(req, "manage_users");
    const { id } = await ctx.params;
    const target = await db.user.findFirst({ where: { id, organizationId: actor.organizationId } });
    if (!target) throw new ApiError(404, "User not found in your organisation");

    const body = await readJson(req);
    const role = body.role !== undefined ? str(body.role) : target.role;
    if (!isValidRole(role)) throw new ApiError(400, "Invalid role");

    const updated = await db.user.update({
      where: { id },
      data: {
        name: body.name !== undefined ? str(body.name).trim() || target.name : target.name,
        role,
        department: body.department !== undefined ? str(body.department).trim() : target.department,
        isActive: typeof body.isActive === "boolean" ? body.isActive : target.isActive,
      },
      select: { id: true, name: true, email: true, role: true, department: true, isActive: true },
    });
    await auditLog({
      organizationId: actor.organizationId,
      userId: actor.id,
      userName: actor.name,
      action: "update_user",
      entityType: "user",
      entityId: id,
      details: { role, isActive: updated.isActive },
    });
    invalidateOrgCache(actor.organizationId, ["meta", "dashboard"]);
    return json(updated);
  });
