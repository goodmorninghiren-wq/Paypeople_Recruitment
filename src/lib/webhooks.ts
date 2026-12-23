// paypeople recruitment — Central Outbound Webhook Engine
// Features: HMAC-SHA256 signing, timestamp replay protection, SSRF guard,
// non-blocking delivery, exponential backoff retries, manual retry & dead-letter handling.

import crypto from "crypto";
import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { logIntegrationEvent } from "@/lib/api-keys";

export const WEBHOOK_EVENTS = [
  // Candidate
  "candidate.created", "candidate.updated", "candidate.deleted",
  "candidate.status_changed", "candidate.resume_uploaded", "candidate.screening_completed",
  // Job
  "job.created", "job.updated", "job.opened", "job.closed",
  // Application
  "application.created", "application.updated", "application.stage_changed",
  "application.shortlisted", "application.rejected",
  // Interview
  "interview.scheduled", "interview.updated", "interview.cancelled",
  "interview.completed", "interview.feedback_submitted",
  // Offer
  "offer.created", "offer.sent", "offer.accepted", "offer.rejected", "offer.expired",
  // Joining
  "joining.documents_pending", "joining.confirmed", "candidate.joined", "candidate.did_not_join",
  // Integration
  "employee.transfer_requested", "employee.transfer_completed", "employee.transfer_failed",
] as const;

