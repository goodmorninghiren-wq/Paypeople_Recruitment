import { db } from "@/lib/db";
import { v1Handle, v1Ok } from "@/lib/api-keys";

export const GET = async (req: Request) =>
  v1Handle(req, "reports:read", async (p) => {
    const type = new URL(req.url).searchParams.get("type") || "dashboard";
    const orgId = p.organizationId;

    const [jobs, candidates, applications, interviews, offers, joinings] = await Promise.all([
      db.job.findMany({ where: { organizationId: orgId } }),
      db.candidate.findMany({ where: { organizationId: orgId } }),
      db.application.findMany({ where: { organizationId: orgId } }),
      db.interview.findMany({ where: { organizationId: orgId } }),
      db.offer.findMany({ where: { organizationId: orgId } }),
      db.joiningRecord.findMany({ where: { organizationId: orgId } }),
    ]);

    if (type === "source_wise") {
      const map: Record<string, number> = {};
      for (const c of candidates) map[c.source || "Manual"] = (map[c.source || "Manual"] ?? 0) + 1;
      return v1Ok({ type, breakdown: map });
    }

    return v1Ok({
      type: "dashboard",
      openJobs: jobs.filter((j) => j.status === "Open").length,
      totalJobs: jobs.length,
      totalCandidates: candidates.length,
      totalApplications: applications.length,
      interviewsScheduled: interviews.filter((i) => i.status === "Scheduled" || i.status === "Rescheduled").length,
      interviewsCompleted: interviews.filter((i) => i.status === "Completed").length,
      offersReleased: offers.filter((o) => ["Released", "Accepted", "Rejected", "Expired"].includes(o.status)).length,
      offersAccepted: offers.filter((o) => o.status === "Accepted").length,
      joined: joinings.filter((j) => j.status === "Joined").length,
    });
  });
