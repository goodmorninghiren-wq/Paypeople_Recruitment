import { db } from "@/lib/db";
import { readJson, str, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeOffer } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  v1Handle(req, "offers:read", async (p) => {
    const items = await db.offer.findMany({
      where: { organizationId: p.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const includeComp = p.scopes.includes("offers:create") || p.type === "session";
    return v1Ok(items.map((o) => serializeOffer(o as unknown as Record<string, unknown>, includeComp)));
  });

export const POST = async (req: Request) =>
  v1Handle(req, "offers:create", async (p) => {
    const body = await readJson(req);
    const applicationId = str(body.applicationId);
    const app = await db.application.findFirst({ where: { id: applicationId, organizationId: p.organizationId }, include: { job: true } });
    if (!app) throw new ApiError(404, "Application not found");
    const count = await db.offer.count({ where: { applicationId } });
    const offer = await db.offer.create({
      data: {
        organizationId: p.organizationId,
        applicationId,
        candidateId: app.candidateId,
        jobId: app.jobId,
        version: count + 1,
        designation: str(body.designation).trim() || app.job.designation || app.job.title,
        offeredCompensation: str(body.offeredCompensation).trim() || "TBD",
        currency: str(body.currency).trim() || "INR",
        joiningDate: str(body.joiningDate).trim(),
        reportingManager: str(body.reportingManager).trim(),
        status: str(body.status).trim() || "Draft",
      },
    });
    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: "offer.created",
      resourceType: "offer",
      resourceId: offer.id,
      data: { applicationId, version: offer.version, status: offer.status },
    });
    return v1Ok(serializeOffer(offer as unknown as Record<string, unknown>, true), undefined, 201);
  });
