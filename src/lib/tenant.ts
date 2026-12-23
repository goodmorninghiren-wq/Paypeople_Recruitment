// OpenRecruitOS SaaS — Per-Organization Tenant Bootstrapper
// Seeds isolated default pipeline stages, document categories, joining checklist,
// email templates, feedback templates, offer template, and notification settings.

import { db } from "@/lib/db";
import {
  DEFAULT_DOCUMENT_CATEGORIES,
  DEFAULT_EMS_FIELD_MAPPING,
  DEFAULT_JOINING_CHECKLIST,
  DEFAULT_PIPELINE_STAGES,
  NOTIFICATION_EVENTS,
} from "@/lib/constants";

export async function bootstrapOrganizationDefaults(organizationId: string, orgName: string) {
  // 16 default recruitment pipeline stages
  const stageCount = await db.pipelineStage.count({ where: { organizationId } });
  if (stageCount === 0) {
    await db.pipelineStage.createMany({
      data: DEFAULT_PIPELINE_STAGES.map((s) => ({
        organizationId,
        key: s.key,
        name: s.name,
        order: s.order,
        color: s.color,
        isTerminal: s.isTerminal,
        reminderDays: s.reminderDays,
        requiredFields: "[]",
        allowedRoles: "[]",
      })),
    });
  }

  // Document categories (recruitment & joining only)
  const docCatCount = await db.documentCategory.count({ where: { organizationId } });
  if (docCatCount === 0) {
    await db.documentCategory.createMany({
      data: DEFAULT_DOCUMENT_CATEGORIES.map((c, i) => ({
        organizationId,
        name: c.name,
        description: c.description,
        isMandatory: c.isMandatory,
        order: i + 1,
      })),
    });
  }

  // Joining checklist
  const checkCount = await db.joiningChecklistItem.count({ where: { organizationId } });
  if (checkCount === 0) {
    await db.joiningChecklistItem.createMany({
      data: DEFAULT_JOINING_CHECKLIST.map((item, i) => ({
        organizationId,
        label: item.label,
        description: item.description,
        isMandatory: item.isMandatory,
        order: i + 1,
      })),
    });
  }

  // Email templates
  const tplCount = await db.emailTemplate.count({ where: { organizationId } });
  if (tplCount === 0) {
    const defaults = [
      {
        key: "application_ack",
        name: "Application Acknowledgement",
        eventTrigger: "new_application",
        subject: "Application Received — {{jobTitle}} at {{organizationName}}",
        body: "Hi {{candidateName}},\n\nThank you for applying for the {{jobTitle}} position at {{organizationName}}. Our recruitment team is reviewing your profile and will get back to you shortly.\n\nRegards,\n{{recruiterName}}\n{{organizationName}}",
      },
      {
        key: "interview_invite",
        name: "Interview Invitation",
        eventTrigger: "upcoming_interview",
        subject: "Interview Invitation — {{jobTitle}} ({{interviewDate}} at {{interviewTime}})",
        body: "Hi {{candidateName}},\n\nWe are pleased to invite you for an interview for the {{jobTitle}} role at {{organizationName}}.\n\nDate: {{interviewDate}}\nTime: {{interviewTime}}\nMeeting Link: {{interviewLink}}\n\nPlease reply to confirm your availability.\n\nRegards,\n{{recruiterName}}",
      },
      {
        key: "interview_reminder",
        name: "Interview Reminder",
        eventTrigger: "upcoming_interview",
        subject: "Reminder: Upcoming Interview for {{jobTitle}}",
        body: "Hi {{candidateName}},\n\nThis is a friendly reminder for your upcoming interview on {{interviewDate}} at {{interviewTime}}.\nLink: {{interviewLink}}\n\nBest of luck,\n{{recruiterName}}",
      },
      {
        key: "shortlisted",
        name: "Shortlisting Update",
        eventTrigger: "shortlisted",
        subject: "Update on your application for {{jobTitle}}",
        body: "Hi {{candidateName}},\n\nGreat news! Your profile has been shortlisted for {{jobTitle}} at {{organizationName}}. We will share next steps soon.\n\nRegards,\n{{recruiterName}}",
      },
      {
        key: "rejection",
        name: "Application Status Update (Rejection)",
        eventTrigger: "rejected",
        subject: "Your application for {{jobTitle}} at {{organizationName}}",
        body: "Hi {{candidateName}},\n\nThank you for your time and interest in {{jobTitle}} at {{organizationName}}. After careful consideration, we will not be moving forward at this stage. We wish you the very best.\n\nRegards,\n{{recruiterName}}",
      },
      {
        key: "offer_letter",
        name: "Offer Letter",
        eventTrigger: "offer_released",
        subject: "Offer of Employment — {{jobTitle}} at {{organizationName}}",
        body: "Dear {{candidateName}},\n\nCongratulations! We are delighted to extend an offer for the position of {{jobTitle}} at {{organizationName}}. Your proposed joining date is {{joiningDate}}.\n\nPlease review and share your signed acceptance.\n\nWarm regards,\n{{recruiterName}}\n{{organizationName}}",
      },
      {
        key: "joining_instructions",
        name: "Joining Formalities Instructions",
        eventTrigger: "joining_approaching",
        subject: "Joining Formalities — {{jobTitle}} ({{joiningDate}})",
        body: "Hi {{candidateName}},\n\nWe look forward to welcoming you to {{organizationName}} on {{joiningDate}}. Please upload your pending joining documents and signed offer acceptance prior to joining.\n\nRegards,\n{{recruiterName}}",
      },
    ];
    await db.emailTemplate.createMany({
      data: defaults.map((t) => ({ organizationId, ...t })),
    });
  }

  // Feedback templates
  const fbCount = await db.feedbackTemplate.count({ where: { organizationId } });
  if (fbCount === 0) {
    await db.feedbackTemplate.createMany({
      data: [
        {
          organizationId,
          interviewType: "HR",
          name: "Standard HR Screening",
          fieldsJson: JSON.stringify([
            { key: "cultureFit", label: "Role alignment & motivation", type: "text" },
            { key: "noticeConfirmed", label: "Notice period confirmed", type: "text" },
          ]),
        },
        {
          organizationId,
          interviewType: "Technical",
          name: "Audit, Tax & Accounting Evaluation",
          fieldsJson: JSON.stringify([
            { key: "technicalStandards", label: "Ind AS / CARO / Form 3CD / GST knowledge", type: "text" },
            { key: "practicalWork", label: "Tally Prime / Finalisation / Excel assessment", type: "text" },
          ]),
        },
        {
          organizationId,
          interviewType: "Managerial",
          name: "Partner / Managerial Assessment",
          fieldsJson: JSON.stringify([
            { key: "clientHandling", label: "Client handling & statutory deadline discipline", type: "text" },
            { key: "teamReview", label: "Article supervision & audit review quality", type: "text" },
          ]),
        },
      ],
    });
  }

  // Offer template
  const offerTplCount = await db.offerTemplate.count({ where: { organizationId } });
  if (offerTplCount === 0) {
    await db.offerTemplate.create({
      data: {
        organizationId,
        name: "Standard Offer Letter",
        designation: "",
        isDefault: true,
        employmentTerms:
          "This offer is contingent upon successful verification of submitted educational, identity, and experience documents prior to joining.",
        bodyHtml: `Dear {{candidateName}},

We are pleased to offer you the position of {{designation}} in the {{department}} department at {{organizationName}}.

Compensation: {{currency}} {{offeredCompensation}} per annum
Proposed Joining Date: {{joiningDate}}
Work Location: {{location}}
Reporting Manager: {{reportingManager}}

Employment Terms:
{{employmentTerms}}

Please sign and return a copy of this letter to confirm your acceptance.

Sincerely,
Hiring Team
${orgName}`,
      },
    });
  }

  // Notification settings
  const nsCount = await db.notificationSetting.count({ where: { organizationId } });
  if (nsCount === 0) {
    await db.notificationSetting.createMany({
      data: NOTIFICATION_EVENTS.map((ev) => ({
        organizationId,
        eventType: ev.key,
        inAppEnabled: true,
        emailEnabled: true,
        whatsappEnabled: false,
        reminderHours: 24,
      })),
    });
  }

  // Default Integration Config rows (disabled/unconnected by default — NO fake live connections)
  const providers = [
    {
      provider: "employee_management",
      settingsJson: JSON.stringify({
        apiKeyHeader: "X-API-Key",
        createEmployeePath: "/api/employees",
        healthPath: "/api/health",
        transferDocuments: true,
        fieldMapping: DEFAULT_EMS_FIELD_MAPPING,
      }),
    },
    { provider: "google_calendar", settingsJson: JSON.stringify({ createMeetLinks: true, sendInvites: true }) },
    { provider: "gmail", settingsJson: JSON.stringify({ fromName: orgName, trackHistory: true }) },
    { provider: "linkedin", settingsJson: JSON.stringify({ mode: "partner_api_or_import" }) },
    { provider: "naukri", settingsJson: JSON.stringify({ mode: "partner_api_or_import" }) },
    { provider: "whatsapp", settingsJson: JSON.stringify({ mode: "optional_provider" }) },
  ];
  for (const p of providers) {
    await db.integrationConfig.upsert({
      where: { organizationId_provider: { organizationId, provider: p.provider } },
      update: {},
      create: {
        organizationId,
        provider: p.provider,
        enabled: false,
        connectionStatus: "Not Connected",
        settingsJson: p.settingsJson,
      },
    });
  }
}
