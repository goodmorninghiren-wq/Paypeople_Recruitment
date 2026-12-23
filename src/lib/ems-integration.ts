// OpenRecruitOS SaaS — Standalone Employee Management System (EMS) API Integration Layer
// Never stores secrets in frontend. Supports Bearer, API Key, and Basic auth.
// Guarantees idempotency / duplicate-transfer prevention and graceful retry + Excel fallback.

import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { DEFAULT_EMS_FIELD_MAPPING } from "@/lib/constants";

export type EmsSettings = {
  apiKeyHeader?: string;
  createEmployeePath?: string;
  healthPath?: string;
  transferDocuments?: boolean;
  fieldMapping?: Record<string, string>;
  timeoutMs?: number;
};

export async function getEmsConfig(organizationId: string) {
  const config = await db.integrationConfig.findUnique({
    where: { organizationId_provider: { organizationId, provider: "employee_management" } },
  });
  if (!config) return null;
  let settings: EmsSettings = {};
  try {
    settings = JSON.parse(config.settingsJson || "{}");
  } catch {
    settings = {};
  }
  return {
    ...config,
    settings: {
      apiKeyHeader: settings.apiKeyHeader || "X-API-Key",
      createEmployeePath: settings.createEmployeePath || "/api/employees",
      healthPath: settings.healthPath || "/api/health",
      transferDocuments: settings.transferDocuments ?? true,
      fieldMapping: { ...DEFAULT_EMS_FIELD_MAPPING, ...(settings.fieldMapping ?? {}) },
      timeoutMs: settings.timeoutMs ?? 12000,
    },
    secret: decryptSecret(config.encryptedSecret),
  };
}

function buildAuthHeaders(authMethod: string, secret: string, apiKeyHeader: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (!secret) return headers;
  if (authMethod === "api_key") {
    headers[apiKeyHeader || "X-API-Key"] = secret;
  } else if (authMethod === "basic") {
    headers["Authorization"] = `Basic ${Buffer.from(secret).toString("base64")}`;
  } else {
    headers["Authorization"] = `Bearer ${secret}`;
  }
  return headers;
}

export async function testEmsConnection(organizationId: string): Promise<{
  ok: boolean;
  status: string;
  message: string;
  httpStatus?: number;
}> {
  const cfg = await getEmsConfig(organizationId);
  if (!cfg || !cfg.enabled || !cfg.baseUrl) {
    return { ok: false, status: "Not Connected", message: "Integration is disabled or API Base URL is missing." };
  }
  const url = `${cfg.baseUrl.replace(/\/$/, "")}${cfg.settings.healthPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.settings.timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: buildAuthHeaders(cfg.authMethod, cfg.secret, cfg.settings.apiKeyHeader),
      signal: controller.signal,
    });
    const ok = res.ok;
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: {
        connectionStatus: ok ? "Connected" : "Error",
        lastSyncAt: new Date(),
        lastError: ok ? "" : `HTTP ${res.status} ${res.statusText}`,
      },
    });
    return {
      ok,
      status: ok ? "Connected" : "Error",
      httpStatus: res.status,
      message: ok ? "Successfully connected to Employee Management API." : `API responded with HTTP ${res.status}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Connection failed";
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Error", lastError: msg },
    });
    return { ok: false, status: "Error", message: `Could not reach EMS API: ${msg}` };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchEmsTransfer(params: {
  organizationId: string;
  transferId: string;
}): Promise<{ ok: boolean; externalEmployeeId?: string; status: string; message: string }> {
  const transfer = await db.employeeTransfer.findFirst({
    where: { id: params.transferId, organizationId: params.organizationId },
  });
  if (!transfer) {
    return { ok: false, status: "Transfer Failed", message: "Transfer record not found." };
  }
  if (transfer.status === "Successfully Transferred" && transfer.externalEmployeeId) {
    return {
      ok: true,
      externalEmployeeId: transfer.externalEmployeeId,
      status: "Successfully Transferred",
      message: `Already transferred (External ID: ${transfer.externalEmployeeId}). Duplicate prevented.`,
    };
  }

  const cfg = await getEmsConfig(params.organizationId);
  if (!cfg || !cfg.enabled || !cfg.baseUrl) {
    await db.employeeTransfer.update({
      where: { id: transfer.id },
      data: {
        status: "Not Connected",
        errorMessage: "Employee Management integration is not connected. Use Excel export or configure API settings.",
        attempts: { increment: 1 },
      },
    });
    return {
      ok: false,
      status: "Not Connected",
      message: "Employee Management integration is disabled or not configured. Candidate retained for retry or Excel export.",
    };
  }

  await db.employeeTransfer.update({
    where: { id: transfer.id },
    data: { status: "Transfer In Progress", attempts: { increment: 1 }, errorMessage: "" },
  });

  const url = `${cfg.baseUrl.replace(/\/$/, "")}${cfg.settings.createEmployeePath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.settings.timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        ...buildAuthHeaders(cfg.authMethod, cfg.secret, cfg.settings.apiKeyHeader),
        "Idempotency-Key": transfer.idempotencyKey,
      },
      body: transfer.payloadJson,
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text.slice(0, 500) };
    }

    if (!res.ok) {
      const status = res.status >= 400 && res.status < 500 ? "Transfer Requires Attention" : "Transfer Failed";
      const errMsg = String(parsed.error || parsed.message || `HTTP ${res.status} ${res.statusText}`);
      await db.employeeTransfer.update({
        where: { id: transfer.id },
        data: { status, responseJson: JSON.stringify(parsed), errorMessage: errMsg },
      });
      await db.integrationConfig.update({
        where: { id: cfg.id },
        data: { connectionStatus: "Error", lastError: errMsg },
      });
      return { ok: false, status, message: errMsg };
    }

    const externalEmployeeId = String(
      parsed.employeeId || parsed.employee_id || parsed.externalEmployeeId || parsed.id || ""
    );
    await db.employeeTransfer.update({
      where: { id: transfer.id },
      data: {
        status: "Successfully Transferred",
        externalEmployeeId: externalEmployeeId || `EXT-${Date.now()}`,
        responseJson: JSON.stringify(parsed),
        errorMessage: "",
        transferredAt: new Date(),
      },
    });
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Connected", lastSyncAt: new Date(), lastError: "" },
    });
    return {
      ok: true,
      externalEmployeeId: externalEmployeeId || `EXT-${Date.now()}`,
      status: "Successfully Transferred",
      message: "Candidate successfully transferred to Employee Management System.",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error reaching EMS API";
    await db.employeeTransfer.update({
      where: { id: transfer.id },
      data: { status: "Transfer Failed", errorMessage: msg },
    });
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Error", lastError: msg },
    });
    return {
      ok: false,
      status: "Transfer Failed",
      message: `Transfer failed (${msg}). Candidate retained safely for retry.`,
    };
  } finally {
    clearTimeout(timer);
  }
}
