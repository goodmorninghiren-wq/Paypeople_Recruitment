import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, str } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const items = await db.notification.findMany({
      where: {
        organizationId: user.organizationId,
        OR: [{ userId: null }, { userId: user.id }],
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    const unread = items.filter((n) => !n.isRead).length;
    return json({ items, unread });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const body = await readJson(req);
    if (body.markAllRead) {
      await db.notification.updateMany({
        where: { organizationId: user.organizationId, isRead: false },
        data: { isRead: true },
      });
      return json({ ok: true });
    }
    const id = str(body.id);
    if (id) {
      await db.notification.updateMany({
        where: { id, organizationId: user.organizationId },
        data: { isRead: true },
      });
    }
    return json({ ok: true });
  });
