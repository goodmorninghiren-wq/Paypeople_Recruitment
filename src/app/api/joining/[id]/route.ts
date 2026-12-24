import { db } from "@/lib/db";
import { sendOrLogEmail } from "@/lib/email";
import { buildExecutiveLetterPdf } from "@/lib/letter-pdf";
import { safeFileName } from "@/lib/export";
import { createNotification, handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.joiningRecord.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!existing) throw new ApiError(404, "Joining record not found");

    const body = await readJson(req);

    // Send Joining Confirmation Letter email with PDF attached
    if (body.action === "send_joining_letter") {
      if (!existing.candidate.email) throw new ApiError(400, "Candidate does not have an email address on file.");

      let checklist: { label: string; completed: boolean; required: boolean }[] = [];
      try {
        checklist = JSON.parse(existing.checklistJson || "[]");
      } catch {}
      const checklistLines = checklist
        .map((c) => `  * [${c.completed ? "Done" : "Pending"}] ${c.label}${c.required ? " (Required)" : ""}`)
        .join("\n");

      const letterText = `Dear ${existing.candidate.name},\n\nWe are excited to confirm your joining details with ${user.organizationName}.\n\nDesignation: ${existing.offeredDesignation || existing.job.title}\nDepartment: ${existing.department || existing.job.department}\nConfirmed Joining Date: ${existing.confirmedJoiningDate || "To be confirmed"}\nLocation: ${existing.location || existing.job.location}\nReporting Manager: ${existing.reportingManager || "Hiring Manager"}\n\nChecklist:\n${checklistLines || "  * Educational, identity, and experience certificates"}\n\nPlease find your official Joining Confirmation Letter attached as a PDF.\n\nWarm regards,\n${user.organizationName}`;

      const pdf = buildExecutiveLetterPdf({
        kind: "Joining Confirmation Letter",
        organizationName: user.organizationName,
        referenceNo: `JOIN-${existing.id.slice(-6).toUpperCase()}`,
        issueDate: new Date().toISOString().slice(0, 10),
        candidateName: existing.candidate.name,
        candidateEmail: existing.candidate.email,
        designation: existing.offeredDesignation || existing.job.title,
        department: existing.department || existing.job.department || "General",
        location: existing.location || existing.job.location || "",
        summaryRows: [
          { label: "Confirmed Designation", value: existing.offeredDesignation || existing.job.title },
          { label: "Department", value: existing.department || existing.job.department || "-" },
          { label: "Confirmed Joining Date", value: existing.confirmedJoiningDate || "To be confirmed" },
          { label: "Work Location", value: existing.location || existing.job.location || "-" },
          { label: "Reporting Manager", value: existing.reportingManager || "Hiring Manager" },
        ],
        letterBody: letterText,
      });

      const res = await sendOrLogEmail({
        organizationId: user.organizationId,
        candidateId: existing.candidateId,
        toEmail: existing.candidate.email,
        subject: `Joining Confirmation Letter — ${existing.offeredDesignation || existing.job.title} at ${user.organizationName}`,
        body: letterText,
        templateKey: "joining_instructions",
        attachments: [
          {
            filename: safeFileName(`Joining-Letter-${existing.candidate.name}`, "pdf"),
            content: pdf,
            contentType: "application/pdf",
          },
        ],
      });
      await recordActivity({
        organizationId: user.organizationId,
        candidateId: existing.candidateId,
        applicationId: existing.applicationId,
        type: "joining",
        title: `Joining Confirmation Letter emailed (${res.status})`,
        actorName: user.name,
      });
      return json({ ok: res.status === "Sent", emailStatus: res.status, emailMessage: res.message });
    }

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
    invalidateOrgCache(user.organizationId, ["joining", "applications", "dashboard", "reports"]);
    return json(updated);
  });
