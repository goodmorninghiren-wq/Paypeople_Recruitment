import { db } from "@/lib/db";
import { readJson, str, num, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeJob } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  v1Handle(req, "jobs:read", async (p) => {
    const sp = new URL(req.url).searchParams;
    const status = sp.get("status") || "";
    const department = sp.get("department") || "";
    const jobs = await db.job.findMany({
      where: {
        organizationId: p.organizationId,
        ...(status ? { status } : {}),
        ...(department ? { department } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
    return v1Ok(jobs.map((j) => serializeJob(j as unknown as Record<string, unknown>)), { total: jobs.length });
  });

export const POST = async (req: Request) =>
  v1Handle(req, "jobs:create", async (p) => {
    const body = await readJson(req);
    const title = str(body.title).trim();
    if (!title) throw new ApiError(400, "Field 'title' is required");
    const count = await db.job.count({ where: { organizationId: p.organizationId } });
    const job = await db.job.create({
      data: {
        organizationId: p.organizationId,
        jobCode: str(body.jobCode).trim() || `JOB-${new Date().getFullYear()}-${String(count + 1).padStart(3, "0")}`,
        title,
        department: str(body.department).trim(),
        designation: str(body.designation).trim() || title,
        vacancies: Math.max(1, num(body.vacancies, 1)),
        employmentType: str(body.employmentType).trim() || "Full-time",
        location: str(body.location).trim(),
        workMode: str(body.workMode).trim() || "Onsite",
        qualification: str(body.qualification).trim(),
        experience: str(body.experience).trim(),
        skills: Array.isArray(body.skills) ? body.skills.join(", ") : str(body.skills),
        description: str(body.description).trim() || title,
        salary: str(body.salaryRange || body.salary).trim(),
        status: str(body.status).trim() || "Open",
      },
    });
    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: "job.created",
      resourceType: "job",
      resourceId: job.id,
      data: { jobCode: job.jobCode, title: job.title, status: job.status },
    });
    return v1Ok(serializeJob(job as unknown as Record<string, unknown>), undefined, 201);
  });
