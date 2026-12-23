import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeCandidate } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  v1Handle(req, "candidates:read", async (p) => {
    const sp = new URL(req.url).searchParams;
    const q = (sp.get("q") || "").trim();
    const source = sp.get("source") || "";
    const page = Math.max(1, Number(sp.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize") || 25)));

    const where: Record<string, unknown> = {
      organizationId: p.organizationId,
      ...(source ? { source } : {}),
      ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { skills: { contains: q } }] } : {}),
    };

    const [items, total] = await Promise.all([
      db.candidate.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
      db.candidate.count({ where }),
    ]);

    return v1Ok(
      items.map((c) => serializeCandidate(c as unknown as Record<string, unknown>)),
      { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
    );
  });

export const POST = async (req: Request) =>
  v1Handle(req, "candidates:create", async (p) => {
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Field 'name' is required");

    const count = await db.candidate.count({ where: { organizationId: p.organizationId } });
    const skills = Array.isArray(body.skills) ? body.skills.join(", ") : str(body.skills);
    const totalExp = str(body.totalExperience).trim() || str(body.experience).trim();

    const candidate = await db.candidate.create({
      data: {
        organizationId: p.organizationId,
        candidateCode: `CND-${String(count + 1).padStart(4, "0")}`,
        name,
        email: str(body.email).trim().toLowerCase(),
        phone: str(body.phone).trim(),
        location: str(body.location).trim(),
        currentOrg: str(body.currentOrg).trim(),
        currentDesignation: str(body.currentDesignation).trim(),
        totalExperience: totalExp,
        experience: totalExp,
        education: str(body.education).trim(),
        skills,
        source: str(body.source).trim() || p.callingApp || "External API",
        notes: str(body.notes).trim(),
        privacyConsent: body.privacyConsent !== false,
        consentAt: new Date(),
      },
    });

    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: "candidate.created",
      resourceType: "candidate",
      resourceId: candidate.id,
      data: { candidateCode: candidate.candidateCode, name: candidate.name, source: candidate.source },
    });

    return v1Ok(serializeCandidate(candidate as unknown as Record<string, unknown>), undefined, 201);
  });