export type WebhookEventName = (typeof WEBHOOK_EVENTS)[number];

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString("base64url")}`;
}

export function signWebhookPayload(secret: string, timestamp: string, body: string): string {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

/** SSRF protection — blocks dangerous internal metadata / private ranges. */
export function validateWebhookUrl(rawUrl: string): { ok: boolean; error?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: "Invalid destination URL" };
  }

  if (!["https:", "http:"].includes(parsed.protocol)) {
    return { ok: false, error: "Webhook URL must use HTTPS (or HTTP in local dev)" };
  }
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    return { ok: false, error: "HTTPS is required for webhook destinations in production" };
  }

  const host = parsed.hostname.toLowerCase();
  const blocked =
    host === "169.254.169.254" ||
    host === "metadata.google.internal" ||
    host.startsWith("169.254.") ||
    host === "0.0.0.0" ||
    host.endsWith(".internal");
  if (blocked) {
    return { ok: false, error: "Destination host is blocked by SSRF protection" };
  }

  // Block RFC1918 private IPs in production
  if (process.env.NODE_ENV === "production") {
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, error: "Private network destinations are blocked in production" };
    }
  }
  return { ok: true };
}

export async function deliverWebhook(deliveryId: string): Promise<{ ok: boolean; status: string; httpStatus?: number; error?: string }> {
  const delivery = await db.webhookDelivery.findUnique({
    where: { id: deliveryId },
    include: { endpoint: true },
  });
  if (!delivery || !delivery.endpoint) {
    return { ok: false, status: "Failed", error: "Delivery or endpoint not found" };
  }

  const ep = delivery.endpoint;
  const check = validateWebhookUrl(ep.url);
  if (!check.ok) {
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: { status: "Dead Letter", errorMessage: check.error || "Blocked URL", attempts: { increment: 1 } },
    });
    return { ok: false, status: "Dead Letter", error: check.error };
  }

  const started = Date.now();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const secret = decryptSecret(ep.encryptedSecret);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "paypeople-recruitment-webhooks/1.0",
    "X-Paypeople-Event": delivery.eventName,
    "X-Paypeople-Event-Id": delivery.eventId,
    "X-Paypeople-Timestamp": timestamp,
  };
  if (ep.authMethod === "hmac" && secret) {
    headers["X-Paypeople-Signature"] = `t=${timestamp},v1=${signWebhookPayload(secret, timestamp, delivery.payloadJson)}`;
  } else if (ep.authMethod === "bearer" && secret) {
    headers["Authorization"] = `Bearer ${secret}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(2000, ep.timeoutMs || 8000));

  try {
    const res = await fetch(ep.url, {
      method: "POST",
      headers,
      body: delivery.payloadJson,
      signal: controller.signal,
    });
    const text = (await res.text()).slice(0, 500);
    const nextAttempts = delivery.attempts + 1;

    if (res.ok) {
      await db.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: "Delivered",
          httpStatus: res.status,
          responseBody: text,
          errorMessage: "",
          attempts: nextAttempts,
          deliveredAt: new Date(),
          nextRetryAt: null,
        },
      });
      await logIntegrationEvent({
        organizationId: delivery.organizationId,
        channel: "webhook",
        direction: "outbound",
        method: "POST",
        path: ep.url,
        statusCode: res.status,
        durationMs: Date.now() - started,
        callingApp: ep.name,
        summary: delivery.eventName,
      });
      return { ok: true, status: "Delivered", httpStatus: res.status };
    }

    const deadLetter = nextAttempts >= ep.maxRetries;
    const backoffMs = Math.min(30 * 60_000, Math.pow(2, nextAttempts) * 15_000);
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: deadLetter ? "Dead Letter" : "Failed",
        httpStatus: res.status,
        responseBody: text,
        errorMessage: `HTTP ${res.status} ${res.statusText}`,
        attempts: nextAttempts,
        nextRetryAt: deadLetter ? null : new Date(Date.now() + backoffMs),
      },
    });
    await logIntegrationEvent({
      organizationId: delivery.organizationId,
      channel: "webhook",
      direction: "outbound",
      method: "POST",
      path: ep.url,
      statusCode: res.status,
      durationMs: Date.now() - started,
      callingApp: ep.name,
      summary: delivery.eventName,
      errorMessage: `HTTP ${res.status}`,
    });
    return { ok: false, status: deadLetter ? "Dead Letter" : "Failed", httpStatus: res.status, error: `HTTP ${res.status}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    const nextAttempts = delivery.attempts + 1;
    const deadLetter = nextAttempts >= ep.maxRetries;
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: deadLetter ? "Dead Letter" : "Failed",
        errorMessage: msg,
        attempts: nextAttempts,
        nextRetryAt: deadLetter ? null : new Date(Date.now() + Math.pow(2, nextAttempts) * 15_000),
      },
    });
    await logIntegrationEvent({
      organizationId: delivery.organizationId,
      channel: "webhook",
      direction: "outbound",
      method: "POST",
      path: ep.url,
      statusCode: 0,
      durationMs: Date.now() - started,
      callingApp: ep.name,
      summary: delivery.eventName,
      errorMessage: msg,
    });
    return { ok: false, status: deadLetter ? "Dead Letter" : "Failed", error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/** Non-blocking event dispatcher — never delays core candidate/job/interview requests. */
export async function emitWebhookEvent(params: {
  organizationId: string;
  eventName: WebhookEventName | string;
  resourceType: string;
  resourceId: string;
  data: Record<string, unknown>;
}) {
  try {
    const endpoints = await db.webhookEndpoint.findMany({
      where: { organizationId: params.organizationId, isActive: true },
    });
    if (endpoints.length === 0) return;

    const eventId = `evt_${crypto.randomBytes(12).toString("hex")}`;
    const payload = {
      eventId,
      eventName: params.eventName,
      timestamp: new Date().toISOString(),
      organizationId: params.organizationId,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      apiVersion: "v1",
      data: params.data,
    };
    const payloadJson = JSON.stringify(payload);

    for (const ep of endpoints) {
      let subscribed: string[] = [];
      try {
        subscribed = JSON.parse(ep.eventsJson || "[]");
      } catch {
        subscribed = [];
      }
      if (!subscribed.includes("*") && !subscribed.includes(params.eventName)) continue;

      const delivery = await db.webhookDelivery.create({
        data: {
          organizationId: params.organizationId,
          endpointId: ep.id,
          eventId,
          eventName: params.eventName,
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          payloadJson,
          status: "Pending",
        },
      });
      // Fire asynchronously without delaying caller
      void deliverWebhook(delivery.id);
    }
  } catch (err) {
    console.error("[webhooks]", err);
  }
}

export function encryptWebhookSecret(secret: string): string {
  return encryptSecret(secret);
}
