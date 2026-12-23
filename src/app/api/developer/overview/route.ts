import { db } from "@/lib/db";
import { handle, json, requirePermission } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const orgId = user.organizationId;

    const [keys, webhooks, deliveries, apiLogs, aiLogs, recentLogs, integrations] = await Promise.all([
      db.apiKey.findMany({ where: { organizationId: orgId }, select: { status: true } }),
      db.webhookEndpoint.findMany({ where: { organizationId: orgId }, select: { isActive: true } }),
      db.webhookDelivery.findMany({ where: { organizationId: orgId }, select: { status: true } }),
      db.integrationLog.findMany({ where: { organizationId: orgId, channel: "api_v1" }, select: { statusCode: true } }),
      db.aiUsageLog.findMany({ where: { organizationId: orgId }, select: { inputTokens: true, outputTokens: true, status: true } }),
      db.integrationLog.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" }, take: 15 }),
      db.integrationConfig.findMany({
        where: { organizationId: orgId },
        select: { provider: true, enabled: true, connectionStatus: true, lastSyncAt: true },
      }),
    ]);

    const totalRequests = apiLogs.length;
    const errorRequests = apiLogs.filter((l) => l.statusCode >= 400).length;

    return json({
      stats: {
        totalApiKeys: keys.length,
        activeApiKeys: keys.filter((k) => k.status === "Active").length,
        revokedApiKeys: keys.filter((k) => k.status === "Revoked").length,
        connectedApps: integrations.filter((i) => i.connectionStatus === "Connected").length,
        webhookEndpoints: webhooks.length,
        activeWebhooks: webhooks.filter((w) => w.isActive).length,
        deliveriesSucceeded: deliveries.filter((d) => d.status === "Delivered").length,
        deliveriesFailed: deliveries.filter((d) => d.status === "Failed" || d.status === "Dead Letter").length,
        apiRequestVolume: totalRequests,
        apiErrorRate: totalRequests ? Math.round((errorRequests / totalRequests) * 100) : 0,
        claudeRequests: aiLogs.length,
        claudeTokens: aiLogs.reduce((acc, l) => acc + l.inputTokens + l.outputTokens, 0),
      },
      integrations,
      recentLogs,
    });
  });
