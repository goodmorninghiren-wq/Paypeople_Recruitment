import { db } from "@/lib/db";
import { statusForStage } from "@/lib/constants";
import { auditLog, handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.application.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!existing) throw new ApiError(404, "Application not found");

    const body = await readJson(req);
    const newStage = body.stage !== undefined ? str(body.stage).trim() : existing.stage;
    const remark = str(body.remark).trim();

    // Enforce configurable stage-wise permissions if defined
    if (newStage !== existing.stage) {
      const stageCfg = await db.pipelineStage.findFirst({
        where: { organizationId: user.organizationId, name: newStage },
      });
      if (stageCfg) {
        try {
          const allowed = JSON.parse(stageCfg.allowedRoles || "[]") as string[];
          if (allowed.length > 0 && !allowed.includes(user.role) && user.role !== "SUPER_ADMIN" && user.role !== "ORG_ADMIN") {
            throw new ApiError(403, `Your role (${user.role}) cannot move applications to "${newStage}"`);
          }
        } catch (err) {
          if (err instanceof ApiError) throw err;
        }
      }
    }

    const updated = await db.application.update({
      where: { id },
      data: {
        stage: newStage,
        status: statusForStage(newStage),
        recruiterRemarks: body.recruiterRemarks !== undefined ? str(body.recruiterRemarks).trim() : existing.recruiterRemarks,
        internalNotes: body.internalNotes !== undefined ? str(body.internalNotes).trim() : existing.internalNotes,
      },
      select: {
        id: true,
        candidateId: true,
        jobId: true,
        stage: true,
        status: true,
        source: true,
        recruiterRemarks: true,
        internalNotes: true,
        appliedAt: true,
        updatedAt: true,
      },
    });

    if (newStage !== existing.stage) {
      await db.applicationHistory.create({
        data: {
          applicationId: id,
          previousStage: existing.stage,
          newStage,
          changedById: user.id,
          changedByName: user.name,
          remark,
        },
      });

      // Auto-initialize joining record when moved into Joining Formalities / Joined
      if (newStage === "Joining Formalities" || newStage === "Joined") {
        const jr = await db.joiningRecord.findUnique({ where: { applicationId: id } });
        if (!jr) {
          const checklist = await db.joiningChecklistItem.findMany({
            where: { organizationId: user.organizationId },
            orderBy: { order: "asc" },
          });
          await db.joiningRecord.create({
            data: {
              organizationId: user.organizationId,
              applicationId: id,
              candidateId: existing.candidateId,
              jobId: existing.jobId,
              offeredDesignation: existing.job.designation || existing.job.title,
              department: existing.job.department,
              location: existing.job.location,
              reportingManager: existing.job.hiringManager,
              status: newStage === "Joined" ? "Joined" : "Joining Pending",
              checklistJson: JSON.stringify(
                checklist.map((c) => ({ label: c.label, completed: false, required: c.isMandatory }))
              ),
            },
          });
        } else if (newStage === "Joined" && jr.status !== "Joined") {
          await db.joiningRecord.update({ where: { id: jr.id }, data: { status: "Joined" } });
        }
      }

      invalidateOrgCache(user.organizationId);
      void Promise.allSettled([
        recordActivity({
          organizationId: user.organizationId,
          candidateId: existing.candidateId,
          applicationId: id,
          type: "stage_change",
          title: `Moved to ${newStage}`,
          description: `${existing.stage} → ${newStage}${remark ? ` — ${remark}` : ""}`,
          actorName: user.name,
        }),
        auditLog({
          organizationId: user.organizationId,
          userId: user.id,
          userName: user.name,
          action: "move_application_stage",
          entityType: "application",
          entityId: id,
          details: { from: existing.stage, to: newStage },
        }),
        emitWebhookEvent({
          organizationId: user.organizationId,
          eventName:
            newStage === "Shortlisted" ? "application.shortlisted"
            : newStage === "Rejected" ? "application.rejected"
            : newStage === "Joined" ? "candidate.joined"
            : "application.stage_changed",
          resourceType: "application",
          resourceId: id,
          data: { previousStage: existing.stage, newStage, candidateId: existing.candidateId, jobId: existing.jobId },
        }),
      ]);
    } else {
      invalidateOrgCache(user.organizationId);
    }

    return json(updated);
  });

export const DELETE = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const { id } = await ctx.params;
    const existing = await db.application.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Application not found");
    await db.application.delete({ where: { id } });
    invalidateOrgCache(user.organizationId);
    return json({ ok: true });
  });
