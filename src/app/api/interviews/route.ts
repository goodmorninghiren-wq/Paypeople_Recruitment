import { db } from "@/lib/db";
import { syncInterviewToGoogleCalendar } from "@/lib/google";
import { sendOrLogEmail, renderTemplate } from "@/lib/email";
import { createNotification, handle, json, readJson, recordActivity, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";
import { emitWebhookEvent } from "@/lib/webhooks";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const status = sp.get("status") || "";
    const type = sp.get("type") || "";
    const interviewer = sp.get("interviewer") || "";
    const dateFrom = sp.get("dateFrom") || "";
    const dateTo = sp.get("dateTo") || "";
    const q = (sp.get("q") || "").trim();
    const paginate = sp.get("paginate") === "1";
    const page = Math.max(1, Number(sp.get("page") || 1));
    const pageSize = Math.min(200, Math.max(1, Number(sp.get("pageSize") || 50)));
    const todayStr = new Date().toISOString().slice(0, 10);

    const statusWhere =
      status === "upcoming"
        ? { status: { in: ["Scheduled", "Rescheduled"] } }
        : status === "today"
          ? { date: todayStr }
          : status && status !== "all"
            ? { status }
            : {};

    const where: Record<string, unknown> = {
      organizationId: user.organizationId,
      ...statusWhere,
      ...(type && type !== "all" ? { interviewType: type } : {}),
      ...(interviewer && interviewer !== "all" ? { interviewer } : {}),
      ...(dateFrom || dateTo
        ? {
            date: {
              ...(dateFrom ? { gte: dateFrom } : {}),
              ...(dateTo ? { lte: dateTo } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { roundName: { contains: q } },
              { interviewer: { contains: q } },
              { application: { candidate: { name: { contains: q } } } },
              { application: { job: { title: { contains: q } } } },
            ],
          }
        : {}),
      // Interviewers see only their assigned interviews
      ...(user.role === "INTERVIEWER" ? { interviewerId: user.id } : {}),
    };

    const include = {
      application: {
        include: {
          candidate: { select: { id: true, name: true, email: true, phone: true } },
          job: { select: { id: true, title: true, department: true, location: true } },
        },
      },
      feedbacks: true,
    };

    if (!paginate) {
      const items = await db.interview.findMany({
        where,
        include,
        orderBy: [{ date: "asc" }, { time: "asc" }],
      });
      return json(items);
    }

    const [items, total, intRows] = await Promise.all([
      db.interview.findMany({
        where,
        include,
        orderBy: [{ date: "asc" }, { time: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.interview.count({ where }),
      db.interview.findMany({
        where: { organizationId: user.organizationId, ...(user.role === "INTERVIEWER" ? { interviewerId: user.id } : {}) },
        select: { interviewer: true },
        distinct: ["interviewer"],
        take: 100,
      }),
    ]);

    return json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      interviewers: intRows.map((r) => r.interviewer).filter(Boolean).sort(),
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const applicationId = str(body.applicationId);
    const interviewer = str(body.interviewer).trim();
    const date = str(body.date).trim();
    const time = str(body.time).trim();
    if (!applicationId || !interviewer || !date || !time) {
      throw new ApiError(400, "Application, interviewer, date, and time are required");
    }

    const app = await db.application.findFirst({
      where: { id: applicationId, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!app) throw new ApiError(404, "Application not found");

    const interviewType = str(body.interviewType) || "Technical";
    const roundName = str(body.roundName).trim() || `${interviewType} Interview`;
    const durationMinutes = Math.max(15, num(body.durationMinutes, 45));
    const interviewerEmail = str(body.interviewerEmail).trim();

    // Sync to Google Calendar & Meet if connected (respects sendInvite & skips demo addresses)
    const calSync = await syncInterviewToGoogleCalendar({
      organizationId: user.organizationId,
      interviewId: "pending",
      summary: `${roundName}: ${app.candidate.name} — ${app.job.title}`,
      description: str(body.instructions).trim(),
      date,
      time,
      durationMinutes,
      attendees: [app.candidate.email, interviewerEmail].filter(Boolean),
      sendUpdates: body.sendInvite === false ? "none" : "all",
    });

    const interview = await db.interview.create({
      data: {
        organizationId: user.organizationId,
        applicationId,
        roundName,
        interviewType,
        interviewerId: str(body.interviewerId).trim() || null,
        interviewer,
        interviewerEmail,
        date,
        time,
        durationMinutes,
        location: str(body.location).trim() || "Online",
        meetingLink: calSync.meetingLink || str(body.meetingLink).trim(),
        instructions: str(body.instructions).trim(),
        status: "Scheduled",
        googleEventId: calSync.googleEventId,
        googleCalendarSynced: calSync.synced,
        calendarSyncError: calSync.synced ? "" : calSync.error || "",
      },
      include: {
        application: {
          include: {
            candidate: { select: { id: true, name: true, email: true } },
            job: { select: { id: true, title: true, location: true } },
          },
        },
        feedbacks: true,
      },
    });

    // Non-blocking activity, notification & SMTP invite so Schedule returns immediately
    void Promise.allSettled([
      recordActivity({
        organizationId: user.organizationId,
        candidateId: app.candidateId,
        applicationId: app.id,
        type: "interview",
        title: `Scheduled ${roundName}`,
        description: `${date} at ${time} with ${interviewer}`,
        actorName: user.name,
      }),
      createNotification({
        organizationId: user.organizationId,
        userId: interview.interviewerId,
        eventType: "upcoming_interview",
        title: `Interview Scheduled: ${app.candidate.name}`,
        message: `${roundName} on ${date} at ${time} for ${app.job.title}.`,
        linkView: "interviews",
        linkId: interview.id,
      }),
      (async () => {
        if (body.sendInvite === false || !app.candidate.email) return;
        const tpl = await db.emailTemplate.findUnique({
          where: { organizationId_key: { organizationId: user.organizationId, key: "interview_invite" } },
        });
        if (!tpl) return;
        const vars = {
          candidateName: app.candidate.name,
          jobTitle: app.job.title,
          interviewDate: date,
          interviewTime: time,
          interviewLink: interview.meetingLink || interview.location || "Will be shared shortly",
          recruiterName: user.name,
          organizationName: user.organizationName,
        };
        await sendOrLogEmail({
          organizationId: user.organizationId,
          candidateId: app.candidateId,
          toEmail: app.candidate.email,
          subject: renderTemplate(tpl.subject, vars),
          body: renderTemplate(tpl.body, vars),
          templateKey: tpl.key,
        });
      })(),
      emitWebhookEvent({
        organizationId: user.organizationId,
        eventName: "interview.scheduled",
        resourceType: "interview",
        resourceId: interview.id,
        data: { applicationId, date, time, meetingLink: interview.meetingLink },
      }),
    ]);

    invalidateOrgCache(user.organizationId, ["dashboard", "reports"]);
    return json(interview, 201);
  });
