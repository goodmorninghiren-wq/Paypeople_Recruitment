import { db } from "@/lib/db";
import { syncInterviewToGoogleCalendar } from "@/lib/google";
import { createNotification, handle, json, readJson, recordActivity, requirePermission, str, num, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const PUT = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const { id } = await ctx.params;
    const existing = await db.interview.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { application: { include: { candidate: true, job: true } } },
    });
    if (!existing) throw new ApiError(404, "Interview not found");

    const body = await readJson(req);
    const nextDate = body.date !== undefined ? str(body.date).trim() : existing.date;
    const nextTime = body.time !== undefined ? str(body.time).trim() : existing.time;
    const nextStatus = body.status !== undefined ? str(body.status).trim() : existing.status;
    const isRescheduled = nextDate !== existing.date || nextTime !== existing.time;

    // Prevent duplicate Google Calendar events by passing existingEventId
    let googleEventId = existing.googleEventId;
    let googleCalendarSynced = existing.googleCalendarSynced;
    let calendarSyncError = existing.calendarSyncError;
    let meetingLink = body.meetingLink !== undefined ? str(body.meetingLink).trim() : existing.meetingLink;

    if (isRescheduled && nextStatus !== "Cancelled") {
      const calSync = await syncInterviewToGoogleCalendar({
        organizationId: user.organizationId,
        interviewId: id,
        summary: `${existing.roundName}: ${existing.application.candidate.name} — ${existing.application.job.title}`,
        description: body.instructions !== undefined ? str(body.instructions) : existing.instructions,
        date: nextDate,
        time: nextTime,
        durationMinutes: body.durationMinutes !== undefined ? num(body.durationMinutes, existing.durationMinutes) : existing.durationMinutes,
        attendees: [existing.application.candidate.email, existing.interviewerEmail].filter(Boolean),
        existingEventId: existing.googleEventId,
      });
      googleEventId = calSync.googleEventId;
      googleCalendarSynced = calSync.synced;
      calendarSyncError = calSync.synced ? "" : calSync.error || "";
      if (calSync.meetingLink) meetingLink = calSync.meetingLink;
    } else if (nextStatus === "Cancelled" && existing.googleEventId) {
      // Cancel calendar event non-blocking so Cancel responds immediately
      void syncInterviewToGoogleCalendar({
        organizationId: user.organizationId,
        interviewId: id,
        summary: existing.roundName,
        description: "",
        date: nextDate,
        time: nextTime,
        durationMinutes: existing.durationMinutes,
        attendees: [],
        existingEventId: existing.googleEventId,
        cancel: true,
      });
      googleCalendarSynced = false;
    }

    const finalStatus = isRescheduled && nextStatus === "Scheduled" ? "Rescheduled" : nextStatus;
    const updated = await db.interview.update({
      where: { id },
      data: {
        roundName: body.roundName !== undefined ? str(body.roundName).trim() : existing.roundName,
        interviewType: body.interviewType !== undefined ? str(body.interviewType) : existing.interviewType,
        interviewer: body.interviewer !== undefined ? str(body.interviewer).trim() : existing.interviewer,
        interviewerEmail: body.interviewerEmail !== undefined ? str(body.interviewerEmail).trim() : existing.interviewerEmail,
        date: nextDate,
        time: nextTime,
        durationMinutes: body.durationMinutes !== undefined ? num(body.durationMinutes, existing.durationMinutes) : existing.durationMinutes,
        location: body.location !== undefined ? str(body.location).trim() : existing.location,
        meetingLink,
        instructions: body.instructions !== undefined ? str(body.instructions).trim() : existing.instructions,
        status: finalStatus,
        feedback: body.feedback !== undefined ? str(body.feedback).trim() : existing.feedback,
        googleEventId,
        googleCalendarSynced,
        calendarSyncError,
      },
      include: { feedbacks: true },
    });

    if (isRescheduled) {
      void Promise.allSettled([
        recordActivity({
          organizationId: user.organizationId,
          candidateId: existing.application.candidateId,
          applicationId: existing.applicationId,
          type: "interview",
          title: `Rescheduled ${existing.roundName}`,
          description: `Moved to ${nextDate} at ${nextTime}`,
          actorName: user.name,
        }),
        createNotification({
          organizationId: user.organizationId,
          eventType: "interview_rescheduled",
          title: "Interview Rescheduled",
          message: `${existing.application.candidate.name} moved to ${nextDate} ${nextTime}.`,
          linkView: "interviews",
          linkId: id,
        }),
      ]);
    }

    void emitWebhookEvent({
      organizationId: user.organizationId,
      eventName: finalStatus === "Cancelled" ? "interview.cancelled" : finalStatus === "Completed" ? "interview.completed" : "interview.updated",
      resourceType: "interview",
      resourceId: id,
      data: { status: finalStatus, date: nextDate, time: nextTime },
    });
    invalidateOrgCache(user.organizationId, ["interviews", "feedback", "dashboard", "reports", "meta", "job_detail"]);
    return json(updated);
  });

export const DELETE = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const { id } = await ctx.params;
    const existing = await db.interview.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Interview not found");
    await db.interview.delete({ where: { id } });
    invalidateOrgCache(user.organizationId, ["interviews", "feedback", "dashboard", "reports", "meta", "job_detail"]);
    return json({ ok: true });
  });
