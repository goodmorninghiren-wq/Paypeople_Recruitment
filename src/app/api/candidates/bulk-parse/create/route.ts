import { db } from "@/lib/db";
import { handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const parseJobId = str(body.parseJobId);
    if (!parseJobId) throw new ApiError(400, "parseJobId is required");

    const job = await db.resumeParseJob.findFirst({
      where: { id: parseJobId, organizationId: user.organizationId },
    });
    if (!job) throw new ApiError(404, "Parse job not found");
    if (job.candidateId) {
      return json({ ok: true, candidateId: job.candidateId, alreadyCreated: true });
    }

    let parsed: Record<string, string> = {};
    try {
      parsed = JSON.parse(job.extractedJson || "{}");
    } catch {
      parsed = {};
    }

    const count = await db.candidate.count({ where: { organizationId: user.organizationId } });
    const candidate = await db.candidate.create({
      data: {
        organizationId: user.organizationId,
        candidateCode: `CND-${String(count + 1).padStart(4, "0")}`,
        name: parsed.name || job.fileName.replace(/\.[^.]+$/, ""),
        email: (parsed.email || "").toLowerCase(),
        phone: parsed.phone || "",
        skills: parsed.skills || "",
        totalExperience: parsed.totalExperience || parsed.experience || "",
        experience: parsed.totalExperience || parsed.experience || "",
        education: parsed.education || "",
        currentOrg: parsed.currentOrg || "",
        currentDesignation: parsed.currentDesignation || "",
        certifications: parsed.certifications || "",
        resume: job.storageKey,
        resumeName: job.fileName,
        resumeParseStatus: "Completed",
        source: "Import",
        assignedRecruiterId: user.id,
        privacyConsent: true,
        consentAt: new Date(),
      },
    });

    await db.resumeParseJob.update({
      where: { id: job.id },
      data: { candidateId: candidate.id },
    });
    await recordActivity({
      organizationId: user.organizationId,
      candidateId: candidate.id,
      type: "created",
      title: "Created from bulk resume parser",
      description: job.fileName,
      actorName: user.name,
    });
    invalidateOrgCache(user.organizationId);
    return json({ ok: true, candidateId: candidate.id, name: candidate.name }, 201);
  });
