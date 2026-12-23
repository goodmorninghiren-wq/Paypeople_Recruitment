import { db } from "@/lib/db";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeJoining } from "@/lib/serializers";

export const GET = async (req: Request) =>
  v1Handle(req, "joining:read", async (p) => {
    const items = await db.joiningRecord.findMany({
      where: { organizationId: p.organizationId },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return v1Ok(items.map((j) => serializeJoining(j as unknown as Record<string, unknown>)));
  });
