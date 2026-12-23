import { db } from "@/lib/db";
import { createNotification, handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.joiningRecord.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { candidate: true },
    });
    if (!existing) throw new ApiError(404, "Joining record not found");

    const body = await readJson(req);
    const nextStatus = body.status !== undefined ? str(body.status) : existing.status;

    const updated = await db.joiningRecord.update({
      where: { id },
      data: {
        confirmedJoiningDate: body.confirmedJoiningDate !== undefined ? str(body.confirmedJoiningDate).trim() : existing.confirmedJoiningDate,
        offeredDesignation: body.offeredDesignation !== undefined ? str(body.offeredDesignation).trim() : existing.offeredDesignation,
        department: body.department !== undefined ? str(body.department).trim() : existing.department,
        location: body.location !== undefined ? str(body.location).trim() : existing.location,
        reportingManager: body.reportingManager !== undefined ? str(body.reportingManager).trim() : existing.reportingManager,
        signedOfferReceived: typeof body.signedOfferReceived === "boolean" ? body.signedOfferReceived : existing.signedOfferReceived,
        checklistJson: body.checklist !== undefined ? JSON.stringify(body.checklist) : existing.checklistJson,
        recruiterRemarks: body.recruiterRemarks !== undefined ? str(body.recruiterRemarks).trim() : existing.recruiterRemarks,
        hrRemarks: body.hrRemarks !== undefined ? str(body.hrRemarks).trim() : existing.hrRemarks,
        status: nextStatus,
      },
    });

    if (nextStatus === "Joined") {
      await db.application.update({
        where: { id: existing.applicationId },
        data: { stage: "Joined", status: "Joined" },
      });
    } else if (nextStatus === "Did Not Join") {
      await createNotification({
        organizationId: user.organizationId,
        eventType: "candidate_did_not_join",
        title: "Candidate Did Not Join",
        message: `${existing.candidate.name} marked as Did Not Join.`,
        linkView: "joining",
        linkId: id,
      });
    }

    await recordActivity({
      organizationId: user.organizationId,
      candidateId: existing.candidateId,
      applicationId: existing.applicationId,
      type: "joining",
      title: `Joining updated: ${nextStatus}`,
      actorName: user.name,
    });
    return json(updated);
  });
