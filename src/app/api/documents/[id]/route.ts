import { db } from "@/lib/db";
import { getStorage } from "@/lib/storage";
import { handle, json, readJson, recordActivity, requirePermission, str, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.candidateDocument.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Document not found");

    const body = await readJson(req);
    const verificationStatus = body.verificationStatus !== undefined ? str(body.verificationStatus) : existing.verificationStatus;
    const updated = await db.candidateDocument.update({
      where: { id },
      data: {
        verificationStatus,
        remarks: body.remarks !== undefined ? str(body.remarks).trim() : existing.remarks,
        verifiedByName: ["Verified", "Rejected"].includes(verificationStatus) ? user.name : existing.verifiedByName,
        verifiedAt: ["Verified", "Rejected"].includes(verificationStatus) ? new Date() : existing.verifiedAt,
      },
    });
    await recordActivity({
      organizationId: user.organizationId,
      candidateId: existing.candidateId,
      type: "document",
      title: `Document ${verificationStatus}: ${existing.category}`,
      description: existing.fileName,
      actorName: user.name,
    });
    invalidateOrgCache(user.organizationId);
    return json(updated);
  });

export const DELETE = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const { id } = await ctx.params;
    const existing = await db.candidateDocument.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Document not found");
    await getStorage().delete(existing.storageKey);
    await db.candidateDocument.delete({ where: { id } });
    invalidateOrgCache(user.organizationId);
    return json({ ok: true });
  });
