import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    return cachedJsonResponse(`org:${user.organizationId}:job_detail:${id}`, 30, async () => {
      const job = await db.job.findFirst({
        where: { id, organizationId: user.organizationId },
        include: {
          assignedRecruiter: { select: { id: true, name: true } },
          applications: {
            include: {
              candidate: {
                select: { id: true, name: true, email: true, phone: true, skills: true, experience: true, location: true, source: true },
              },
              interviews: true,
            },
            orderBy: { updatedAt: "desc" },
          },
        },
      });
      if (!job) throw new ApiError(404, "Job not found");
      return job;
    });
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.job.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Job not found");

    const body = await readJson(req);
    const updated = await db.job.update({
      where: { id },
      data: {
        jobCode: body.jobCode !== undefined ? str(body.jobCode).trim() : existing.jobCode,
        title: body.title !== undefined ? str(body.title).trim() || existing.title : existing.title,
        department: body.department !== undefined ? str(body.department).trim() : existing.department,
        designation: body.designation !== undefined ? str(body.designation).trim() : existing.designation,
        vacancies: body.vacancies !== undefined ? Math.max(1, num(body.vacancies, 1)) : existing.vacancies,
        employmentType: body.employmentType !== undefined ? str(body.employmentType).trim() : existing.employmentType,
        location: body.location !== undefined ? str(body.location).trim() : existing.location,
        workMode: body.workMode !== undefined ? str(body.workMode).trim() : existing.workMode,
        qualification: body.qualification !== undefined ? str(body.qualification).trim() : existing.qualification,
        experience: body.experience !== undefined ? str(body.experience).trim() : existing.experience,
        skills: body.skills !== undefined ? str(body.skills).trim() : existing.skills,
        description: body.description !== undefined ? str(body.description).trim() : existing.description,
        salary: body.salary !== undefined ? str(body.salary).trim() : existing.salary,
        hiringManager: body.hiringManager !== undefined ? str(body.hiringManager).trim() : existing.hiringManager,
        assignedRecruiterId: body.assignedRecruiterId !== undefined ? str(body.assignedRecruiterId).trim() || null : existing.assignedRecruiterId,
        openingDate: body.openingDate !== undefined ? str(body.openingDate).trim() : existing.openingDate,
        closingDate: body.closingDate !== undefined ? str(body.closingDate).trim() : existing.closingDate,
        priority: body.priority !== undefined ? str(body.priority).trim() : existing.priority,
        approvalStatus: body.approvalStatus !== undefined ? str(body.approvalStatus).trim() : existing.approvalStatus,
        status: body.status !== undefined ? str(body.status).trim() : existing.status,
        recruitmentCost: body.recruitmentCost !== undefined ? Math.max(0, num(body.recruitmentCost, 0)) : existing.recruitmentCost,
      },
      include: { assignedRecruiter: { select: { id: true, name: true } }, _count: { select: { applications: true } } },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_job",
      entityType: "job",
      entityId: id,
      details: { status: updated.status },
    });
    invalidateOrgCache(user.organizationId, ["jobs", "job_detail", "dashboard", "reports", "meta"]);
    return json(updated);
  });

export const DELETE = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const { id } = await ctx.params;
    const existing = await db.job.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Job not found");
    await db.job.delete({ where: { id } });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "delete_job",
      entityType: "job",
      entityId: id,
    });
    invalidateOrgCache(user.organizationId, ["jobs", "job_detail", "dashboard", "reports", "meta"]);
    return json({ ok: true });
  });
