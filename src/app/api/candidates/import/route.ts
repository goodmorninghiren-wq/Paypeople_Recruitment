import { db } from "@/lib/db";
import { parseCsv, buildCsv } from "@/lib/export";
import { handle, json, requirePermission, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

export const GET = async () => {
  const headers = [
    "name", "email", "phone", "location", "currentOrg", "currentDesignation",
    "totalExperience", "currentSalary", "expectedSalary", "noticePeriod",
    "education", "university", "graduationYear", "skills", "source", "linkedinUrl", "notes",
  ];
  const sample = [
    [
      "Priya Joshi", "priya.joshi@example.com", "+91 98000 00000", "Ahmedabad", "Mehta Shah & Co.", "Audit Senior",
      "4 years", "900000", "1300000", "30 days", "Chartered Accountant (ICAI)", "ICAI", "2022",
      "Statutory Audit, Tax Audit, Ind AS, Tally Prime, GST", "LinkedIn", "https://linkedin.com/in/priyajoshi", "Qualified CA candidate",
    ],
  ];
  return new Response(buildCsv(headers, sample), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="candidate-import-template.csv"',
    },
  });
};

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "CSV file is required");
    const text = await file.text();
    const rows = parseCsv(text);
    if (rows.length < 2) throw new ApiError(400, "CSV must include a header row and at least one candidate");

    const headers = rows[0].map((h) => h.toLowerCase().trim());
    const idx = (name: string) => headers.indexOf(name.toLowerCase());
    const get = (row: string[], ...keys: string[]) => {
      for (const k of keys) {
        const i = idx(k);
        if (i >= 0 && row[i]) return row[i];
      }
      return "";
    };

    const existingEmails = new Set(
      (await db.candidate.findMany({ where: { organizationId: user.organizationId }, select: { email: true } }))
        .map((c) => c.email.toLowerCase())
        .filter(Boolean)
    );
    let count = await db.candidate.count({ where: { organizationId: user.organizationId } });
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const name = get(row, "name", "full name", "fullname");
      if (!name) {
        errors.push(`Row ${r + 1}: Missing candidate name`);
        continue;
      }
      const email = get(row, "email", "email id").toLowerCase();
      if (email && existingEmails.has(email)) {
        skipped++;
        continue;
      }
      count++;
      const totalExp = get(row, "totalExperience", "experience", "total experience");
      await db.candidate.create({
        data: {
          organizationId: user.organizationId,
          candidateCode: `CND-${String(count).padStart(4, "0")}`,
          name,
          email,
          phone: get(row, "phone", "mobile", "mobile number"),
          location: get(row, "location", "city"),
          currentOrg: get(row, "currentOrg", "current organisation", "company"),
          currentDesignation: get(row, "currentDesignation", "designation", "role"),
          totalExperience: totalExp,
          experience: totalExp,
          salary: get(row, "currentSalary", "salary"),
          expectedSalary: get(row, "expectedSalary", "expected salary"),
          noticePeriod: get(row, "noticePeriod", "notice period"),
          education: get(row, "education", "qualification", "highest qualification"),
          university: get(row, "university"),
          graduationYear: get(row, "graduationYear", "graduation year"),
          skills: get(row, "skills"),
          source: get(row, "source", "candidate source") || "Import",
          linkedinUrl: get(row, "linkedinUrl", "linkedin"),
          notes: get(row, "notes"),
          assignedRecruiterId: user.id,
          privacyConsent: true,
          consentAt: new Date(),
        },
      });
      if (email) existingEmails.add(email);
      imported++;
    }

    invalidateOrgCache(user.organizationId);
    return json({ imported, skippedDuplicates: skipped, errors });
  });
