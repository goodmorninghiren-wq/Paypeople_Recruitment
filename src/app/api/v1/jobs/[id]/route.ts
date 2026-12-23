import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeJob } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "jobs:read", async (p) => {
    const { id } = await ctx.params;
    const job = await db.job.findFirst({
      where: { id, organizationId: p.organizationId },
      include: { _count: { select: { applications: true } } },
    });
    if (!job) throw new ApiError(404, "Job not found");
    return v1Ok({ ...serializeJob(job as unknown as Record<string, unknown>), applicationCount: job._count.applications });
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "jobs:update", async (p) => {
    const { id } = await ctx.params;
    const existing = await db.job.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!existing) throw new ApiError(404, "Job not found");
    const body = await readJson(req);
    const nextStatus = body.status !== undefined ? str(body.status).trim() : existing.status;
    const updated = await db.job.update({
      where: { id },
      data: {
        title: body.title !== undefined ? str(body.title).trim() || existing.title : existing.title,
        status: nextStatus,
        department: body.department !== undefined ? str(body.department).trim() : existing.department,
        location: body.location !== undefined ? str(body.location).trim() : existing.location,
      },
    });
    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: nextStatus === "Closed" && existing.status !== "Closed" ? "job.closed" : "job.updated",
      resourceType: "job",
      resourceId: id,
      data: { jobCode: updated.jobCode, status: updated.status },
    });
    return v1Ok(serializeJob(updated as unknown as Record<string, unknown>));
  });
