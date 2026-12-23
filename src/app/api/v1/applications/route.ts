import { db } from "@/lib/db";
import { statusForStage } from "@/lib/constants";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeApplication } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  v1Handle(req, "applications:read", async (p) => {
    const sp = new URL(req.url).searchParams;
    const apps = await db.application.findMany({
      where: {
        organizationId: p.organizationId,
        ...(sp.get("jobId") ? { jobId: sp.get("jobId")! } : {}),
        ...(sp.get("candidateId") ? { candidateId: sp.get("candidateId")! } : {}),
        ...(sp.get("stage") ? { stage: sp.get("stage")! } : {}),
      },
      include: {
        candidate: { select: { id: true, name: true, email: true } },
        job: { select: { id: true, jobCode: true, title: true, department: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return v1Ok(apps.map((a) => serializeApplication(a as unknown as Record<string, unknown>)), { total: apps.length });
  });

export const POST = async (req: Request) =>
  v1Handle(req, "applications:update", async (p) => {
    const body = await readJson(req);
    const candidateId = str(body.candidateId);
    const jobId = str(body.jobId);
    const stage = str(body.stage).trim() || "Application Received";
    if (!candidateId || !jobId) throw new ApiError(400, "candidateId and jobId are required");

    const [cand, job] = await Promise.all([
      db.candidate.findFirst({ where: { id: candidateId, organizationId: p.organizationId } }),
      db.job.findFirst({ where: { id: jobId, organizationId: p.organizationId } }),
    ]);
    if (!cand || !job) throw new ApiError(404, "Candidate or Job not found in your organisation");

    const app = await db.application.create({
      data: {
        organizationId: p.organizationId,
        candidateId,
        jobId,
        stage,
        status: statusForStage(stage),
        source: cand.source || p.callingApp || "External API",
        history: { create: [{ previousStage: "", newStage: stage, changedByName: p.actorName }] },
      },
      include: { candidate: true, job: true },
    });

    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: "application.created",
      resourceType: "application",
      resourceId: app.id,
      data: { candidateId, jobId, stage },
    });

    return v1Ok(serializeApplication(app as unknown as Record<string, unknown>), undefined, 201);
  });
