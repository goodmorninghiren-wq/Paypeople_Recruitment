// paypeople recruitment — 10 Ready-to-Import n8n Workflow JSON Templates (zero real secrets)

export type N8nTemplate = {
  id: string;
  name: string;
  event: string;
  description: string;
  workflow: Record<string, unknown>;
};

const baseTrigger = (path: string, name: string) => ({
  name,
  type: "n8n-nodes-base.webhook",
  typeVersion: 2,
  position: [240, 300],
  parameters: {
    path,
    httpMethod: "POST",
    responseMode: "onReceived",
    options: {},
  },
});

const httpAction = (name: string, method: string, url: string) => ({
  name,
  type: "n8n-nodes-base.httpRequest",
  typeVersion: 4,
  position: [540, 300],
  parameters: {
    method,
    url,
    sendHeaders: true,
    headerParameters: {
      parameters: [{ name: "Authorization", value: "Bearer {{YOUR_PAYPEOPLE_API_KEY}}" }],
    },
    options: {},
  },
});

export function getN8nTemplates(baseUrl = "http://localhost:3000"): N8nTemplate[] {
  const defs: [string, string, string, string, string, string][] = [
    ["new-candidate", "1. New Candidate Notification", "candidate.created", "Triggers when a candidate is added and notifies HR via email/Slack.", "POST", `${baseUrl}/api/v1/candidates`],
    ["resume-received", "2. Resume Received Notification", "candidate.resume_uploaded", "Alerts the assigned recruiter when a new resume is uploaded.", "GET", `${baseUrl}/api/v1/candidates/{{$json.resourceId}}`],
    ["interview-schedule", "3. Interview Scheduling Automation", "interview.scheduled", "Notifies interviewer & candidate on interview creation.", "GET", `${baseUrl}/api/v1/interviews/{{$json.resourceId}}`],
    ["interview-reminders", "4. Interview Reminders (Daily Cron)", "interview.scheduled", "Queries upcoming interviews every morning and sends reminders.", "GET", `${baseUrl}/api/v1/interviews?status=Scheduled`],
    ["pending-feedback", "5. Pending Interview Feedback Follow-up", "interview.completed", "Reminds interviewers to submit evaluation scorecards.", "GET", `${baseUrl}/api/v1/interviews?status=Completed`],
    ["candidate-followup", "6. Candidate Shortlist Follow-up", "application.shortlisted", "Sends follow-up communication after shortlisting.", "GET", `${baseUrl}/api/v1/applications/{{$json.resourceId}}`],
    ["offer-notification", "7. Offer Letter Notification", "offer.sent", "Tracks released offers and notifies Partner / HR Admin.", "GET", `${baseUrl}/api/v1/offers/{{$json.resourceId}}`],
    ["joining-notification", "8. Joining Confirmation Notification", "joining.confirmed", "Alerts onboarding coordinator when a joining date is confirmed.", "GET", `${baseUrl}/api/v1/joining/{{$json.resourceId}}`],
    ["ems-transfer", "9. Candidate-to-Employee Transfer", "candidate.joined", "Calls Employee Management API when a candidate marks Joined.", "POST", `${baseUrl}/api/v1/joining/{{$json.resourceId}}`],
    ["daily-summary", "10. Daily Recruitment Summary", "reports.daily", "Pulls live recruitment dashboard KPIs and emails Partners daily.", "GET", `${baseUrl}/api/v1/reports?type=dashboard`],
  ];

  return defs.map(([id, name, event, description, method, url]) => ({
    id,
    name,
    event,
    description,
    workflow: {
      name: `paypeople recruitment — ${name}`,
      active: false,
      nodes: [baseTrigger(`paypeople-${id}`, `Trigger: ${event}`), httpAction("Call paypeople API", method, url)],
      connections: {
        [`Trigger: ${event}`]: {
          main: [[{ node: "Call paypeople API", type: "main", index: 0 }]],
        },
      },
      settings: { executionOrder: "v1" },
    },
  }));
}
