// paypeople recruitment — Central Server-Side Result & Analytics Engine
// NEVER exposes correctAnswerJson or explanation to candidates before allowed.
// NEVER trusts frontend scores, percentages, or pass/fail values.

import { db } from "@/lib/db";

export type SnapshotQuestion = {
  id: string;
  sectionId: string | null;
  sectionTitle: string;
  type: "mcq_single" | "mcq_multi" | "descriptive" | "dropdown";
  prompt: string;
  topic: string;
  options: string[];
  correctAnswers: string[]; // kept server-side only!
  explanation: string;
  marks: number;
  negativeMarks: number;
  partialMarking: boolean;
  minChars: number;
  maxChars: number;
  maxWords: number;
  order: number;
};

/** Strip confidential answer keys & explanations before sending to candidates. */
export function sanitizeQuestionsForCandidate(questions: SnapshotQuestion[], revealAnswers = false) {
  return questions.map((q) => ({
    id: q.id,
    sectionId: q.sectionId,
    sectionTitle: q.sectionTitle,
    type: q.type,
    prompt: q.prompt,
    topic: q.topic,
    options: q.options,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    minChars: q.minChars,
    maxChars: q.maxChars,
    maxWords: q.maxWords,
    order: q.order,
    ...(revealAnswers ? { correctAnswers: q.correctAnswers, explanation: q.explanation } : {}),
  }));
}

