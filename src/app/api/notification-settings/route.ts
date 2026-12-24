import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, num } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:notification_settings`, 120, async () => {
      return db.notificationSetting.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { eventType: "asc" },
      });
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const eventType = str(body.eventType);
    const updated = await db.notificationSetting.upsert({
      where: { organizationId_eventType: { organizationId: user.organizationId, eventType } },
      update: {
        inAppEnabled: typeof body.inAppEnabled === "boolean" ? body.inAppEnabled : undefined,
        emailEnabled: typeof body.emailEnabled === "boolean" ? body.emailEnabled : undefined,
        whatsappEnabled: typeof body.whatsappEnabled === "boolean" ? body.whatsappEnabled : undefined,
        reminderHours: body.reminderHours !== undefined ? num(body.reminderHours, 24) : undefined,
      },
      create: {
        organizationId: user.organizationId,
        eventType,
        inAppEnabled: body.inAppEnabled !== false,
        emailEnabled: body.emailEnabled !== false,
        whatsappEnabled: Boolean(body.whatsappEnabled),
        reminderHours: num(body.reminderHours, 24),
      },
    });
    invalidateOrgCache(user.organizationId, ["meta"]);
    return json(updated);
  });
