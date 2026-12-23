// Browser-safe single source of truth for /api/v1 documentation & OpenAPI 3.1 generation.
// Keep every field, scope, query param, and example aligned with src/app/api/v1/** route handlers.

export type ApiDocParam = {
  name: string;
  in: "path" | "query" | "body";
  type: string;
  required?: boolean;
  description: string;
  example?: string;
};

export type ApiDocEndpoint = {
  id: string;
  group: "Candidates" | "Auth" | "Jobs" | "Applications" | "Interviews" | "Offers" | "Joining" | "Reports";
  method: "GET" | "POST" | "PUT";
  /** Path relative to /api/v1 */
  path: string;
  /** Default path for the interactive explorer */
  explorerPath: string;
  title: string;
  summary: string;
  description: string;
  scope: string | null;
  params?: ApiDocParam[];
  requestExample?: Record<string, unknown>;
  responseStatus: 200 | 201;
  responseExample: Record<string, unknown>;
  webhookEvents?: string[];
  notes?: string[];
};

export const API_DOC_GROUPS: ApiDocEndpoint["group"][] = [
  "Candidates",
  "Interviews",
  "Offers",
  "Applications",
  "Jobs",
  "Joining",
  "Reports",
  "Auth",
];

export const API_DOCS_ENDPOINTS: ApiDocEndpoint[] = [
  // ===================== CANDIDATES =====================
  {
    id: "candidates-list",
    group: "Candidates",
    method: "GET",
    path: "/candidates",
    explorerPath: "/api/v1/candidates?page=1&pageSize=25",
    title: "List & Search Candidates",
    summary: "Paginated candidate list with text search and source filter",
    description:
      "Returns candidates scoped to the API key's organisation, sorted newest first. Search matches candidate name, email, and skills.",
    scope: "candidates:read",
    params: [
      { name: "q", in: "query", type: "string", description: "Case-insensitive search across name, email, and skills.", example: "GST" },
      { name: "source", in: "query", type: "string", description: "Filter by exact candidate source (e.g. LinkedIn, Naukri, Referral, n8n Automation).", example: "LinkedIn" },
      { name: "page", in: "query", type: "integer", description: "Page number (min 1). Default: 1.", example: "1" },
      { name: "pageSize", in: "query", type: "integer", description: "Items per page (1–100). Default: 25.", example: "25" },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: [
        {
          id: "cand_abc123",
          candidateCode: "CND-0001",
          name: "Priya Mehta",
          email: "priya.mehta@example.com",
          phone: "+91 98765 43210",
          location: "Ahmedabad",
          currentOrg: "Mehta & Associates",
          currentDesignation: "Article Assistant",
          totalExperience: "2 years",
          relevantExperience: "1.5 years",
          noticePeriod: "30 days",
          education: "CA Intermediate",
          university: "ICAI",
          graduationYear: "2025",
          skills: ["GST", "GSTR-9", "Tally Prime", "TDS"],
          certifications: "",
          source: "LinkedIn",
          tags: ["Indirect Tax"],
          hasResume: true,
          resumeName: "priya-mehta-resume.pdf",
          notes: "Strong indirect tax filing exposure.",
          appliedAt: "2026-12-10T09:15:00.000Z",
          updatedAt: "2026-12-18T11:30:00.000Z",
        },
      ],
      meta: { page: 1, pageSize: 25, total: 12, totalPages: 1 },
    },
  },
  {
    id: "candidates-create",
    group: "Candidates",
    method: "POST",
    path: "/candidates",
    explorerPath: "/api/v1/candidates",
    title: "Create Candidate",
    summary: "Add a new candidate to the organisation database",
    description:
      "Creates a candidate record, automatically assigns the next `CND-XXXX` code, defaults `source` to the API key's connected app name, and triggers `candidate.created` webhooks.",
    scope: "candidates:create",
    params: [
      { name: "name", in: "body", type: "string", required: true, description: "Full name of the candidate." },
      { name: "email", in: "body", type: "string", description: "Email address (stored lowercased)." },
      { name: "phone", in: "body", type: "string", description: "Mobile / contact number." },
      { name: "location", in: "body", type: "string", description: "Current city / location." },
      { name: "currentOrg", in: "body", type: "string", description: "Current employer / CA firm." },
      { name: "currentDesignation", in: "body", type: "string", description: "Current job title / designation." },
      { name: "totalExperience", in: "body", type: "string", description: "Total experience (also accepts `experience` alias)." },
      { name: "education", in: "body", type: "string", description: "Highest qualification (e.g. CA Final, CA Inter, B.Com)." },
      { name: "skills", in: "body", type: "string[] | string", description: "Array of skill strings or comma-separated string." },
      { name: "source", in: "body", type: "string", description: "Candidate source. Defaults to API key's connectedApp or 'External API'." },
      { name: "notes", in: "body", type: "string", description: "Recruiter remarks / internal notes." },
      { name: "privacyConsent", in: "body", type: "boolean", description: "Candidate privacy consent flag. Defaults to true." },
    ],
    requestExample: {
      name: "Rohan Desai",
      email: "rohan.desai@example.com",
      phone: "+91 98250 11223",
      location: "Surat",
      currentOrg: "Desai Shah & Co.",
      currentDesignation: "Tax Executive",
      totalExperience: "3 years",
      education: "CA Final",
      skills: ["GST", "Income Tax", "Tally Prime", "Form 3CD"],
      source: "n8n Automation",
      notes: "Imported via external workflow.",
      privacyConsent: true,
    },
    responseStatus: 201,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "cand_new456",
        candidateCode: "CND-0013",
        name: "Rohan Desai",
        email: "rohan.desai@example.com",
        phone: "+91 98250 11223",
        location: "Surat",
        currentOrg: "Desai Shah & Co.",
        currentDesignation: "Tax Executive",
        totalExperience: "3 years",
        skills: ["GST", "Income Tax", "Tally Prime", "Form 3CD"],
        source: "n8n Automation",
        tags: [],
        hasResume: false,
        notes: "Imported via external workflow.",
      },
    },
    webhookEvents: ["candidate.created"],
  },
  {
    id: "candidates-get",
    group: "Candidates",
    method: "GET",
    path: "/candidates/{id}",
    explorerPath: "/api/v1/candidates/{id}",
    title: "Get Candidate Profile & Applications",
    summary: "Fetch full candidate DTO with all linked job applications",
    description:
      "Retrieves a single candidate belonging to the authenticated organisation, including every application linked to that candidate (sorted by most recently updated) with nested job metadata.",
    scope: "candidates:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Candidate ID returned by GET /candidates or POST /candidates." },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "cand_abc123",
        candidateCode: "CND-0001",
        name: "Priya Mehta",
        email: "priya.mehta@example.com",
        phone: "+91 98765 43210",
        location: "Ahmedabad",
        currentOrg: "Mehta & Associates",
        currentDesignation: "Article Assistant",
        totalExperience: "2 years",
        education: "CA Intermediate",
        skills: ["GST", "GSTR-9", "Tally Prime"],
        source: "LinkedIn",
        hasResume: true,
        applications: [
          {
            id: "app_xyz789",
            candidateId: "cand_abc123",
            jobId: "job_001",
            stage: "Technical Interview",
            status: "In Progress",
            source: "LinkedIn",
            recruiterRemarks: "Shortlisted for GST round",
            job: {
              id: "job_001",
              jobCode: "CA-2026-001",
              title: "Article Assistant - Indirect Tax",
              department: "Indirect Tax",
            },
          },
        ],
      },
    },
    notes: ["Returns 404 if the candidate does not exist or belongs to another organisation."],
  },
  {
    id: "candidates-update",
    group: "Candidates",
    method: "PUT",
    path: "/candidates/{id}",
    explorerPath: "/api/v1/candidates/{id}",
    title: "Update Candidate",
    summary: "Partially update candidate contact details, org, skills or notes",
    description:
      "Updates only the supplied fields on an existing candidate in your organisation and emits a `candidate.updated` webhook event.",
    scope: "candidates:update",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Candidate ID to update." },
      { name: "name", in: "body", type: "string", description: "Updated full name." },
      { name: "email", in: "body", type: "string", description: "Updated email (stored lowercased)." },
      { name: "phone", in: "body", type: "string", description: "Updated mobile number." },
      { name: "location", in: "body", type: "string", description: "Updated city / location." },
      { name: "currentOrg", in: "body", type: "string", description: "Updated current firm / organisation." },
      { name: "currentDesignation", in: "body", type: "string", description: "Updated current designation." },
      { name: "skills", in: "body", type: "string[] | string", description: "Replaces skills list (array or comma-separated string)." },
      { name: "notes", in: "body", type: "string", description: "Updated internal notes." },
    ],
    requestExample: {
      location: "Mumbai",
      currentDesignation: "Senior Tax Executive",
      skills: ["GST", "GSTR-9C", "Ind AS", "Tally Prime"],
      notes: "Relocation confirmed for Q1 2027.",
    },
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "cand_abc123",
        candidateCode: "CND-0001",
        name: "Priya Mehta",
        location: "Mumbai",
        currentDesignation: "Senior Tax Executive",
        skills: ["GST", "GSTR-9C", "Ind AS", "Tally Prime"],
        notes: "Relocation confirmed for Q1 2027.",
      },
    },
    webhookEvents: ["candidate.updated"],
  },

  // ===================== INTERVIEWS =====================
  {
    id: "interviews-list",
    group: "Interviews",
    method: "GET",
    path: "/interviews",
    explorerPath: "/api/v1/interviews",
    title: "List Interview Schedule",
    summary: "Retrieve up to 100 scheduled interviews sorted by date & time",
    description: "Lists interviews for the organisation ordered chronologically. Optionally filter by status.",
    scope: "interviews:read",
    params: [
      { name: "status", in: "query", type: "string", description: "Filter by status (e.g. Scheduled, Rescheduled, Completed, Cancelled).", example: "Scheduled" },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: [
        {
          id: "int_001",
          applicationId: "app_xyz789",
          roundName: "Technical Round - GST",
          interviewType: "Technical",
          interviewer: "CA Hiren Soni",
          interviewerEmail: "hiren@hksinstitute.com",
          date: "2026-12-28",
          time: "15:00",
          durationMinutes: 45,
          location: "",
          meetingLink: "https://meet.google.com/abc-defg-hij",
          status: "Scheduled",
          googleCalendarSynced: true,
        },
      ],
      meta: { total: 1 },
    },
  },
  {
    id: "interviews-create",
    group: "Interviews",
    method: "POST",
    path: "/interviews",
    explorerPath: "/api/v1/interviews",
    title: "Schedule Interview (+ Google Meet Sync)",
    summary: "Book an interview round and auto-generate a Google Meet link if connected",
    description:
      "Schedules an interview against an existing application. When Google Calendar/Meet OAuth is connected for the organisation, automatically creates a Calendar event, invites candidate & interviewer, and attaches the generated Meet link.",
    scope: "interviews:create",
    params: [
      { name: "applicationId", in: "body", type: "string", required: true, description: "Target application ID." },
      { name: "interviewer", in: "body", type: "string", required: true, description: "Interviewer full name." },
      { name: "date", in: "body", type: "string", required: true, description: "Interview date (YYYY-MM-DD).", example: "2026-12-28" },
      { name: "time", in: "body", type: "string", required: true, description: "Start time (HH:mm).", example: "15:00" },
      { name: "roundName", in: "body", type: "string", description: "Round title. Default: 'Interview Round'." },
      { name: "interviewType", in: "body", type: "string", description: "HR | Technical | Managerial | Final | Practical Assessment. Default: 'Technical'." },
      { name: "interviewerEmail", in: "body", type: "string", description: "Interviewer email for Google Calendar invitation." },
      { name: "durationMinutes", in: "body", type: "integer", description: "Duration in minutes. Default: 45." },
      { name: "instructions", in: "body", type: "string", description: "Instructions included in the calendar invite description." },
      { name: "meetingLink", in: "body", type: "string", description: "Fallback meeting URL if Google Meet is not connected." },
    ],
    requestExample: {
      applicationId: "app_xyz789",
      roundName: "Technical Round - Direct Tax",
      interviewType: "Technical",
      interviewer: "CA Hiren Soni",
      interviewerEmail: "hiren@hksinstitute.com",
      date: "2026-12-29",
      time: "11:00",
      durationMinutes: 45,
      instructions: "Please keep recent ITR/Form 3CD work samples ready.",
    },
    responseStatus: 201,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "int_002",
        applicationId: "app_xyz789",
        roundName: "Technical Round - Direct Tax",
        interviewType: "Technical",
        interviewer: "CA Hiren Soni",
        date: "2026-12-29",
        time: "11:00",
        durationMinutes: 45,
        meetingLink: "https://meet.google.com/xyz-uvwx-rst",
        status: "Scheduled",
        googleCalendarSynced: true,
      },
    },
    webhookEvents: ["interview.scheduled"],
  },
  {
    id: "interviews-get",
    group: "Interviews",
    method: "GET",
    path: "/interviews/{id}",
    explorerPath: "/api/v1/interviews/{id}",
    title: "Get Interview Details & Feedback",
    summary: "Fetch a single interview record along with submitted feedback forms",
    description: "Returns the interview DTO plus the `feedbacks` array submitted by interviewers.",
    scope: "interviews:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Interview ID." },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "int_001",
        applicationId: "app_xyz789",
        roundName: "Technical Round - GST",
        interviewType: "Technical",
        interviewer: "CA Hiren Soni",
        date: "2026-12-28",
        time: "15:00",
        durationMinutes: 45,
        meetingLink: "https://meet.google.com/abc-defg-hij",
        status: "Completed",
        googleCalendarSynced: true,
        feedbacks: [],
      },
    },
  },
  {
    id: "interviews-update",
    group: "Interviews",
    method: "PUT",
    path: "/interviews/{id}",
    explorerPath: "/api/v1/interviews/{id}",
    title: "Update, Reschedule or Cancel Interview",
    summary: "Update interview date, time or status",
    description:
      "Updates schedule time/date or transitions status (`Scheduled`, `Rescheduled`, `Completed`, `Cancelled`). Automatically dispatches the corresponding webhook event.",
    scope: "interviews:create",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Interview ID." },
      { name: "date", in: "body", type: "string", description: "New date (YYYY-MM-DD)." },
      { name: "time", in: "body", type: "string", description: "New start time (HH:mm)." },
      { name: "status", in: "body", type: "string", description: "Scheduled | Rescheduled | Completed | Cancelled." },
    ],
    requestExample: {
      date: "2026-12-30",
      time: "16:30",
      status: "Rescheduled",
    },
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "int_001",
        date: "2026-12-30",
        time: "16:30",
        status: "Rescheduled",
      },
    },
    webhookEvents: ["interview.updated", "interview.cancelled", "interview.completed"],
  },

  // ===================== OFFERS =====================
  {
    id: "offers-list",
    group: "Offers",
    method: "GET",
    path: "/offers",
    explorerPath: "/api/v1/offers",
    title: "List Offers",
    summary: "List up to 100 offer versions across the organisation",
    description:
      "Returns offer records newest first. For least-privilege security, `offeredCompensation` is masked as `'Restricted'` unless the caller also holds `offers:create` (or uses an authorised admin session).",
    scope: "offers:read",
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: [
        {
          id: "off_001",
          applicationId: "app_xyz789",
          candidateId: "cand_abc123",
          jobId: "job_001",
          version: 1,
          designation: "Article Assistant - Indirect Tax",
          offeredCompensation: "Restricted",
          currency: "INR",
          joiningDate: "2027-01-15",
          reportingManager: "CA Hiren Soni",
          status: "Released",
          approvedBy: "HR Admin",
        },
      ],
    },
    notes: ["Grant `offers:create` scope on the API key to view `offeredCompensation` values."],
  },
  {
    id: "offers-create",
    group: "Offers",
    method: "POST",
    path: "/offers",
    explorerPath: "/api/v1/offers",
    title: "Create Offer Version",
    summary: "Create a new offer draft or revision for an application",
    description:
      "Automatically increments `version` per application (`1`, `2`, ...) and emits `offer.created`.",
    scope: "offers:create",
    params: [
      { name: "applicationId", in: "body", type: "string", required: true, description: "Target application ID." },
      { name: "designation", in: "body", type: "string", description: "Offered role title. Defaults to the job's designation/title." },
      { name: "offeredCompensation", in: "body", type: "string", description: "Compensation / stipend text. Default: 'TBD'." },
      { name: "currency", in: "body", type: "string", description: "Currency code. Default: 'INR'." },
      { name: "joiningDate", in: "body", type: "string", description: "Proposed joining date (YYYY-MM-DD)." },
      { name: "reportingManager", in: "body", type: "string", description: "Reporting partner / manager." },
      { name: "status", in: "body", type: "string", description: "Offer status. Default: 'Draft'." },
    ],
    requestExample: {
      applicationId: "app_xyz789",
      designation: "Senior GST Executive",
      offeredCompensation: "6,50,000 LPA",
      currency: "INR",
      joiningDate: "2027-01-15",
      reportingManager: "CA Hiren Soni",
      status: "Draft",
    },
    responseStatus: 201,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "off_002",
        applicationId: "app_xyz789",
        candidateId: "cand_abc123",
        jobId: "job_001",
        version: 2,
        designation: "Senior GST Executive",
        offeredCompensation: "6,50,000 LPA",
        currency: "INR",
        joiningDate: "2027-01-15",
        reportingManager: "CA Hiren Soni",
        status: "Draft",
      },
    },
    webhookEvents: ["offer.created"],
  },
  {
    id: "offers-get",
    group: "Offers",
    method: "GET",
    path: "/offers/{id}",
    explorerPath: "/api/v1/offers/{id}",
    title: "Get Offer Details",
    summary: "Fetch a single offer record by ID",
    description:
      "Retrieves an offer belonging to your organisation. Masks `offeredCompensation` as `'Restricted'` unless the API key also includes `offers:create`.",
    scope: "offers:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Offer ID." },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "off_001",
        applicationId: "app_xyz789",
        version: 1,
        designation: "Article Assistant - Indirect Tax",
        offeredCompensation: "Restricted",
        currency: "INR",
        joiningDate: "2027-01-15",
        status: "Released",
      },
    },
  },
  {
    id: "offers-update",
    group: "Offers",
    method: "PUT",
    path: "/offers/{id}",
    explorerPath: "/api/v1/offers/{id}",
    title: "Update Offer Status",
    summary: "Mark an offer Released, Accepted, Rejected, or Expired",
    description: "Updates the offer acceptance status and emits the corresponding offer webhook event.",
    scope: "offers:create",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Offer ID." },
      { name: "status", in: "body", type: "string", description: "Draft | Released | Accepted | Rejected | Expired." },
    ],
    requestExample: { status: "Accepted" },
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: { id: "off_001", version: 1, status: "Accepted" },
    },
    webhookEvents: ["offer.sent", "offer.accepted", "offer.rejected", "offer.expired"],
  },

  // ===================== APPLICATIONS =====================
  {
    id: "applications-list",
    group: "Applications",
    method: "GET",
    path: "/applications",
    explorerPath: "/api/v1/applications",
    title: "List Applications",
    summary: "List up to 100 job applications with nested candidate & job summaries",
    description: "Filter by `jobId`, `candidateId`, or pipeline `stage`.",
    scope: "applications:read",
    params: [
      { name: "jobId", in: "query", type: "string", description: "Filter by Job ID." },
      { name: "candidateId", in: "query", type: "string", description: "Filter by Candidate ID." },
      { name: "stage", in: "query", type: "string", description: "Filter by exact pipeline stage name.", example: "Shortlisted" },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: [
        {
          id: "app_xyz789",
          candidateId: "cand_abc123",
          jobId: "job_001",
          stage: "Shortlisted",
          status: "In Progress",
          source: "LinkedIn",
          recruiterRemarks: "",
          candidate: { id: "cand_abc123", name: "Priya Mehta", email: "priya.mehta@example.com" },
          job: { id: "job_001", jobCode: "CA-2026-001", title: "Article Assistant - Indirect Tax", department: "Indirect Tax" },
        },
      ],
      meta: { total: 1 },
    },
  },
  {
    id: "applications-create",
    group: "Applications",
    method: "POST",
    path: "/applications",
    explorerPath: "/api/v1/applications",
    title: "Create Application",
    summary: "Attach an existing candidate to a job opening",
    description:
      "Links a candidate and job within the same organisation, records initial stage history, and triggers `application.created`.",
    scope: "applications:update",
    params: [
      { name: "candidateId", in: "body", type: "string", required: true, description: "Existing Candidate ID." },
      { name: "jobId", in: "body", type: "string", required: true, description: "Existing Job ID." },
      { name: "stage", in: "body", type: "string", description: "Initial stage. Default: 'Application Received'." },
    ],
    requestExample: {
      candidateId: "cand_abc123",
      jobId: "job_001",
      stage: "Application Received",
    },
    responseStatus: 201,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "app_new100",
        candidateId: "cand_abc123",
        jobId: "job_001",
        stage: "Application Received",
        status: "New",
      },
    },
    webhookEvents: ["application.created"],
  },
  {
    id: "applications-get",
    group: "Applications",
    method: "GET",
    path: "/applications/{id}",
    explorerPath: "/api/v1/applications/{id}",
    title: "Get Application & Stage History",
    summary: "Fetch one application with complete chronological stage history",
    description: "Includes candidate, job, and the full `history[]` array of stage transitions.",
    scope: "applications:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Application ID." },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "app_xyz789",
        stage: "Shortlisted",
        status: "In Progress",
        history: [
          { previousStage: "Application Received", newStage: "Shortlisted", changedByName: "API Key: n8n", changedAt: "2026-12-20T10:00:00.000Z" },
        ],
      },
    },
  },
  {
    id: "applications-update",
    group: "Applications",
    method: "PUT",
    path: "/applications/{id}",
    explorerPath: "/api/v1/applications/{id}",
    title: "Move Application Stage",
    summary: "Advance/change stage, update status & remarks, and emit webhook",
    description:
      "When `stage` changes, writes an `ApplicationHistory` record and emits `application.shortlisted`, `application.rejected`, `candidate.joined`, or `application.stage_changed`.",
    scope: "applications:update",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Application ID." },
      { name: "stage", in: "body", type: "string", description: "Target pipeline stage name." },
      { name: "recruiterRemarks", in: "body", type: "string", description: "Updated recruiter notes/remarks." },
    ],
    requestExample: {
      stage: "Shortlisted",
      recruiterRemarks: "Strong Tally & GSTR-9C hands-on experience.",
    },
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "app_xyz789",
        stage: "Shortlisted",
        status: "In Progress",
        recruiterRemarks: "Strong Tally & GSTR-9C hands-on experience.",
      },
    },
    webhookEvents: ["application.stage_changed", "application.shortlisted", "application.rejected", "candidate.joined"],
  },

  // ===================== JOBS =====================
  {
    id: "jobs-list",
    group: "Jobs",
    method: "GET",
    path: "/jobs",
    explorerPath: "/api/v1/jobs?status=Open",
    title: "List Job Openings",
    summary: "List job requisitions filtered by status or department",
    description: "Returns all matching jobs for the organisation sorted newest first.",
    scope: "jobs:read",
    params: [
      { name: "status", in: "query", type: "string", description: "Draft | Pending Approval | Open | On Hold | Closed | Cancelled.", example: "Open" },
      { name: "department", in: "query", type: "string", description: "Filter by exact department name.", example: "Indirect Tax" },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: [
        {
          id: "job_001",
          jobCode: "CA-2026-001",
          title: "Article Assistant - Indirect Tax",
          department: "Indirect Tax",
          designation: "Article Assistant",
          vacancies: 3,
          employmentType: "Articleship",
          location: "Ahmedabad",
          workMode: "Onsite",
          skills: ["GST", "Tally Prime", "GSTR-9"],
          status: "Open",
        },
      ],
      meta: { total: 1 },
    },
  },
  {
    id: "jobs-create",
    group: "Jobs",
    method: "POST",
    path: "/jobs",
    explorerPath: "/api/v1/jobs",
    title: "Create Job Opening",
    summary: "Create a new job requisition and emit job.created webhook",
    description: "Auto-generates `jobCode` if omitted (`JOB-YYYY-XXX`).",
    scope: "jobs:create",
    params: [
      { name: "title", in: "body", type: "string", required: true, description: "Job title." },
      { name: "jobCode", in: "body", type: "string", description: "Optional custom job code." },
      { name: "department", in: "body", type: "string", description: "Department / practice area." },
      { name: "designation", in: "body", type: "string", description: "Designation (defaults to title)." },
      { name: "vacancies", in: "body", type: "integer", description: "Number of openings. Default: 1." },
      { name: "employmentType", in: "body", type: "string", description: "Full-time | Articleship | Contract etc. Default: 'Full-time'." },
      { name: "location", in: "body", type: "string", description: "Job location." },
      { name: "workMode", in: "body", type: "string", description: "Onsite | Hybrid | Remote. Default: 'Onsite'." },
      { name: "qualification", in: "body", type: "string", description: "Required qualification." },
      { name: "experience", in: "body", type: "string", description: "Required experience." },
      { name: "skills", in: "body", type: "string[] | string", description: "Required skills." },
      { name: "description", in: "body", type: "string", description: "Full job description." },
      { name: "salaryRange", in: "body", type: "string", description: "Salary/stipend band (also accepts `salary`)." },
      { name: "status", in: "body", type: "string", description: "Default: 'Open'." },
    ],
    requestExample: {
      title: "Senior Statutory Audit Executive",
      department: "Audit & Assurance",
      vacancies: 2,
      location: "Ahmedabad",
      workMode: "Onsite",
      qualification: "CA Final / Qualified CA",
      experience: "2–4 years",
      skills: ["Ind AS", "CARO 2020", "Statutory Audit", "Tally Prime"],
      salaryRange: "7–9 LPA",
      status: "Open",
    },
    responseStatus: 201,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "job_new01",
        jobCode: "JOB-2026-006",
        title: "Senior Statutory Audit Executive",
        department: "Audit & Assurance",
        status: "Open",
      },
    },
    webhookEvents: ["job.created"],
  },
  {
    id: "jobs-get",
    group: "Jobs",
    method: "GET",
    path: "/jobs/{id}",
    explorerPath: "/api/v1/jobs/{id}",
    title: "Get Job Details & Stats",
    summary: "Fetch one job requisition with its total applicationCount",
    description: "Returns full job DTO plus `applicationCount`.",
    scope: "jobs:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Job ID." },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "job_001",
        jobCode: "CA-2026-001",
        title: "Article Assistant - Indirect Tax",
        status: "Open",
        applicationCount: 4,
      },
    },
  },
  {
    id: "jobs-update",
    group: "Jobs",
    method: "PUT",
    path: "/jobs/{id}",
    explorerPath: "/api/v1/jobs/{id}",
    title: "Update or Close Job",
    summary: "Update job title, status, department or location",
    description: "Emits `job.closed` when status transitions to `'Closed'`, otherwise emits `job.updated`.",
    scope: "jobs:update",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Job ID." },
      { name: "title", in: "body", type: "string", description: "Updated job title." },
      { name: "status", in: "body", type: "string", description: "Draft | Open | On Hold | Closed | Cancelled." },
      { name: "department", in: "body", type: "string", description: "Updated department." },
      { name: "location", in: "body", type: "string", description: "Updated location." },
    ],
    requestExample: { status: "Closed" },
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: { id: "job_001", jobCode: "CA-2026-001", status: "Closed" },
    },
    webhookEvents: ["job.updated", "job.closed"],
  },

  // ===================== JOINING =====================
  {
    id: "joining-list",
    group: "Joining",
    method: "GET",
    path: "/joining",
    explorerPath: "/api/v1/joining",
    title: "List Joining Records",
    summary: "Retrieve up to 100 joining formality records",
    description: "Lists joining records sorted by most recently updated.",
    scope: "joining:read",
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: [
        {
          id: "join_001",
          applicationId: "app_xyz789",
          candidateId: "cand_abc123",
          jobId: "job_001",
          confirmedJoiningDate: "2027-01-15",
          offeredDesignation: "Article Assistant - Indirect Tax",
          department: "Indirect Tax",
          location: "Ahmedabad",
          reportingManager: "CA Hiren Soni",
          signedOfferReceived: true,
          status: "Joining Confirmed",
        },
      ],
    },
  },
  {
    id: "joining-get",
    group: "Joining",
    method: "GET",
    path: "/joining/{id}",
    explorerPath: "/api/v1/joining/{id}",
    title: "Get Joining Record",
    summary: "Fetch joining details for one record",
    description: "Returns a single joining record scoped to the authenticated organisation.",
    scope: "joining:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Joining record ID." },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        id: "join_001",
        confirmedJoiningDate: "2027-01-15",
        signedOfferReceived: true,
        status: "Joining Confirmed",
      },
    },
  },
  {
    id: "joining-update",
    group: "Joining",
    method: "PUT",
    path: "/joining/{id}",
    explorerPath: "/api/v1/joining/{id}",
    title: "Update Joining Date / Status",
    summary: "Update confirmed joining date and status (emits lifecycle webhooks)",
    description:
      "Updates `confirmedJoiningDate` and `status`. Emits `joining.confirmed`, `candidate.joined`, or `candidate.did_not_join` when matching those statuses.",
    scope: "joining:read",
    params: [
      { name: "id", in: "path", type: "string", required: true, description: "Joining record ID." },
      { name: "confirmedJoiningDate", in: "body", type: "string", description: "Confirmed date (YYYY-MM-DD)." },
      { name: "status", in: "body", type: "string", description: "Joining Pending | Joining Confirmed | Joined | Joining Deferred | Did Not Join." },
    ],
    requestExample: {
      confirmedJoiningDate: "2027-01-15",
      status: "Joined",
    },
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: { id: "join_001", confirmedJoiningDate: "2027-01-15", status: "Joined" },
    },
    webhookEvents: ["joining.confirmed", "candidate.joined", "candidate.did_not_join"],
    notes: [
      "Note: Candidate-to-Employee Management API transfer currently runs via the authenticated portal UI (`POST /api/integrations/ems/transfer`).",
    ],
  },

  // ===================== REPORTS =====================
  {
    id: "reports-get",
    group: "Reports",
    method: "GET",
    path: "/reports",
    explorerPath: "/api/v1/reports?type=dashboard",
    title: "Recruitment KPIs & Reports",
    summary: "Fetch dashboard summary counts or source-wise candidate breakdown",
    description: "Use `?type=dashboard` (default) for headline recruitment KPIs or `?type=source_wise` for candidate counts grouped by source.",
    scope: "reports:read",
    params: [
      { name: "type", in: "query", type: "string", description: "'dashboard' (default) or 'source_wise'.", example: "dashboard" },
    ],
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        type: "dashboard",
        openJobs: 5,
        totalJobs: 5,
        totalCandidates: 12,
        totalApplications: 14,
        interviewsScheduled: 4,
        interviewsCompleted: 3,
        offersReleased: 2,
        offersAccepted: 1,
        joined: 1,
      },
    },
  },

  // ===================== AUTH =====================
  {
    id: "auth-me",
    group: "Auth",
    method: "GET",
    path: "/auth/me",
    explorerPath: "/api/v1/auth/me",
    title: "Validate API Key & Organisation Info",
    summary: "Verify credentials, granted scopes, and tenant details",
    description:
      "Requires any valid API key (or active admin session) — no specific scope required. Useful as a health check in n8n or external integrations.",
    scope: null,
    responseStatus: 200,
    responseExample: {
      ok: true,
      apiVersion: "v1",
      data: {
        authType: "api_key",
        callingApp: "n8n Automation",
        scopes: ["candidates:read", "jobs:read", "applications:read"],
        organization: {
          id: "org_001",
          name: "paypeople",
          slug: "attitude360",
          industry: "Chartered Accountancy",
          timezone: "Asia/Kolkata",
        },
      },
    },
  },
];

