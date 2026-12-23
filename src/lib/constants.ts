// OpenRecruitOS SaaS — Shared domain constants & types (Recruitment-only scope)

export const APP_NAME = "paypeople";
export const APP_TAGLINE = "recruitment by hksworkspace";
export const APP_BY = "by hksworkspace";
export const APP_COMPANY = "hksworkspace";
export const APP_WEBSITE = "hksworkspace.com";
export const APP_WEBSITE_URL = "https://hksworkspace.com";

/* ----------------------------- Pipeline Stages ----------------------------- */
export const DEFAULT_PIPELINE_STAGES = [
  { key: "application_received", name: "Application Received", order: 1, color: "slate", isTerminal: false, reminderDays: 2 },
  { key: "resume_screening", name: "Resume Screening", order: 2, color: "sky", isTerminal: false, reminderDays: 2 },
  { key: "shortlisted", name: "Shortlisted", order: 3, color: "blue", isTerminal: false, reminderDays: 3 },
  { key: "hr_interview", name: "HR Interview", order: 4, color: "indigo", isTerminal: false, reminderDays: 3 },
  { key: "technical_interview", name: "Technical Interview", order: 5, color: "violet", isTerminal: false, reminderDays: 3 },
  { key: "managerial_interview", name: "Managerial Interview", order: 6, color: "purple", isTerminal: false, reminderDays: 3 },
  { key: "final_interview", name: "Final Interview", order: 7, color: "fuchsia", isTerminal: false, reminderDays: 2 },
  { key: "selected", name: "Selected", order: 8, color: "cyan", isTerminal: false, reminderDays: 2 },
  { key: "offer_preparation", name: "Offer Preparation", order: 9, color: "teal", isTerminal: false, reminderDays: 2 },
  { key: "offer_released", name: "Offer Released", order: 10, color: "emerald", isTerminal: false, reminderDays: 5 },
  { key: "offer_accepted", name: "Offer Accepted", order: 11, color: "emerald", isTerminal: false, reminderDays: 5 },
  { key: "joining_formalities", name: "Joining Formalities", order: 12, color: "amber", isTerminal: false, reminderDays: 7 },
  { key: "joined", name: "Joined", order: 13, color: "emerald", isTerminal: true, reminderDays: 0 },
  { key: "rejected", name: "Rejected", order: 14, color: "red", isTerminal: true, reminderDays: 0 },
  { key: "on_hold", name: "On Hold", order: 15, color: "amber", isTerminal: true, reminderDays: 7 },
  { key: "withdrawn", name: "Withdrawn", order: 16, color: "slate", isTerminal: true, reminderDays: 0 },
] as const;

export const STAGES = DEFAULT_PIPELINE_STAGES.filter((s) => !s.isTerminal).map((s) => s.name);
export const ALL_STAGES = DEFAULT_PIPELINE_STAGES.map((s) => s.name);
export const REJECTED_STAGE = "Rejected";

export const JOB_STATUSES = [
  "Draft",
  "Pending Approval",
  "Open",
  "On Hold",
  "Closed",
  "Cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const APPROVAL_STATUSES = ["Pending", "Approved", "Rejected"] as const;
export const WORK_MODES = ["Onsite", "Hybrid", "Remote"] as const;
export const JOB_PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;
export const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Internship"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const CANDIDATE_SOURCES = [
  "LinkedIn",
  "Naukri",
  "Career Portal",
  "Referral",
  "Email",
  "Agency",
  "Import",
  "Manual",
] as const;

