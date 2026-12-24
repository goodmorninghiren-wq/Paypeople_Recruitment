import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const candidates = await db.candidate.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, candidateCode: true, name: true, email: true, phone: true, source: true, skills: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });

    const groups: { reason: string; key: string; candidates: typeof candidates }[] = [];
    const byEmail = new Map<string, typeof candidates>();
    const byPhone = new Map<string, typeof candidates>();

    for (const c of candidates) {
      if (c.email) {
        const e = c.email.toLowerCase();
        byEmail.set(e, [...(byEmail.get(e) ?? []), c]);
      }
      const p = c.phone.replace(/\D/g, "");
      if (p.length >= 8) {
        byPhone.set(p, [...(byPhone.get(p) ?? []), c]);
      }
    }

    for (const [key, list] of byEmail.entries()) {
      if (list.length > 1) groups.push({ reason: "Matching email", key, candidates: list });
    }
    for (const [key, list] of byPhone.entries()) {
      if (list.length > 1) groups.push({ reason: "Matching phone", key, candidates: list });
    }

    return json(groups);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const body = await readJson(req);
    const primaryId = str(body.primaryId);
    const duplicateId = str(body.duplicateId);
    if (!primaryId || !duplicateId || primaryId === duplicateId) {
      throw new ApiError(400, "Select two distinct candidates to merge");
    }

    const [primary, dup] = await Promise.all([
      db.candidate.findFirst({ where: { id: primaryId, organizationId: user.organizationId } }),
      db.candidate.findFirst({ where: { id: duplicateId, organizationId: user.organizationId } }),
    ]);
    if (!primary || !dup) throw new ApiError(404, "Candidate not found in your organisation");

    // Re-point applications (skip duplicates on same job)
    const dupApps = await db.application.findMany({ where: { candidateId: dup.id } });
    for (const app of dupApps) {
      const exists = await db.application.findUnique({
        where: { candidateId_jobId: { candidateId: primary.id, jobId: app.jobId } },
      });
      if (!exists) {
        await db.application.update({ where: { id: app.id }, data: { candidateId: primary.id } });
      }
    }
    await db.candidateDocument.updateMany({ where: { candidateId: dup.id }, data: { candidateId: primary.id } });
    await db.offer.updateMany({ where: { candidateId: dup.id }, data: { candidateId: primary.id } });
    await db.joiningRecord.updateMany({ where: { candidateId: dup.id }, data: { candidateId: primary.id } });
    await db.emailLog.updateMany({ where: { candidateId: dup.id }, data: { candidateId: primary.id } });

    const mergedSkills = [...new Set(`${primary.skills},${dup.skills}`.split(",").map((s) => s.trim()).filter(Boolean))].join(", ");
    await db.candidate.update({
      where: { id: primary.id },
      data: {
        email: primary.email || dup.email,
        phone: primary.phone || dup.phone,
        location: primary.location || dup.location,
        currentOrg: primary.currentOrg || dup.currentOrg,
        skills: mergedSkills,
        notes: [primary.notes, dup.notes ? `[Merged from ${dup.name}]: ${dup.notes}` : ""].filter(Boolean).join("\n"),
      },
    });
    await db.candidate.delete({ where: { id: dup.id } });

    await recordActivity({
      organizationId: user.organizationId,
      candidateId: primary.id,
      type: "merged",
      title: "Merged duplicate candidate profile",
      description: `Combined ${dup.name} (${dup.candidateCode || dup.id}) into this record.`,
      actorName: user.name,
    });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "merge_candidates",
      entityType: "candidate",
      entityId: primary.id,
      details: { mergedId: dup.id },
    });
    invalidateOrgCache(user.organizationId);
    return json({ ok: true, primaryId: primary.id });
  });
