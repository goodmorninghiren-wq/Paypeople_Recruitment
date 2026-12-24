import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get("q") || "").trim();
    const source = sp.get("source") || "";
    const recruiterId = sp.get("recruiterId") || "";
    const location = sp.get("location") || "";
    const hasResume = sp.get("hasResume") || "";
    const paginate = sp.get("paginate") === "1";
    const page = Math.max(1, Number(sp.get("page") || 1));
    const pageSize = Math.min(paginate ? 200 : 500, Math.max(1, Number(sp.get("pageSize") || (paginate ? 50 : 250))));

    const cacheKey = `org:${user.organizationId}:candidates:${paginate ? 1 : 0}|${page}|${pageSize}|${source}|${recruiterId}|${location}|${hasResume}|${q}`;

    return cachedJsonResponse(cacheKey, 20, async () => {
      const where: Record<string, unknown> = {
        organizationId: user.organizationId,
        ...(source ? { source } : {}),
        ...(recruiterId ? { assignedRecruiterId: recruiterId } : {}),
        ...(location ? { location: { contains: location, mode: "insensitive" } } : {}),
        ...(hasResume === "with" ? { resume: { not: "" } } : hasResume === "without" ? { resume: "" } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
                { skills: { contains: q, mode: "insensitive" } },
                { candidateCode: { contains: q, mode: "insensitive" } },
                { currentOrg: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      };

      if (!paginate) {
        return db.candidate.findMany({
          where,
          include: {
            assignedRecruiter: { select: { id: true, name: true } },
            _count: { select: { applications: true, documents: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        });
      }

      const [items, total, locRows] = await Promise.all([
        db.candidate.findMany({
          where,
          include: {
            assignedRecruiter: { select: { id: true, name: true } },
            _count: { select: { applications: true, documents: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        db.candidate.count({ where }),
        db.candidate.findMany({
          where: { organizationId: user.organizationId, location: { not: "" } },
          select: { location: true },
          distinct: ["location"],
          take: 100,
        }),
      ]);

      return {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        locations: locRows.map((r) => r.location).filter(Boolean).sort(),
      };
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Candidate name is required");

    const lastCandidates = await db.candidate.findMany({
      where: { organizationId: user.organizationId },
      select: { candidateCode: true },
    });
    const maxNum = lastCandidates.reduce((mx, r) => {
      const m = (r.candidateCode || "").match(/(\d+)$/);
      const n = m ? Number(m[1]) : 0;
      return n > mx ? n : mx;
    }, 0);
    const candidateCode = `CND-${String(maxNum + 1).padStart(4, "0")}`;
    const totalExp = str(body.totalExperience).trim() || str(body.experience).trim();

    const candidate = await db.candidate.create({
      data: {
        organizationId: user.organizationId,
        candidateCode,
        name,
        email: str(body.email).trim().toLowerCase(),
        phone: str(body.phone).trim(),
        altPhone: str(body.altPhone).trim(),
        location: str(body.location).trim(),
        currentOrg: str(body.currentOrg).trim(),
        currentDesignation: str(body.currentDesignation).trim(),
        totalExperience: totalExp,
        relevantExperience: str(body.relevantExperience).trim(),
        experience: totalExp,
        salary: str(body.salary).trim(),
        expectedSalary: str(body.expectedSalary).trim(),
        noticePeriod: str(body.noticePeriod).trim(),
        education: str(body.education).trim(),
        university: str(body.university).trim(),
        graduationYear: str(body.graduationYear).trim(),
        skills: str(body.skills).trim(),
        certifications: str(body.certifications).trim(),
        linkedinUrl: str(body.linkedinUrl).trim(),
        portfolioUrl: str(body.portfolioUrl).trim(),
        dateOfBirth: str(body.dateOfBirth).trim(),
        address: str(body.address).trim(),
        resume: str(body.resume).trim(),
        resumeName: str(body.resumeName).trim(),
        resumeParseStatus: str(body.resume).trim() ? "Completed" : "None",
        source: str(body.source).trim() || "Manual",
        assignedRecruiterId: str(body.assignedRecruiterId).trim() || user.id,
        notes: str(body.notes).trim(),
        tags: str(body.tags).trim(),
        privacyConsent: body.privacyConsent !== false,
        consentAt: new Date(),
      },
      include: { assignedRecruiter: { select: { id: true, name: true } }, _count: { select: { applications: true, documents: true } } },
    });

    await recordActivity({
      organizationId: user.organizationId,
      candidateId: candidate.id,
      type: "created",
      title: "Candidate profile created",
      description: `Added via ${candidate.source}`,
      actorName: user.name,
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_candidate",
      entityType: "candidate",
      entityId: candidate.id,
    });
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: "candidate.created",
      resourceType: "candidate",
      resourceId: candidate.id,
      data: { candidateCode: candidate.candidateCode, name: candidate.name, source: candidate.source },
    });
    invalidateOrgCache(user.organizationId, ["dashboard", "reports"]);
    return json(candidate, 201);
  });
