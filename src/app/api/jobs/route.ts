import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const status = sp.get("status") || "";
    const department = sp.get("department") || "";
    const q = sp.get("q") || "";
    const cacheKey = `org:${user.organizationId}:jobs:${status}|${department}|${q}`;

    return cachedJsonResponse(cacheKey, 45, async () => {
      return db.job.findMany({
        where: {
          organizationId: user.organizationId,
          ...(status ? { status } : {}),
          ...(department ? { department } : {}),
          ...(q
            ? {
                OR: [
                  { title: { contains: q, mode: "insensitive" } },
                  { jobCode: { contains: q, mode: "insensitive" } },
                  { department: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          assignedRecruiter: { select: { id: true, name: true } },
          _count: { select: { applications: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const title = str(body.title).trim();
    if (!title) throw new ApiError(400, "Job title is required");

    const count = await db.job.count({ where: { organizationId: user.organizationId } });
    const jobCode = str(body.jobCode).trim() || `JOB-${new Date().getFullYear()}-${String(count + 1).padStart(3, "0")}`;

    const job = await db.job.create({
      data: {
        organizationId: user.organizationId,
        jobCode,
        title,
        department: str(body.department).trim(),
        designation: str(body.designation).trim() || title,
        vacancies: Math.max(1, num(body.vacancies, 1)),
        employmentType: str(body.employmentType).trim() || "Full-time",
        location: str(body.location).trim(),
        workMode: str(body.workMode).trim() || "Hybrid",
        qualification: str(body.qualification).trim(),
        experience: str(body.experience).trim(),
        skills: str(body.skills).trim(),
        description: str(body.description).trim() || title,
        salary: str(body.salary).trim(),
        hiringManager: str(body.hiringManager).trim(),
        assignedRecruiterId: str(body.assignedRecruiterId).trim() || user.id,
        openingDate: str(body.openingDate).trim() || new Date().toISOString().slice(0, 10),
        closingDate: str(body.closingDate).trim(),
        priority: str(body.priority).trim() || "Medium",
        approvalStatus: str(body.approvalStatus).trim() || "Approved",
        status: str(body.status).trim() || "Open",
        recruitmentCost: Math.max(0, num(body.recruitmentCost, 0)),
      },
      include: { assignedRecruiter: { select: { id: true, name: true } }, _count: { select: { applications: true } } },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_job",
      entityType: "job",
      entityId: job.id,
      details: { title: job.title, jobCode },
    });
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: "job.created",
      resourceType: "job",
      resourceId: job.id,
      data: { jobCode, title: job.title, status: job.status },
    });
    invalidateOrgCache(user.organizationId, ["dashboard", "reports", "jobs", "meta"]);
    return json(job, 201);
  });
