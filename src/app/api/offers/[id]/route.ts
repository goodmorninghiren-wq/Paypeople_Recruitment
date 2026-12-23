import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { sendOrLogEmail } from "@/lib/email";
import { auditLog, handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";
import { emitWebhookEvent } from "@/lib/webhooks";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.offer.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!existing) throw new ApiError(404, "Offer not found");

    const body = await readJson(req);
    const nextStatus = body.status !== undefined ? str(body.status) : existing.status;

    if (nextStatus === "Released" && !hasPermission(user.role, "approve") && user.role !== "HR_ADMIN") {
      throw new ApiError(403, "Only Recruitment Manager, HR Admin, or Org Admin can release offers");
    }

    const updated = await db.offer.update({
      where: { id },
      data: {
        status: nextStatus,
        approvedBy: nextStatus === "Released" && !existing.approvedBy ? user.name : existing.approvedBy,
        releasedAt: nextStatus === "Released" && !existing.releasedAt ? new Date() : existing.releasedAt,
        respondedAt: ["Accepted", "Rejected"].includes(nextStatus) ? new Date() : existing.respondedAt,
        remarks: body.remarks !== undefined ? str(body.remarks).trim() : existing.remarks,
        joiningDate: body.joiningDate !== undefined ? str(body.joiningDate).trim() : existing.joiningDate,
        offeredCompensation:
          body.offeredCompensation !== undefined && hasPermission(user.role, "view_confidential")
            ? str(body.offeredCompensation).trim()
            : existing.offeredCompensation,
      },
      include: { candidate: true, job: true },
    });

    if (nextStatus === "Released") {
      await db.application.update({
        where: { id: existing.applicationId },
        data: { stage: "Offer Released", status: "Offer Released" },
      });
      if (body.sendEmail && existing.candidate.email) {
        await sendOrLogEmail({
          organizationId: user.organizationId,
          candidateId: existing.candidateId,
          toEmail: existing.candidate.email,
          subject: `Offer Letter — ${existing.designation} at ${user.organizationName}`,
          body: existing.letterContent || `Dear ${existing.candidate.name}, your offer has been released.`,
          templateKey: "offer_letter",
        });
      }
    } else if (nextStatus === "Accepted") {
      await db.application.update({
        where: { id: existing.applicationId },
        data: { stage: "Offer Accepted", status: "Offer Accepted" },
      });
      // Automatically prepare joining record upon offer acceptance
      const existingJoin = await db.joiningRecord.findUnique({ where: { applicationId: existing.applicationId } });
      if (!existingJoin) {
        const checklist = await db.joiningChecklistItem.findMany({
          where: { organizationId: user.organizationId },
          orderBy: { order: "asc" },
        });
        await db.joiningRecord.create({
          data: {
            organizationId: user.organizationId,
            applicationId: existing.applicationId,
            candidateId: existing.candidateId,
            jobId: existing.jobId,
            confirmedJoiningDate: updated.joiningDate,
            offeredDesignation: updated.designation,
            department: existing.job.department,
            location: existing.job.location,
            reportingManager: updated.reportingManager,
            status: "Joining Pending",
            checklistJson: JSON.stringify(
              checklist.map((c) => ({ label: c.label, completed: false, required: c.isMandatory }))
            ),
          },
        });
      }
    }

    await recordActivity({
      organizationId: user.organizationId,
      candidateId: existing.candidateId,
      applicationId: existing.applicationId,
      type: "offer",
      title: `Offer v${existing.version} marked ${nextStatus}`,
      actorName: user.name,
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_offer_status",
      entityType: "offer",
      entityId: id,
      details: { status: nextStatus },
    });

    const evMap: Record<string, string> = { Released: "offer.sent", Accepted: "offer.accepted", Rejected: "offer.rejected", Expired: "offer.expired" };
    if (evMap[nextStatus]) {
      void emitWebhookEvent({
        organizationId: user.organizationId,
        eventName: evMap[nextStatus],
        resourceType: "offer",
        resourceId: id,
        data: { status: nextStatus, version: updated.version },
      });
    }
    return json(updated);
  });
