import { db } from "@/lib/db";
import { getStorage } from "@/lib/storage";
import { handle, requirePermission, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "download");
    const id = new URL(req.url).searchParams.get("id") || "";
    const doc = await db.candidateDocument.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!doc) throw new ApiError(404, "Document not found");
    const data = await getStorage().read(doc.storageKey);
    if (!data) throw new ApiError(404, "Stored file missing");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${doc.fileName.replace(/"/g, "")}"`,
      },
    });
  });