export const APPLICATION_STATUSES = [
  "Active",
  "Selected",
  "Offer Released",
  "Offer Accepted",
  "Joined",
  "Rejected",
  "On Hold",
  "Withdrawn",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const INTERVIEW_TYPES = [
  "HR",
  "Technical",
  "Managerial",
  "Final",
  "Practical Assessment",
] as const;

export const INTERVIEW_STATUSES = ["Scheduled", "Rescheduled", "Completed", "Cancelled"] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const FEEDBACK_RECOMMENDATIONS = [
  "Strongly Recommended",
  "Recommended",
  "Hold",
  "Not Recommended",
] as const;

export const OFFER_STATUSES = [
  "Draft",
  "Pending Approval",
  "Released",
  "Accepted",
  "Rejected",
  "Expired",
  "Revised",
] as const;

export const JOINING_STATUSES = [
  "Joining Pending",
  "Joining Documents Pending",
  "Documents Under Verification",
  "Joining Confirmed",
  "Joined",
  "Joining Deferred",
  "Did Not Join",
] as const;

export const DEFAULT_DOCUMENT_CATEGORIES = [
  { name: "Resume", description: "Original candidate CV / resume", isMandatory: true },
  { name: "Educational Certificates", description: "Degree certificates and mark sheets", isMandatory: false },
  { name: "Experience Certificates", description: "Relieving letters and experience proofs", isMandatory: false },
  { name: "Identity Documents", description: "Government ID / Passport / PAN", isMandatory: true },
  { name: "Candidate Photograph", description: "Recent passport-size photo", isMandatory: false },
  { name: "Offer Letter", description: "Issued offer letter PDF", isMandatory: false },
  { name: "Signed Offer Acceptance", description: "Candidate-signed offer acceptance", isMandatory: true },
  { name: "Joining Documents", description: "Joining forms and statutory declarations", isMandatory: true },
  { name: "Other Recruitment Documents", description: "Additional hiring attachments", isMandatory: false },
] as const;

export const DEFAULT_JOINING_CHECKLIST = [
  { label: "Signed offer acceptance received", description: "Verify candidate signed the latest offer version", isMandatory: true },
  { label: "Identity proof verified", description: "Confirm valid government-issued ID copy", isMandatory: true },
  { label: "Educational certificates verified", description: "Check highest qualification documents", isMandatory: true },
  { label: "Experience / relieving letters collected", description: "Collect from previous employer if applicable", isMandatory: false },
  { label: "Joining date confirmed with hiring manager", description: "Final onboarding readiness confirmation", isMandatory: true },
  { label: "Reporting manager & location assigned", description: "Confirm team reporting line before transfer", isMandatory: true },
] as const;

export const TRANSFER_STATUSES = [
  "Not Connected",
  "Pending Transfer",
  "Transfer In Progress",
  "Successfully Transferred",
  "Transfer Failed",
  "Transfer Requires Attention",
] as const;

export const NOTIFICATION_EVENTS = [
  { key: "new_application", label: "New candidate application" },
  { key: "awaiting_screening", label: "Candidate awaiting screening" },
  { key: "pending_recruiter_action", label: "Pending recruiter action" },
  { key: "upcoming_interview", label: "Upcoming interview" },
  { key: "pending_feedback", label: "Pending interview feedback" },
  { key: "interview_rescheduled", label: "Interview rescheduling" },
  { key: "pending_offer_approval", label: "Pending offer approval" },
  { key: "offer_expiry", label: "Offer expiry" },
  { key: "candidate_followup", label: "Candidate follow-up" },
  { key: "joining_approaching", label: "Joining date approaching" },
  { key: "pending_joining_docs", label: "Pending joining documents" },
  { key: "candidate_not_responding", label: "Candidate not responding" },
  { key: "candidate_did_not_join", label: "Candidate did not join" },
  { key: "ems_transfer_failed", label: "Employee transfer failure" },
] as const;

export const ROLES = [
  { key: "SUPER_ADMIN", label: "Super Admin", description: "Full platform access across organisations" },
  { key: "ORG_ADMIN", label: "Organisation Admin", description: "Users, roles, settings, integrations, reports" },
  { key: "HR_ADMIN", label: "HR Admin", description: "Offers, joining formalities, EMS transfers" },
  { key: "RECRUITMENT_MANAGER", label: "Recruitment Manager", description: "Team management, approvals, full reports" },
  { key: "RECRUITER", label: "Recruiter", description: "Positions, candidates, resumes, interviews, pipeline" },
  { key: "INTERVIEWER", label: "Interviewer", description: "Assigned interviews and interview feedback" },
] as const;
export type UserRole = (typeof ROLES)[number]["key"];

export const DEFAULT_EMS_FIELD_MAPPING: Record<string, string> = {
  name: "full_name",
  email: "personal_email",
  phone: "mobile_number",
  dateOfBirth: "date_of_birth",
  address: "address",
  department: "department",
  designation: "designation",
  joiningDate: "date_of_joining",
  employmentType: "employment_type",
  location: "work_location",
  reportingManager: "reporting_manager",
};

export function statusForStage(stage: string): ApplicationStatus {
  const s = stage.toLowerCase();
  if (s === "joined" || s === "hired") return "Joined";
  if (s === "rejected") return "Rejected";
  if (s === "on hold") return "On Hold";
  if (s === "withdrawn") return "Withdrawn";
  if (s === "offer accepted" || s === "joining formalities") return "Offer Accepted";
  if (s === "offer released") return "Offer Released";
  if (s === "selected" || s === "offer preparation") return "Selected";
  return "Active";
}

export function isValidStage(stage: string): boolean {
  return stage.trim().length > 0;
}

export function isValidInterviewStatus(s: string): s is InterviewStatus {
  return (INTERVIEW_STATUSES as readonly string[]).includes(s);
}

/* ----------------------------- Tone Maps ----------------------------- */
export const STAGE_STYLES: Record<string, string> = {
  "Application Received": "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  "Resume Screening": "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  Shortlisted: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
  "HR Interview": "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  "Technical Interview": "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800",
  "Managerial Interview": "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
  "Final Interview": "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800",
  Selected: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800",
  "Offer Preparation": "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
  "Offer Released": "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  "Offer Accepted": "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-700",
  "Joining Formalities": "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  Joined: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-200 dark:border-emerald-700",
  Rejected: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
  "On Hold": "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  Withdrawn: "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  // Legacy stage names for safety
  Applied: "bg-slate-100 text-slate-700 border-slate-200",
  Screening: "bg-sky-50 text-sky-700 border-sky-200",
  Interview: "bg-blue-50 text-blue-700 border-blue-200",
  Hired: "bg-emerald-100 text-emerald-800 border-emerald-300",
};

export const INTERVIEW_STATUS_STYLES: Record<string, string> = {
  Scheduled: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  Rescheduled: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  Cancelled: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
};

export const JOB_STATUS_STYLES: Record<string, string> = {
  Draft: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
  "Pending Approval": "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  Open: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300",
  "On Hold": "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300",
  Closed: "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400",
  Cancelled: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300",
};

export const PRIORITY_STYLES: Record<string, string> = {
  Low: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400",
  Medium: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300",
  High: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  Urgent: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300",
};

export const OFFER_STATUS_STYLES: Record<string, string> = {
  Draft: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
  "Pending Approval": "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  Released: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300",
  Accepted: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300",
  Rejected: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300",
  Expired: "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400",
  Revised: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300",
};

export const JOINING_STATUS_STYLES: Record<string, string> = {
  "Joining Pending": "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
  "Joining Documents Pending": "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  "Documents Under Verification": "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300",
  "Joining Confirmed": "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300",
  Joined: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-200",
  "Joining Deferred": "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300",
  "Did Not Join": "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300",
};

export const TRANSFER_STATUS_STYLES: Record<string, string> = {
  "Not Connected": "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
  "Pending Transfer": "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  "Transfer In Progress": "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300",
  "Successfully Transferred": "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300",
  "Transfer Failed": "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300",
  "Transfer Requires Attention": "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300",
};

export const RECOMMENDATION_STYLES: Record<string, string> = {
  "Strongly Recommended": "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-200",
  Recommended: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300",
  Hold: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  "Not Recommended": "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300",
};