export const API_ERROR_CODES = [
  { code: 400, name: "Bad Request", meaning: "Missing required field or invalid payload/URL." },
  { code: 401, name: "Unauthorized", meaning: "Missing, invalid, revoked, or expired API key." },
  { code: 403, name: "Forbidden", meaning: "API key lacks the required scope or client IP is not allowlisted." },
  { code: 404, name: "Not Found", meaning: "Resource does not exist in the authenticated organisation." },
  { code: 429, name: "Too Many Requests", meaning: "Exceeded rate limit of 120 requests/minute per API key." },
  { code: 500, name: "Server Error", meaning: "Unexpected internal error; safe to retry idempotent reads." },
] as const;

export const WEBHOOK_VERIFY_SNIPPET = `import crypto from "crypto";

// Headers sent on every outbound webhook request:
// X-Paypeople-Event:      candidate.created
// X-Paypeople-Event-Id:   evt_...
// X-Paypeople-Timestamp:  1766470000
// X-Paypeople-Signature:  t=1766470000,v1=<hex_hmac_sha256>

export function verifyWebhook(rawBody, sigHeader, timestamp, secret) {
  const parts = Object.fromEntries(sigHeader.split(",").map((p) => p.split("=")));
  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest("hex");
  return crypto.timingSafeEqual(
    Buffer.from(parts.v1 || "", "hex"),
    Buffer.from(expected, "hex")
  );
}`;
