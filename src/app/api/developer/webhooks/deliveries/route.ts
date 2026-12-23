import { db } from "@/lib/db";
import { deliverWebhook, emitWebhookEvent } from "@/lib/webhooks";
import { handle, json, readJson, requirePermission, str, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const deliveries = await db.webhookDelivery.findMany({
      where: { organizationId: user.organizationId },
      include: { endpoint: { select: { name: true, url: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    return json(deliveries);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);

    if (body.action === "retry") {
      const id = str(body.deliveryId);
      const delivery = await db.webhookDelivery.findFirst({ where: { id, organizationId: user.organizationId } });
      if (!delivery) throw new ApiError(404, "Delivery not found");
      const res = await deliverWebhook(id);
      return json(res);
    }

    if (body.action === "ping") {
      await emitWebhookEvent({
        organizationId: user.organizationId,
        eventName: "candidate.created",
        resourceType: "candidate",
        resourceId: "test_ping",
        data: { test: true, message: "Ping from paypeople recruitment Developer Portal" },
      });
      return json({ ok: true, message: "Test webhook queued for all matching active endpoints." });
    }

    throw new ApiError(400, "Unknown action");
  });
