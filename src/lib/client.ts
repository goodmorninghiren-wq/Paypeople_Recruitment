// OpenRecruitOS SaaS — Complete typed client-side API & domain types

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  primaryColor: string;
};

export type AuthStatus = { users: number; firstRun: boolean };

export type Organization = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string;
  primaryColor: string;
  website: string;
  industry: string;
  timezone: string;
  description: string;
  dataRetentionDays: number;
};

export type OrgUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
};

export type PipelineStageConfig = {
  id: string;
  key: string;
  name: string;
  order: number;
  color: string;
  isTerminal: boolean;
  requiredFields: string;
  allowedRoles: string;
  reminderDays: number;
};

export type Job = {
  id: string;
  jobCode: string;
  title: string;
  department: string;
  designation: string;
  vacancies: number;
  employmentType: string;
  location: string;
  workMode: string;
  qualification: string;
  experience: string;
  skills: string;
  description: string;
  salary: string;
  hiringManager: string;
  assignedRecruiterId?: string | null;
  assignedRecruiter?: { id: string; name: string } | null;
  openingDate: string;
  closingDate: string;
  priority: string;
  approvalStatus: string;
  status: string;
  recruitmentCost: number;
  createdAt: string;
  updatedAt: string;
  _count?: { applications: number };
};

export type Candidate = {
  id: string;
  candidateCode: string;
  name: string;
  email: string;
  phone: string;
  altPhone: string;
  location: string;
  currentOrg: string;
  currentDesignation: string;
  totalExperience: string;
  relevantExperience: string;
  experience: string;
  salary: string;
  expectedSalary: string;
  noticePeriod: string;
  education: string;
  university: string;
  graduationYear: string;
  skills: string;
  certifications: string;
  linkedinUrl: string;
  portfolioUrl: string;
  dateOfBirth: string;
  address: string;
  resume: string;
  resumeName: string;
  resumeParseStatus: string;
  source: string;
  assignedRecruiterId?: string | null;
  assignedRecruiter?: { id: string; name: string } | null;
  notes: string;
  tags: string;
  privacyConsent: boolean;
  appliedAt: string;
  createdAt: string;
  updatedAt: string;
  _count?: { applications: number; documents?: number };
};

export type ApplicationHistoryEntry = {
  id: string;
  applicationId: string;
  previousStage: string;
  newStage: string;
  changedByName: string;
  remark: string;
  changedAt: string;
};

export type CandidateActivity = {
  id: string;
  type: string;
  title: string;
  description: string;
  actorName: string;
  createdAt: string;
};

export type InterviewFeedback = {
  id: string;
  interviewId: string;
  interviewerName: string;
  technicalScore: number;
  communicationScore: number;
  problemSolvingScore: number;
  experienceScore: number;
  skillsScore: number;
  overallRating: number;
  strengths: string;
  weaknesses: string;
  comments: string;
  recommendation: string;
  createdAt: string;
  interview?: {
    id: string;
    roundName: string;
    interviewType: string;
    date: string;
    application: {
      candidate: { id: string; name: string };
      job: { id: string; title: string };
    };
  };
};

export type Interview = {
  id: string;
  applicationId: string;
  roundName: string;
  interviewType: string;
  interviewerId?: string | null;
  interviewer: string;
  interviewerEmail: string;
  date: string;
  time: string;
  durationMinutes: number;
  location: string;
  meetingLink: string;
  instructions: string;
  status: string;
  feedback: string;
  googleEventId: string;
  googleCalendarSynced: boolean;
  calendarSyncError: string;
  createdAt: string;
  updatedAt: string;
  feedbacks?: InterviewFeedback[];
  application?: {
    id: string;
    stage: string;
    candidate: { id: string; name: string; email: string; phone?: string };
    job: { id: string; title: string; department?: string; location: string };
  };
};

export type Offer = {
  id: string;
  applicationId: string;
  candidateId: string;
  jobId: string;
  templateId?: string | null;
  version: number;
  designation: string;
  offeredCompensation: string;
  currency: string;
  joiningDate: string;
  reportingManager: string;
  employmentTerms: string;
  letterContent: string;
  status: string;
  approvedBy: string;
  releasedAt?: string | null;
  respondedAt?: string | null;
  expiresAt: string;
  remarks: string;
  createdAt: string;
  candidate?: { id: string; name: string; email: string; phone?: string };
  job?: { id: string; title: string; department?: string; location?: string };
  template?: { id: string; name: string } | null;
};

