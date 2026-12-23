import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeApplication, serializeCandidate } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "candidates:read", async (p) => {
    const { id } = await ctx.params;
    const c = await db.candidate.findFirst({
      where: { id, organizationId: p.organizationId },
      include: { applications: { include: { job: true }, orderBy: { updatedAt: "desc" } } },
    });
    if (!c) throw new ApiError(404, "Candidate not found");
    return v1Ok({
      ...serializeCandidate(c as unknown as Record<string, unknown>),
      applications: c.applications.map((a) => serializeApplication(a as unknown as Record<string, unknown>)),
    });
  });

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  v1Handle(req, "candidates:update", async (p) => {
    const { id } = await ctx.params;
    const existing = await db.candidate.findFirst({ where: { id, organizationId: p.organizationId } });
    if (!existing) throw new ApiError(404, "Candidate not found");

    const body = await readJson(req);
    const updated = await db.candidate.update({
      where: { id },
      data: {
        name: body.name !== undefined ? str(body.name).trim() || existing.name : existing.name,
        email: body.email !== undefined ? str(body.email).trim().toLowerCase() : existing.email,
        phone: body.phone !== undefined ? str(body.phone).trim() : existing.phone,
        location: body.location !== undefined ? str(body.location).trim() : existing.location,
        currentOrg: body.currentOrg !== undefined ? str(body.currentOrg).trim() : existing.currentOrg,
        currentDesignation: body.currentDesignation !== undefined ? str(body.currentDesignation).trim() : existing.currentDesignation,
        skills: body.skills !== undefined ? (Array.isArray(body.skills) ? body.skills.join(", ") : str(body.skills)) : existing.skills,
        notes: body.notes !== undefined ? str(body.notes).trim() : existing.notes,
      },
    });

    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: "candidate.updated",
      resourceType: "candidate",
      resourceId: id,
      data: { candidateCode: updated.candidateCode, name: updated.name },
    });

    return v1Ok(serializeCandidate(updated as unknown as Record<string, unknown>));
  });
