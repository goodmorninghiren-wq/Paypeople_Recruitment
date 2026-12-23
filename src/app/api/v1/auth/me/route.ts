import { db } from "@/lib/db";
import { v1Handle, v1Ok } from "@/lib/api-keys";

export const GET = async (req: Request) =>
  v1Handle(req, undefined, async (p) => {
    const org = await db.organization.findUnique({
      where: { id: p.organizationId },
      select: { id: true, name: true, slug: true, industry: true, timezone: true },
    });
    return v1Ok({
      authType: p.type,
      callingApp: p.callingApp,
      scopes: p.scopes,
      organization: org,
    });
  });
