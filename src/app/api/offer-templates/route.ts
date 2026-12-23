import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const items = await db.offerTemplate.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
    });
    return json(items);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_settings");
    const body = await readJson(req);
    const name = str(body.name).trim();
    const bodyHtml = str(body.bodyHtml).trim();
    if (!name || !bodyHtml) throw new ApiError(400, "Name and template content are required");
    const item = await db.offerTemplate.create({
      data: {
        organizationId: user.organizationId,
        name,
        designation: str(body.designation).trim(),
        bodyHtml,
        employmentTerms: str(body.employmentTerms).trim(),
        isDefault: Boolean(body.isDefault),
      },
    });
    return json(item, 201);
  });
