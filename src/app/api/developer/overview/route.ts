import { db } from "@/lib/db";
import { handle, requirePermission } from "@/lib/api";
import { cachedJsonResponse } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const orgId = user.organizationId;

    return cachedJsonResponse(`org:${orgId}:developer:overview`, 25, async () => {
      const [keyGroups, whGroups, delGroups, totalRequests, errorRequests, aiAgg, recentLogs, integrations] = await Promise.all([
        db.apiKey.groupBy({ by: ["status"], where: { organizationId: orgId }, _count: { _all: true } }),
        db.webhookEndpoint.groupBy({ by: ["isActive"], where: { organizationId: orgId }, _count: { _all: true } }),
        db.webhookDelivery.groupBy({ by: ["status"], where: { organizationId: orgId }, _count: { _all: true } }),
        db.integrationLog.count({ where: { organizationId: orgId, channel: "api_v1" } }),
        db.integrationLog.count({ where: { organizationId: orgId, channel: "api_v1", statusCode: { gte: 400 } } }),
        db.aiUsageLog.aggregate({
          where: { organizationId: orgId },
          _count: { _all: true },
          _sum: { inputTokens: true, outputTokens: true },
        }),
        db.integrationLog.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" }, take: 15 }),
        db.integrationConfig.findMany({
          where: { organizationId: orgId },
          select: { provider: true, enabled: true, connectionStatus: true, lastSyncAt: true },
        }),
      ]);

      const countKey = (st: string) => keyGroups.find((g) => g.status === st)?._count._all ?? 0;
      const totalKeys = keyGroups.reduce((s, g) => s + g._count._all, 0);
      const totalWebhooks = whGroups.reduce((s, g) => s + g._count._all, 0);
      const activeWebhooks = whGroups.find((g) => g.isActive)?._count._all ?? 0;
      const deliveriesSucceeded = delGroups.find((g) => g.status === "Delivered")?._count._all ?? 0;
      const deliveriesFailed = delGroups
        .filter((g) => g.status === "Failed" || g.status === "Dead Letter")
        .reduce((s, g) => s + g._count._all, 0);

      return {
        stats: {
          totalApiKeys: totalKeys,
          activeApiKeys: countKey("Active"),
          revokedApiKeys: countKey("Revoked"),
          connectedApps: integrations.filter((i) => i.connectionStatus === "Connected").length,
          webhookEndpoints: totalWebhooks,
          activeWebhooks,
          deliveriesSucceeded,
          deliveriesFailed,
          apiRequestVolume: totalRequests,
          apiErrorRate: totalRequests ? Math.round((errorRequests / totalRequests) * 100) : 0,
          claudeRequests: aiAgg._count._all,
          claudeTokens: (aiAgg._sum.inputTokens ?? 0) + (aiAgg._sum.outputTokens ?? 0),
        },
        integrations,
        recentLogs,
      };
    });
  });
