import { db } from "@/lib/db";
import { handle, requirePermission } from "@/lib/api";
import { cachedJsonResponse } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    return cachedJsonResponse(`org:${user.organizationId}:developer:audit_logs`, 30, async () => {
      return db.auditLog.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
    });
  });
