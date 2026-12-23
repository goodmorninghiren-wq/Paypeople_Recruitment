import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeJoining } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "joining:read", async (p) => {
    const { id } = await ctx.params;
    const item = await db.joiningRecord.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!item) throw new ApiError(404, "Joining record not found");
    return v1Ok(serializeJoining(item as unknown as Record<string, unknown>));
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "joining:read", async (p) => {
    const { id } = await ctx.params;
    const existing = await db.joiningRecord.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!existing) throw new ApiError(404, "Joining record not found");
    const body = await readJson(req);
    const nextStatus = body.status !== undefined ? str(body.status) : existing.status;
    const updated = await db.joiningRecord.update({
      where: { id },
      data: {
        confirmedJoiningDate: body.confirmedJoiningDate !== undefined ? str(body.confirmedJoiningDate) : existing.confirmedJoiningDate,
        status: nextStatus,
      },
    });
    if (nextStatus === "Joining Confirmed") {
      void emitWebhookEvent({ organizationId: p.organizationId, eventName: "joining.confirmed", resourceType: "joining", resourceId: id, data: { status: nextStatus } });
    } else if (nextStatus === "Joined") {
      void emitWebhookEvent({ organizationId: p.organizationId, eventName: "candidate.joined", resourceType: "joining", resourceId: id, data: { status: nextStatus } });
    } else if (nextStatus === "Did Not Join") {
      void emitWebhookEvent({ organizationId: p.organizationId, eventName: "candidate.did_not_join", resourceType: "joining", resourceId: id, data: { status: nextStatus } });
    }
    return v1Ok(serializeJoining(updated as unknown as Record<string, unknown>));
  });
