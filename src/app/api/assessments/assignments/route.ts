import { db } from "@/lib/db";
import { generateCandidateCredentials, hashTempPassword } from "@/lib/assessment-auth";
import { sendOrLogEmail } from "@/lib/email";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] || ch));
}

function buildAssessmentEmailContent(params: {
  orgName: string;
  candidateName: string;
  jobTitle: string;
  title: string;
  accessUrl: string;
  tempLoginId: string;
  tempPassword: string;
  availableFrom: Date;
  availableUntil: Date;
  timezone: string;
  durationMinutes: number;
  customNote?: string;
}) {
  const winStr = `${params.availableFrom.toLocaleString("en-IN", { timeZone: params.timezone })} to ${params.availableUntil.toLocaleString("en-IN", { timeZone: params.timezone })} (${params.timezone})`;
  const noteBlock = params.customNote?.trim() ? `\nMessage from recruiter:\n${params.customNote.trim()}\n` : "";

  const body = `Hi ${params.candidateName},

You have been invited to complete your virtual interview assessment for ${params.jobTitle} at ${params.orgName}.
${noteBlock}
Assessment: ${params.title}
Assessment Portal Link: ${params.accessUrl}
Temporary Login ID: ${params.tempLoginId}
Temporary Password: ${params.tempPassword}
Availability Window: ${winStr}
Test Duration: ${params.durationMinutes} minutes

Please log in within the availability window above. Once you click "Start Interview", the ${params.durationMinutes}-minute timer starts automatically. Do not share these credentials.

Best regards,
${params.orgName} Recruitment Team`;

  const logBody = `Virtual interview invitation sent to ${params.candidateName} (${params.title}).
Assessment Portal Link: [redacted]
Temporary Login ID: ${params.tempLoginId}
Temporary Password: [REDACTED — never logged in email history]
Window: ${winStr} | Duration: ${params.durationMinutes} min`;

  const html = `
  <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff">
    <div style="background:#001f5b;color:#ffffff;padding:20px 24px">
      <div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#7dd3fc">${escapeHtml(params.orgName)} · Virtual Assessment</div>
      <h2 style="margin:6px 0 0;font-size:20px">${escapeHtml(params.title)}</h2>
    </div>
    <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6">
      <p style="margin-top:0">Hi <strong>${escapeHtml(params.candidateName)}</strong>,</p>
      <p>You are invited to complete your virtual interview assessment for <strong>${escapeHtml(params.jobTitle)}</strong>.</p>
      ${params.customNote?.trim() ? `<div style="background:#f8fafc;border-left:3px solid #06a2f5;padding:10px 14px;margin:14px 0;color:#334155">${escapeHtml(params.customNote.trim()).replace(/\n/g, "<br/>")}</div>` : ""}
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin:18px 0">
        <div style="font-size:12px;color:#64748b;margin-bottom:8px;text-transform:uppercase;font-weight:600">Your Assessment Login Credentials</div>
        <table style="width:100%;font-size:13px;border-collapse:collapse">
          <tr><td style="padding:4px 10px 4px 0;color:#475569;width:150px"><strong>Temporary ID:</strong></td><td style="font-family:monospace;font-weight:700;color:#0f172a">${escapeHtml(params.tempLoginId)}</td></tr>
          <tr><td style="padding:4px 10px 4px 0;color:#475569"><strong>Temporary Password:</strong></td><td style="font-family:monospace;font-weight:700;color:#0f172a">${escapeHtml(params.tempPassword)}</td></tr>
          <tr><td style="padding:4px 10px 4px 0;color:#475569"><strong>Available Window:</strong></td><td>${escapeHtml(winStr)}</td></tr>
          <tr><td style="padding:4px 10px 4px 0;color:#475569"><strong>Duration:</strong></td><td>${params.durationMinutes} minutes</td></tr>
        </table>
      </div>
      <div style="text-align:center;margin:22px 0">
        <a href="${escapeHtml(params.accessUrl)}" style="display:inline-block;background:#06a2f5;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;font-size:14px">Open Assessment Portal &rarr;</a>
      </div>
      <p style="font-size:12px;color:#64748b;margin-bottom:0">
        Direct link: <a href="${escapeHtml(params.accessUrl)}" style="color:#0284c7;word-break:break-all">${escapeHtml(params.accessUrl)}</a><br/>
        Do not share these credentials. Your ${params.durationMinutes}-minute timer starts only after clicking Start Interview.
      </p>
    </div>
  </div>`;

  return { body, logBody, html };
}

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:assessment_assignments:all`, 30, async () => {
      const items = await db.virtualInterviewAssignment.findMany({
        where: { organizationId: user.organizationId },
        include: {
          template: { select: { id: true, name: true, department: true, durationMinutes: true, totalMarks: true } },
          attempts: {
            orderBy: { attemptNumber: "desc" },
            take: 1,
            select: { id: true, status: true, finalScore: true, percentage: true, passStatus: true, evaluationStatus: true, submissionRef: true },
          },
          _count: { select: { attempts: true, activityLogs: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      const candIds = Array.from(new Set(items.map((a) => a.candidateId).filter(Boolean)));
      const jobIds = Array.from(new Set(items.map((a) => a.jobId).filter(Boolean)));
      const [candidates, jobs] = await Promise.all([
        candIds.length
          ? db.candidate.findMany({
              where: { organizationId: user.organizationId, id: { in: candIds } },
              select: { id: true, name: true, email: true, candidateCode: true },
            })
          : ([] as { id: string; name: string; email: string; candidateCode: string }[]),
        jobIds.length
          ? db.job.findMany({
              where: { organizationId: user.organizationId, id: { in: jobIds } },
              select: { id: true, title: true, jobCode: true },
            })
          : ([] as { id: string; title: string; jobCode: string }[]),
      ]);
      const cMap = new Map(candidates.map((c) => [c.id, c]));
      const jMap = new Map(jobs.map((j) => [j.id, j]));

      return items.map((a) => ({
        id: a.id,
        title: a.title,
        candidateId: a.candidateId,
        candidate: cMap.get(a.candidateId) ?? null,
        jobId: a.jobId,
        job: jMap.get(a.jobId) ?? null,
        templateId: a.templateId,
        template: a.template,
        scheduledDate: a.scheduledDate,
        availableFrom: a.availableFrom,
        availableUntil: a.availableUntil,
        timezone: a.timezone,
        durationMinutes: a.durationMinutes,
        totalMarks: a.totalMarks,
        passingMarks: a.passingMarks,
        maxAttempts: a.maxAttempts,
        randomiseQuestions: a.randomiseQuestions,
        enableCamera: a.enableCamera,
        enableMicrophone: a.enableMicrophone,
        allowNavigation: a.allowNavigation,
        showRemainingTime: a.showRemainingTime,
        strictWindowCap: a.strictWindowCap,
        instructions: a.instructions,
        status: a.status,
        tempLoginId: a.tempLoginId,
        credentialsExpiresAt: a.credentialsExpiresAt,
        revokedAt: a.revokedAt,
        latestAttempt: a.attempts[0] ?? null,
        attemptCount: a._count.attempts,
        activityCount: a._count.activityLogs,
        createdAt: a.createdAt,
      }));
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const candidateIds: string[] = Array.isArray(body.candidateIds)
      ? body.candidateIds.map(String).filter(Boolean)
      : str(body.candidateId)
      ? [str(body.candidateId)]
      : [];
    const jobId = str(body.jobId);
    const templateId = str(body.templateId);

    if (candidateIds.length === 0 || !jobId || !templateId) {
      throw new ApiError(400, "Candidate(s), job position, and interview template are required");
    }

    const [job, tpl] = await Promise.all([
      db.job.findFirst({ where: { id: jobId, organizationId: user.organizationId } }),
      db.assessmentTemplate.findFirst({ where: { id: templateId, organizationId: user.organizationId } }),
    ]);
    if (!job || !tpl) throw new ApiError(404, "Job or template not found");

    const availableFrom = new Date(str(body.availableFrom) || Date.now());
    const availableUntil = new Date(str(body.availableUntil) || Date.now() + 24 * 60 * 60 * 1000);
    if (isNaN(availableFrom.getTime()) || isNaN(availableUntil.getTime()) || availableUntil <= availableFrom) {
      throw new ApiError(400, "Available Until must be after Available From");
    }

    const origin = new URL(req.url).origin;
    const timezone = str(body.timezone) || "Asia/Kolkata";
    const customSubject = str(body.customSubject).trim();
    const customMessage = str(body.customMessage).trim();

    let seq = await db.virtualInterviewAssignment.count({ where: { organizationId: user.organizationId } });
    const created: {
      id: string;
      candidateName: string;
      candidateEmail: string;
      jobTitle: string;
      title: string;
      availableFrom: string;
      availableUntil: string;
      durationMinutes: number;
      accessUrl: string;
      tempLoginId: string;
      tempPassword: string;
      emailStatus?: string;
      emailMessage?: string;
    }[] = [];

    for (const cid of candidateIds) {
      const cand = await db.candidate.findFirst({ where: { id: cid, organizationId: user.organizationId } });
      if (!cand) continue;
      seq++;
      const creds = generateCandidateCredentials(seq + Math.floor(Math.random() * 50) + 100);
      const tempPasswordHash = await hashTempPassword(creds.tempPassword);
      const title = str(body.title).trim() || `${tpl.name} — ${job.title}`;

      const assignment = await db.virtualInterviewAssignment.create({
        data: {
          organizationId: user.organizationId,
          title,
          candidateId: cand.id,
          jobId: job.id,
          templateId: tpl.id,
          scheduledDate: str(body.scheduledDate) || availableFrom.toISOString().slice(0, 10),
          availableFrom,
          availableUntil,
          timezone,
          durationMinutes: Math.max(5, num(body.durationMinutes, tpl.durationMinutes)),
          totalMarks: tpl.totalMarks,
          passingMarks: body.passingMarks !== undefined && body.passingMarks !== "" ? num(body.passingMarks, 0) : tpl.passingMarks,
          maxAttempts: Math.max(1, num(body.maxAttempts, 1)),
          randomiseQuestions: typeof body.randomiseQuestions === "boolean" ? body.randomiseQuestions : tpl.randomiseQuestions,
          enableCamera: body.enableCamera !== false,
          enableMicrophone: body.enableMicrophone !== false,
          allowNavigation: typeof body.allowNavigation === "boolean" ? body.allowNavigation : tpl.allowNavigation,
          showRemainingTime: body.showRemainingTime !== false,
          strictWindowCap: body.strictWindowCap !== false,
          instructions: str(body.instructions).trim() || tpl.instructions,
          status: availableFrom <= new Date() ? "Active" : "Upcoming",
          accessTokenHash: creds.accessTokenHash,
          tempLoginId: creds.tempLoginId,
          tempPasswordHash,
          credentialsExpiresAt: availableUntil,
          createdByName: user.name,
        },
      });

      const accessUrl = `${origin}/assessment/access/${creds.accessToken}`;
      let emailStatus: string | undefined;
      let emailMessage: string | undefined;

      if (body.sendEmail && cand.email) {
        const msg = buildAssessmentEmailContent({
          orgName: user.organizationName,
          candidateName: cand.name,
          jobTitle: job.title,
          title,
          accessUrl,
          tempLoginId: creds.tempLoginId,
          tempPassword: creds.tempPassword,
          availableFrom,
          availableUntil,
          timezone,
          durationMinutes: assignment.durationMinutes,
          customNote: customMessage,
        });
        const res = await sendOrLogEmail({
          organizationId: user.organizationId,
          candidateId: cand.id,
          toEmail: cand.email,
          subject: customSubject || `Virtual Interview Assessment — ${title}`,
          body: msg.body,
          html: msg.html,
          logBody: msg.logBody,
          templateKey: "virtual_interview_invite",
        });
        emailStatus = res.status;
        emailMessage = res.message;
      } else if (body.sendEmail && !cand.email) {
        emailStatus = "Skipped";
        emailMessage = "Candidate has no email address on file.";
      }

      created.push({
        id: assignment.id,
        candidateName: cand.name,
        candidateEmail: cand.email,
        jobTitle: job.title,
        title,
        availableFrom: availableFrom.toISOString(),
        availableUntil: availableUntil.toISOString(),
        durationMinutes: assignment.durationMinutes,
        accessUrl,
        tempLoginId: creds.tempLoginId,
        tempPassword: creds.tempPassword,
        emailStatus,
        emailMessage,
      });

      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "assign_virtual_interview",
        entityType: "virtual_interview",
        entityId: assignment.id,
        details: { candidateId: cand.id, tempLoginId: creds.tempLoginId, templateId: tpl.id, emailStatus: emailStatus || "None" },
      });
    }

    // Plain temp password & URL returned ONLY ONCE upon creation
    invalidateOrgCache(user.organizationId, ["assessment_assignments", "assessment_templates", "dashboard"]);
    return json({ created }, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const body = await readJson(req);
    const id = str(body.id);
    const action = str(body.action);
    const existing = await db.virtualInterviewAssignment.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Assignment not found");

    if (action === "cancel") {
      await db.virtualInterviewAssignment.update({ where: { id }, data: { status: "Cancelled", revokedAt: new Date() } });
      await auditLog({ organizationId: user.organizationId, userId: user.id, userName: user.name, action: "cancel_virtual_interview", entityType: "virtual_interview", entityId: id });
      invalidateOrgCache(user.organizationId, ["assessment_assignments", "assessment_evaluations", "dashboard"]);
      return json({ ok: true, status: "Cancelled" });
    }

    if (action === "revoke") {
      await db.virtualInterviewAssignment.update({ where: { id }, data: { revokedAt: new Date() } });
      invalidateOrgCache(user.organizationId, ["assessment_assignments", "dashboard"]);
      return json({ ok: true, message: "Credentials revoked" });
    }

    // Send invite using freshly revealed one-time credentials currently in client memory
    if (action === "send_invite") {
      const accessUrl = str(body.accessUrl).trim();
      const tempPassword = str(body.tempPassword).trim();
      if (!accessUrl || !tempPassword) {
        throw new ApiError(400, "Credentials missing — use Regenerate & Email to issue new credentials.");
      }
      const [cand, job] = await Promise.all([
        db.candidate.findFirst({ where: { id: existing.candidateId, organizationId: user.organizationId } }),
        db.job.findFirst({ where: { id: existing.jobId, organizationId: user.organizationId } }),
      ]);
      if (!cand?.email) throw new ApiError(400, "Candidate does not have an email address.");

      const msg = buildAssessmentEmailContent({
        orgName: user.organizationName,
        candidateName: cand.name,
        jobTitle: job?.title || "Position",
        title: existing.title,
        accessUrl,
        tempLoginId: existing.tempLoginId,
        tempPassword,
        availableFrom: existing.availableFrom,
        availableUntil: existing.availableUntil,
        timezone: existing.timezone,
        durationMinutes: existing.durationMinutes,
        customNote: str(body.customMessage).trim(),
      });
      const res = await sendOrLogEmail({
        organizationId: user.organizationId,
        candidateId: cand.id,
        toEmail: cand.email,
        subject: str(body.customSubject).trim() || `Virtual Interview Assessment — ${existing.title}`,
        body: msg.body,
        html: msg.html,
        logBody: msg.logBody,
        templateKey: "virtual_interview_invite",
      });
      return json({ ok: res.status === "Sent", emailStatus: res.status, emailMessage: res.message });
    }

    if (action === "regenerate") {
      const origin = new URL(req.url).origin;
      const creds = generateCandidateCredentials(Math.floor(100000 + Math.random() * 899999));
      const hash = await hashTempPassword(creds.tempPassword);
      await db.virtualInterviewAssignment.update({
        where: { id },
        data: {
          accessTokenHash: creds.accessTokenHash,
          tempLoginId: creds.tempLoginId,
          tempPasswordHash: hash,
          revokedAt: null,
          status: existing.status === "Cancelled" ? "Upcoming" : existing.status,
        },
      });
      const accessUrl = `${origin}/assessment/access/${creds.accessToken}`;
      const [cand, job] = await Promise.all([
        db.candidate.findFirst({ where: { id: existing.candidateId, organizationId: user.organizationId } }),
        db.job.findFirst({ where: { id: existing.jobId, organizationId: user.organizationId } }),
      ]);

      let emailStatus: string | undefined;
      let emailMessage: string | undefined;
      if (body.sendEmail && cand?.email) {
        const msg = buildAssessmentEmailContent({
          orgName: user.organizationName,
          candidateName: cand.name,
          jobTitle: job?.title || "Position",
          title: existing.title,
          accessUrl,
          tempLoginId: creds.tempLoginId,
          tempPassword: creds.tempPassword,
          availableFrom: existing.availableFrom,
          availableUntil: existing.availableUntil,
          timezone: existing.timezone,
          durationMinutes: existing.durationMinutes,
        });
        const res = await sendOrLogEmail({
          organizationId: user.organizationId,
          candidateId: cand.id,
          toEmail: cand.email,
          subject: `Updated Virtual Interview Credentials — ${existing.title}`,
          body: msg.body,
          html: msg.html,
          logBody: msg.logBody,
          templateKey: "virtual_interview_invite",
        });
        emailStatus = res.status;
        emailMessage = res.message;
      } else if (body.sendEmail && !cand?.email) {
        emailStatus = "Skipped";
        emailMessage = "Candidate has no email address on file.";
      }

      await auditLog({ organizationId: user.organizationId, userId: user.id, userName: user.name, action: "regenerate_interview_credentials", entityType: "virtual_interview", entityId: id });
      invalidateOrgCache(user.organizationId, ["assessment_assignments", "dashboard"]);
      return json({
        ok: true,
        id: existing.id,
        candidateName: cand?.name || "Candidate",
        candidateEmail: cand?.email || "",
        jobTitle: job?.title || "",
        title: existing.title,
        availableFrom: existing.availableFrom.toISOString(),
        availableUntil: existing.availableUntil.toISOString(),
        durationMinutes: existing.durationMinutes,
        accessUrl,
        tempLoginId: creds.tempLoginId,
        tempPassword: creds.tempPassword,
        emailStatus,
        emailMessage,
      });
    }

    if (action === "extend") {
      const extraMins = Math.max(5, num(body.extraMinutes, 30));
      const nextUntil = new Date(existing.availableUntil.getTime() + extraMins * 60_000);
      await db.virtualInterviewAssignment.update({
        where: { id },
        data: { availableUntil: nextUntil, credentialsExpiresAt: nextUntil, status: "Active" },
      });
      // Also extend any active in-progress attempt deadline
      const activeAttempt = await db.assessmentAttempt.findFirst({ where: { assignmentId: id, status: "In Progress" } });
      if (activeAttempt) {
        await db.assessmentAttempt.update({
          where: { id: activeAttempt.id },
          data: { deadlineAt: new Date(activeAttempt.deadlineAt.getTime() + extraMins * 60_000) },
        });
        await db.assessmentActivityLog.create({
          data: { attemptId: activeAttempt.id, assignmentId: id, eventType: "deadline_extended", detail: `Extended by ${extraMins} minutes by ${user.name}` },
        });
      }
      invalidateOrgCache(user.organizationId, ["assessment_assignments", "assessment_evaluations", "dashboard"]);
      return json({ ok: true, availableUntil: nextUntil });
    }

    throw new ApiError(400, "Unknown action");
  });
