import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const items = await db.feedbackTemplate.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { interviewType: "asc" },
    });
    return json(items);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Template name is required");
    const item = await db.feedbackTemplate.create({
      data: {
        organizationId: user.organizationId,
        interviewType: str(body.interviewType) || "Technical",
        name,
        fieldsJson: JSON.stringify(Array.isArray(body.fields) ? body.fields : []),
      },
    });
    return json(item, 201);
  });
