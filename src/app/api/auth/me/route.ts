import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, str, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return json(user);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Name is required");
    await db.user.update({ where: { id: user.id }, data: { name } });
    return json({ ...user, name });
  });
