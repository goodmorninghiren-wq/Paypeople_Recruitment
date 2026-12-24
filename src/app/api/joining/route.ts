import { db } from "@/lib/db";
import { handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:joining:all`, 30, async () => {
      return db.joiningRecord.findMany({
        where: { organizationId: user.organizationId },
        include: {
          candidate: {
            select: { id: true, candidateCode: true, name: true, email: true, phone: true, dateOfBirth: true, address: true },
          },
          job: { select: { id: true, title: true, department: true, designation: true, employmentType: true, location: true } },
          application: {
            select: {
              id: true,
              stage: true,
              status: true,
              employeeTransfers: { orderBy: { createdAt: "desc" }, take: 1 },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const applicationId = str(body.applicationId);
    const app = await db.application.findFirst({
      where: { id: applicationId, organizationId: user.organizationId },
      include: { job: true },
    });
    if (!app) throw new ApiError(404, "Application not found");

    const checklist = await db.joiningChecklistItem.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { order: "asc" },
    });
    const record = await db.joiningRecord.upsert({
      where: { applicationId },
      update: {},
      create: {
        organizationId: user.organizationId,
        applicationId,
        candidateId: app.candidateId,
        jobId: app.jobId,
        confirmedJoiningDate: str(body.confirmedJoiningDate).trim(),
        offeredDesignation: str(body.offeredDesignation).trim() || app.job.designation || app.job.title,
        department: str(body.department).trim() || app.job.department,
        location: str(body.location).trim() || app.job.location,
        reportingManager: str(body.reportingManager).trim() || app.job.hiringManager,
        status: "Joining Pending",
        checklistJson: JSON.stringify(checklist.map((c) => ({ label: c.label, completed: false, required: c.isMandatory }))),
      },
    });
    await recordActivity({
      organizationId: user.organizationId,
      candidateId: app.candidateId,
      applicationId,
      type: "joining",
      title: "Joining formalities initiated",
      actorName: user.name,
    });
    invalidateOrgCache(user.organizationId, ["joining", "applications", "dashboard", "reports"]);
    return json(record, 201);
  });
