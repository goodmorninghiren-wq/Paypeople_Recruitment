// paypeople recruitment — Anthropic Claude AI Integration
// Uses admin-supplied API key (encrypted via AES-256-GCM). Never invents keys or makes autonomous hiring decisions.

import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { logIntegrationEvent } from "@/lib/api-keys";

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

export const CLAUDE_TOOLS = [
  { name: "search_candidates", description: "Search candidates inside the authorised organisation.", input_schema: { type: "object", properties: { query: { type: "string" } } } },
  { name: "get_candidate_details", description: "Fetch summary details for one candidate ID.", input_schema: { type: "object", properties: { candidateId: { type: "string" } }, required: ["candidateId"] } },
  { name: "search_job_openings", description: "List job openings in the organisation.", input_schema: { type: "object", properties: { status: { type: "string" } } } },
  { name: "get_interview_schedule", description: "List upcoming interviews.", input_schema: { type: "object", properties: { status: { type: "string" } } } },
  { name: "get_recruitment_statistics", description: "Return aggregate hiring funnel KPIs.", input_schema: { type: "object", properties: {} } },
  { name: "draft_candidate_email", description: "Draft (never auto-send) an email for human approval.", input_schema: { type: "object", properties: { toName: { type: "string" }, purpose: { type: "string" } }, required: ["toName", "purpose"] } },
];

export async function getClaudeConfig(organizationId: string) {
  const cfg = await db.integrationConfig.findUnique({
    where: { organizationId_provider: { organizationId, provider: "claude_ai" } },
  });
  if (!cfg) return null;
  let settings: Record<string, unknown> = {};
  try {
    settings = JSON.parse(cfg.settingsJson || "{}");
  } catch {
    settings = {};
  }
  return {
    ...cfg,
    apiKey: decryptSecret(cfg.encryptedSecret),
    model: String(settings.model || CLAUDE_MODELS[0]),
    maxTokens: Number(settings.maxTokens || 1024),
    timeoutMs: Number(settings.timeoutMs || 25_000),
    monthlyLimit: Number(settings.monthlyLimit || 200),
  };
}

