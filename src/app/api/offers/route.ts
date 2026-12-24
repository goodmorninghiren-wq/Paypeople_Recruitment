import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { renderTemplate, sendOrLogEmail } from "@/lib/email";
import { buildExecutiveLetterPdf } from "@/lib/letter-pdf";
import { safeFileName } from "@/lib/export";
import { auditLog, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const canSeeComp = hasPermission(user.role, "view_confidential");
    const cacheKey = `org:${user.organizationId}:offers:${canSeeComp ? "full" : "masked"}`;

    return cachedJsonResponse(cacheKey, 30, async () => {
      const offers = await db.offer.findMany({
        where: { organizationId: user.organizationId },
        include: {
          candidate: { select: { id: true, name: true, email: true, phone: true } },
          job: { select: { id: true, title: true, department: true, location: true } },
          template: { select: { id: true, name: true } },
        },
        orderBy: [{ createdAt: "desc" }, { version: "desc" }],
      });
      return canSeeComp ? offers : offers.map((o) => ({ ...o, offeredCompensation: "Restricted" }));
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const applicationId = str(body.applicationId);
    if (!applicationId) throw new ApiError(400, "Application is required");

    const app = await db.application.findFirst({
      where: { id: applicationId, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!app) throw new ApiError(404, "Application not found");

    const prevCount = await db.offer.count({ where: { applicationId } });
    const tplId = str(body.templateId) || null;
    const tpl = tplId
      ? await db.offerTemplate.findFirst({ where: { id: tplId, organizationId: user.organizationId } })
      : await db.offerTemplate.findFirst({ where: { organizationId: user.organizationId, isDefault: true } });

    const designation = str(body.designation).trim() || app.job.designation || app.job.title;
    const offeredCompensation = str(body.offeredCompensation).trim() || "TBD";
    const currency = str(body.currency).trim() || "INR";
    const joiningDate = str(body.joiningDate).trim();
    const reportingManager = str(body.reportingManager).trim() || app.job.hiringManager;
    const employmentTerms = str(body.employmentTerms).trim() || tpl?.employmentTerms || "";
    const status = str(body.status).trim() || "Draft";

    if (status === "Released" && !hasPermission(user.role, "approve") && user.role !== "HR_ADMIN") {
      throw new ApiError(403, "Only Recruitment Manager, HR Admin, or Org Admin can release offers directly");
    }

    const customLetter = str(body.letterContent).trim();
    const renderedFromTemplate = tpl
      ? renderTemplate(tpl.bodyHtml, {
          candidateName: app.candidate.name,
          designation,
          department: app.job.department || "General",
          organizationName: user.organizationName,
          currency,
          offeredCompensation,
          joiningDate: joiningDate || "To be confirmed",
          location: app.job.location || "Hybrid",
          reportingManager: reportingManager || "Hiring Manager",
          employmentTerms,
        })
      : `Dear ${app.candidate.name},\n\nWe are pleased to offer you the position of ${designation} (${app.job.department || "General"}) at ${user.organizationName}.\n\nProposed Compensation: ${currency} ${offeredCompensation}\nProposed Joining Date: ${joiningDate || "To be confirmed"}\nReporting To: ${reportingManager || "Hiring Manager"}\nLocation: ${app.job.location || "Onsite"}\n\nWe look forward to welcoming you to our team.\n\nWarm regards,\n${user.organizationName}`;

    const letterContent = customLetter || renderedFromTemplate;

    if (prevCount > 0) {
      await db.offer.updateMany({
        where: { applicationId, status: { in: ["Draft", "Pending Approval", "Released"] } },
        data: { status: "Revised" },
      });
    }

    const offer = await db.offer.create({
      data: {
        organizationId: user.organizationId,
        applicationId,
        candidateId: app.candidateId,
        jobId: app.jobId,
        templateId: tpl?.id ?? null,
        version: prevCount + 1,
        designation,
        offeredCompensation,
        currency,
        joiningDate,
        reportingManager,
        employmentTerms,
        letterContent,
        status,
        approvedBy: status === "Released" ? user.name : "",
        releasedAt: status === "Released" ? new Date() : null,
        expiresAt: str(body.expiresAt).trim(),
        remarks: str(body.remarks).trim(),
        createdById: user.id,
      },
      include: {
        candidate: { select: { id: true, name: true, email: true, phone: true } },
        job: { select: { id: true, title: true, department: true, location: true } },
      },
    });

    if (status === "Released") {
      await db.application.update({
        where: { id: applicationId },
        data: { stage: "Offer Released", status: "Offer Released" },
      });
    }

    let emailStatus: string | undefined;
    let emailMessage: string | undefined;

    if (body.sendEmail && app.candidate.email) {
      const pdfBuf = buildExecutiveLetterPdf({
        kind: "Offer Letter",
        organizationName: user.organizationName,
        referenceNo: `OFR-${offer.id.slice(-6).toUpperCase()}-v${offer.version}`,
        issueDate: new Date().toISOString().slice(0, 10),
        candidateName: app.candidate.name,
        candidateEmail: app.candidate.email,
        designation,
        department: app.job.department || "General",
        location: app.job.location || "",
        summaryRows: [
          { label: "Offered Designation", value: designation },
          { label: "Annual Compensation", value: `${currency} ${offeredCompensation}` },
          { label: "Proposed Joining Date", value: joiningDate || "To be confirmed" },
          { label: "Reporting Manager", value: reportingManager || "Hiring Manager" },
          { label: "Offer Valid Until", value: offer.expiresAt || "14 days from issue" },
        ],
        letterBody: letterContent,
        employmentTerms,
      });

      const emailRes = await sendOrLogEmail({
        organizationId: user.organizationId,
        candidateId: app.candidateId,
        toEmail: app.candidate.email,
        subject: str(body.emailSubject).trim() || `Offer Letter — ${designation} at ${user.organizationName}`,
        body: str(body.emailNote).trim()
          ? `${str(body.emailNote).trim()}\n\n---\n\n${letterContent}`
          : letterContent,
        templateKey: "offer_letter",
        attachments: [
          {
            filename: safeFileName(`Offer-Letter-${app.candidate.name}-v${offer.version}`, "pdf"),
            content: pdfBuf,
            contentType: "application/pdf",
          },
        ],
      });
      emailStatus = emailRes.status;
      emailMessage = emailRes.message;
    }

    await recordActivity({
      organizationId: user.organizationId,
      candidateId: app.candidateId,
      applicationId,
      type: "offer",
      title: `Offer v${offer.version} created`,
      description: `Designation: ${designation} (${offer.status})${emailStatus ? ` · Email: ${emailStatus}` : ""}`,
      actorName: user.name,
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_offer",
      entityType: "offer",
      entityId: offer.id,
      details: { version: offer.version, status, emailStatus: emailStatus || "None" },
    });
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: status === "Released" ? "offer.sent" : "offer.created",
      resourceType: "offer",
      resourceId: offer.id,
      data: { applicationId, version: offer.version, status: offer.status },
    });
    invalidateOrgCache(user.organizationId, ["offers", "applications", "dashboard", "reports"]);

    const canSeeComp = hasPermission(user.role, "view_confidential");
    return json(
      {
        ...(canSeeComp ? offer : { ...offer, offeredCompensation: "Restricted" }),
        emailStatus,
        emailMessage,
      },
      201
    );
  });