export type JoiningRecord = {
  id: string;
  applicationId: string;
  candidateId: string;
  jobId: string;
  confirmedJoiningDate: string;
  offeredDesignation: string;
  department: string;
  location: string;
  reportingManager: string;
  signedOfferReceived: boolean;
  checklistJson: string;
  recruiterRemarks: string;
  hrRemarks: string;
  status: string;
  updatedAt: string;
  candidate?: { id: string; candidateCode?: string; name: string; email: string; phone?: string; dateOfBirth?: string; address?: string };
  job?: { id: string; title: string; department?: string; designation?: string; employmentType?: string; location?: string };
  application?: { id: string; stage: string; status: string; employeeTransfers?: EmployeeTransfer[] };
};

export type CandidateDocument = {
  id: string;
  candidateId: string;
  category: string;
  fileName: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: string;
  verifiedByName: string;
  verifiedAt?: string | null;
  remarks: string;
  version: number;
  uploadedByName: string;
  createdAt: string;
  candidate?: { id: string; candidateCode?: string; name: string; email?: string };
};

export type EmployeeTransfer = {
  id: string;
  candidateId: string;
  applicationId: string;
  status: string;
  idempotencyKey: string;
  externalEmployeeId: string;
  payloadJson: string;
  selectedDocIdsJson: string;
  responseJson: string;
  errorMessage: string;
  attempts: number;
  transferredByName: string;
  transferredAt?: string | null;
  createdAt: string;
  candidate?: { id: string; candidateCode?: string; name: string; email: string };
  application?: { job: { id: string; title: string; department: string } };
};

export type IntegrationConfig = {
  id: string;
  provider: string;
  enabled: boolean;
  baseUrl: string;
  authMethod: string;
  hasSecret: boolean;
  maskedSecret: string;
  clientId: string;
  redirectUri: string;
  settingsJson: string;
  connectionStatus: string;
  lastSyncAt?: string | null;
  lastError: string;
  updatedAt: string;
};

export type Application = {
  id: string;
  candidateId: string;
  jobId: string;
  stage: string;
  status: string;
  source: string;
  recruiterRemarks: string;
  internalNotes: string;
  appliedAt: string;
  updatedAt: string;
  candidate?: Pick<Candidate, "id" | "candidateCode" | "name" | "email" | "phone" | "skills" | "experience" | "totalExperience" | "location" | "resume" | "resumeName" | "source">;
  job?: Pick<Job, "id" | "jobCode" | "title" | "department" | "location" | "employmentType" | "status">;
  history?: ApplicationHistoryEntry[];
  interviews?: Interview[];
  offers?: Offer[];
  joiningRecord?: JoiningRecord | null;
  employeeTransfers?: EmployeeTransfer[];
};

export type JobDetail = Job & {
  applications: (Application & {
    candidate: Pick<Candidate, "id" | "name" | "email" | "phone" | "skills" | "experience" | "location" | "source">;
    interviews: Interview[];
  })[];
};

export type CandidateDetail = Candidate & {
  applications: (Application & {
    job: Pick<Job, "id" | "title" | "department" | "designation" | "location" | "status" | "employmentType">;
    history: ApplicationHistoryEntry[];
    interviews: Interview[];
    offers: Offer[];
    joiningRecord?: JoiningRecord | null;
    employeeTransfers: EmployeeTransfer[];
  })[];
  documents: CandidateDocument[];
  activities: CandidateActivity[];
  emailLogs: { id: string; toEmail: string; subject: string; status: string; createdAt: string }[];
  employeeTransfers: EmployeeTransfer[];
};

