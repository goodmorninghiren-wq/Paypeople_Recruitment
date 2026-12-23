import crypto from "crypto";
import { db } from "@/lib/db";
import { getCandidateSession } from "@/lib/assessment-auth";
import {
  calculateAndPersistAttemptResult,
  sanitizeQuestionsForCandidate,
  SnapshotQuestion,
} from "@/lib/assessment-engine";
import { handle, json, readJson, str, num, ApiError } from "@/lib/api";

async function requireCandidate(req: Request) {
  const s = await getCandidateSession(req);
  if (!s) throw new ApiError(401, "Assessment session expired — please sign in again.");
  return s;
}

export const GET = async (req: Request) =>
  handle(async () => {
    const s = await requireCandidate(req);
    const assignment = await db.virtualInterviewAssignment.findUnique({
      where: { id: s.assignmentId },
      include: {
        template: { select: { resultVisibility: true, showFeedbackAfterSubmit: true } },
        attempts: { orderBy: { attemptNumber: "desc" }, include: { answers: true }, take: 1 },
      },
    });
    if (!assignment) throw new ApiError(404, "Assignment not found");

    const attempt = assignment.attempts[0];
    if (!attempt) return json({ attempt: null, serverTime: new Date().toISOString() });

    // Server-side authoritative timer check — auto-submit if deadline passed!
    const now = Date.now();
    if (attempt.status === "In Progress" && now >= attempt.deadlineAt.getTime()) {
      await db.assessmentAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "Submitted",
          submissionReason: "time_expired",
          submittedAt: attempt.deadlineAt,
          timeTakenSeconds: Math.round((attempt.deadlineAt.getTime() - attempt.startedAt.getTime()) / 1000),
        },
      });
      await calculateAndPersistAttemptResult(attempt.id);
      await db.virtualInterviewAssignment.update({ where: { id: assignment.id }, data: { status: "Completed" } });
    }

    const fresh = await db.assessmentAttempt.findUnique({
      where: { id: attempt.id },
      include: { answers: true },
    });
    if (!fresh) throw new ApiError(404, "Attempt not found");

    const snapshot: SnapshotQuestion[] = JSON.parse(fresh.questionSnapshotJson || "[]");
    const isFinished = fresh.status !== "In Progress";
    const vis = assignment.template.resultVisibility;
    const revealAnswers = isFinished && assignment.template.showFeedbackAfterSubmit;

    return json({
      serverTime: new Date().toISOString(),
      attempt: {
        id: fresh.id,
        status: fresh.status,
        submissionRef: fresh.submissionRef,
        submissionReason: fresh.submissionReason,
        startedAt: fresh.startedAt,
        deadlineAt: fresh.deadlineAt,
        submittedAt: fresh.submittedAt,
        timeTakenSeconds: fresh.timeTakenSeconds,
        remainingSeconds: Math.max(0, Math.floor((fresh.deadlineAt.getTime() - Date.now()) / 1000)),
        evaluationStatus: fresh.evaluationStatus,
        // Strictly respect admin-configured result visibility
        result: isFinished
          ? vis === "hidden" || vis === "confirmation_only"
            ? null
            : vis === "after_evaluation" && fresh.evaluationStatus === "Pending Evaluation"
            ? { evaluationStatus: "Pending Evaluation", objectiveScore: fresh.objectiveScore, totalPossibleMarks: fresh.totalPossibleMarks }
            : vis === "percentage_only"
            ? { percentage: fresh.percentage, passStatus: fresh.passStatus, evaluationStatus: fresh.evaluationStatus }
            : {
                finalScore: fresh.finalScore,
                totalPossibleMarks: fresh.totalPossibleMarks,
                objectiveScore: fresh.objectiveScore,
                descriptiveScore: fresh.descriptiveScore,
                negativeMarksTotal: fresh.negativeMarksTotal,
                percentage: fresh.percentage,
                passStatus: fresh.passStatus,
                evaluationStatus: fresh.evaluationStatus,
                sectionAnalytics: JSON.parse(fresh.sectionAnalyticsJson || "[]"),
                topicAnalytics: JSON.parse(fresh.topicAnalyticsJson || "[]"),
              }
          : null,
      },
      questions: sanitizeQuestionsForCandidate(snapshot, revealAnswers),
      answers: fresh.answers.map((a) => ({
        questionId: a.questionId,
        answer: JSON.parse(a.answerJson || "[]"),
        isFlagged: a.isFlagged,
        visited: a.visited,
      })),
    });
  });

