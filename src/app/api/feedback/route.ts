import { db } from "@/lib/db";
import { handle, json, readJson, recordActivity, requireAuth, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const interviewId = new URL(req.url).searchParams.get("interviewId") || "";
    const scope = user.role === "INTERVIEWER" ? user.id : "all";
    const cacheKey = `org:${user.organizationId}:feedback:${scope}:${interviewId}`;

    return cachedJsonResponse(cacheKey, 30, async () => {
      return db.interviewFeedback.findMany({
        where: {
          organizationId: user.organizationId,
          ...(interviewId ? { interviewId } : {}),
          // Interviewers only see their own submitted feedback
          ...(user.role === "INTERVIEWER" ? { interviewerId: user.id } : {}),
        },
        include: {
          interview: {
            include: {
              application: {
                include: {
                  candidate: { select: { id: true, name: true } },
                  job: { select: { id: true, title: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    // Both recruiters and assigned interviewers can submit feedback
    const user = await requireAuth(req);
    const body = await readJson(req);
    const interviewId = str(body.interviewId);
    if (!interviewId) throw new ApiError(400, "Interview ID is required");

    const interview = await db.interview.findFirst({
      where: { id: interviewId, organizationId: user.organizationId },
      include: { application: true },
    });
    if (!interview) throw new ApiError(404, "Interview not found");

    const clamp = (v: unknown) => Math.min(5, Math.max(1, num(v, 3)));
    const technicalScore = clamp(body.technicalScore);
    const communicationScore = clamp(body.communicationScore);
    const problemSolvingScore = clamp(body.problemSolvingScore);
    const experienceScore = clamp(body.experienceScore);
    const skillsScore = clamp(body.skillsScore);
    const overallRating = Number(
      ((technicalScore + communicationScore + problemSolvingScore + experienceScore + skillsScore) / 5).toFixed(1)
    );

    const fb = await db.interviewFeedback.create({
      data: {
        organizationId: user.organizationId,
        interviewId,
        interviewerId: user.id,
        interviewerName: user.name,
        technicalScore,
        communicationScore,
        problemSolvingScore,
        experienceScore,
        skillsScore,
        overallRating,
        strengths: str(body.strengths).trim(),
        weaknesses: str(body.weaknesses).trim(),
        comments: str(body.comments).trim(),
        recommendation: str(body.recommendation).trim() || "Recommended",
        customResponses: JSON.stringify(body.customResponses ?? {}),
      },
    });

    await db.interview.update({
      where: { id: interviewId },
      data: { status: "Completed", feedback: fb.comments || `${fb.recommendation} (${overallRating}/5)` },
    });
    await recordActivity({
      organizationId: user.organizationId,
      candidateId: interview.application.candidateId,
      applicationId: interview.applicationId,
      type: "feedback",
      title: `Feedback submitted (${fb.recommendation})`,
      description: `Overall rating ${overallRating}/5 by ${user.name}`,
      actorName: user.name,
    });
    invalidateOrgCache(user.organizationId, ["feedback", "interviews", "dashboard", "reports", "job_detail"]);
    return json(fb, 201);
  });