export type DashboardData = {
  stats: {
    totalCandidates: number;
    newApplications: number;
    activeJobOpenings: number;
    underScreening: number;
    shortlisted: number;
    interviewsScheduled: number;
    interviewsCompleted: number;
    selectedCandidates: number;
    offersReleased: number;
    offersAccepted: number;
    candidatesJoined: number;
    rejectedCandidates: number;
    onHoldCandidates: number;
    candidateDropouts: number;
    avgTimeToHire: number;
    interviewConversionRatio: number;
    selectionRatio: number;
    offerAcceptanceRatio: number;
    totalApplications: number;
    pendingAssessments?: number;
  };
  pipelineStages: string[];
  pipeline: Record<string, number>;
  charts: {
    monthlyApplications: { month: string; count: number }[];
    positionWise: { position: string; count: number }[];
    sourceWise: { source: string; count: number }[];
    funnel: { stage: string; count: number }[];
    recruiterPerformance: { recruiter: string; jobs: number; applications: number; hires: number }[];
  };
  filters: {
    departments: string[];
    jobs: { id: string; title: string; department: string }[];
    recruiters: { id: string; name: string; role: string }[];
  };
  recentActivity: {
    id: string;
    applicationId: string;
    candidate: string;
    job: string;
    previousStage: string;
    newStage: string;
    changedByName: string;
    changedAt: string;
  }[];
  upcomingInterviews?: {
    id: string;
    candidateId: string;
    candidate: string;
    job: string;
    roundName: string;
    interviewType: string;
    interviewer: string;
    date: string;
    time: string;
    status: string;
    meetingLink: string;
  }[];
  recentApplications?: {
    id: string;
    candidateId: string;
    candidate: string;
    job: string;
    stage: string;
    source: string;
    appliedAt: string;
  }[];
  upcomingAssessments?: {
    id: string;
    title: string;
    templateName: string;
    candidate: string;
    job: string;
    availableFrom: string;
    durationMinutes: number;
    status: string;
  }[];
};

export type ParsedResume = {
  name: string;
  email: string;
  phone: string;
  skills: string;
  experience: string;
  totalExperience?: string;
  education: string;
  currentOrg?: string;
  currentDesignation?: string;
  previousEmployment?: string;
  certifications?: string;
  professionalQualifications?: string;
};

export type ParseResumeResult = {
  resume: string;
  resumeName: string;
  parsed: ParsedResume;
  parseError: string | null;
};

export type EmailTemplate = { id: string; key: string; name: string; subject: string; body: string; eventTrigger: string; isActive: boolean };
export type EmailLog = { id: string; toEmail: string; subject: string; body: string; templateKey: string; status: string; provider: string; errorMessage: string; createdAt: string; candidate?: { id: string; name: string } | null };
export type NotificationItem = { id: string; eventType: string; title: string; message: string; linkView: string; linkId: string; isRead: boolean; createdAt: string };
export type NotificationSetting = { id: string; eventType: string; inAppEnabled: boolean; emailEnabled: boolean; whatsappEnabled: boolean; reminderHours: number };
export type ChecklistItem = { id: string; label: string; description: string; isMandatory: boolean; order: number };
export type DocCategory = { id: string; name: string; description: string; isMandatory: boolean; order: number };
export type OfferTemplate = { id: string; name: string; designation: string; bodyHtml: string; employmentTerms: string; isDefault: boolean };
export type FeedbackTemplate = { id: string; interviewType: string; name: string; fieldsJson: string };
export type ResumeParseJob = { id: string; fileName: string; status: string; extractedJson: string; errorMessage: string; candidateId?: string | null; uploadedByName: string; createdAt: string };
export type ReportData = { title: string; type: string; headers: string[]; rows: unknown[][]; totalRows: number };
export type AuditLogEntry = { id: string; userName: string; action: string; entityType: string; entityId: string; detailsJson: string; createdAt: string };

export class ApiClientError extends Error {}

const inflightGets = new Map<string, Promise<unknown>>();
const getResponseCache = new Map<string, { data: unknown; expiresAt: number }>();
const CLIENT_GET_TTL_MS = 8_000;

export function invalidateClientCache() {
  getResponseCache.clear();
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const isGet = method === "GET" && !init?.headers;

  if (isGet) {
    const cached = getResponseCache.get(path);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existing = inflightGets.get(path);
    if (existing) {
      return existing as Promise<T>;
    }
  } else {
    // Any mutation invalidates cached GET responses so UI stays completely fresh
    getResponseCache.clear();
  }

  const exec = (async () => {
    const res = await fetch(path, {
      ...init,
      headers:
        init?.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json", ...init?.headers }
          : init?.headers,
      cache: "no-store",
    });
    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        if (data?.error) message = data.error;
      } catch {
        // ignore
      }
      throw new ApiClientError(message);
    }
    const parsed = (await res.json()) as T;
    if (isGet && !path.startsWith("/api/auth/me")) {
      getResponseCache.set(path, { data: parsed, expiresAt: Date.now() + CLIENT_GET_TTL_MS });
    }
    return parsed;
  })();

  if (isGet) {
    inflightGets.set(path, exec);
    exec.finally(() => inflightGets.delete(path)).catch(() => {});
  }

  return exec;
}

