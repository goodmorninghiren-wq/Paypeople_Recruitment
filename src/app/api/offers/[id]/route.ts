import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { sendOrLogEmail } from "@/lib/email";
import { buildExecutiveLetterPdf } from "@/lib/letter-pdf";
import { safeFileName } from "@/lib/export";
import { auditLog, handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";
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
    const canSeeComp = hasPermission(user.role, "view_confidential");

    const buildPdfAttachment = (o: typeof existing) => {
      const compText = canSeeComp ? `${o.currency} ${o.offeredCompensation}` : "Confidential";
      const pdf = buildExecutiveLetterPdf({
        kind: "Offer Letter",
        organizationName: user.organizationName,
        referenceNo: `OFR-${o.id.slice(-6).toUpperCase()}-v${o.version}`,
        issueDate: new Date().toISOString().slice(0, 10),
        candidateName: o.candidate.name,
        candidateEmail: o.candidate.email,
        designation: o.designation,
        department: o.job.department || "General",
        location: o.job.location || "",
        summaryRows: [
          { label: "Offered Designation", value: o.designation },
          { label: "Annual Compensation", value: compText },
          { label: "Proposed Joining Date", value: o.joiningDate || "To be confirmed" },
          { label: "Reporting Manager", value: o.reportingManager || "Hiring Manager" },
          { label: "Offer Valid Until", value: o.expiresAt || "14 days from issue" },
        ],
        letterBody:
          o.letterContent ||
          `Dear ${o.candidate.name},\n\nWe are pleased to offer you the position of ${o.designation} at ${user.organizationName}.\n\nProposed Joining Date: ${o.joiningDate || "TBD"}`,
        employmentTerms: o.employmentTerms,
      });
      return {
        filename: safeFileName(`Offer-Letter-${o.candidate.name}-v${o.version}`, "pdf"),
        content: pdf,
        contentType: "application/pdf",
      };
    };

    // Dedicated action: Send / Resend Offer Letter Email with optional PDF attachment
    if (body.action === "send_email") {
      if (!existing.candidate.email) throw new ApiError(400, "Candidate does not have an email address on file.");

      const updatedLetter = body.letterContent !== undefined ? str(body.letterContent).trim() : existing.letterContent;
      const saved =
        updatedLetter !== existing.letterContent
          ? await db.offer.update({ where: { id }, data: { letterContent: updatedLetter }, include: { candidate: true, job: true } })
          : existing;

      const attachPdf = body.attachPdf !== false;
      const customNote = str(body.emailMessage).trim();
      const bodyText = customNote
        ? `${customNote}\n\n---\n\n${saved.letterContent || `Dear ${saved.candidate.name}, please find your Offer Letter attached.`}`
        : saved.letterContent || `Dear ${saved.candidate.name},\n\nPlease find attached your official Offer Letter for ${saved.designation} at ${user.organizationName}.`;

      const res = await sendOrLogEmail({
        organizationId: user.organizationId,
        candidateId: saved.candidateId,
        toEmail: saved.candidate.email,
        subject: str(body.emailSubject).trim() || `Offer Letter — ${saved.designation} at ${user.organizationName}`,
        body: bodyText,
        templateKey: "offer_letter",
        attachments: attachPdf ? [buildPdfAttachment(saved)] : undefined,
      });

      await recordActivity({
        organizationId: user.organizationId,
        candidateId: saved.candidateId,
        applicationId: saved.applicationId,
        type: "offer",
        title: `Offer letter v${saved.version} emailed (${res.status})`,
        description: attachPdf ? "Sent with PDF offer letter attached" : "Sent without attachment",
        actorName: user.name,
      });
      return json({ ok: res.status === "Sent", emailStatus: res.status, emailMessage: res.message, offer: saved });
    }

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
        designation: body.designation !== undefined ? str(body.designation).trim() || existing.designation : existing.designation,
        reportingManager: body.reportingManager !== undefined ? str(body.reportingManager).trim() : existing.reportingManager,
        employmentTerms: body.employmentTerms !== undefined ? str(body.employmentTerms).trim() : existing.employmentTerms,
        letterContent: body.letterContent !== undefined ? str(body.letterContent).trim() : existing.letterContent,
        expiresAt: body.expiresAt !== undefined ? str(body.expiresAt).trim() : existing.expiresAt,
        remarks: body.remarks !== undefined ? str(body.remarks).trim() : existing.remarks,
        joiningDate: body.joiningDate !== undefined ? str(body.joiningDate).trim() : existing.joiningDate,
        offeredCompensation:
          body.offeredCompensation !== undefined && canSeeComp
            ? str(body.offeredCompensation).trim()
            : existing.offeredCompensation,
      },
      include: { candidate: true, job: true },
    });

    let emailStatus: string | undefined;
    let emailMessage: string | undefined;

    if (nextStatus === "Released") {
      await db.application.update({
        where: { id: existing.applicationId },
        data: { stage: "Offer Released", status: "Offer Released" },
      });
      if (body.sendEmail && updated.candidate.email) {
        const res = await sendOrLogEmail({
          organizationId: user.organizationId,
          candidateId: updated.candidateId,
          toEmail: updated.candidate.email,
          subject: `Offer Letter — ${updated.designation} at ${user.organizationName}`,
          body: updated.letterContent || `Dear ${updated.candidate.name}, your offer letter is attached.`,
          templateKey: "offer_letter",
          attachments: [buildPdfAttachment(updated)],
        });
        emailStatus = res.status;
        emailMessage = res.message;
      }
    } else if (nextStatus === "Accepted") {
      await db.application.update({
        where: { id: existing.applicationId },
        data: { stage: "Offer Accepted", status: "Offer Accepted" },
      });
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
    invalidateOrgCache(user.organizationId, ["offers", "joining", "applications", "dashboard", "reports"]);

    return json({
      ...(canSeeComp ? updated : { ...updated, offeredCompensation: "Restricted" }),
      emailStatus,
      emailMessage,
    });
  });
