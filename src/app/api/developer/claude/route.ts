import { db } from "@/lib/db";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { callClaude, CLAUDE_MODELS, executeClaudeTool, getClaudeConfig } from "@/lib/claude";
import { auditLog, handle, json, readJson, requirePermission, str, num, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const [cfg, logs] = await Promise.all([
      getClaudeConfig(user.organizationId),
      db.aiUsageLog.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "desc" }, take: 30 }),
    ]);
    return json({
      enabled: cfg?.enabled ?? false,
      hasApiKey: Boolean(cfg?.apiKey),
      maskedApiKey: maskSecret(cfg?.apiKey || ""),
      model: cfg?.model || CLAUDE_MODELS[0],
      maxTokens: cfg?.maxTokens ?? 1024,
      timeoutMs: cfg?.timeoutMs ?? 25_000,
      monthlyLimit: cfg?.monthlyLimit ?? 200,
      connectionStatus: cfg?.connectionStatus || "Not Connected",
      lastSyncAt: cfg?.lastSyncAt || null,
      lastError: cfg?.lastError || "",
      logs,
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const existing = await getClaudeConfig(user.organizationId);
    const newKey = str(body.apiKey).trim();
    const encryptedSecret = newKey ? encryptSecret(newKey) : existing?.encryptedSecret || "";

    const settings = {
      model: str(body.model).trim() || existing?.model || CLAUDE_MODELS[0],
      maxTokens: Math.min(4096, Math.max(128, num(body.maxTokens, existing?.maxTokens ?? 1024))),
      timeoutMs: Math.min(60_000, Math.max(5_000, num(body.timeoutMs, existing?.timeoutMs ?? 25_000))),
      monthlyLimit: Math.max(10, num(body.monthlyLimit, existing?.monthlyLimit ?? 200)),
    };

    await db.integrationConfig.upsert({
      where: { organizationId_provider: { organizationId: user.organizationId, provider: "claude_ai" } },
      update: {
        enabled: typeof body.enabled === "boolean" ? body.enabled : existing?.enabled ?? false,
        encryptedSecret,
        settingsJson: JSON.stringify(settings),
      },
      create: {
        organizationId: user.organizationId,
        provider: "claude_ai",
        enabled: Boolean(body.enabled),
        encryptedSecret,
        settingsJson: JSON.stringify(settings),
        connectionStatus: "Not Connected",
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_claude_config",
      entityType: "integration",
      entityId: "claude_ai",
      details: { model: settings.model, enabled: Boolean(body.enabled) },
    });

    return json({ ok: true });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const action = str(body.action);

    if (action === "test") {
      const res = await callClaude({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        taskType: "connection_test",
        systemPrompt: "Respond with one concise confirmation sentence.",
        userPrompt: "Confirm connection to paypeople recruitment.",
      });
      return json(res);
    }

    if (action === "tool") {
      const toolName = str(body.toolName);
      const args = (body.args as Record<string, unknown>) || {};
      const result = await executeClaudeTool(user.organizationId, toolName, args);
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "claude_tool_call",
        entityType: "claude_tool",
        entityId: toolName,
        details: { args },
      });
      return json({ ok: true, toolName, result });
    }

    if (action === "run") {
      const taskType = str(body.taskType) || "candidate_summary";
      const prompt = str(body.prompt).trim();
      if (!prompt) throw new ApiError(400, "Prompt text is required");
      const res = await callClaude({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        taskType,
        systemPrompt: `You are a recruitment assistant for a CA firm using paypeople recruitment. Task: ${taskType}.`,
        userPrompt: prompt,
        withTools: Boolean(body.withTools),
      });
      return json(res);
    }

    throw new ApiError(400, "Unknown action");
  });
