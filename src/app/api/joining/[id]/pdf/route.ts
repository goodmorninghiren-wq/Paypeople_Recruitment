import { db } from "@/lib/db";
import { buildExecutiveLetterPdf } from "@/lib/letter-pdf";
import { safeFileName } from "@/lib/export";
import { handle, requireAuth, ApiError } from "@/lib/api";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const download = new URL(req.url).searchParams.get("download") === "1";

    const jr = await db.joiningRecord.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!jr) throw new ApiError(404, "Joining record not found");

    let checklist: { label: string; completed: boolean; required: boolean }[] = [];
    try {
      checklist = JSON.parse(jr.checklistJson || "[]");
    } catch {}

    const checklistLines = checklist
      .map((c) => `  [${c.completed ? "DONE" : "PENDING"}] ${c.label}${c.required ? " (Mandatory)" : ""}`)
      .join("\n");

    const letterBody = `Dear ${jr.candidate.name},

We are delighted to confirm your joining details with ${user.organizationName} for the position of ${jr.offeredDesignation || jr.job.title}.

Please report on your confirmed joining date and ensure all mandatory onboarding documents are submitted for verification prior to joining.

Pre-Joining Document & Onboarding Checklist:
${checklistLines || "  * Please carry your educational, experience, and identity documents."}

${jr.hrRemarks ? `HR Remarks:\n${jr.hrRemarks}\n` : ""}
We look forward to welcoming you on board!

Warm regards,
${user.organizationName} Recruitment Team`;

    const pdf = buildExecutiveLetterPdf({
      kind: "Joining Confirmation Letter",
      organizationName: user.organizationName,
      referenceNo: `JOIN-${jr.id.slice(-6).toUpperCase()}`,
      issueDate: new Date().toISOString().slice(0, 10),
      candidateName: jr.candidate.name,
      candidateEmail: jr.candidate.email,
      designation: jr.offeredDesignation || jr.job.title,
      department: jr.department || jr.job.department || "General",
      location: jr.location || jr.job.location || "",
      summaryRows: [
        { label: "Confirmed Designation", value: jr.offeredDesignation || jr.job.title },
        { label: "Department", value: jr.department || jr.job.department || "-" },
        { label: "Confirmed Joining Date", value: jr.confirmedJoiningDate || "To be confirmed" },
        { label: "Work Location", value: jr.location || jr.job.location || "-" },
        { label: "Reporting Manager", value: jr.reportingManager || "Hiring Manager" },
        { label: "Joining Status", value: jr.status },
      ],
      letterBody,
    });

    const filename = safeFileName(`Joining-Letter-${jr.candidate.name}`, "pdf");
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  });
