import { db } from "@/lib/db";
import { statusForStage } from "@/lib/constants";
import { createNotification, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const jobId = sp.get("jobId") || "";
    const candidateId = sp.get("candidateId") || "";
    const stage = sp.get("stage") || "";
    const compact = sp.get("compact") === "1";
    const cacheKey = `org:${user.organizationId}:applications:${compact ? "compact" : "full"}|${jobId}|${candidateId}|${stage}`;

    return cachedJsonResponse(cacheKey, 25, async () => {
      const where = {
        organizationId: user.organizationId,
        ...(jobId ? { jobId } : {}),
        ...(candidateId ? { candidateId } : {}),
        ...(stage ? { stage } : {}),
      };

      if (compact) {
        return db.application.findMany({
          where,
          select: {
            id: true,
            candidateId: true,
            jobId: true,
            stage: true,
            status: true,
            source: true,
            appliedAt: true,
            updatedAt: true,
            candidate: {
              select: { id: true, candidateCode: true, name: true, email: true },
            },
            job: {
              select: { id: true, jobCode: true, title: true, department: true },
            },
          },
          orderBy: { updatedAt: "desc" },
        });
      }

      return db.application.findMany({
        where,
        include: {
          candidate: {
            select: {
              id: true, candidateCode: true, name: true, email: true, phone: true,
              skills: true, experience: true, totalExperience: true, location: true,
              resume: true, resumeName: true, source: true,
            },
          },
          job: {
            select: { id: true, jobCode: true, title: true, department: true, location: true, employmentType: true, status: true },
          },
          history: { orderBy: { changedAt: "desc" }, take: 10 },
          interviews: { orderBy: { date: "desc" }, take: 3 },
        },
        orderBy: { updatedAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const candidateId = str(body.candidateId);
    const jobId = str(body.jobId);
    if (!candidateId || !jobId) throw new ApiError(400, "Candidate and Job are required");

    const [candidate, job] = await Promise.all([
      db.candidate.findFirst({ where: { id: candidateId, organizationId: user.organizationId } }),
      db.job.findFirst({ where: { id: jobId, organizationId: user.organizationId } }),
    ]);
    if (!candidate || !job) throw new ApiError(404, "Candidate or Job not found in your organisation");

    const existing = await db.application.findUnique({ where: { candidateId_jobId: { candidateId, jobId } } });
    if (existing) throw new ApiError(409, "Candidate has already applied for this position");

    const initialStage = str(body.stage).trim() || "Application Received";
    const app = await db.application.create({
      data: {
        organizationId: user.organizationId,
        candidateId,
        jobId,
        stage: initialStage,
        status: statusForStage(initialStage),
        source: candidate.source || "Manual",
        recruiterRemarks: str(body.recruiterRemarks).trim(),
        history: {
          create: [{ previousStage: "", newStage: initialStage, changedById: user.id, changedByName: user.name }],
        },
      },
      include: { candidate: true, job: true },
    });

    void Promise.allSettled([
      recordActivity({
        organizationId: user.organizationId,
        candidateId,
        applicationId: app.id,
        type: "stage_change",
        title: `Applied for ${job.title}`,
        description: `Added to stage: ${initialStage}`,
        actorName: user.name,
      }),
      createNotification({
        organizationId: user.organizationId,
        eventType: "new_application",
        title: "New Application",
        message: `${candidate.name} applied for ${job.title}.`,
        linkView: "candidate-detail",
        linkId: candidate.id,
      }),
      emitWebhookEvent({
        organizationId: user.organizationId,
        eventName: "application.created",
        resourceType: "application",
        resourceId: app.id,
        data: { candidateId, jobId, stage: initialStage },
      }),
    ]);
    invalidateOrgCache(user.organizationId);
    return json(app, 201);
  });
