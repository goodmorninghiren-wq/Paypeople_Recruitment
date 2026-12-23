import crypto from "crypto";
import { db } from "@/lib/db";
import { dispatchEmsTransfer, getEmsConfig } from "@/lib/ems-integration";
import { DEFAULT_EMS_FIELD_MAPPING } from "@/lib/constants";
import { auditLog, createNotification, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const candidateId = new URL(req.url).searchParams.get("candidateId") || "";
    const transfers = await db.employeeTransfer.findMany({
      where: {
        organizationId: user.organizationId,
        ...(candidateId ? { candidateId } : {}),
      },
      include: {
        candidate: { select: { id: true, candidateCode: true, name: true, email: true } },
        application: { include: { job: { select: { id: true, title: true, department: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return json(transfers);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "transfer_employee");
    const body = await readJson(req);

    // Retry existing failed transfer
    if (body.retryTransferId) {
      const result = await dispatchEmsTransfer({
        organizationId: user.organizationId,
        transferId: str(body.retryTransferId),
      });
      return json(result);
    }

    const applicationId = str(body.applicationId);
    if (!applicationId) throw new ApiError(400, "Application ID is required");

    const app = await db.application.findFirst({
      where: { id: applicationId, organizationId: user.organizationId },
      include: {
        candidate: { include: { documents: true } },
        job: true,
        offers: { orderBy: { version: "desc" }, take: 1 },
        joiningRecord: true,
        employeeTransfers: { where: { status: "Successfully Transferred" }, take: 1 },
      },
    });
    if (!app) throw new ApiError(404, "Application not found");

    // Duplicate transfer protection
    if (app.employeeTransfers.length > 0) {
      throw new ApiError(
        409,
        `Candidate already transferred (External Employee ID: ${app.employeeTransfers[0].externalEmployeeId}). Duplicate transfer blocked.`
      );
    }

    // Strict transfer eligibility validation
    const hasAcceptedOffer = app.offers.some((o) => o.status === "Accepted") || ["Offer Accepted", "Joining Formalities", "Joined"].includes(app.stage);
    if (!hasAcceptedOffer) {
      throw new ApiError(400, "Transfer blocked: candidate must have an accepted offer.");
    }
    if (!app.joiningRecord) {
      throw new ApiError(400, "Transfer blocked: joining information is required before transfer.");
    }

    const emsCfg = await getEmsConfig(user.organizationId);
    const mapping = emsCfg?.settings.fieldMapping ?? DEFAULT_EMS_FIELD_MAPPING;

    const overrides = (body.mappedFields as Record<string, string>) ?? {};
    const sourceValues: Record<string, string> = {
      name: overrides.name ?? app.candidate.name,
      email: overrides.email ?? app.candidate.email,
      phone: overrides.phone ?? app.candidate.phone,
      dateOfBirth: overrides.dateOfBirth ?? app.candidate.dateOfBirth,
      address: overrides.address ?? app.candidate.address,
      department: overrides.department ?? app.joiningRecord.department ?? app.job.department,
      designation: overrides.designation ?? app.joiningRecord.offeredDesignation ?? app.job.designation ?? app.job.title,
      joiningDate: overrides.joiningDate ?? app.joiningRecord.confirmedJoiningDate,
      employmentType: overrides.employmentType ?? app.job.employmentType,
      location: overrides.location ?? app.joiningRecord.location ?? app.job.location,
      reportingManager: overrides.reportingManager ?? app.joiningRecord.reportingManager ?? app.job.hiringManager,
    };

    const payload: Record<string, unknown> = {};
    for (const [localKey, val] of Object.entries(sourceValues)) {
      const targetKey = mapping[localKey] || localKey;
      payload[targetKey] = val;
    }

    // Only selected documents — never automatically transfer all recruitment docs
    const selectedDocIds = Array.isArray(body.selectedDocIds) ? (body.selectedDocIds as string[]) : [];
    const selectedDocs = app.candidate.documents
      .filter((d) => selectedDocIds.includes(d.id))
      .map((d) => ({
        id: d.id,
        category: d.category,
        fileName: d.fileName,
        mimeType: d.mimeType,
        fileSize: d.fileSize,
        verificationStatus: d.verificationStatus,
      }));
    payload.documents = selectedDocs;
    payload.sourceSystem = "OpenRecruitOS";
    payload.sourceCandidateId = app.candidateId;
    payload.sourceApplicationId = app.id;

    const idempotencyKey = `oroos_${user.organizationId}_${app.id}_${crypto.createHash("sha256").update(app.candidateId).digest("hex").slice(0, 8)}`;

    const existingPending = await db.employeeTransfer.findUnique({ where: { idempotencyKey } });
    const transfer = existingPending
      ? await db.employeeTransfer.update({
          where: { id: existingPending.id },
          data: {
            payloadJson: JSON.stringify(payload),
            selectedDocIdsJson: JSON.stringify(selectedDocIds),
            transferredById: user.id,
            transferredByName: user.name,
          },
        })
      : await db.employeeTransfer.create({
          data: {
            organizationId: user.organizationId,
            candidateId: app.candidateId,
            applicationId: app.id,
            status: "Pending Transfer",
            idempotencyKey,
            payloadJson: JSON.stringify(payload),
            selectedDocIdsJson: JSON.stringify(selectedDocIds),
            transferredById: user.id,
            transferredByName: user.name,
          },
        });

    const result = await dispatchEmsTransfer({
      organizationId: user.organizationId,
      transferId: transfer.id,
    });

    await recordActivity({
      organizationId: user.organizationId,
      candidateId: app.candidateId,
      applicationId: app.id,
      type: "transfer",
      title: `EMS Transfer: ${result.status}`,
      description: result.message,
      actorName: user.name,
    });
    if (!result.ok) {
      await createNotification({
        organizationId: user.organizationId,
        eventType: "ems_transfer_failed",
        title: "Employee Transfer Failed",
        message: `${app.candidate.name}: ${result.message}`,
        linkView: "candidate-detail",
        linkId: app.candidateId,
      });
    }
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "ems_transfer",
      entityType: "employee_transfer",
      entityId: transfer.id,
      details: { ok: result.ok, status: result.status, externalEmployeeId: result.externalEmployeeId },
    });

    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: result.ok ? "employee.transfer_completed" : "employee.transfer_failed",
      resourceType: "employee_transfer",
      resourceId: transfer.id,
      data: { ok: result.ok, status: result.status, externalEmployeeId: result.externalEmployeeId || "" },
    });
    return json({ transferId: transfer.id, ...result });
  });