// Start a new attempt (creates immutable question snapshot & authoritative deadline)
export const POST = async (req: Request) =>
  handle(async () => {
    const s = await requireCandidate(req);
    const assignment = await db.virtualInterviewAssignment.findUnique({
      where: { id: s.assignmentId },
      include: {
        template: { include: { sections: true, questions: { orderBy: { order: "asc" } } } },
        attempts: { orderBy: { attemptNumber: "desc" } },
      },
    });
    if (!assignment) throw new ApiError(404, "Assignment not found");
    if (assignment.revokedAt || assignment.status === "Cancelled") {
      throw new ApiError(403, "This interview has been cancelled.");
    }

    // Resume existing in-progress attempt instead of duplicating
    const active = assignment.attempts.find((a) => a.status === "In Progress");
    if (active) {
      await db.assessmentActivityLog.create({
        data: { attemptId: active.id, assignmentId: assignment.id, eventType: "attempt_resumed", detail: "Candidate resumed session" },
      });
      return json({ attemptId: active.id, resumed: true });
    }

    const now = new Date();
    if (now < assignment.availableFrom) {
      throw new ApiError(403, `This interview is not open yet. Starts at ${assignment.availableFrom.toLocaleString()}.`);
    }
    if (now > assignment.availableUntil) {
      throw new ApiError(403, "The availability window for this interview has expired.");
    }
    if (assignment.attempts.length >= assignment.maxAttempts) {
      throw new ApiError(403, "You have already used all permitted attempts.");
    }

    const secMap = new Map(assignment.template.sections.map((sec) => [sec.id, sec.title]));
    let snapshot: SnapshotQuestion[] = assignment.template.questions.map((q) => ({
      id: q.id,
      sectionId: q.sectionId,
      sectionTitle: (q.sectionId && secMap.get(q.sectionId)) || "General",
      type: q.type as SnapshotQuestion["type"],
      prompt: q.prompt,
      topic: q.topic,
      options: JSON.parse(q.optionsJson || "[]"),
      correctAnswers: JSON.parse(q.correctAnswerJson || "[]"),
      explanation: q.explanation,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      partialMarking: q.partialMarking,
      minChars: q.minChars,
      maxChars: q.maxChars,
      maxWords: q.maxWords,
      order: q.order,
    }));

    if (assignment.randomiseQuestions) {
      for (let i = snapshot.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [snapshot[i], snapshot[j]] = [snapshot[j], snapshot[i]];
      }
    }

    const durationDeadline = new Date(now.getTime() + assignment.durationMinutes * 60_000);
    const deadlineAt =
      assignment.strictWindowCap && assignment.availableUntil < durationDeadline
        ? assignment.availableUntil
        : durationDeadline;

    const submissionRef = `SUB-${new Date().getFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const totalPossibleMarks = snapshot.reduce((acc, q) => acc + q.marks, 0);

    const attempt = await db.assessmentAttempt.create({
      data: {
        organizationId: assignment.organizationId,
        assignmentId: assignment.id,
        attemptNumber: assignment.attempts.length + 1,
        status: "In Progress",
        submissionRef,
        startedAt: now,
        deadlineAt,
        totalQuestions: snapshot.length,
        totalPossibleMarks,
        questionSnapshotJson: JSON.stringify(snapshot),
      },
    });

    await db.virtualInterviewAssignment.update({ where: { id: assignment.id }, data: { status: "Active" } });
    return json({ attemptId: attempt.id, deadlineAt, submissionRef }, 201);
  });

// Autosave answer OR log technical event (camera denied, tab hidden, offline, etc.)
export const PUT = async (req: Request) =>
  handle(async () => {
    const s = await requireCandidate(req);
    const body = await readJson(req);

    if (body.kind === "activity") {
      const attempt = await db.assessmentAttempt.findFirst({ where: { assignmentId: s.assignmentId, status: "In Progress" } });
      await db.assessmentActivityLog.create({
        data: {
          attemptId: attempt?.id ?? null,
          assignmentId: s.assignmentId,
          eventType: str(body.eventType) || "info",
          detail: str(body.detail).slice(0, 300),
        },
      });
      return json({ ok: true });
    }

    const attemptId = str(body.attemptId);
    const questionId = str(body.questionId);
    const attempt = await db.assessmentAttempt.findFirst({
      where: { id: attemptId, assignmentId: s.assignmentId },
    });
    if (!attempt) throw new ApiError(404, "Attempt not found");
    if (attempt.status !== "In Progress") {
      throw new ApiError(409, "Attempt has already been submitted and is locked.");
    }
    if (Date.now() > attempt.deadlineAt.getTime() + 5000) {
      throw new ApiError(409, "Assessment time has expired.");
    }

    const answerArr = Array.isArray(body.answer) ? body.answer.map(String) : [];
    await db.assessmentAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId } },
      update: {
        answerJson: JSON.stringify(answerArr),
        isFlagged: typeof body.isFlagged === "boolean" ? body.isFlagged : undefined,
        visited: true,
        timeSpentSeconds: num(body.timeSpentSeconds, 0) > 0 ? { increment: num(body.timeSpentSeconds, 0) } : undefined,
      },
      create: {
        attemptId,
        questionId,
        answerJson: JSON.stringify(answerArr),
        isFlagged: Boolean(body.isFlagged),
        visited: true,
        timeSpentSeconds: Math.max(0, num(body.timeSpentSeconds, 0)),
      },
    });
    return json({ ok: true, savedAt: new Date().toISOString() });
  });
