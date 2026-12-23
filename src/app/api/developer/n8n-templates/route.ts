import { getN8nTemplates } from "@/lib/n8n-templates";
import { handle, json, requirePermission } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    await requirePermission(req, "manage_integrations");
    const origin = new URL(req.url).origin;
    return json(getN8nTemplates(origin));
  });
