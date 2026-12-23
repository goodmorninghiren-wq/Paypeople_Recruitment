import { handle, json, requirePermission } from "@/lib/api";
import { cacheInvalidatePrefix, getCacheStats } from "@/lib/cache";

/** GET — Live cache & Redis health statistics (Org Admin / Super Admin) */
export const GET = async (req: Request) =>
  handle(async () => {
    await requirePermission(req, "manage_settings");
    return json(getCacheStats());
  });

/** DELETE — Flush current organisation's cached dashboard & report entries */
export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const removed = await cacheInvalidatePrefix(`org:${user.organizationId}:`);
    return json({ ok: true, clearedKeys: removed, stats: getCacheStats() });
  });
