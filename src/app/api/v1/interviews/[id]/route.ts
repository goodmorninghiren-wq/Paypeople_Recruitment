import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeInterview } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "interviews:read", async (p) => {
    const { id } = await ctx.params;
    const item = await db.interview.findFirst({
      where: { id, organizationId: p.organizationId },
      include: { feedbacks: true },
    });
    if (!item) throw new ApiError(404, "Interview not found");
    return v1Ok({ ...serializeInterview(item as unknown as Record<string, unknown>), feedbacks: item.feedbacks });
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "interviews:create", async (p) => {
    const { id } = await ctx.params;
    const existing = await db.interview.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!existing) throw new ApiError(404, "Interview not found");
    const body = await readJson(req);
    const nextStatus = body.status !== undefined ? str(body.status) : existing.status;
    const updated = await db.interview.update({
      where: { id },
      data: {
        date: body.date !== undefined ? str(body.date) : existing.date,
        time: body.time !== undefined ? str(body.time) : existing.time,
        status: nextStatus,
      },
    });
    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: nextStatus === "Cancelled" ? "interview.cancelled" : nextStatus === "Completed" ? "interview.completed" : "interview.updated",
      resourceType: "interview",
      resourceId: id,
      data: { status: nextStatus, date: updated.date, time: updated.time },
    });
    return v1Ok(serializeInterview(updated as unknown as Record<string, unknown>));
  });
