import { db } from "@/lib/db";
import { handle, json, requirePermission } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const sp = new URL(req.url).searchParams;
    const channel = sp.get("channel") || "";
    const status = sp.get("status") || "";

    const where: Record<string, unknown> = {
      organizationId: user.organizationId,
      ...(channel ? { channel } : {}),
      ...(status === "error" ? { statusCode: { gte: 400 } } : status === "ok" ? { statusCode: { lt: 400, gt: 0 } } : {}),
    };

    const logs = await db.integrationLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return json(logs);
  });