export async function calculateAndPersistAttemptResult(attemptId: string, options?: { finalise?: boolean }) {
  const attempt = await db.assessmentAttempt.findUnique({
    where: { id: attemptId },
    include: { answers: true, assignment: true },
  });
  if (!attempt) throw new Error("Attempt not found");

  const questions: SnapshotQuestion[] = JSON.parse(attempt.questionSnapshotJson || "[]");
  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  let attemptedCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let objectiveScore = 0;
  let descriptiveScore = 0;
  let negativeMarksTotal = 0;
  let totalPossibleMarks = 0;
  let pendingDescriptive = 0;

  const sectionMap = new Map<string, { name: string; total: number; attempted: number; correct: number; incorrect: number; obtained: number; max: number }>();
  const topicMap = new Map<string, { topic: string; attempted: number; correct: number; incorrect: number; obtained: number; max: number }>();

  for (const q of questions) {
    totalPossibleMarks += q.marks;
    const secName = q.sectionTitle || "General";
    const sec = sectionMap.get(secName) ?? { name: secName, total: 0, attempted: 0, correct: 0, incorrect: 0, obtained: 0, max: 0 };
    sec.total++;
    sec.max += q.marks;

    const topName = q.topic || "General";
    const top = topicMap.get(topName) ?? { topic: topName, attempted: 0, correct: 0, incorrect: 0, obtained: 0, max: 0 };
    top.max += q.marks;

    const ans = answerMap.get(q.id);
    let given: string[] = [];
    try {
      given = ans ? JSON.parse(ans.answerJson || "[]") : [];
    } catch {
      given = [];
    }
    const hasAnswer = given.some((g) => String(g).trim().length > 0);
    if (hasAnswer) {
      attemptedCount++;
      sec.attempted++;
      top.attempted++;
    }

    if (q.type === "descriptive") {
      if (ans && ans.evaluationStatus === "Manual") {
        descriptiveScore += ans.marksAwarded;
        sec.obtained += ans.marksAwarded;
        top.obtained += ans.marksAwarded;
        if (ans.marksAwarded > 0) { correctCount++; sec.correct++; top.correct++; }
        else if (hasAnswer) { incorrectCount++; sec.incorrect++; top.incorrect++; }
      } else {
        pendingDescriptive++;
      }
    } else {
      // Objective evaluation: mcq_single | mcq_multi | dropdown
      const norm = (arr: string[]) => [...new Set(arr.map((s) => s.trim().toLowerCase()).filter(Boolean))].sort();
      const expected = norm(q.correctAnswers);
      const actual = norm(given);

      let isCorrect: boolean | null = false;
      let awarded = 0;
      let neg = 0;

      if (!hasAnswer) {
        isCorrect = null;
      } else if (q.type === "mcq_multi") {
        const matches = actual.filter((v) => expected.includes(v)).length;
        const wrongs = actual.filter((v) => !expected.includes(v)).length;
        if (matches === expected.length && wrongs === 0) {
          isCorrect = true;
          awarded = q.marks;
        } else if (q.partialMarking && matches > 0 && wrongs === 0 && expected.length > 0) {
          awarded = Number(((matches / expected.length) * q.marks).toFixed(2));
        } else {
          isCorrect = false;
          neg = q.negativeMarks > 0 ? q.negativeMarks : 0;
        }
      } else {
        // mcq_single or dropdown
        if (expected.length > 0 && actual.length === 1 && expected.includes(actual[0])) {
          isCorrect = true;
          awarded = q.marks;
        } else {
          isCorrect = false;
          neg = q.negativeMarks > 0 ? q.negativeMarks : 0;
        }
      }

      if (isCorrect === true) { correctCount++; sec.correct++; top.correct++; }
      if (isCorrect === false) { incorrectCount++; sec.incorrect++; top.incorrect++; }

      objectiveScore += awarded;
      negativeMarksTotal += neg;
      sec.obtained += awarded - neg;
      top.obtained += awarded - neg;

      if (ans) {
        await db.assessmentAnswer.update({
          where: { id: ans.id },
          data: { isCorrect, marksAwarded: awarded, negativeApplied: neg, evaluationStatus: "Auto" },
        });
      }
    }

    sectionMap.set(secName, sec);
    topicMap.set(topName, top);
  }

  const finalScore = Number(Math.max(0, objectiveScore + descriptiveScore - negativeMarksTotal).toFixed(2));
  const percentage = totalPossibleMarks > 0 ? Number(((finalScore / totalPossibleMarks) * 100).toFixed(1)) : 0;
  const passingMarks = attempt.assignment.passingMarks;

  let evaluationStatus = attempt.evaluationStatus;
  let passStatus = "Pending Evaluation";

  if (pendingDescriptive > 0) {
    evaluationStatus = "Pending Evaluation";
    passStatus = "Pending Evaluation";
  } else {
    evaluationStatus = attempt.publishedAt ? "Published" : options?.finalise ? "Final" : "Provisional";
    if (passingMarks !== null && passingMarks !== undefined) {
      passStatus = finalScore >= passingMarks ? "Pass" : "Fail";
    } else {
      passStatus = percentage >= 50 ? "Pass" : "Fail";
    }
  }

  const sectionAnalytics = [...sectionMap.values()].map((s) => ({
    ...s,
    obtained: Number(s.obtained.toFixed(2)),
    percentage: s.max > 0 ? Number(((Math.max(0, s.obtained) / s.max) * 100).toFixed(1)) : 0,
  }));

  const topicAnalytics = [...topicMap.values()].map((t) => ({
    ...t,
    obtained: Number(t.obtained.toFixed(2)),
    percentage: t.max > 0 ? Number(((Math.max(0, t.obtained) / t.max) * 100).toFixed(1)) : 0,
    tag: t.max > 0 && (t.obtained / t.max) >= 0.7 ? "Strong" : (t.max > 0 && (t.obtained / t.max) < 0.5 ? "Needs Improvement" : "Average"),
  }));

  return db.assessmentAttempt.update({
    where: { id: attemptId },
    data: {
      totalQuestions: questions.length,
      attemptedCount,
      correctCount,
      incorrectCount,
      objectiveScore: Number(objectiveScore.toFixed(2)),
      descriptiveScore: Number(descriptiveScore.toFixed(2)),
      negativeMarksTotal: Number(negativeMarksTotal.toFixed(2)),
      totalPossibleMarks: Number(totalPossibleMarks.toFixed(2)),
      finalScore,
      percentage,
      passStatus,
      evaluationStatus,
      sectionAnalyticsJson: JSON.stringify(sectionAnalytics),
      topicAnalyticsJson: JSON.stringify(topicAnalytics),
    },
  });
}
