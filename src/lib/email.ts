// OpenRecruitOS SaaS — Real SMTP Email Sending + Gmail OAuth Fallback
// Uses AES-256-GCM encrypted credentials stored per organisation in IntegrationConfig.

import nodemailer from "nodemailer";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";

export type SmtpImapSettings = {
  email: string;
  fromName: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  secure: boolean; // true = SSL (465), false = STARTTLS (587)
};

export function renderTemplate(template: string, vars: Record<string, string | undefined>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

export async function getSmtpConfig(organizationId: string) {
  const cfg = await db.integrationConfig.findUnique({
    where: { organizationId_provider: { organizationId, provider: "smtp_imap" } },
  });
  if (!cfg) return null;
  let settings: Partial<SmtpImapSettings> = {};
  try {
    settings = JSON.parse(cfg.settingsJson || "{}");
  } catch {
    settings = {};
  }
  return {
    ...cfg,
    settings: {
      email: settings.email || cfg.clientId || "",
      fromName: settings.fromName || "paypeople recruitment",
      imapHost: settings.imapHost || "",
      imapPort: Number(settings.imapPort) || 993,
      smtpHost: settings.smtpHost || cfg.baseUrl || "",
      smtpPort: Number(settings.smtpPort) || 465,
      secure: settings.secure !== undefined ? Boolean(settings.secure) : Number(settings.smtpPort || 465) === 465,
    } as SmtpImapSettings,
    password: decryptSecret(cfg.encryptedSecret),
  };
}

export function createSmtpTransport(settings: SmtpImapSettings, password: string) {
  return nodemailer.createTransport({
    host: settings.smtpHost,
    port: settings.smtpPort,
    secure: settings.secure,
    auth: {
      user: settings.email,
      pass: password,
    },
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 15_000,
  });
}

export async function verifyAndTestSmtp(params: {
  organizationId: string;
  testTo?: string;
}): Promise<{ ok: boolean; status: string; message: string; messageId?: string }> {
  const cfg = await getSmtpConfig(params.organizationId);
  if (!cfg || !cfg.settings.smtpHost || !cfg.settings.email || !cfg.password) {
    return {
      ok: false,
      status: "Not Connected",
      message: "SMTP host, email, and password are required before testing.",
    };
  }

  const transport = createSmtpTransport(cfg.settings, cfg.password);
  try {
    await transport.verify();
    let messageId: string | undefined;
    if (params.testTo) {
      const info = await transport.sendMail({
        from: `"${cfg.settings.fromName}" <${cfg.settings.email}>`,
        to: params.testTo,
        subject: "paypeople recruitment — SMTP Test Email",
        text: `Success! Your SMTP configuration (${cfg.settings.smtpHost}:${cfg.settings.smtpPort}) for ${cfg.settings.email} is working properly.`,
        html: `<div style="font-family:system-ui,sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:10px;max-width:520px">
          <h2 style="color:#001f5b;margin:0 0 8px">paypeople recruitment — Email Test Successful</h2>
          <p style="color:#334155;font-size:14px;line-height:1.5">Your outgoing SMTP server is connected and delivering emails (by hksworkspace).</p>
          <table style="font-size:13px;color:#475569;margin-top:12px">
            <tr><td style="padding:2px 12px 2px 0"><strong>Account:</strong></td><td>${cfg.settings.email}</td></tr>
            <tr><td style="padding:2px 12px 2px 0"><strong>SMTP:</strong></td><td>${cfg.settings.smtpHost}:${cfg.settings.smtpPort} (${cfg.settings.secure ? "SSL/TLS" : "STARTTLS"})</td></tr>
            <tr><td style="padding:2px 12px 2px 0"><strong>IMAP:</strong></td><td>${cfg.settings.imapHost || "—"}:${cfg.settings.imapPort}</td></tr>
          </table>
        </div>`,
      });
      messageId = info.messageId;

      await db.emailLog.create({
        data: {
          organizationId: params.organizationId,
          toEmail: params.testTo,
          subject: "paypeople recruitment — SMTP Test Email",
          body: `Test email sent via ${cfg.settings.smtpHost}:${cfg.settings.smtpPort}`,
          templateKey: "smtp_test",
          status: "Sent",
          provider: "smtp",
          sentAt: new Date(),
        },
      });
    }

    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Connected", lastSyncAt: new Date(), lastError: "" },
    });

    return {
      ok: true,
      status: "Connected",
      messageId,
      message: params.testTo
        ? `SMTP verified & test email sent to ${params.testTo}!`
        : `SMTP connection verified for ${cfg.settings.email} (${cfg.settings.smtpHost}:${cfg.settings.smtpPort}).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP connection failed";
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Error", lastError: msg },
    });
    return { ok: false, status: "Error", message: `SMTP failed: ${msg}` };
  }
}

export type EmailAttachment = {
  filename: string;
  content: Buffer;
  contentType?: string;
};

function buildMultipartGmailRaw(params: {
  to: string;
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}): string {
  if (!params.attachments || params.attachments.length === 0) {
    return [
      `To: ${params.to}`,
      `Subject: ${params.subject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/html; charset=utf-8",
      "",
      params.html,
    ].join("\r\n");
  }
  const boundary = `pp_mix_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const parts: string[] = [
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: 7bit",
    "",
    params.html,
  ];
  for (const att of params.attachments) {
    const b64 = att.content.toString("base64").replace(/(.{76})/g, "$1\r\n");
    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.contentType || "application/pdf"}; name="${att.filename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${att.filename}"`,
      "",
      b64
    );
  }
  parts.push(`--${boundary}--`, "");
  return parts.join("\r\n");
}

