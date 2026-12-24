import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:meta:feedback_templates`, 120, async () => {
      return db.feedbackTemplate.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { interviewType: "asc" },
      });
    });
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
    invalidateOrgCache(user.organizationId, ["meta"]);
    return json(item, 201);
  });
