import { db } from "@/lib/db";
import { getCandidateSession } from "@/lib/assessment-auth";
import { calculateAndPersistAttemptResult } from "@/lib/assessment-engine";
import { sendOrLogEmail } from "@/lib/email";
import { createNotification, handle, json, readJson, str, ApiError } from "@/lib/api";

export const POST = async (req: Request) =>
  handle(async () => {
    const s = await getCandidateSession(req);
    if (!s) throw new ApiError(401, "Assessment session expired");

    const body = await readJson(req);
    const attemptId = str(body.attemptId);
    const reason = str(body.reason) === "time_expired" ? "time_expired" : "manual";

    const attempt = await db.assessmentAttempt.findFirst({
      where: { id: attemptId, assignmentId: s.assignmentId },
      include: { assignment: true },
    });
    if (!attempt) throw new ApiError(404, "Attempt not found");

    // Duplicate submission protection
    if (attempt.status !== "In Progress") {
      return json({
        ok: true,
        alreadySubmitted: true,
        submissionRef: attempt.submissionRef,
        status: attempt.status,
      });
    }

    const now = new Date();
    const effectiveSubmit = now > attempt.deadlineAt ? attempt.deadlineAt : now;
    const timeTakenSeconds = Math.max(1, Math.round((effectiveSubmit.getTime() - attempt.startedAt.getTime()) / 1000));

    await db.assessmentAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "Submitted",
        submissionReason: now > attempt.deadlineAt ? "time_expired" : reason,
        submittedAt: effectiveSubmit,
        timeTakenSeconds,
      },
    });

    const result = await calculateAndPersistAttemptResult(attempt.id);
    await db.virtualInterviewAssignment.update({
      where: { id: attempt.assignmentId },
      data: { status: "Completed" },
    });
    await db.assessmentActivityLog.create({
      data: {
        attemptId: attempt.id,
        assignmentId: attempt.assignmentId,
        eventType: "submitted",
        detail: `Submitted (${result.submissionReason}) — Ref ${result.submissionRef}`,
      },
    });

    const cand = await db.candidate.findUnique({ where: { id: attempt.assignment.candidateId }, select: { name: true, email: true } });
    await createNotification({
      organizationId: attempt.organizationId,
      eventType: "pending_feedback",
      title: "Virtual Assessment Submitted",
      message: `${cand?.name || "Candidate"} submitted "${attempt.assignment.title}" (${result.evaluationStatus}).`,
      linkView: "assessments",
      linkId: attempt.id,
    });

    if (cand?.email) {
      void sendOrLogEmail({
        organizationId: attempt.organizationId,
        candidateId: attempt.assignment.candidateId,
        toEmail: cand.email,
        subject: `Assessment Submission Confirmation — ${attempt.assignment.title}`,
        body: `Hi ${cand.name},\n\nThank you for completing "${attempt.assignment.title}".\n\nSubmission Reference: ${result.submissionRef}\nStatus: Received\n\nOur recruitment team will review your submission and follow up shortly.`,
        templateKey: "assessment_submitted",
      });
    }

    return json({
      ok: true,
      submissionRef: result.submissionRef,
      evaluationStatus: result.evaluationStatus,
      submittedAt: result.submittedAt,
    });
  });
