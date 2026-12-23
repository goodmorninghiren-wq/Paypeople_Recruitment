import { db } from "@/lib/db";
import { buildExcelXml, buildCsv, safeFileName } from "@/lib/export";
import { handle, requirePermission } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "export");
    const sp = new URL(req.url).searchParams;
    const format = sp.get("format") || "xls";
    const candidateId = sp.get("candidateId") || "";

    const joinings = await db.joiningRecord.findMany({
      where: {
        organizationId: user.organizationId,
        ...(candidateId ? { candidateId } : {}),
        status: { in: ["Joining Confirmed", "Joined", "Documents Under Verification", "Joining Pending"] },
      },
      include: {
        candidate: true,
        job: true,
        application: {
          include: { employeeTransfers: { orderBy: { createdAt: "desc" }, take: 1 } },
        },
      },
    });

    const headers = [
      "Candidate Code", "Full Name", "Personal Email", "Mobile Number", "Date of Birth", "Address",
      "Department", "Designation", "Employment Type", "Work Location", "Reporting Manager",
      "Confirmed Joining Date", "Joining Status", "Signed Offer", "Transfer Status", "External Employee ID",
    ];
    const rows = joinings.map((j) => {
      const tr = j.application.employeeTransfers[0];
      return [
        j.candidate.candidateCode || "-",
        j.candidate.name,
        j.candidate.email,
        j.candidate.phone,
        j.candidate.dateOfBirth || "-",
        j.candidate.address || "-",
        j.department || j.job.department || "-",
        j.offeredDesignation || j.job.designation || j.job.title,
        j.job.employmentType,
        j.location || j.job.location || "-",
        j.reportingManager || j.job.hiringManager || "-",
        j.confirmedJoiningDate || "-",
        j.status,
        j.signedOfferReceived ? "Yes" : "No",
        tr?.status || "Not Connected",
        tr?.externalEmployeeId || "-",
      ];
    });

    if (format === "csv") {
      return new Response(buildCsv(headers, rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeFileName("joined-candidates-ems-export", "csv")}"`,
        },
      });
    }
    return new Response(buildExcelXml("Joined Candidates", headers, rows), {
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFileName("joined-candidates-ems-export", "xls")}"`,
      },
    });
  });
