import { db } from "@/lib/db";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import {
  buildGoogleOAuthUrl,
  createStandaloneMeetSpace,
  getGoogleConfig,
  getValidGoogleAccessToken,
  saveGoogleSecretBundle,
} from "@/lib/google";
import { auditLog, handle, json, readJson, requirePermission, str, ApiError } from "@/lib/api";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const cfg = await getGoogleConfig(user.organizationId);
    if (!cfg) {
      return json({
        enabled: false,
        clientId: "",
        redirectUri: "http://localhost:3000/",
        serviceAccountEmail: "",
        altClientId: "",
        hasClientSecret: false,
        maskedClientSecret: "",
        isAuthorized: false,
        connectedEmail: "",
        connectionStatus: "Not Connected",
        lastSyncAt: null,
        lastError: "",
      });
    }
    return json({
      enabled: cfg.enabled,
      clientId: cfg.clientId,
      redirectUri: cfg.redirectUri || "http://localhost:3000/",
      serviceAccountEmail: String(cfg.settings.serviceAccountEmail || ""),
      altClientId: String(cfg.settings.altClientId || ""),
      hasClientSecret: Boolean(cfg.secrets.clientSecret),
      maskedClientSecret: maskSecret(cfg.secrets.clientSecret || ""),
      isAuthorized: Boolean(cfg.secrets.accessToken || cfg.secrets.refreshToken),
      connectedEmail: cfg.secrets.connectedEmail || "",
      connectionStatus: cfg.connectionStatus,
      lastSyncAt: cfg.lastSyncAt,
      lastError: cfg.lastError,
    });
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const existing = await getGoogleConfig(user.organizationId);

    const clientId = str(body.clientId).trim() || existing?.clientId || "";
    if (clientId && !clientId.endsWith(".apps.googleusercontent.com")) {
      throw new ApiError(
        400,
        "OAuth 2.0 Client ID must end with .apps.googleusercontent.com (do not enter a Gmail address here)."
      );
    }
    const redirectUri = str(body.redirectUri).trim() || existing?.redirectUri || "http://localhost:3000/";
    const newSecret = str(body.clientSecret).trim();
    const serviceAccountEmail =
      body.serviceAccountEmail !== undefined ? str(body.serviceAccountEmail).trim() : String(existing?.settings.serviceAccountEmail || "");
    const altClientId =
      body.altClientId !== undefined ? str(body.altClientId).trim() : String(existing?.settings.altClientId || "");

    const bundle = {
      ...(existing?.secrets ?? {}),
      clientSecret: newSecret || existing?.secrets.clientSecret || "",
    };

    const settings = {
      ...(existing?.settings ?? {}),
      createMeetLinks: true,
      sendInvites: true,
      serviceAccountEmail,
      altClientId,
    };

    await db.integrationConfig.upsert({
      where: { organizationId_provider: { organizationId: user.organizationId, provider: "google_calendar" } },
      update: {
        clientId,
        redirectUri,
        encryptedSecret: encryptSecret(JSON.stringify(bundle)),
        settingsJson: JSON.stringify(settings),
        enabled: typeof body.enabled === "boolean" ? body.enabled : existing?.enabled ?? false,
      },
      create: {
        organizationId: user.organizationId,
        provider: "google_calendar",
        clientId,
        redirectUri,
        encryptedSecret: encryptSecret(JSON.stringify(bundle)),
        settingsJson: JSON.stringify(settings),
        enabled: Boolean(body.enabled),
        connectionStatus: "Not Connected",
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_google_meet_config",
      entityType: "integration",
      entityId: "google_calendar",
      details: { clientId, redirectUri },
    });

    return json({ ok: true });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "manage_integrations");
    const body = await readJson(req);
    const action = str(body.action);
    const cfg = await getGoogleConfig(user.organizationId);

    if (action === "auth_url") {
      if (!cfg?.clientId || !cfg?.redirectUri || !cfg?.secrets.clientSecret) {
        throw new ApiError(400, "Save Client ID, Client Secret, and Redirect URI first.");
      }
      const state = `${user.organizationId}:google_calendar`;
      const url = buildGoogleOAuthUrl({
        clientId: cfg.clientId,
        redirectUri: cfg.redirectUri,
        state,
      });
      return json({ url });
    }

    if (action === "reveal_secret") {
      if (!["ORG_ADMIN", "SUPER_ADMIN"].includes(user.role)) {
        throw new ApiError(403, "Only Organisation Admin can view saved Google Client Secret.");
      }
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "reveal_google_client_secret",
        entityType: "integration",
        entityId: "google_calendar",
      });
      return json({ clientSecret: cfg?.secrets.clientSecret || "" });
    }

    if (action === "disconnect") {
      if (cfg) {
        await saveGoogleSecretBundle(cfg.id, { clientSecret: cfg.secrets.clientSecret });
        await db.integrationConfig.update({
          where: { id: cfg.id },
          data: { enabled: false, connectionStatus: "Disconnected", lastError: "" },
        });
      }
      return json({ ok: true, message: "Google account disconnected (OAuth Client ID & Secret preserved)." });
    }

    if (action === "test") {
      if (!cfg?.clientId || !cfg?.secrets.clientSecret) {
        return json({ ok: false, status: "Not Connected", message: "Client ID and Client Secret are required." });
      }
      const { token, error } = await getValidGoogleAccessToken(user.organizationId);
      if (!token) {
        return json({
          ok: false,
          status: "Not Connected",
          message: `OAuth credentials saved & ready! Click "Connect Google Account" to authorize (${error}).`,
        });
      }
      const meetRes = await createStandaloneMeetSpace(user.organizationId);
      if (meetRes.ok) {
        await db.integrationConfig.update({
          where: { id: cfg.id },
          data: { connectionStatus: "Connected", lastSyncAt: new Date(), lastError: "" },
        });
        return json({
          ok: true,
          status: "Connected",
          meetingUri: meetRes.meetingUri,
          message: meetRes.message,
        });
      }
      // Fallback verify Calendar access if Meet v2 API isn't enabled yet
      const calRes = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=1", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (calRes.ok) {
        await db.integrationConfig.update({
          where: { id: cfg.id },
          data: { connectionStatus: "Connected", lastSyncAt: new Date(), lastError: "" },
        });
        return json({
          ok: true,
          status: "Connected",
          message: "Google Calendar API verified! (Tip: enable Meet REST API in Cloud Console for standalone Meet test links; Calendar Meet links already work.)",
        });
      }
      await db.integrationConfig.update({
        where: { id: cfg.id },
        data: { connectionStatus: "Error", lastError: meetRes.message },
      });
      return json({ ok: false, status: "Error", message: meetRes.message });
    }

    throw new ApiError(400, "Unknown action");
  });
