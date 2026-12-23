import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  ASSESS_COOKIE,
  createCandidateSessionToken,
  getCandidateSession,
  hashAccessToken,
  verifyTempPassword,
} from "@/lib/assessment-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { handle, json, readJson, str, ApiError } from "@/lib/api";

// Public metadata lookup by hashed URL token (zero sensitive info leaked!)
export const GET = async (req: Request) =>
  handle(async () => {
    const token = new URL(req.url).searchParams.get("token") || "";
    const session = await getCandidateSession(req);

    if (session) {
      const a = await db.virtualInterviewAssignment.findUnique({
        where: { id: session.assignmentId },
        include: {
          template: {
            select: { name: true, resultVisibility: true, showFeedbackAfterSubmit: true, _count: { select: { questions: true } } },
          },
          attempts: { orderBy: { attemptNumber: "desc" } },
        },
      });
      if (!a) return json({ authenticated: false });
      const cand = await db.candidate.findUnique({ where: { id: a.candidateId }, select: { name: true } });
      const job = await db.job.findUnique({ where: { id: a.jobId }, select: { title: true } });
      const org = await db.organization.findUnique({ where: { id: a.organizationId }, select: { name: true, logoUrl: true } });
      return json({
        authenticated: true,
        serverTime: new Date().toISOString(),
        assignment: {
          id: a.id,
          title: a.title,
          candidateName: cand?.name || "Candidate",
          jobTitle: job?.title || "",
          orgName: org?.name || "paypeople",
          orgLogo: org?.logoUrl || "/paypeople-logo.png",
          scheduledDate: a.scheduledDate,
          availableFrom: a.availableFrom,
          availableUntil: a.availableUntil,
          timezone: a.timezone,
          durationMinutes: a.durationMinutes,
          totalMarks: a.totalMarks,
          questionCount: a.template._count.questions,
          maxAttempts: a.maxAttempts,
          enableCamera: a.enableCamera,
          enableMicrophone: a.enableMicrophone,
          allowNavigation: a.allowNavigation,
          showRemainingTime: a.showRemainingTime,
          instructions: a.instructions,
          status: a.status,
          resultVisibility: a.template.resultVisibility,
          attemptsUsed: a.attempts.length,
          activeAttemptId: a.attempts.find((x) => x.status === "In Progress")?.id || null,
          latestAttempt: a.attempts[0]
            ? {
                id: a.attempts[0].id,
                status: a.attempts[0].status,
                submissionRef: a.attempts[0].submissionRef,
                evaluationStatus: a.attempts[0].evaluationStatus,
              }
            : null,
        },
      });
    }

    if (!token) return json({ authenticated: false });
    const a = await db.virtualInterviewAssignment.findUnique({
      where: { accessTokenHash: hashAccessToken(token) },
      select: { id: true, title: true, status: true, availableFrom: true, availableUntil: true, revokedAt: true, organizationId: true },
    });
    if (!a) return json({ authenticated: false, invalidLink: true });
    const org = await db.organization.findUnique({ where: { id: a.organizationId }, select: { name: true, logoUrl: true } });
    return json({
      authenticated: false,
      linkMeta: {
        title: a.title,
        orgName: org?.name || "paypeople",
        orgLogo: org?.logoUrl || "/paypeople-logo.png",
        status: a.revokedAt ? "Revoked" : a.status,
        availableFrom: a.availableFrom,
        availableUntil: a.availableUntil,
      },
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const ip = req.headers.get("x-forwarded-for") || "local";
    if (!checkRateLimit(`assess-login:${ip}`, 15, 60_000).allowed) {
      throw new ApiError(429, "Too many login attempts. Please wait a minute.");
    }

    const body = await readJson(req);
    const token = str(body.token).trim();
    const tempLoginId = str(body.tempLoginId).trim().toUpperCase();
    const tempPassword = str(body.tempPassword);

    if (!tempLoginId || !tempPassword) {
      throw new ApiError(400, "Temporary ID and password are required");
    }

    const assignment = token
      ? await db.virtualInterviewAssignment.findUnique({ where: { accessTokenHash: hashAccessToken(token) } })
      : await db.virtualInterviewAssignment.findUnique({ where: { tempLoginId } });

    if (!assignment || assignment.tempLoginId.toUpperCase() !== tempLoginId) {
      throw new ApiError(401, "Invalid temporary ID or password");
    }
    if (assignment.revokedAt || assignment.status === "Cancelled") {
      throw new ApiError(403, "This interview link has been revoked or cancelled.");
    }
    if (new Date() > assignment.credentialsExpiresAt || new Date() > assignment.availableUntil) {
      throw new ApiError(403, "Your temporary interview credentials have expired.");
    }

    const valid = await verifyTempPassword(tempPassword, assignment.tempPasswordHash);
    if (!valid) {
      throw new ApiError(401, "Invalid temporary ID or password");
    }

    const jwt = await createCandidateSessionToken({
      assignmentId: assignment.id,
      candidateId: assignment.candidateId,
      organizationId: assignment.organizationId,
      tempLoginId: assignment.tempLoginId,
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(ASSESS_COOKIE.name, jwt, ASSESS_COOKIE.options);
    return res;
  });

export const DELETE = async () => {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ASSESS_COOKIE.name, "", { ...ASSESS_COOKIE.options, maxAge: 0 });
  return res;
};
