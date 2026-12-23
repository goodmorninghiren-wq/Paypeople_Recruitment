import { db } from "@/lib/db";
import { syncInterviewToGoogleCalendar } from "@/lib/google";
import { readJson, str, num, ApiError } from "@/lib/api";
import { v1Handle, v1Ok } from "@/lib/api-keys";
import { serializeInterview } from "@/lib/serializers";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  v1Handle(req, "interviews:read", async (p) => {
    const status = new URL(req.url).searchParams.get("status") || "";
    const items = await db.interview.findMany({
      where: { organizationId: p.organizationId, ...(status ? { status } : {}) },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      take: 100,
    });
    return v1Ok(items.map((i) => serializeInterview(i as unknown as Record<string, unknown>)), { total: items.length });
  });

export const POST = async (req: Request) =>
  v1Handle(req, "interviews:create", async (p) => {
    const body = await readJson(req);
    const applicationId = str(body.applicationId);
    const interviewer = str(body.interviewer).trim();
    const date = str(body.date).trim();
    const time = str(body.time).trim();
    if (!applicationId || !interviewer || !date || !time) {
      throw new ApiError(400, "applicationId, interviewer, date, and time are required");
    }
    const app = await db.application.findFirst({
      where: { id: applicationId, organizationId: p.organizationId },
      include: { candidate: true, job: true },
    });
    if (!app) throw new ApiError(404, "Application not found");

    const cal = await syncInterviewToGoogleCalendar({
      organizationId: p.organizationId,
      interviewId: "v1",
      summary: `${str(body.roundName) || "Interview"}: ${app.candidate.name} — ${app.job.title}`,
      description: str(body.instructions),
      date,
      time,
      durationMinutes: num(body.durationMinutes, 45),
      attendees: [app.candidate.email, str(body.interviewerEmail)].filter(Boolean),
    });

    const item = await db.interview.create({
      data: {
        organizationId: p.organizationId,
        applicationId,
        roundName: str(body.roundName).trim() || "Interview Round",
        interviewType: str(body.interviewType) || "Technical",
        interviewer,
        interviewerEmail: str(body.interviewerEmail).trim(),
        date,
        time,
        durationMinutes: num(body.durationMinutes, 45),
        meetingLink: cal.meetingLink || str(body.meetingLink).trim(),
        status: "Scheduled",
        googleEventId: cal.googleEventId,
        googleCalendarSynced: cal.synced,
      },
    });
    void emitWebhookEvent({
      organizationId: p.organizationId,
      eventName: "interview.scheduled",
      resourceType: "interview",
      resourceId: item.id,
      data: { applicationId, date, time, meetingLink: item.meetingLink },
    });
    return v1Ok(serializeInterview(item as unknown as Record<string, unknown>), undefined, 201);
  });
