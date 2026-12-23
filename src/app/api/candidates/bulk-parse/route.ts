import { db } from "@/lib/db";
import { getStorage } from "@/lib/storage";
import { getResumeParser } from "@/lib/resume-parser";
import { handle, json, requireAuth, requirePermission, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const jobs = await db.resumeParseJob.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    return json(jobs);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (files.length === 0) throw new ApiError(400, "Upload at least one resume file (PDF/DOC/DOCX)");

    const storage = getStorage();
    const parser = getResumeParser();
    const created: { id: string; fileName: string; status: string }[] = [];

    for (const file of files.slice(0, 20)) {
      const ext = file.name.toLowerCase().split(".").pop() || "";
      if (!["pdf", "doc", "docx", "txt"].includes(ext)) continue;
      if (file.size > 10 * 1024 * 1024) continue;
      const buf = Buffer.from(await file.arrayBuffer());
      const key = await storage.save(`org-${user.organizationId}/bulk`, file.name, buf);
      const job = await db.resumeParseJob.create({
        data: {
          organizationId: user.organizationId,
          fileName: file.name,
          storageKey: key,
          fileSize: file.size,
          status: "Pending",
          uploadedByName: user.name,
        },
      });
      created.push({ id: job.id, fileName: job.fileName, status: job.status });

      // Asynchronous background extraction (non-blocking)
      void (async () => {
        try {
          await db.resumeParseJob.update({ where: { id: job.id }, data: { status: "Processing" } });
          const text = await parser.extractText(buf, file.name);
          const parsed = parser.parse(text);
          await db.resumeParseJob.update({
            where: { id: job.id },
            data: { status: "Completed", extractedJson: JSON.stringify(parsed) },
          });
        } catch (err) {
          await db.resumeParseJob.update({
            where: { id: job.id },
            data: { status: "Failed", errorMessage: err instanceof Error ? err.message : "Parse failed" },
          });
        }
      })();
    }

    return json({ queued: created.length, jobs: created }, 202);
  });
