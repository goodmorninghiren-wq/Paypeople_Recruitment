import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:pipeline_stages`, 60, async () => {
      return db.pipelineStage.findMany({
        where: { organizationId: user.organizationId },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Stage name is required");

    const dup = await db.pipelineStage.findFirst({
      where: { organizationId: user.organizationId, name },
    });
    if (dup) throw new ApiError(409, `Stage "${name}" already exists`);

    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "stage";
    const count = await db.pipelineStage.count({ where: { organizationId: user.organizationId } });
    const stage = await db.pipelineStage.create({
      data: {
        organizationId: user.organizationId,
        key: `${key}_${Date.now().toString(36).slice(-4)}`,
        name,
        order: num(body.order, count + 1),
        color: str(body.color) || "sky",
        isTerminal: Boolean(body.isTerminal),
        reminderDays: Math.max(0, num(body.reminderDays, 3)),
        requiredFields: JSON.stringify(Array.isArray(body.requiredFields) ? body.requiredFields : []),
        allowedRoles: JSON.stringify(Array.isArray(body.allowedRoles) ? body.allowedRoles : []),
      },
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_pipeline_stage",
      entityType: "pipeline_stage",
      entityId: stage.id,
      details: { name },
    });
    await invalidateOrgCache(user.organizationId);
    return json(stage, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);

    // Batch reorder support
    if (body.action === "reorder" && Array.isArray(body.orderedIds)) {
      const ids = body.orderedIds as string[];
      await Promise.all(
        ids.map((id, idx) =>
          db.pipelineStage.updateMany({
            where: { id, organizationId: user.organizationId },
            data: { order: idx + 1 },
          })
        )
      );
      const updated = await db.pipelineStage.findMany({
        where: { organizationId: user.organizationId },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      });
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "reorder_pipeline_stages",
        entityType: "pipeline_stage",
        details: { count: ids.length },
      });
      await invalidateOrgCache(user.organizationId);
      return json(updated);
    }

    const id = str(body.id);
    const existing = await db.pipelineStage.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Stage not found");

    const nextName = body.name !== undefined ? str(body.name).trim() || existing.name : existing.name;
    if (nextName !== existing.name) {
      const dup = await db.pipelineStage.findFirst({
        where: { organizationId: user.organizationId, name: nextName, id: { not: id } },
      });
      if (dup) throw new ApiError(409, `Another stage named "${nextName}" already exists`);
    }

    const updated = await db.pipelineStage.update({
      where: { id },
      data: {
        name: nextName,
        order: body.order !== undefined ? num(body.order, existing.order) : existing.order,
        color: body.color !== undefined ? str(body.color) : existing.color,
        isTerminal: typeof body.isTerminal === "boolean" ? body.isTerminal : existing.isTerminal,
        reminderDays: body.reminderDays !== undefined ? Math.max(0, num(body.reminderDays, existing.reminderDays)) : existing.reminderDays,
        allowedRoles: body.allowedRoles !== undefined ? JSON.stringify(body.allowedRoles) : existing.allowedRoles,
      },
    });

    // Keep all active applications in sync when a stage is renamed
    let movedApplications = 0;
    if (nextName !== existing.name) {
      const res = await db.application.updateMany({
        where: { organizationId: user.organizationId, stage: existing.name },
        data: { stage: nextName },
      });
      movedApplications = res.count;
    }

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_pipeline_stage",
      entityType: "pipeline_stage",
      entityId: id,
      details: { from: existing.name, to: nextName, movedApplications },
    });
    await invalidateOrgCache(user.organizationId);
    return json({ ...updated, movedApplications });
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const sp = new URL(req.url).searchParams;
    const id = sp.get("id") || "";
    const moveToStage = sp.get("moveToStage") || "";

    const existing = await db.pipelineStage.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Stage not found");

    const remaining = await db.pipelineStage.findMany({
      where: { organizationId: user.organizationId, id: { not: id } },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });
    if (remaining.length === 0) {
      throw new ApiError(400, "Cannot delete the last remaining pipeline stage");
    }

    const appCount = await db.application.count({
      where: { organizationId: user.organizationId, stage: existing.name },
    });
    if (appCount > 0) {
      const fallback = moveToStage && remaining.some((s) => s.name === moveToStage) ? moveToStage : remaining[0].name;
      await db.application.updateMany({
        where: { organizationId: user.organizationId, stage: existing.name },
        data: { stage: fallback },
      });
    }

    await db.pipelineStage.delete({ where: { id } });

    // Normalize order sequence 1..N
    await Promise.all(
      remaining.map((s, idx) =>
        db.pipelineStage.update({ where: { id: s.id }, data: { order: idx + 1 } })
      )
    );

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "delete_pipeline_stage",
      entityType: "pipeline_stage",
      entityId: id,
      details: { name: existing.name, movedApplications: appCount },
    });
    await invalidateOrgCache(user.organizationId);
    return json({ ok: true, movedApplications: appCount });
  });
