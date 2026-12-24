import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { isValidRole } from "@/lib/rbac";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:users`, 120, async () => {
      return db.user.findMany({
        where: { organizationId: user.organizationId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          department: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const actor = await requirePermission(req, "manage_users");
    const body = await readJson(req);
    const name = str(body.name).trim();
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password) || "Temp@1234";
    const role = str(body.role) || "RECRUITER";
    const department = str(body.department).trim();

    if (!name || !email) throw new ApiError(400, "Name and email are required");
    if (!isValidRole(role)) throw new ApiError(400, "Invalid role");
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) throw new ApiError(409, "User email already exists");

    const created = await db.user.create({
      data: {
        organizationId: actor.organizationId,
        name,
        email,
        password: await hashPassword(password),
        role,
        department,
      },
      select: { id: true, name: true, email: true, role: true, department: true, isActive: true, createdAt: true },
    });
    await auditLog({
      organizationId: actor.organizationId,
      userId: actor.id,
      userName: actor.name,
      action: "create_user",
      entityType: "user",
      entityId: created.id,
      details: { role, email },
    });
    invalidateOrgCache(actor.organizationId, ["meta", "dashboard"]);
    return json(created, 201);
  });
