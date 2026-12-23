import { db } from "@/lib/db";
import { statusForStage } from "@/lib/constants";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeApplication } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "applications:read", async (p) => {
    const { id } = await ctx.params;
    const app = await db.application.findFirst({
      where: { id, organizationId: p.organizationId },
      include: { candidate: true, job: true, history: { orderBy: { changedAt: "desc" } } },
    });
    if (!app) throw new ApiError(404, "Application not found");
    return v1Ok({ ...serializeApplication(app as unknown as Record<string, unknown>), history: app.history });
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "applications:update", async (p) => {
    const { id } = await ctx.params;
    const existing = await db.application.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!existing) throw new ApiError(404, "Application not found");
    const body = await readJson(req);
    const nextStage = body.stage !== undefined ? str(body.stage).trim() : existing.stage;
    const updated = await db.application.update({
      where: { id },
      data: {
        stage: nextStage,
        status: statusForStage(nextStage),
        recruiterRemarks: body.recruiterRemarks !== undefined ? str(body.recruiterRemarks) : existing.recruiterRemarks,
      },
      include: { candidate: true, job: true },
    });
    if (nextStage !== existing.stage) {
      await db.applicationHistory.create({
        data: { applicationId: id, previousStage: existing.stage, newStage: nextStage, changedByName: p.actorName },
      });
      const eventName =
        nextStage === "Shortlisted" ? "application.shortlisted"
        : nextStage === "Rejected" ? "application.rejected"
        : nextStage === "Joined" ? "candidate.joined"
        : "application.stage_changed";
      void emitWebhookEvent({
        organizationId: p.organizationId,
        eventName,
        resourceType: "application",
        resourceId: id,
        data: { previousStage: existing.stage, newStage: nextStage, candidateId: existing.candidateId, jobId: existing.jobId },
      });
    }
    return v1Ok(serializeApplication(updated as unknown as Record<string, unknown>));
  });
