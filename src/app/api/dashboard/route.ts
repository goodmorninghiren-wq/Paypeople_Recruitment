import { db } from "@/lib/db";
import { handle, requireAuth } from "@/lib/api";
import { cachedJsonResponse } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const orgId = user.organizationId;
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from") || "";
    const to = sp.get("to") || "";
    const department = sp.get("department") || "";
    const jobId = sp.get("jobId") || "";
    const recruiterId = sp.get("recruiterId") || "";
    const source = sp.get("source") || "";
    const status = sp.get("status") || "";

    const cacheKey = `org:${orgId}:dashboard:${from}|${to}|${department}|${jobId}|${recruiterId}|${source}|${status}`;

    return cachedJsonResponse(cacheKey, 45, async () => {
      const appWhere: Record<string, unknown> = { organizationId: orgId };
      if (jobId) appWhere.jobId = jobId;
      if (source) appWhere.source = source;
      if (status) appWhere.status = status;
      if (from || to) {
        appWhere.appliedAt = {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
        };
      }
      if (department || recruiterId) {
        appWhere.job = {
          ...(department ? { department } : {}),
          ...(recruiterId ? { assignedRecruiterId: recruiterId } : {}),
        };
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const [
        stages,
        allJobs,
        totalCandidatesCount,
        applications,
        interviewStatusGroups,
        offerStatusGroups,
        joiningStatusGroups,
        recruiters,
        recentHistory,
        upcomingInterviewsList,
        recentAppsList,
        pendingAssessmentsCount,
        upcomingAssessmentsList,
      ] = await Promise.all([
        db.pipelineStage.findMany({ where: { organizationId: orgId }, orderBy: { order: "asc" }, select: { name: true } }),
        // Single query for both filtered metrics AND filter dropdown options (fixes duplicate DB scan)
        db.job.findMany({
          where: { organizationId: orgId },
          select: { id: true, title: true, department: true, status: true, assignedRecruiterId: true },
          orderBy: { title: "asc" },
        }),
        // Aggregate count instead of transferring 1,000+ { id, name } candidate rows
        db.candidate.count({
          where: {
            organizationId: orgId,
            ...(source ? { source } : {}),
            ...(recruiterId ? { assignedRecruiterId: recruiterId } : {}),
          },
        }),
        db.application.findMany({
          where: appWhere,
          select: {
            id: true,
            jobId: true,
            stage: true,
            status: true,
            source: true,
            appliedAt: true,
            updatedAt: true,
          },
        }),
        // Push status aggregations down to PostgreSQL instead of fetching all rows
        db.interview.groupBy({
          by: ["status"],
          where: {
            organizationId: orgId,
            ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
          },
          _count: { _all: true },
        }),
        db.offer.groupBy({
          by: ["status"],
          where: {
            organizationId: orgId,
            ...(jobId ? { jobId } : {}),
          },
          _count: { _all: true },
        }),
        db.joiningRecord.groupBy({
          by: ["status"],
          where: {
            organizationId: orgId,
            ...(jobId ? { jobId } : {}),
            ...(department ? { department } : {}),
          },
          _count: { _all: true },
        }),
        db.user.findMany({
          where: { organizationId: orgId, role: { in: ["RECRUITER", "RECRUITMENT_MANAGER", "HR_ADMIN", "ORG_ADMIN"] } },
          select: { id: true, name: true, role: true },
        }),
        db.applicationHistory.findMany({
          where: { application: { organizationId: orgId } },
          orderBy: { changedAt: "desc" },
          take: 12,
          include: {
            application: {
              select: {
                id: true,
                candidate: { select: { name: true } },
                job: { select: { title: true } },
              },
            },
          },
        }),
        db.interview.findMany({
          where: {
            organizationId: orgId,
            status: { in: ["Scheduled", "Rescheduled"] },
            date: { gte: todayIso },
          },
          orderBy: [{ date: "asc" }, { time: "asc" }],
          take: 5,
          select: {
            id: true,
            roundName: true,
            interviewType: true,
            interviewer: true,
            date: true,
            time: true,
            status: true,
            meetingLink: true,
            application: {
              select: {
                candidate: { select: { id: true, name: true } },
                job: { select: { title: true } },
              },
            },
          },
        }),
        db.application.findMany({
          where: appWhere,
          orderBy: { appliedAt: "desc" },
          take: 5,
          select: {
            id: true,
            stage: true,
            source: true,
            appliedAt: true,
            candidate: { select: { id: true, name: true } },
            job: { select: { title: true } },
          },
        }),
        db.virtualInterviewAssignment.count({
          where: { organizationId: orgId, revokedAt: null, status: { in: ["Upcoming", "Active"] } },
        }),
        db.virtualInterviewAssignment.findMany({
          where: { organizationId: orgId, revokedAt: null, status: { in: ["Upcoming", "Active"] } },
          orderBy: { availableFrom: "asc" },
          take: 5,
          select: {
            id: true,
            title: true,
            candidateId: true,
            jobId: true,
            availableFrom: true,
            durationMinutes: true,
            status: true,
            template: { select: { name: true } },
          },
        }),
      ]);

      const assessmentCandIds = Array.from(new Set(upcomingAssessmentsList.map((a) => a.candidateId).filter(Boolean)));
      const assessmentCandidates = assessmentCandIds.length
        ? await db.candidate.findMany({
            where: { organizationId: orgId, id: { in: assessmentCandIds } },
            select: { id: true, name: true },
          })
        : [];

      const jobTitleMap = new Map(allJobs.map((j) => [j.id, j.title]));
      const candNameMap = new Map(assessmentCandidates.map((c) => [c.id, c.name]));
      const jobs = allJobs.filter((j) => {
        if (department && j.department !== department) return false;
        if (recruiterId && j.assignedRecruiterId !== recruiterId) return false;
        return true;
      });

      // Pipeline stage counts
      const pipeline: Record<string, number> = {};
      for (const st of stages) pipeline[st.name] = 0;
      const stageLowerCount = new Map<string, number>();
      for (const app of applications) {
        pipeline[app.stage] = (pipeline[app.stage] ?? 0) + 1;
        const lower = app.stage.toLowerCase();
        stageLowerCount.set(lower, (stageLowerCount.get(lower) ?? 0) + 1);
      }
      const countStage = (names: string[]) =>
        names.reduce((sum, n) => sum + (stageLowerCount.get(n.toLowerCase()) ?? 0), 0);

      const offerCount = (statuses: string[]) =>
        offerStatusGroups.reduce((s, g) => (statuses.includes(g.status) ? s + g._count._all : s), 0);
      const interviewCount = (statuses: string[]) =>
        interviewStatusGroups.reduce((s, g) => (statuses.includes(g.status) ? s + g._count._all : s), 0);
      const joiningCount = (statuses: string[]) =>
        joiningStatusGroups.reduce((s, g) => (statuses.includes(g.status) ? s + g._count._all : s), 0);

      const offersReleased = offerCount(["Released", "Accepted", "Rejected", "Expired"]);
      const offersAccepted = offerCount(["Accepted"]);
      const interviewsScheduled = interviewCount(["Scheduled", "Rescheduled"]);
      const interviewsCompleted = interviewCount(["Completed"]);
      const joined = applications.filter((a) => a.stage === "Joined" || a.status === "Joined").length;
      const selected = applications.filter((a) =>
        ["Selected", "Offer Preparation", "Offer Released", "Offer Accepted", "Joining Formalities", "Joined"].includes(a.stage)
      ).length;
      const rejected = applications.filter((a) => a.stage === "Rejected" || a.status === "Rejected").length;
      const onHold = applications.filter((a) => a.stage === "On Hold" || a.status === "On Hold").length;
      const dropouts =
        applications.filter((a) => a.stage === "Withdrawn" || a.status === "Withdrawn").length +
        joiningCount(["Did Not Join"]);

      // Real average time to hire (0 when no hires yet — no fabricated fallback)
      const hiredApps = applications.filter((a) => a.stage === "Joined" || a.status === "Joined");
      const avgTimeToHire = hiredApps.length
        ? Math.round(
            hiredApps.reduce((acc, a) => acc + Math.max(1, (a.updatedAt.getTime() - a.appliedAt.getTime()) / 86_400_000), 0) /
              hiredApps.length
          )
        : 0;

      // Monthly applications (last 6 months)
      const monthlyMap: Record<string, number> = {};
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        monthlyMap[d.toLocaleString("en-US", { month: "short", year: "2-digit" })] = 0;
      }
      for (const a of applications) {
        const k = new Date(a.appliedAt).toLocaleString("en-US", { month: "short", year: "2-digit" });
        if (k in monthlyMap) monthlyMap[k]++;
      }
      const monthlyApplications = Object.entries(monthlyMap).map(([month, count]) => ({ month, count }));

      // Position-wise applications
      const posMap = new Map<string, number>();
      const srcMap = new Map<string, number>();
      const appsByJob = new Map<string, { total: number; hires: number }>();

      for (const a of applications) {
        const title = jobTitleMap.get(a.jobId) || "Unknown";
        posMap.set(title, (posMap.get(title) ?? 0) + 1);
        const src = a.source || "Manual";
        srcMap.set(src, (srcMap.get(src) ?? 0) + 1);
        const agg = appsByJob.get(a.jobId) ?? { total: 0, hires: 0 };
        agg.total++;
        if (a.stage === "Joined" || a.status === "Joined") agg.hires++;
        appsByJob.set(a.jobId, agg);
      }

      const positionWise = [...posMap.entries()]
        .map(([position, count]) => ({ position, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      const sourceWise = [...srcMap.entries()]
        .map(([source, count]) => ({ source, count }))
        .sort((a, b) => b.count - a.count);

      const funnel = [
        { stage: "Applied", count: applications.length },
        { stage: "Screening", count: countStage(["Resume Screening", "Shortlisted", "HR Interview", "Technical Interview", "Managerial Interview", "Final Interview", "Selected", "Offer Preparation", "Offer Released", "Offer Accepted", "Joining Formalities", "Joined"]) },
        { stage: "Interview", count: countStage(["HR Interview", "Technical Interview", "Managerial Interview", "Final Interview", "Selected", "Offer Preparation", "Offer Released", "Offer Accepted", "Joining Formalities", "Joined"]) },
        { stage: "Selected", count: selected },
        { stage: "Offered", count: offersReleased || countStage(["Offer Released", "Offer Accepted", "Joining Formalities", "Joined"]) },
        { stage: "Joined", count: joined },
      ];

      // O(N) Recruiter-wise performance
      const jobsByRecruiter = new Map<string, string[]>();
      for (const j of jobs) {
        if (!j.assignedRecruiterId) continue;
        const arr = jobsByRecruiter.get(j.assignedRecruiterId) ?? [];
        arr.push(j.id);
        jobsByRecruiter.set(j.assignedRecruiterId, arr);
      }
      const recruiterPerformance = recruiters.map((r) => {
        const rJobIds = jobsByRecruiter.get(r.id) ?? [];
        let appCount = 0;
        let hires = 0;
        for (const jid of rJobIds) {
          const agg = appsByJob.get(jid);
          if (agg) {
            appCount += agg.total;
            hires += agg.hires;
          }
        }
        return { recruiter: r.name, jobs: rJobIds.length, applications: appCount, hires };
      });

      const interviewConversionRatio = applications.length
        ? Math.min(100, Math.round(((interviewsCompleted + interviewsScheduled) / applications.length) * 100))
        : 0;
      const selectionRatio = interviewsCompleted
        ? Math.min(100, Math.round((selected / Math.max(1, interviewsCompleted)) * 100))
        : applications.length
          ? Math.round((selected / applications.length) * 100)
          : 0;
      const offerAcceptanceRatio = offersReleased ? Math.round((offersAccepted / offersReleased) * 100) : 0;

      const departments = [...new Set(allJobs.map((j) => j.department).filter(Boolean))].sort();

      return {
        stats: {
          totalCandidates: totalCandidatesCount,
          newApplications: countStage(["Application Received"]),
          activeJobOpenings: jobs.filter((j) => j.status === "Open").length,
          underScreening: countStage(["Resume Screening"]),
          shortlisted: countStage(["Shortlisted"]),
          interviewsScheduled,
          interviewsCompleted,
          selectedCandidates: selected,
          offersReleased,
          offersAccepted,
          candidatesJoined: joined,
          rejectedCandidates: rejected,
          onHoldCandidates: onHold,
          candidateDropouts: dropouts,
          avgTimeToHire,
          interviewConversionRatio,
          selectionRatio,
          offerAcceptanceRatio,
          totalApplications: applications.length,
          pendingAssessments: pendingAssessmentsCount,
        },
        pipelineStages: stages.map((s) => s.name),
        pipeline,
        charts: {
          monthlyApplications,
          positionWise,
          sourceWise,
          funnel,
          recruiterPerformance,
        },
        filters: {
          departments,
          jobs: allJobs.map((j) => ({ id: j.id, title: j.title, department: j.department })),
          recruiters,
        },
        recentActivity: recentHistory.map((h) => ({
          id: h.id,
          applicationId: h.applicationId,
          candidate: h.application.candidate.name,
          job: h.application.job.title,
          previousStage: h.previousStage,
          newStage: h.newStage,
          changedByName: h.changedByName,
          changedAt: h.changedAt,
        })),
        upcomingInterviews: upcomingInterviewsList.map((iv) => ({
          id: iv.id,
          candidateId: iv.application.candidate.id,
          candidate: iv.application.candidate.name,
          job: iv.application.job.title,
          roundName: iv.roundName,
          interviewType: iv.interviewType,
          interviewer: iv.interviewer,
          date: iv.date,
          time: iv.time,
          status: iv.status,
          meetingLink: iv.meetingLink,
        })),
        recentApplications: recentAppsList.map((a) => ({
          id: a.id,
          candidateId: a.candidate.id,
          candidate: a.candidate.name,
          job: a.job.title,
          stage: a.stage,
          source: a.source,
          appliedAt: a.appliedAt,
        })),
        upcomingAssessments: upcomingAssessmentsList.map((a) => ({
          id: a.id,
          title: a.title,
          templateName: a.template.name,
          candidate: candNameMap.get(a.candidateId) || "Candidate",
          job: jobTitleMap.get(a.jobId) || "Position",
          availableFrom: a.availableFrom,
          durationMinutes: a.durationMinutes,
          status: a.status,
        })),
      };
    });
  });
