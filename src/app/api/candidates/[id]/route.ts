import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { auditLog, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const candidate = await db.candidate.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        assignedRecruiter: { select: { id: true, name: true } },
        applications: {
          include: {
            job: { select: { id: true, title: true, department: true, designation: true, location: true, employmentType: true, status: true } },
            history: { orderBy: { changedAt: "desc" } },
            interviews: {
              include: { feedbacks: true },
              orderBy: [{ date: "desc" }, { time: "desc" }],
            },
            offers: { orderBy: { version: "desc" } },
            joiningRecord: true,
            employeeTransfers: { orderBy: { createdAt: "desc" } },
          },
          orderBy: { updatedAt: "desc" },
        },
        documents: { orderBy: { createdAt: "desc" } },
        activities: { orderBy: { createdAt: "desc" }, take: 50 },
        emailLogs: { orderBy: { createdAt: "desc" }, take: 30 },
        employeeTransfers: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!candidate) throw new ApiError(404, "Candidate not found");

    // Mask confidential offer compensation for unauthorized roles (e.g. Interviewer/Recruiter)
    const canSeeComp = hasPermission(user.role, "view_confidential");
    if (!canSeeComp) {
      for (const app of candidate.applications) {
        app.offers = app.offers.map((o) => ({ ...o, offeredCompensation: "Restricted" }));
      }
    }
    return json(candidate);
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.candidate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Candidate not found");

    const body = await readJson(req);
    const totalExp =
      body.totalExperience !== undefined
        ? str(body.totalExperience).trim()
        : body.experience !== undefined
        ? str(body.experience).trim()
        : existing.totalExperience;

    const updated = await db.candidate.update({
      where: { id },
      data: {
        name: body.name !== undefined ? str(body.name).trim() || existing.name : existing.name,
        email: body.email !== undefined ? str(body.email).trim().toLowerCase() : existing.email,
        phone: body.phone !== undefined ? str(body.phone).trim() : existing.phone,
        altPhone: body.altPhone !== undefined ? str(body.altPhone).trim() : existing.altPhone,
        location: body.location !== undefined ? str(body.location).trim() : existing.location,
        currentOrg: body.currentOrg !== undefined ? str(body.currentOrg).trim() : existing.currentOrg,
        currentDesignation: body.currentDesignation !== undefined ? str(body.currentDesignation).trim() : existing.currentDesignation,
        totalExperience: totalExp,
        relevantExperience: body.relevantExperience !== undefined ? str(body.relevantExperience).trim() : existing.relevantExperience,
        experience: totalExp,
        salary: body.salary !== undefined ? str(body.salary).trim() : existing.salary,
        expectedSalary: body.expectedSalary !== undefined ? str(body.expectedSalary).trim() : existing.expectedSalary,
        noticePeriod: body.noticePeriod !== undefined ? str(body.noticePeriod).trim() : existing.noticePeriod,
        education: body.education !== undefined ? str(body.education).trim() : existing.education,
        university: body.university !== undefined ? str(body.university).trim() : existing.university,
        graduationYear: body.graduationYear !== undefined ? str(body.graduationYear).trim() : existing.graduationYear,
        skills: body.skills !== undefined ? str(body.skills).trim() : existing.skills,
        certifications: body.certifications !== undefined ? str(body.certifications).trim() : existing.certifications,
        linkedinUrl: body.linkedinUrl !== undefined ? str(body.linkedinUrl).trim() : existing.linkedinUrl,
        portfolioUrl: body.portfolioUrl !== undefined ? str(body.portfolioUrl).trim() : existing.portfolioUrl,
        dateOfBirth: body.dateOfBirth !== undefined ? str(body.dateOfBirth).trim() : existing.dateOfBirth,
        address: body.address !== undefined ? str(body.address).trim() : existing.address,
        resume: body.resume !== undefined ? str(body.resume).trim() : existing.resume,
        resumeName: body.resumeName !== undefined ? str(body.resumeName).trim() : existing.resumeName,
        source: body.source !== undefined ? str(body.source).trim() : existing.source,
        assignedRecruiterId: body.assignedRecruiterId !== undefined ? str(body.assignedRecruiterId).trim() || null : existing.assignedRecruiterId,
        notes: body.notes !== undefined ? str(body.notes).trim() : existing.notes,
        tags: body.tags !== undefined ? str(body.tags).trim() : existing.tags,
      },
    });
    await recordActivity({
      organizationId: user.organizationId,
      candidateId: id,
      type: "note",
      title: "Candidate profile updated",
      actorName: user.name,
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_candidate",
      entityType: "candidate",
      entityId: id,
    });
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: "candidate.updated",
      resourceType: "candidate",
      resourceId: id,
      data: { candidateCode: updated.candidateCode, name: updated.name },
    });
    invalidateOrgCache(user.organizationId, ["dashboard", "reports"]);
    return json(updated);
  });

export const DELETE = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const { id } = await ctx.params;
    const existing = await db.candidate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Candidate not found");
    await db.candidate.delete({ where: { id } });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "delete_candidate",
      entityType: "candidate",
      entityId: id,
    });
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: "candidate.deleted",
      resourceType: "candidate",
      resourceId: id,
      data: { candidateCode: existing.candidateCode, name: existing.name },
    });
    invalidateOrgCache(user.organizationId, ["dashboard", "reports"]);
    return json({ ok: true });
  });
