import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { auditLog, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const canSeeComp = hasPermission(user.role, "view_confidential");
    const cacheKey = `org:${user.organizationId}:candidate_detail:${id}:${canSeeComp ? "priv" : "std"}`;

    return cachedJsonResponse(cacheKey, 30, async () => {
      const candidate = await db.candidate.findFirst({
        where: { id, organizationId: user.organizationId },
        include: {
          assignedRecruiter: { select: { id: true, name: true } },
          applications: {
            include: {
              job: { select: { id: true, title: true, department: true, designation: true, location: true, employmentType: true, status: true } },
              history: { orderBy: { changedAt: "desc" }, take: 20 },
              interviews: {
                select: {
                  id: true,
                  roundName: true,
                  interviewType: true,
                  interviewer: true,
                  date: true,
                  time: true,
                  status: true,
                  meetingLink: true,
                  feedbacks: {
                    select: { id: true, interviewerName: true, overallRating: true, recommendation: true, comments: true },
                  },
                },
                orderBy: [{ date: "desc" }, { time: "desc" }],
              },
              offers: {
                select: {
                  id: true,
                  version: true,
                  designation: true,
                  offeredCompensation: true,
                  currency: true,
                  joiningDate: true,
                  status: true,
                  expiresAt: true,
                  createdAt: true,
                },
                orderBy: { version: "desc" },
              },
              joiningRecord: true,
              employeeTransfers: {
                select: { id: true, status: true, externalEmployeeId: true, errorMessage: true, transferredAt: true, createdAt: true },
                orderBy: { createdAt: "desc" },
                take: 3,
              },
            },
            orderBy: { updatedAt: "desc" },
          },
          documents: {
            select: {
              id: true,
              category: true,
              fileName: true,
              mimeType: true,
              fileSize: true,
              verificationStatus: true,
              verifiedByName: true,
              remarks: true,
              version: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          },
          activities: { orderBy: { createdAt: "desc" }, take: 40 },
          emailLogs: {
            select: { id: true, toEmail: true, subject: true, status: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 25,
          },
          employeeTransfers: {
            select: { id: true, status: true, externalEmployeeId: true, errorMessage: true, transferredByName: true, transferredAt: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 20,
          },
        },
      });
      if (!candidate) throw new ApiError(404, "Candidate not found");

      if (!canSeeComp) {
        for (const app of candidate.applications) {
          app.offers = app.offers.map((o) => ({ ...o, offeredCompensation: "Restricted" }));
        }
      }
      return candidate;
    });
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
    await Promise.all([
      recordActivity({
        organizationId: user.organizationId,
        candidateId: id,
        type: "note",
        title: "Candidate profile updated",
        actorName: user.name,
      }),
      auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "update_candidate",
        entityType: "candidate",
        entityId: id,
      }),
    ]);
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: "candidate.updated",
      resourceType: "candidate",
      resourceId: id,
      data: { candidateCode: updated.candidateCode, name: updated.name },
    });
    invalidateOrgCache(user.organizationId);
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
    invalidateOrgCache(user.organizationId);
    return json({ ok: true });
  });
