import { db } from "@/lib/db";
import { getStorage } from "@/lib/storage";
import { handle, json, recordActivity, requireAuth, requirePermission, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

const ALLOWED_EXTS = new Set(["pdf", "doc", "docx", "png", "jpg", "jpeg", "webp", "txt"]);
const MAX_BYTES = 10 * 1024 * 1024;

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const candidateId = sp.get("candidateId") || "";
    const category = sp.get("category") || "";
    return cachedJsonResponse(`org:${user.organizationId}:documents:${candidateId}|${category}`, 30, async () => {
      return db.candidateDocument.findMany({
        where: {
          organizationId: user.organizationId,
          ...(candidateId ? { candidateId } : {}),
          ...(category ? { category } : {}),
        },
        include: {
          candidate: { select: { id: true, candidateCode: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const form = await req.formData();
    const candidateId = String(form.get("candidateId") || "");
    const category = String(form.get("category") || "Other Recruitment Documents");
    const remarks = String(form.get("remarks") || "");
    const file = form.get("file");

    if (!candidateId || !(file instanceof File)) {
      throw new ApiError(400, "Candidate and file are required");
    }
    const candidate = await db.candidate.findFirst({ where: { id: candidateId, organizationId: user.organizationId } });
    if (!candidate) throw new ApiError(404, "Candidate not found");

    const ext = file.name.toLowerCase().split(".").pop() || "";
    if (!ALLOWED_EXTS.has(ext)) {
      throw new ApiError(400, `Unsupported file type .${ext}. Allowed: pdf, doc, docx, png, jpg, jpeg, webp, txt`);
    }
    if (file.size > MAX_BYTES) {
      throw new ApiError(400, "File exceeds 10 MB limit");
    }

    const storage = getStorage();
    const buf = Buffer.from(await file.arrayBuffer());
    const storageKey = await storage.save(`org-${user.organizationId}/docs/${candidateId}`, file.name, buf);
    const prevCount = await db.candidateDocument.count({
      where: { organizationId: user.organizationId, candidateId, category },
    });

    const doc = await db.candidateDocument.create({
      data: {
        organizationId: user.organizationId,
        candidateId,
        category,
        fileName: file.name,
        storageKey,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
        remarks,
        version: prevCount + 1,
        uploadedByName: user.name,
      },
      include: { candidate: { select: { id: true, name: true } } },
    });

    await recordActivity({
      organizationId: user.organizationId,
      candidateId,
      type: "document",
      title: `Uploaded ${category}`,
      description: file.name,
      actorName: user.name,
    });
    invalidateOrgCache(user.organizationId);
    return json(doc, 201);
  });
