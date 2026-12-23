import { db } from "@/lib/db";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { getSmtpConfig, verifyAndTestSmtp } from "@/lib/email";
import { auditLog, handle, json, readJson, requirePermission, str, num, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const cfg = await getSmtpConfig(user.organizationId);
    if (!cfg) {
      return json({
        enabled: false,
        email: "",
        fromName: user.organizationName,
        imapHost: "",
        imapPort: 993,
        smtpHost: "",
        smtpPort: 465,
        secure: true,
        hasSecret: false,
        maskedSecret: "",
        connectionStatus: "Not Connected",
        lastSyncAt: null,
        lastError: "",
      });
    }
    return json({
      enabled: cfg.enabled,
      email: cfg.settings.email,
      fromName: cfg.settings.fromName,
      imapHost: cfg.settings.imapHost,
      imapPort: cfg.settings.imapPort,
      smtpHost: cfg.settings.smtpHost,
      smtpPort: cfg.settings.smtpPort,
      secure: cfg.settings.secure,
      hasSecret: Boolean(cfg.password),
      maskedSecret: maskSecret(cfg.password),
      connectionStatus: cfg.connectionStatus,
      lastSyncAt: cfg.lastSyncAt,
      lastError: cfg.lastError,
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const existing = await getSmtpConfig(user.organizationId);

    const email = str(body.email).trim() || existing?.settings.email || "";
    const smtpHost = str(body.smtpHost).trim() || existing?.settings.smtpHost || "";
    const smtpPort = num(body.smtpPort, existing?.settings.smtpPort ?? 465);
    const imapHost = str(body.imapHost).trim() || existing?.settings.imapHost || "";
    const imapPort = num(body.imapPort, existing?.settings.imapPort ?? 993);
    const fromName = str(body.fromName).trim() || existing?.settings.fromName || user.organizationName;
    const secure = typeof body.secure === "boolean" ? body.secure : smtpPort === 465;
    const enabled = typeof body.enabled === "boolean" ? body.enabled : existing?.enabled ?? true;
    const newPassword = str(body.password);
    const encryptedSecret = newPassword
      ? encryptSecret(newPassword)
      : existing?.encryptedSecret || "";

    if (!email || !smtpHost) {
      throw new ApiError(400, "Email address and SMTP host are required");
    }

    const saved = await db.integrationConfig.upsert({
      where: { organizationId_provider: { organizationId: user.organizationId, provider: "smtp_imap" } },
      update: {
        enabled,
        baseUrl: smtpHost,
        clientId: email,
        authMethod: "smtp",
        encryptedSecret,
        settingsJson: JSON.stringify({ email, fromName, imapHost, imapPort, smtpHost, smtpPort, secure }),
      },
      create: {
        organizationId: user.organizationId,
        provider: "smtp_imap",
        enabled,
        baseUrl: smtpHost,
        clientId: email,
        authMethod: "smtp",
        encryptedSecret,
        settingsJson: JSON.stringify({ email, fromName, imapHost, imapPort, smtpHost, smtpPort, secure }),
        connectionStatus: "Not Connected",
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_smtp_imap",
      entityType: "integration",
      entityId: "smtp_imap",
      details: { email, smtpHost, smtpPort, imapHost, enabled },
    });

    return json({
      ok: true,
      enabled: saved.enabled,
      email,
      fromName,
      imapHost,
      imapPort,
      smtpHost,
      smtpPort,
      secure,
      hasSecret: Boolean(encryptedSecret),
      maskedSecret: maskSecret(newPassword || existing?.password || ""),
      connectionStatus: saved.connectionStatus,
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const action = str(body.action) || "test";

    if (action === "reveal") {
      // Strictly restricted to ORG_ADMIN / SUPER_ADMIN and audit-logged
      if (!["ORG_ADMIN", "SUPER_ADMIN"].includes(user.role)) {
        throw new ApiError(403, "Only Organisation Admin can view saved SMTP credentials.");
      }
      const cfg = await getSmtpConfig(user.organizationId);
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "reveal_smtp_password",
        entityType: "integration",
        entityId: "smtp_imap",
      });
      return json({ password: cfg?.password || "" });
    }

    const testTo = str(body.testTo).trim() || undefined;
    const result = await verifyAndTestSmtp({ organizationId: user.organizationId, testTo });
    return json(result);
  });
