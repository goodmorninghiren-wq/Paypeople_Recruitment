// Browser-safe constants for Developer Portal, API Scopes, Webhooks & Claude AI

export const API_SCOPES = [
  { key: "candidates:read", label: "Read candidates", group: "Candidates" },
  { key: "candidates:create", label: "Create candidates", group: "Candidates" },
  { key: "candidates:update", label: "Update candidates", group: "Candidates" },
  { key: "jobs:read", label: "Read jobs", group: "Jobs" },
  { key: "jobs:create", label: "Create jobs", group: "Jobs" },
  { key: "jobs:update", label: "Update jobs", group: "Jobs" },
  { key: "applications:read", label: "Read applications", group: "Applications" },
  { key: "applications:update", label: "Update application stages", group: "Applications" },
  { key: "interviews:read", label: "Read interviews", group: "Interviews" },
  { key: "interviews:create", label: "Create interviews", group: "Interviews" },
  { key: "feedback:submit", label: "Submit feedback", group: "Interviews" },
  { key: "offers:read", label: "Read offers", group: "Offers" },
  { key: "offers:create", label: "Create offers", group: "Offers" },
  { key: "joining:read", label: "Read joining information", group: "Joining" },
  { key: "employees:transfer", label: "Transfer employees", group: "Joining" },
  { key: "reports:read", label: "Read recruitment reports", group: "Reports" },
] as const;

export const CONNECTED_APP_TYPES = [
  "Employee Management",
  "Payroll System",
  "n8n Automation",
  "Claude AI",
  "External Application",
  "Custom Integration",
] as const;

export const WEBHOOK_EVENTS = [
  "candidate.created", "candidate.updated", "candidate.deleted",
  "candidate.status_changed", "candidate.resume_uploaded", "candidate.screening_completed",
  "job.created", "job.updated", "job.opened", "job.closed",
  "application.created", "application.updated", "application.stage_changed",
  "application.shortlisted", "application.rejected",
  "interview.scheduled", "interview.updated", "interview.cancelled",
  "interview.completed", "interview.feedback_submitted",
  "offer.created", "offer.sent", "offer.accepted", "offer.rejected", "offer.expired",
  "joining.documents_pending", "joining.confirmed", "candidate.joined", "candidate.did_not_join",
  "employee.transfer_requested", "employee.transfer_completed", "employee.transfer_failed",
] as const;

export const CLAUDE_MODELS = [
  "claude-3-5-sonnet-20241022",
  "claude-3-5-haiku-20241022",
  "claude-3-7-sonnet-20250219",
] as const;

export const CLAUDE_TASKS = [
  { key: "resume_summary", label: "Resume Summarisation" },
  { key: "candidate_summary", label: "Candidate Profile Summary" },
  { key: "job_summary", label: "Job Description Summary" },
  { key: "skill_extraction", label: "Skill Extraction" },
  { key: "skill_comparison", label: "Candidate-to-Job Skill Match" },
  { key: "feedback_summary", label: "Interview Feedback Summary" },
  { key: "report_summary", label: "Recruitment Report Summary" },
  { key: "email_draft", label: "Candidate Communication Draft" },
  { key: "analytics_explanation", label: "Hiring Analytics Explanation" },
] as const;
