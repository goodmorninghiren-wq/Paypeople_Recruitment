import { db } from "@/lib/db";
import { calculateAndPersistAttemptResult } from "@/lib/assessment-engine";
import { buildExcelXml, safeFileName } from "@/lib/export";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const format = sp.get("format") || "json";

    const loadData = async () => {
      const attempts = await db.assessmentAttempt.findMany({
        where: { organizationId: user.organizationId },
        include: {
          assignment: { include: { template: { select: { id: true, name: true, department: true } } } },
          answers: true,
          activityLogs: { orderBy: { createdAt: "desc" }, take: 30 },
          markAudits: { orderBy: { createdAt: "desc" }, take: 30 },
        },
        orderBy: { createdAt: "desc" },
      });

      const candIds = Array.from(new Set(attempts.map((at) => at.assignment.candidateId).filter(Boolean)));
      const jobIds = Array.from(new Set(attempts.map((at) => at.assignment.jobId).filter(Boolean)));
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
              select: { id: true, title: true },
            })
          : ([] as { id: string; title: string }[]),
      ]);
      const cMap = new Map(candidates.map((c) => [c.id, c]));
      const jMap = new Map(jobs.map((j) => [j.id, j]));

      const enriched = attempts.map((at) => ({
        ...at,
        candidate: cMap.get(at.assignment.candidateId) ?? null,
        job: jMap.get(at.assignment.jobId) ?? null,
      }));

      const completed = enriched.filter((a) => a.status !== "In Progress");
      const scores = completed.map((a) => a.percentage);
      const analytics = {
        totalCompleted: completed.length,
        activeAttempts: enriched.filter((a) => a.status === "In Progress").length,
        pendingEvaluation: enriched.filter((a) => a.evaluationStatus === "Pending Evaluation").length,
        avgScore: scores.length ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)) : 0,
        highestScore: scores.length ? Math.max(...scores) : 0,
        lowestScore: scores.length ? Math.min(...scores) : 0,
        passCount: completed.filter((a) => a.passStatus === "Pass").length,
        failCount: completed.filter((a) => a.passStatus === "Fail").length,
        avgTimeMinutes: completed.length
          ? Math.round(completed.reduce((acc, a) => acc + a.timeTakenSeconds, 0) / completed.length / 60)
          : 0,
      };

      return { analytics, attempts: enriched };
    };

    if (format === "xls") {
      const { attempts: enriched } = await loadData();
      const headers = [
        "Submission Ref", "Candidate", "Position", "Template", "Status", "Evaluation",
        "Objective", "Descriptive", "Negative", "Final Score", "Max Marks", "Percentage", "Pass/Fail", "Time Taken (s)",
      ];
      const rows = enriched.map((a) => [
        a.submissionRef,
        a.candidate?.name || "-",
        a.job?.title || "-",
        a.assignment.template.name,
        a.status,
        a.evaluationStatus,
        a.objectiveScore,
        a.descriptiveScore,
        a.negativeMarksTotal,
        a.finalScore,
        a.totalPossibleMarks,
        `${a.percentage}%`,
        a.passStatus,
        a.timeTakenSeconds,
      ]);
      return new Response(buildExcelXml("Assessment Results", headers, rows), {
        headers: {
          "Content-Type": "application/vnd.ms-excel; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeFileName("assessment-results", "xls")}"`,
        },
      });
    }

    return cachedJsonResponse(`org:${user.organizationId}:assessment_evaluations:all`, 30, loadData);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const body = await readJson(req);
    const action = str(body.action);
    const attemptId = str(body.attemptId);

    const attempt = await db.assessmentAttempt.findFirst({
      where: { id: attemptId, organizationId: user.organizationId },
    });
    if (!attempt) throw new ApiError(404, "Attempt not found");

    if (action === "grade_answer") {
      const answerId = str(body.answerId);
      const ans = await db.assessmentAnswer.findFirst({ where: { id: answerId, attemptId } });
      if (!ans) throw new ApiError(404, "Answer not found");
      const newMarks = Math.max(0, num(body.marksAwarded, ans.marksAwarded));
      const reason = str(body.reason).trim() || "Manual evaluation";

      await db.assessmentMarkAudit.create({
        data: {
          attemptId,
          answerId,
          previousMarks: ans.marksAwarded,
          updatedMarks: newMarks,
          changedByName: user.name,
          reason,
        },
      });
      await db.assessmentAnswer.update({
        where: { id: answerId },
        data: {
          marksAwarded: newMarks,
          evaluatorComment: str(body.evaluatorComment).trim(),
          evaluationStatus: "Manual",
          evaluatedByName: user.name,
          evaluatedAt: new Date(),
        },
      });
      const updated = await calculateAndPersistAttemptResult(attemptId);
      invalidateOrgCache(user.organizationId, ["assessment_evaluations", "assessment_assignments", "dashboard"]);
      return json(updated);
    }

    if (action === "recalculate" || action === "finalise") {
      const updated = await calculateAndPersistAttemptResult(attemptId, { finalise: action === "finalise" });
      if (action === "finalise") {
        await db.assessmentAttempt.update({ where: { id: attemptId }, data: { status: "Evaluated" } });
      }
      invalidateOrgCache(user.organizationId, ["assessment_evaluations", "assessment_assignments", "dashboard"]);
      return json(updated);
    }

    if (action === "publish") {
      await calculateAndPersistAttemptResult(attemptId, { finalise: true });
      const updated = await db.assessmentAttempt.update({
        where: { id: attemptId },
        data: {
          status: "Published",
          evaluationStatus: "Published",
          publishedAt: new Date(),
          evaluatorSummary: body.evaluatorSummary !== undefined ? str(body.evaluatorSummary) : attempt.evaluatorSummary,
        },
      });
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "publish_assessment_result",
        entityType: "assessment_attempt",
        entityId: attemptId,
      });
      invalidateOrgCache(user.organizationId, ["assessment_evaluations", "assessment_assignments", "dashboard"]);
      return json(updated);
    }

    throw new ApiError(400, "Unknown action");
  });
