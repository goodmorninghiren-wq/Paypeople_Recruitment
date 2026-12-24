import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cacheGet, cacheSet, cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

const CANDIDATE_LIST_SELECT = {
  id: true,
  candidateCode: true,
  name: true,
  email: true,
  phone: true,
  location: true,
  currentOrg: true,
  currentDesignation: true,
  totalExperience: true,
  experience: true,
  skills: true,
  source: true,
  resumeName: true,
  resumeParseStatus: true,
  appliedAt: true,
  createdAt: true,
  updatedAt: true,
  assignedRecruiterId: true,
  assignedRecruiter: { select: { id: true, name: true } },
  _count: { select: { applications: true, documents: true } },
} as const;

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

    return cachedJsonResponse(cacheKey, 30, async () => {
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
          select: CANDIDATE_LIST_SELECT,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        });
      }

      // Cache org-wide distinct location dropdown separately for 120s instead of rescanning on every search/page change
      const locCacheKey = `org:${user.organizationId}:meta:cand_locations`;
      const cachedLocs = await cacheGet<string[]>(locCacheKey);

      const [items, total, locRows] = await Promise.all([
        db.candidate.findMany({
          where,
          select: CANDIDATE_LIST_SELECT,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        db.candidate.count({ where }),
        cachedLocs.hit
          ? Promise.resolve(null)
          : db.candidate.findMany({
              where: { organizationId: user.organizationId, location: { not: "" } },
              select: { location: true },
              distinct: ["location"],
              take: 100,
            }),
      ]);

      let locations = cachedLocs.value ?? [];
      if (locRows) {
        locations = locRows.map((r) => r.location).filter(Boolean).sort();
        void cacheSet(locCacheKey, locations, 120);
      }

      return {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        locations,
      };
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Candidate name is required");

    // O(1) candidateCode generation instead of full-table scan
    const [latest, totalCount] = await Promise.all([
      db.candidate.findFirst({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: "desc" },
        select: { candidateCode: true },
      }),
      db.candidate.count({ where: { organizationId: user.organizationId } }),
    ]);
    const latestMatch = (latest?.candidateCode || "").match(/(\d+)$/);
    const nextNum = Math.max(totalCount + 1, (latestMatch ? Number(latestMatch[1]) : 0) + 1);
    const candidateCode = `CND-${String(nextNum).padStart(4, "0")}`;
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
      select: CANDIDATE_LIST_SELECT,
    });

    await Promise.all([
      recordActivity({
        organizationId: user.organizationId,
        candidateId: candidate.id,
        type: "created",
        title: "Candidate profile created",
        description: `Added via ${candidate.source}`,
        actorName: user.name,
      }),
      auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "create_candidate",
        entityType: "candidate",
        entityId: candidate.id,
      }),
    ]);
    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: "candidate.created",
      resourceType: "candidate",
      resourceId: candidate.id,
      data: { candidateCode: candidate.candidateCode, name: candidate.name, source: candidate.source },
    });
    invalidateOrgCache(user.organizationId);
    return json(candidate, 201);
  });