export async function callClaude(params: {
  organizationId: string;
  userId?: string;
  userName?: string;
  taskType: string;
  systemPrompt: string;
  userPrompt: string;
  withTools?: boolean;
}): Promise<{ ok: boolean; text: string; inputTokens?: number; outputTokens?: number; error?: string; toolCalls?: unknown[] }> {
  const cfg = await getClaudeConfig(params.organizationId);
  if (!cfg || !cfg.enabled || !cfg.apiKey) {
    return {
      ok: false,
      text: "",
      error: "Claude AI is disabled or no Anthropic API key has been configured by your administrator.",
    };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: cfg.maxTokens,
        system:
          params.systemPrompt +
          " IMPORTANT: You are an assistant for human recruiters. Never make autonomous final hiring or rejection decisions, and never evaluate candidates based on protected personal characteristics.",
        messages: [{ role: "user", content: params.userPrompt }],
        ...(params.withTools ? { tools: CLAUDE_TOOLS } : {}),
      }),
      signal: controller.signal,
    });

    const data = (await res.json()) as {
      content?: { type: string; text?: string; name?: string; input?: Record<string, unknown> }[];
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    };

    const durationMs = Date.now() - started;

    if (!res.ok) {
      const errMsg = data.error?.message || `Anthropic API HTTP ${res.status}`;
      await db.aiUsageLog.create({
        data: {
          organizationId: params.organizationId,
          userId: params.userId,
          userName: params.userName || "System",
          taskType: params.taskType,
          model: cfg.model,
          durationMs,
          status: "Error",
          errorMessage: errMsg,
        },
      });
      await db.integrationConfig.update({
        where: { id: cfg.id },
        data: { connectionStatus: "Error", lastError: errMsg },
      });
      return { ok: false, text: "", error: errMsg };
    }

    const text = (data.content || [])
      .filter((c) => c.type === "text")
      .map((c) => c.text || "")
      .join("\n");
    const toolCalls = (data.content || []).filter((c) => c.type === "tool_use");
    const inTok = data.usage?.input_tokens ?? 0;
    const outTok = data.usage?.output_tokens ?? 0;

    await db.aiUsageLog.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId,
        userName: params.userName || "System",
        taskType: params.taskType,
        model: cfg.model,
        inputTokens: inTok,
        outputTokens: outTok,
        durationMs,
        status: "Success",
      },
    });
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Connected", lastSyncAt: new Date(), lastError: "" },
    });
    void logIntegrationEvent({
      organizationId: params.organizationId,
      channel: "claude",
      direction: "outbound",
      method: "POST",
      path: "/v1/messages",
      statusCode: 200,
      durationMs,
      callingApp: "Claude AI",
      summary: `${params.taskType} (${inTok + outTok} tokens)`,
    });

    return { ok: true, text, inputTokens: inTok, outputTokens: outTok, toolCalls };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Anthropic network error";
    await db.aiUsageLog.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId,
        userName: params.userName || "System",
        taskType: params.taskType,
        model: cfg.model,
        durationMs: Date.now() - started,
        status: "Error",
        errorMessage: msg,
      },
    });
    return { ok: false, text: "", error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/** Execute a controlled read-only Claude tool strictly scoped to the caller's organisation. */
export async function executeClaudeTool(
  organizationId: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  switch (toolName) {
    case "search_candidates": {
      const q = String(args.query || "").trim();
      return db.candidate.findMany({
        where: {
          organizationId,
          ...(q ? { OR: [{ name: { contains: q } }, { skills: { contains: q } }, { email: { contains: q } }] } : {}),
        },
        select: { id: true, candidateCode: true, name: true, currentDesignation: true, totalExperience: true, skills: true, source: true },
        take: 15,
      });
    }
    case "get_candidate_details": {
      const id = String(args.candidateId || "");
      return db.candidate.findFirst({
        where: { id, organizationId },
        select: {
          id: true, candidateCode: true, name: true, email: true, location: true,
          currentOrg: true, currentDesignation: true, totalExperience: true, education: true,
          skills: true, certifications: true, noticePeriod: true, source: true,
          applications: { select: { id: true, stage: true, status: true, job: { select: { title: true } } } },
        },
      });
    }
    case "search_job_openings": {
      const status = String(args.status || "");
      return db.job.findMany({
        where: { organizationId, ...(status ? { status } : {}) },
        select: { id: true, jobCode: true, title: true, department: true, vacancies: true, status: true, skills: true },
        take: 20,
      });
    }
    case "get_interview_schedule": {
      const status = String(args.status || "");
      return db.interview.findMany({
        where: { organizationId, ...(status ? { status } : {}) },
        select: {
          id: true, roundName: true, interviewType: true, interviewer: true, date: true, time: true, status: true,
          application: { select: { candidate: { select: { name: true } }, job: { select: { title: true } } } },
        },
        take: 20,
      });
    }
    case "get_recruitment_statistics": {
      const [jobs, candidates, apps, interviews, offers] = await Promise.all([
        db.job.count({ where: { organizationId, status: "Open" } }),
        db.candidate.count({ where: { organizationId } }),
        db.application.count({ where: { organizationId } }),
        db.interview.count({ where: { organizationId, status: { in: ["Scheduled", "Rescheduled"] } } }),
        db.offer.count({ where: { organizationId, status: "Accepted" } }),
      ]);
      return { openJobs: jobs, totalCandidates: candidates, totalApplications: apps, upcomingInterviews: interviews, offersAccepted: offers };
    }
    case "draft_candidate_email": {
      return {
        requiresHumanApproval: true,
        draft: `Hi ${String(args.toName || "Candidate")},\n\nRegarding: ${String(args.purpose || "Your application")}.\n\n[Please review and approve before sending via SMTP.]`,
      };
    }
    default:
      return { error: `Tool "${toolName}" is not authorised or does not exist.` };
  }
}
