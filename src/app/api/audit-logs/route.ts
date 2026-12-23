import { db } from "@/lib/db";
import { handle, json, requirePermission } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const logs = await db.auditLog.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return json(logs);
  });
