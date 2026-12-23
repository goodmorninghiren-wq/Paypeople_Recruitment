import { db } from "@/lib/db";
import { buildCsv, buildExcelXml, safeFileName } from "@/lib/export";
import { handle, requirePermission, ApiError } from "@/lib/api";
import { cachedJsonResponse } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const sp = new URL(req.url).searchParams;
    const type = sp.get("type") || "position_wise";
    const format = sp.get("format") || "json"; // json | csv | xls
    const from = sp.get("from") || "";
    const to = sp.get("to") || "";
    const jobId = sp.get("jobId") || "";
    const department = sp.get("department") || "";
    const recruiterId = sp.get("recruiterId") || "";

    const user = await requirePermission(req, format === "json" ? "view" : "export");
    const orgId = user.organizationId;

    const computeReport = async () => {
      const appWhere: Record<string, unknown> = { organizationId: orgId };
      if (jobId) appWhere.jobId = jobId;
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

      let title = "Recruitment Report";
      let headers: string[] = [];
      let rows: unknown[][] = [];

      if (type === "position_wise") {
        title = "Position-Wise Candidate Report";
        headers = ["Job Code", "Position", "Department", "Status", "Vacancies", "Applications", "Shortlisted", "Selected", "Joined"];
        const jobs = await db.job.findMany({
          where: {
            organizationId: orgId,
            ...(jobId ? { id: jobId } : {}),
            ...(department ? { department } : {}),
            ...(recruiterId ? { assignedRecruiterId: recruiterId } : {}),
          },
          include: { applications: { select: { stage: true } } },
        });
        rows = jobs.map((j) => [
          j.jobCode || "-",
          j.title,
          j.department || "-",
          j.status,
          j.vacancies,
          j.applications.length,
          j.applications.filter((a) => a.stage === "Shortlisted").length,
          j.applications.filter((a) => ["Selected", "Offer Preparation", "Offer Released", "Offer Accepted"].includes(a.stage)).length,
          j.applications.filter((a) => a.stage === "Joined").length,
        ]);
      } else if (type === "recruiter_performance") {
        title = "Recruiter Performance Report";
        headers = ["Recruiter", "Role", "Assigned Jobs", "Applications Managed", "Offers Released", "Joined"];
        const [users, jobs, offers] = await Promise.all([
          db.user.findMany({ where: { organizationId: orgId }, select: { id: true, name: true, role: true } }),
          db.job.findMany({ where: { organizationId: orgId }, include: { applications: { select: { stage: true } } } }),
          db.offer.findMany({ where: { organizationId: orgId, status: { not: "Draft" } }, select: { jobId: true } }),
        ]);
        const offersByJob = new Map<string, number>();
        for (const o of offers) offersByJob.set(o.jobId, (offersByJob.get(o.jobId) ?? 0) + 1);
        rows = users.map((u) => {
          const uJobs = jobs.filter((j) => j.assignedRecruiterId === u.id);
          let appCount = 0;
          let joined = 0;
          let offerCount = 0;
          for (const j of uJobs) {
            appCount += j.applications.length;
            joined += j.applications.filter((a) => a.stage === "Joined").length;
            offerCount += offersByJob.get(j.id) ?? 0;
          }
          return [u.name, u.role, uJobs.length, appCount, offerCount, joined];
        });
      } else if (type === "source_wise") {
        title = "Source-Wise Application Report";
        headers = ["Source", "Applications", "Shortlisted+", "Joined", "Rejected", "Conversion %"];
        const apps = await db.application.findMany({ where: appWhere, select: { source: true, stage: true } });
        // O(N) grouping instead of O(N^2) array spread
        const map = new Map<string, { total: number; shortlistedPlus: number; joined: number; rejected: number }>();
        for (const a of apps) {
          const k = a.source || "Manual";
          const cur = map.get(k) ?? { total: 0, shortlistedPlus: 0, joined: 0, rejected: 0 };
          cur.total++;
          if (!["Application Received", "Resume Screening", "Rejected", "Withdrawn"].includes(a.stage)) cur.shortlistedPlus++;
          if (a.stage === "Joined") cur.joined++;
          if (a.stage === "Rejected") cur.rejected++;
          map.set(k, cur);
        }
        rows = [...map.entries()].map(([src, v]) => [
          src,
          v.total,
          v.shortlistedPlus,
          v.joined,
          v.rejected,
          v.total ? Math.round((v.joined / v.total) * 100) : 0,
        ]);
      } else if (type === "application_status" || type === "selection" || type === "rejection") {
        title = type === "selection" ? "Selection Report" : type === "rejection" ? "Rejection Report" : "Application Status Report";
        headers = ["Candidate", "Email", "Position", "Department", "Source", "Stage", "Status", "Applied Date"];
        const apps = await db.application.findMany({
          where: {
            ...appWhere,
            ...(type === "selection"
              ? { stage: { in: ["Selected", "Offer Preparation", "Offer Released", "Offer Accepted", "Joining Formalities", "Joined"] } }
              : {}),
            ...(type === "rejection" ? { stage: "Rejected" } : {}),
          },
          include: {
            candidate: { select: { name: true, email: true } },
            job: { select: { title: true, department: true } },
          },
          orderBy: { appliedAt: "desc" },
        });
        rows = apps.map((a) => [
          a.candidate.name,
          a.candidate.email,
          a.job.title,
          a.job.department || "-",
          a.source,
          a.stage,
          a.status,
          a.appliedAt.toISOString().slice(0, 10),
        ]);
      } else if (type === "interview_schedule") {
        title = "Interview Schedule Report";
        headers = ["Candidate", "Position", "Round", "Type", "Interviewer", "Date", "Time", "Status", "Calendar Synced"];
        const items = await db.interview.findMany({
          where: {
            organizationId: orgId,
            ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
            ...(jobId ? { application: { jobId } } : {}),
          },
          include: {
            application: {
              include: {
                candidate: { select: { name: true } },
                job: { select: { title: true } },
              },
            },
          },
          orderBy: [{ date: "desc" }, { time: "desc" }],
        });
        rows = items.map((i) => [
          i.application.candidate.name,
          i.application.job.title,
          i.roundName,
          i.interviewType,
          i.interviewer,
          i.date,
          i.time,
          i.status,
          i.googleCalendarSynced ? "Yes" : "No",
        ]);
      } else if (type === "interview_feedback") {
        title = "Interview Feedback Report";
        headers = ["Candidate", "Position", "Interviewer", "Tech", "Comm", "Problem Solving", "Overall", "Recommendation"];
        const items = await db.interviewFeedback.findMany({
          where: { organizationId: orgId },
          include: {
            interview: {
              include: {
                application: {
                  include: {
                    candidate: { select: { name: true } },
                    job: { select: { title: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        });
        rows = items.map((f) => [
          f.interview.application.candidate.name,
          f.interview.application.job.title,
          f.interviewerName,
          f.technicalScore,
          f.communicationScore,
          f.problemSolvingScore,
          f.overallRating,
          f.recommendation,
        ]);
      } else if (type === "offer" || type === "offer_acceptance") {
        title = type === "offer_acceptance" ? "Offer Acceptance Report" : "Offer Report";
        headers = ["Candidate", "Position", "Designation", "Version", "Joining Date", "Status", "Approved By"];
        const items = await db.offer.findMany({
          where: {
            organizationId: orgId,
            ...(jobId ? { jobId } : {}),
            ...(type === "offer_acceptance" ? { status: { in: ["Released", "Accepted", "Rejected", "Expired"] } } : {}),
          },
          include: {
            candidate: { select: { name: true } },
            job: { select: { title: true } },
          },
          orderBy: { createdAt: "desc" },
        });
        rows = items.map((o) => [
          o.candidate.name,
          o.job.title,
          o.designation,
          `v${o.version}`,
          o.joiningDate || "-",
          o.status,
          o.approvedBy || "-",
        ]);
      } else if (type === "joining" || type === "did_not_join") {
        title = type === "did_not_join" ? "Did Not Join Report" : "Joining Report";
        headers = ["Candidate", "Position", "Department", "Joining Date", "Location", "Signed Offer", "Status"];
        const items = await db.joiningRecord.findMany({
          where: {
            organizationId: orgId,
            ...(jobId ? { jobId } : {}),
            ...(department ? { department } : {}),
            ...(type === "did_not_join" ? { status: "Did Not Join" } : {}),
          },
          include: {
            candidate: { select: { name: true } },
            job: { select: { title: true } },
          },
          orderBy: { updatedAt: "desc" },
        });
        rows = items.map((j) => [
          j.candidate.name,
          j.job.title,
          j.department || "-",
          j.confirmedJoiningDate || "-",
          j.location || "-",
          j.signedOfferReceived ? "Yes" : "No",
          j.status,
        ]);
      } else if (type === "time_to_hire") {
        title = "Time-to-Hire Report";
        headers = ["Candidate", "Position", "Applied Date", "Joined Date", "Days to Hire"];
        const apps = await db.application.findMany({
          where: { ...appWhere, stage: "Joined" },
          include: { candidate: { select: { name: true } }, job: { select: { title: true } } },
        });
        rows = apps.map((a) => [
          a.candidate.name,
          a.job.title,
          a.appliedAt.toISOString().slice(0, 10),
          a.updatedAt.toISOString().slice(0, 10),
          Math.max(1, Math.round((a.updatedAt.getTime() - a.appliedAt.getTime()) / 86_400_000)),
        ]);
      } else if (type === "monthly") {
        title = "Monthly Recruitment Report";
        headers = ["Month", "Applications", "Joined", "Rejected"];
        const apps = await db.application.findMany({ where: appWhere, select: { appliedAt: true, stage: true } });
        const map = new Map<string, { total: number; joined: number; rejected: number }>();
        for (const a of apps) {
          const k = a.appliedAt.toISOString().slice(0, 7);
          const cur = map.get(k) ?? { total: 0, joined: 0, rejected: 0 };
          cur.total++;
          if (a.stage === "Joined") cur.joined++;
          if (a.stage === "Rejected") cur.rejected++;
          map.set(k, cur);
        }
        rows = [...map.entries()].sort().map(([m, v]) => [m, v.total, v.joined, v.rejected]);
      } else if (type === "funnel") {
        title = "Recruitment Funnel Report";
        headers = ["Stage", "Count"];
        const [stages, apps] = await Promise.all([
          db.pipelineStage.findMany({ where: { organizationId: orgId }, orderBy: { order: "asc" }, select: { name: true } }),
          db.application.findMany({ where: appWhere, select: { stage: true } }),
        ]);
        const countByStage = new Map<string, number>();
        for (const a of apps) countByStage.set(a.stage, (countByStage.get(a.stage) ?? 0) + 1);
        rows = stages.map((s) => [s.name, countByStage.get(s.name) ?? 0]);
      } else if (type === "recruitment_cost") {
        title = "Recruitment Cost Report";
        headers = ["Job Code", "Position", "Department", "Vacancies", "Hired", "Total Cost", "Cost per Hire"];
        const jobs = await db.job.findMany({
          where: { organizationId: orgId, ...(jobId ? { id: jobId } : {}), ...(department ? { department } : {}) },
          include: { applications: { select: { stage: true } } },
        });
        rows = jobs.map((j) => {
          const hired = j.applications.filter((a) => a.stage === "Joined").length;
          return [
            j.jobCode || "-",
            j.title,
            j.department || "-",
            j.vacancies,
            hired,
            j.recruitmentCost,
            hired > 0 ? Math.round(j.recruitmentCost / hired) : j.recruitmentCost,
          ];
        });
      } else {
        throw new ApiError(400, "Unknown report type");
      }

      return { title, type, headers, rows, totalRows: rows.length };
    };

    if (format === "csv" || format === "xls") {
      const report = await computeReport();
      if (format === "csv") {
        return new Response(buildCsv(report.headers, report.rows), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${safeFileName(report.title, "csv")}"`,
          },
        });
      }
      return new Response(buildExcelXml(report.title, report.headers, report.rows), {
        headers: {
          "Content-Type": "application/vnd.ms-excel; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeFileName(report.title, "xls")}"`,
        },
      });
    }

    const cacheKey = `org:${orgId}:reports:${type}|${from}|${to}|${jobId}|${department}|${recruiterId}`;
    return cachedJsonResponse(cacheKey, 45, computeReport);
  });
