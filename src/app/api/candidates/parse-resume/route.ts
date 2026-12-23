import { getStorage } from "@/lib/storage";
import { getResumeParser } from "@/lib/resume-parser";
import { handle, json, requirePermission, ApiError } from "@/lib/api";

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "Resume file is required");
    if (file.size > 10 * 1024 * 1024) throw new ApiError(400, "File exceeds 10 MB limit");

    const ext = file.name.toLowerCase().split(".").pop() || "";
    if (!["pdf", "doc", "docx", "txt"].includes(ext)) {
      throw new ApiError(400, "Only PDF, DOC, DOCX, or TXT files are supported");
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const storageKey = await getStorage().save(`org-${user.organizationId}/resumes`, file.name, buf);
    let parseError: string | null = null;
    let parsed = {
      name: "", email: "", phone: "", skills: "", experience: "", totalExperience: "",
      education: "", currentOrg: "", currentDesignation: "", previousEmployment: "",
      certifications: "", professionalQualifications: "",
    };

    try {
      const parser = getResumeParser();
      const text = await parser.extractText(buf, file.name);
      parsed = parser.parse(text);
    } catch (err) {
      parseError = err instanceof Error ? err.message : "Could not automatically parse resume";
    }

    return json({ resume: storageKey, resumeName: file.name, parsed, parseError });
  });