export function isPlaceholderDemoEmail(email: string): boolean {
  const lower = (email || "").trim().toLowerCase();
  if (!lower || !lower.includes("@")) return true;
  const domain = lower.split("@")[1] || "";
  return (
    domain === "example.com" ||
    domain === "example.org" ||
    domain === "example.net" ||
    domain === "attitude360.com" ||
    domain === "vertexlabs.com" ||
    domain === "vertex-candidate.example" ||
    domain.endsWith(".example") ||
    domain.endsWith(".local")
  );
}

export async function sendOrLogEmail(params: {
  organizationId: string;
  candidateId?: string | null;
  toEmail: string;
  subject: string;
  body: string;
  html?: string;
  logBody?: string;
  templateKey?: string;
  attachments?: EmailAttachment[];
}): Promise<{ id: string; status: string; message: string }> {
  const htmlContent = params.html || params.body.replace(/\n/g, "<br/>");
  const attachNote =
    params.attachments && params.attachments.length > 0
      ? `\n\n[Attachments: ${params.attachments.map((a) => a.filename).join(", ")}]`
      : "";
  const safeLoggedBody = (params.logBody ?? params.body) + attachNote;

  // Guard: never transmit real SMTP emails to seeded demo / placeholder addresses
  if (isPlaceholderDemoEmail(params.toEmail)) {
    const log = await db.emailLog.create({
      data: {
        organizationId: params.organizationId,
        candidateId: params.candidateId ?? null,
        toEmail: params.toEmail,
        subject: params.subject,
        body: safeLoggedBody,
        templateKey: params.templateKey ?? "",
        status: "Skipped",
        provider: "smtp",
        errorMessage: "Skipped external delivery to demo/placeholder email address",
      },
    });
    return {
      id: log.id,
      status: "Skipped",
      message: `Skipped external email to placeholder/demo address (${params.toEmail}). Update candidate with a real email to deliver.`,
    };
  }

  // 1. Try real SMTP first if enabled & configured
  const smtp = await getSmtpConfig(params.organizationId);
  if (smtp?.enabled && smtp.settings.smtpHost && smtp.settings.email && smtp.password) {
    try {
      const transport = createSmtpTransport(smtp.settings, smtp.password);
      await transport.sendMail({
        from: `"${smtp.settings.fromName}" <${smtp.settings.email}>`,
        to: params.toEmail,
        subject: params.subject,
        text: params.body,
        html: htmlContent,
        attachments: params.attachments?.map((a) => ({
          filename: a.filename,
          content: a.content,
          contentType: a.contentType || "application/pdf",
        })),
      });
      const log = await db.emailLog.create({
        data: {
          organizationId: params.organizationId,
          candidateId: params.candidateId ?? null,
          toEmail: params.toEmail,
          subject: params.subject,
          body: safeLoggedBody,
          templateKey: params.templateKey ?? "",
          status: "Sent",
          provider: "smtp",
          sentAt: new Date(),
        },
      });
      await db.integrationConfig.update({
        where: { id: smtp.id },
        data: { connectionStatus: "Connected", lastSyncAt: new Date(), lastError: "" },
      });
      return { id: log.id, status: "Sent", message: `Email sent via SMTP (${smtp.settings.email}).` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SMTP send error";
      const log = await db.emailLog.create({
        data: {
          organizationId: params.organizationId,
          candidateId: params.candidateId ?? null,
          toEmail: params.toEmail,
          subject: params.subject,
          body: safeLoggedBody,
          templateKey: params.templateKey ?? "",
          status: "Failed",
          provider: "smtp",
          errorMessage: msg,
        },
      });
      return { id: log.id, status: "Failed", message: `SMTP send failed: ${msg}` };
    }
  }

  // 2. Fallback to Gmail OAuth if connected
  const cfg = await db.integrationConfig.findUnique({
    where: { organizationId_provider: { organizationId: params.organizationId, provider: "gmail" } },
  });
  const accessToken = cfg?.enabled ? decryptSecret(cfg.encryptedSecret) : "";

  if (cfg?.enabled && accessToken && cfg.connectionStatus === "Connected") {
    try {
      const rawMime = buildMultipartGmailRaw({
        to: params.toEmail,
        subject: params.subject,
        html: htmlContent,
        attachments: params.attachments,
      });
      const encoded = Buffer.from(rawMime)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw: encoded }),
      });

      if (res.ok) {
        const log = await db.emailLog.create({
          data: {
            organizationId: params.organizationId,
            candidateId: params.candidateId ?? null,
            toEmail: params.toEmail,
            subject: params.subject,
            body: safeLoggedBody,
            templateKey: params.templateKey ?? "",
            status: "Sent",
            provider: "gmail",
            sentAt: new Date(),
          },
        });
        return { id: log.id, status: "Sent", message: "Email sent via Gmail API." };
      }
    } catch {
      // fall through to queued log
    }
  }

  // 3. Graceful offline log
  const log = await db.emailLog.create({
    data: {
      organizationId: params.organizationId,
      candidateId: params.candidateId ?? null,
      toEmail: params.toEmail,
      subject: params.subject,
      body: safeLoggedBody,
      templateKey: params.templateKey ?? "",
      status: "Queued",
      provider: "smtp",
      errorMessage: "No active SMTP or Gmail connection — configure in Integrations → Email.",
    },
  });
  return {
    id: log.id,
    status: "Queued",
    message: "Saved in communication log (enable SMTP in Integrations → Email to send live).",
  };
}
