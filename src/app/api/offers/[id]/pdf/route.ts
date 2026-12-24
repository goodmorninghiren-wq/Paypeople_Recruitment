import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { buildExecutiveLetterPdf } from "@/lib/letter-pdf";
import { safeFileName } from "@/lib/export";
import { handle, requireAuth, ApiError } from "@/lib/api";

export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const download = new URL(req.url).searchParams.get("download") === "1";

    const offer = await db.offer.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { candidate: true, job: true },
    });
    if (!offer) throw new ApiError(404, "Offer not found");

    const canSeeComp = hasPermission(user.role, "view_confidential");
    const compText = canSeeComp ? `${offer.currency} ${offer.offeredCompensation}` : "Confidential";

    const pdf = buildExecutiveLetterPdf({
      kind: "Offer Letter",
      organizationName: user.organizationName,
      referenceNo: `OFR-${offer.id.slice(-6).toUpperCase()}-v${offer.version}`,
      issueDate: (offer.releasedAt || offer.createdAt).toISOString().slice(0, 10),
      candidateName: offer.candidate.name,
      candidateEmail: offer.candidate.email,
      designation: offer.designation,
      department: offer.job.department || "General",
      location: offer.job.location || "",
      summaryRows: [
        { label: "Offered Designation", value: offer.designation },
        { label: "Annual Compensation", value: compText },
        { label: "Proposed Joining Date", value: offer.joiningDate || "To be confirmed" },
        { label: "Reporting Manager", value: offer.reportingManager || "Hiring Manager" },
        { label: "Offer Valid Until", value: offer.expiresAt || "14 days from issue" },
      ],
      letterBody:
        offer.letterContent ||
        `Dear ${offer.candidate.name},\n\nWe are pleased to offer you the position of ${offer.designation} at ${user.organizationName}.\n\nProposed Joining Date: ${offer.joiningDate || "TBD"}`,
      employmentTerms: offer.employmentTerms,
    });

    const filename = safeFileName(`Offer-Letter-${offer.candidate.name}-v${offer.version}`, "pdf");
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  });