const qs = (params: Record<string, string | undefined>) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  const s = sp.toString();
  return s ? `?${s}` : "";
};

export const apiClient = {
  /* auth */
  login: (email: string, password: string) =>
    api<SessionUser>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (name: string, email: string, password: string, organizationName?: string) =>
    api<SessionUser>("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, organizationName }) }),
  authStatus: () => api<AuthStatus>("/api/auth/status"),
  logout: () => api<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  me: () => api<SessionUser>("/api/auth/me"),
  updateProfile: (name: string) =>
    api<SessionUser>("/api/auth/me", { method: "PUT", body: JSON.stringify({ name }) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api<{ ok: boolean }>("/api/auth/password", { method: "PUT", body: JSON.stringify({ currentPassword, newPassword }) }),

  /* org & users */
  getOrganization: () => api<Organization>("/api/organization"),
  updateOrganization: (data: Partial<Organization>) => api<Organization>("/api/organization", { method: "PUT", body: JSON.stringify(data) }),
  listUsers: () => api<OrgUser[]>("/api/users"),
  createUser: (data: { name: string; email: string; password?: string; role: string; department?: string }) =>
    api<OrgUser>("/api/users", { method: "POST", body: JSON.stringify(data) }),
  updateUser: (id: string, data: Partial<{ name: string; role: string; department: string; isActive: boolean }>) =>
    api<OrgUser>(`/api/users/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  listAuditLogs: () => api<AuditLogEntry[]>("/api/audit-logs"),

  /* jobs */
  listJobs: (filters?: { status?: string; department?: string; q?: string }) =>
    api<Job[]>(`/api/jobs${qs({ ...filters })}`),
  getJob: (id: string) => api<JobDetail>(`/api/jobs/${id}`),
  createJob: (data: Partial<Job>) => api<Job>("/api/jobs", { method: "POST", body: JSON.stringify(data) }),
  updateJob: (id: string, data: Partial<Job>) => api<Job>(`/api/jobs/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteJob: (id: string) => api<{ ok: boolean }>(`/api/jobs/${id}`, { method: "DELETE" }),

  /* candidates */
  listCandidates: (filters?: { q?: string; source?: string; recruiterId?: string; location?: string }) =>
    api<Candidate[]>(`/api/candidates${qs({ ...filters })}`),
  listCandidatesPage: (filters?: { q?: string; source?: string; recruiterId?: string; location?: string; hasResume?: string; page?: number; pageSize?: number }) =>
    api<{ items: Candidate[]; total: number; page: number; pageSize: number; totalPages: number; locations: string[] }>(
      `/api/candidates${qs({
        paginate: "1",
        q: filters?.q,
        source: filters?.source,
        recruiterId: filters?.recruiterId,
        location: filters?.location,
        hasResume: filters?.hasResume,
        page: filters?.page ? String(filters.page) : undefined,
        pageSize: filters?.pageSize ? String(filters.pageSize) : undefined,
      })}`
    ),
  getCandidate: (id: string) => api<CandidateDetail>(`/api/candidates/${id}`),
  createCandidate: (data: Partial<Candidate>) => api<Candidate>("/api/candidates", { method: "POST", body: JSON.stringify(data) }),
  updateCandidate: (id: string, data: Partial<Candidate>) => api<Candidate>(`/api/candidates/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteCandidate: (id: string) => api<{ ok: boolean }>(`/api/candidates/${id}`, { method: "DELETE" }),
  parseResume: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api<ParseResumeResult>("/api/candidates/parse-resume", { method: "POST", body: form });
  },
  bulkParseResumes: (files: File[]) => {
    const form = new FormData();
    for (const f of files) form.append("files", f);
    return api<{ queued: number; jobs: { id: string; fileName: string; status: string }[] }>("/api/candidates/bulk-parse", { method: "POST", body: form });
  },
  listParseJobs: () => api<ResumeParseJob[]>("/api/candidates/bulk-parse"),
  createCandidateFromParseJob: (parseJobId: string) =>
    api<{ ok: boolean; candidateId: string; name?: string; alreadyCreated?: boolean }>("/api/candidates/bulk-parse/create", { method: "POST", body: JSON.stringify({ parseJobId }) }),
  importCandidatesCsv: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api<{ imported: number; skippedDuplicates: number; errors: string[] }>("/api/candidates/import", { method: "POST", body: form });
  },
  listDuplicates: () => api<{ reason: string; key: string; candidates: Candidate[] }[]>("/api/candidates/duplicates"),
  mergeCandidates: (primaryId: string, duplicateId: string) =>
    api<{ ok: boolean; primaryId: string }>("/api/candidates/duplicates", { method: "POST", body: JSON.stringify({ primaryId, duplicateId }) }),
  resumeUrl: (key: string) => `/api/resumes?key=${encodeURIComponent(key)}`,

  /* applications & pipeline */
  listApplications: (filters?: { jobId?: string; candidateId?: string; stage?: string; compact?: boolean }) =>
    api<Application[]>(
      `/api/applications${qs({
        jobId: filters?.jobId,
        candidateId: filters?.candidateId,
        stage: filters?.stage,
        compact: filters?.compact ? "1" : undefined,
      })}`
    ),
  createApplication: (candidateId: string, jobId: string, stage?: string) =>
    api<Application>("/api/applications", { method: "POST", body: JSON.stringify({ candidateId, jobId, stage }) }),
  moveApplication: (id: string, stage: string, remark?: string) =>
    api<Application>(`/api/applications/${id}`, { method: "PUT", body: JSON.stringify({ stage, remark }) }),
  deleteApplication: (id: string) => api<{ ok: boolean }>(`/api/applications/${id}`, { method: "DELETE" }),
  listPipelineStages: () => api<PipelineStageConfig[]>("/api/pipeline-stages"),
  createPipelineStage: (data: Partial<PipelineStageConfig>) =>
    api<PipelineStageConfig>("/api/pipeline-stages", { method: "POST", body: JSON.stringify(data) }),
  updatePipelineStage: (data: Partial<PipelineStageConfig> & { id: string }) =>
    api<PipelineStageConfig & { movedApplications?: number }>("/api/pipeline-stages", { method: "PUT", body: JSON.stringify(data) }),
  reorderPipelineStages: (orderedIds: string[]) =>
    api<PipelineStageConfig[]>("/api/pipeline-stages", { method: "PUT", body: JSON.stringify({ action: "reorder", orderedIds }) }),
  deletePipelineStage: (id: string, moveToStage?: string) =>
    api<{ ok: boolean; movedApplications: number }>(
      `/api/pipeline-stages?id=${encodeURIComponent(id)}${moveToStage ? `&moveToStage=${encodeURIComponent(moveToStage)}` : ""}`,
      { method: "DELETE" }
    ),

  /* interviews & feedback */
  listInterviews: (status?: string) => api<Interview[]>(`/api/interviews${qs({ status })}`),
  listInterviewsPage: (filters?: { q?: string; status?: string; type?: string; interviewer?: string; dateFrom?: string; dateTo?: string; page?: number; pageSize?: number }) =>
    api<{ items: Interview[]; total: number; page: number; pageSize: number; totalPages: number; interviewers: string[] }>(
      `/api/interviews${qs({
        paginate: "1",
        q: filters?.q,
        status: filters?.status,
        type: filters?.type,
        interviewer: filters?.interviewer,
        dateFrom: filters?.dateFrom,
        dateTo: filters?.dateTo,
        page: filters?.page ? String(filters.page) : undefined,
        pageSize: filters?.pageSize ? String(filters.pageSize) : undefined,
      })}`
    ),
  createInterview: (data: Record<string, unknown>) =>
    api<Interview>("/api/interviews", { method: "POST", body: JSON.stringify(data) }),
  updateInterview: (id: string, data: Record<string, unknown>) =>
    api<Interview>(`/api/interviews/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteInterview: (id: string) => api<{ ok: boolean }>(`/api/interviews/${id}`, { method: "DELETE" }),
  listFeedback: (interviewId?: string) => api<InterviewFeedback[]>(`/api/feedback${qs({ interviewId })}`),
  submitFeedback: (data: Record<string, unknown>) => api<InterviewFeedback>("/api/feedback", { method: "POST", body: JSON.stringify(data) }),
  listFeedbackTemplates: () => api<FeedbackTemplate[]>("/api/feedback-templates"),
  createFeedbackTemplate: (data: { interviewType: string; name: string; fields: { key: string; label: string; type: string }[] }) =>
    api<FeedbackTemplate>("/api/feedback-templates", { method: "POST", body: JSON.stringify(data) }),

  /* offers */
  listOffers: () => api<Offer[]>("/api/offers"),
  createOffer: (data: Record<string, unknown>) =>
    api<Offer & { emailStatus?: string; emailMessage?: string }>("/api/offers", { method: "POST", body: JSON.stringify(data) }),
  updateOffer: (id: string, data: Record<string, unknown>) =>
    api<Offer & { emailStatus?: string; emailMessage?: string; ok?: boolean }>(`/api/offers/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  offerPdfUrl: (id: string, download = false) => `/api/offers/${id}/pdf${download ? "?download=1" : ""}`,
  listOfferTemplates: () => api<OfferTemplate[]>("/api/offer-templates"),
  createOfferTemplate: (data: Partial<OfferTemplate>) =>
    api<OfferTemplate>("/api/offer-templates", { method: "POST", body: JSON.stringify(data) }),
  updateOfferTemplate: (data: Partial<OfferTemplate> & { id: string }) =>
    api<OfferTemplate>("/api/offer-templates", { method: "PUT", body: JSON.stringify(data) }),
  deleteOfferTemplate: (id: string) =>
    api<{ ok: boolean }>(`/api/offer-templates?id=${encodeURIComponent(id)}`, { method: "DELETE" }),

  /* joining */
  listJoining: () => api<JoiningRecord[]>("/api/joining"),
  createJoining: (data: Record<string, unknown>) => api<JoiningRecord>("/api/joining", { method: "POST", body: JSON.stringify(data) }),
  updateJoining: (id: string, data: Record<string, unknown>) =>
    api<JoiningRecord & { ok?: boolean; emailStatus?: string; emailMessage?: string }>(`/api/joining/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  joiningPdfUrl: (id: string, download = false) => `/api/joining/${id}/pdf${download ? "?download=1" : ""}`,
  listJoiningChecklist: () => api<ChecklistItem[]>("/api/joining-checklist"),
  addJoiningChecklistItem: (data: { label: string; description?: string; isMandatory?: boolean }) =>
    api<ChecklistItem>("/api/joining-checklist", { method: "POST", body: JSON.stringify(data) }),
  deleteJoiningChecklistItem: (id: string) => api<{ ok: boolean }>(`/api/joining-checklist?id=${encodeURIComponent(id)}`, { method: "DELETE" }),

  /* documents */
  listDocuments: (filters?: { candidateId?: string; category?: string }) =>
    api<CandidateDocument[]>(`/api/documents${qs({ ...filters })}`),
  uploadDocument: (candidateId: string, category: string, file: File, remarks?: string) => {
    const form = new FormData();
    form.append("candidateId", candidateId);
    form.append("category", category);
    form.append("file", file);
    if (remarks) form.append("remarks", remarks);
    return api<CandidateDocument>("/api/documents", { method: "POST", body: form });
  },
  updateDocument: (id: string, data: { verificationStatus?: string; remarks?: string }) =>
    api<CandidateDocument>(`/api/documents/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteDocument: (id: string) => api<{ ok: boolean }>(`/api/documents/${id}`, { method: "DELETE" }),
  documentDownloadUrl: (id: string) => `/api/documents/download?id=${encodeURIComponent(id)}`,
  listDocumentCategories: () => api<DocCategory[]>("/api/document-categories"),
  addDocumentCategory: (data: { name: string; description?: string; isMandatory?: boolean }) =>
    api<DocCategory>("/api/document-categories", { method: "POST", body: JSON.stringify(data) }),
  deleteDocumentCategory: (id: string) => api<{ ok: boolean }>(`/api/document-categories?id=${encodeURIComponent(id)}`, { method: "DELETE" }),

  /* integrations & EMS */
  listIntegrations: () => api<IntegrationConfig[]>("/api/integrations"),
  saveIntegration: (data: Record<string, unknown>) => api<IntegrationConfig>("/api/integrations", { method: "PUT", body: JSON.stringify(data) }),
  testEms: () => api<{ ok: boolean; status: string; message: string }>("/api/integrations/ems/test", { method: "POST" }),
  listEmsTransfers: (candidateId?: string) => api<EmployeeTransfer[]>(`/api/integrations/ems/transfer${qs({ candidateId })}`),
  transferToEms: (data: Record<string, unknown>) =>
    api<{ ok: boolean; transferId?: string; externalEmployeeId?: string; status: string; message: string }>("/api/integrations/ems/transfer", { method: "POST", body: JSON.stringify(data) }),

  /* SMTP / IMAP Email Config */
  getEmailConfig: () =>
    api<{
      enabled: boolean;
      email: string;
      fromName: string;
      imapHost: string;
      imapPort: number;
      smtpHost: string;
      smtpPort: number;
      secure: boolean;
      hasSecret: boolean;
      maskedSecret: string;
      connectionStatus: string;
      lastSyncAt?: string | null;
      lastError: string;
    }>("/api/integrations/email"),
  saveEmailConfig: (data: {
    enabled: boolean;
    email: string;
    fromName: string;
    imapHost: string;
    imapPort: number;
    smtpHost: string;
    smtpPort: number;
    secure: boolean;
    password?: string;
  }) => api<{ ok: boolean }>("/api/integrations/email", { method: "PUT", body: JSON.stringify(data) }),
  testEmailConfig: (testTo?: string) =>
    api<{ ok: boolean; status: string; message: string; messageId?: string }>("/api/integrations/email", {
      method: "POST",
      body: JSON.stringify({ action: "test", testTo }),
    }),
  revealEmailPassword: () =>
    api<{ password: string }>("/api/integrations/email", {
      method: "POST",
      body: JSON.stringify({ action: "reveal" }),
    }),

  /* Google Calendar & Meet OAuth */
  getGoogleConfig: () =>
    api<{
      enabled: boolean;
      clientId: string;
      redirectUri: string;
      serviceAccountEmail: string;
      altClientId: string;
      hasClientSecret: boolean;
      maskedClientSecret: string;
      isAuthorized: boolean;
      connectedEmail: string;
      connectionStatus: string;
      lastSyncAt?: string | null;
      lastError: string;
    }>("/api/integrations/google"),
  saveGoogleConfig: (data: {
    clientId: string;
    clientSecret?: string;
    redirectUri: string;
    serviceAccountEmail?: string;
    altClientId?: string;
    enabled?: boolean;
  }) => api<{ ok: boolean }>("/api/integrations/google", { method: "PUT", body: JSON.stringify(data) }),
  googleAction: (action: "auth_url" | "test" | "disconnect" | "reveal_secret") =>
    api<{ ok?: boolean; url?: string; status?: string; message?: string; meetingUri?: string; clientSecret?: string }>(
      "/api/integrations/google",
      { method: "POST", body: JSON.stringify({ action }) }
    ),
  exchangeGoogleCode: (code: string, state: string) =>
    api<{ ok: boolean; email?: string; message: string }>("/api/integrations/google/callback", {
      method: "POST",
      body: JSON.stringify({ code, state }),
    }),

  /* emails & notifications */
  listEmailTemplates: () => api<EmailTemplate[]>("/api/email-templates"),
  updateEmailTemplate: (data: Partial<EmailTemplate> & { id: string }) =>
    api<EmailTemplate>("/api/email-templates", { method: "PUT", body: JSON.stringify(data) }),
  listEmailLogs: (candidateId?: string) => api<EmailLog[]>(`/api/emails${qs({ candidateId })}`),
  sendEmail: (data: Record<string, unknown>) => api<{ id: string; status: string; message: string }>("/api/emails", { method: "POST", body: JSON.stringify(data) }),
  listNotifications: () => api<{ items: NotificationItem[]; unread: number }>("/api/notifications"),
  markNotificationRead: (id?: string, markAllRead?: boolean) =>
    api<{ ok: boolean }>("/api/notifications", { method: "PUT", body: JSON.stringify({ id, markAllRead }) }),
  listNotificationSettings: () => api<NotificationSetting[]>("/api/notification-settings"),
  updateNotificationSetting: (data: Partial<NotificationSetting> & { eventType: string }) =>
    api<NotificationSetting>("/api/notification-settings", { method: "PUT", body: JSON.stringify(data) }),

  /* dashboard & reports */
  dashboard: (filters?: Record<string, string | undefined>) =>
    api<DashboardData>(`/api/dashboard${qs({ ...filters })}`),
  getReport: (type: string, filters?: Record<string, string | undefined>) =>
    api<ReportData>(`/api/reports${qs({ type, ...filters })}`),
};
