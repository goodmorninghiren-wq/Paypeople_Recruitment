import { db } from "@/lib/db";
import { sendOrLogEmail, renderTemplate } from "@/lib/email";
import { handle, json, readJson, recordActivity, requireAuth, requirePermission, str, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const candidateId = new URL(req.url).searchParams.get("candidateId") || "";
    const logs = await db.emailLog.findMany({
      where: {
        organizationId: user.organizationId,
        ...(candidateId ? { candidateId } : {}),
      },
      include: { candidate: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    return json(logs);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const toEmail = str(body.toEmail).trim();
    const candidateId = str(body.candidateId).trim() || null;
    if (!toEmail) throw new ApiError(400, "Recipient email is required");

    let subject = str(body.subject).trim();
    let emailBody = str(body.body).trim();
    const templateKey = str(body.templateKey).trim();

    if (templateKey && (!subject || !emailBody)) {
      const tpl = await db.emailTemplate.findUnique({
        where: { organizationId_key: { organizationId: user.organizationId, key: templateKey } },
      });
      if (tpl) {
        const vars = {
          candidateName: str(body.candidateName) || "Candidate",
          jobTitle: str(body.jobTitle) || "the position",
          interviewDate: str(body.interviewDate) || "",
          interviewTime: str(body.interviewTime) || "",
          interviewLink: str(body.interviewLink) || "",
          recruiterName: user.name,
          organizationName: user.organizationName,
          joiningDate: str(body.joiningDate) || "",
        };
        subject = subject || renderTemplate(tpl.subject, vars);
        emailBody = emailBody || renderTemplate(tpl.body, vars);
      }
    }
    if (!subject || !emailBody) throw new ApiError(400, "Subject and body are required");

    const res = await sendOrLogEmail({
      organizationId: user.organizationId,
      candidateId,
      toEmail,
      subject,
      body: emailBody,
      templateKey,
    });

    if (candidateId) {
      await recordActivity({
        organizationId: user.organizationId,
        candidateId,
        type: "email",
        title: `Email ${res.status}: ${subject}`,
        description: `To: ${toEmail}`,
        actorName: user.name,
      });
    }
    return json(res, 201);
  });
