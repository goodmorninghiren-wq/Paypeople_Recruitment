import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeOffer } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "offers:read", async (p) => {
    const { id } = await ctx.params;
    const o = await db.offer.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!o) throw new ApiError(404, "Offer not found");
    return v1Ok(serializeOffer(o as unknown as Record<string, unknown>, p.scopes.includes("offers:create")));
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "offers:create", async (p) => {
    const { id } = await ctx.params;
    const existing = await db.offer.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!existing) throw new ApiError(404, "Offer not found");
    const body = await readJson(req);
    const nextStatus = body.status !== undefined ? str(body.status) : existing.status;
    const updated = await db.offer.update({ where: { id }, data: { status: nextStatus } });
    const eventMap: Record<string, string> = { Released: "offer.sent", Accepted: "offer.accepted", Rejected: "offer.rejected", Expired: "offer.expired" };
    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: eventMap[nextStatus] || "offer.created",
      resourceType: "offer",
      resourceId: id,
      data: { status: nextStatus, version: updated.version },
    });
    return v1Ok(serializeOffer(updated as unknown as Record<string, unknown>, true));
  });
