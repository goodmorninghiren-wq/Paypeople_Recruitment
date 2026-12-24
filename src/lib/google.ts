// paypeople recruitment by hksworkspace — Google OAuth 2.0, Calendar & Meet integration
// Stores clientSecret, accessToken, and refreshToken encrypted via AES-256-GCM per organisation.
// Prevents duplicate calendar events during rescheduling by updating existing googleEventId.

import crypto from "crypto";
import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export const GOOGLE_OAUTH_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/meetings.space.created",
];

export type GoogleSecretBundle = {
  clientSecret?: string;
  accessToken?: string;
  refreshToken?: string;
  tokenExpiry?: number; // unix ms
  connectedEmail?: string;
};

export async function getGoogleConfig(organizationId: string) {
  const cfg = await db.integrationConfig.findUnique({
    where: { organizationId_provider: { organizationId, provider: "google_calendar" } },
  });
  if (!cfg) return null;
  let secrets: GoogleSecretBundle = {};
  const raw = decryptSecret(cfg.encryptedSecret);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      secrets = typeof parsed === "object" && parsed !== null ? parsed : { accessToken: raw };
    } catch {
      secrets = { accessToken: raw };
    }
  }
  let settings: Record<string, unknown> = {};
  try {
    settings = JSON.parse(cfg.settingsJson || "{}");
  } catch {
    settings = {};
  }
  return { ...cfg, secrets, settings };
}

export async function saveGoogleSecretBundle(configId: string, bundle: GoogleSecretBundle) {
  await db.integrationConfig.update({
    where: { id: configId },
    data: { encryptedSecret: encryptSecret(JSON.stringify(bundle)) },
  });
}

export function buildGoogleOAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  scopes?: string[];
}): string {
  const sp = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: "code",
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    scope: (params.scopes ?? GOOGLE_OAUTH_SCOPES).join(" "),
    state: params.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${sp.toString()}`;
}

export async function exchangeGoogleAuthCode(params: {
  organizationId: string;
  code: string;
}): Promise<{ ok: boolean; email?: string; message: string }> {
  const cfg = await getGoogleConfig(params.organizationId);
  if (!cfg || !cfg.clientId || !cfg.redirectUri || !cfg.secrets.clientSecret) {
    return { ok: false, message: "Google OAuth Client ID, Client Secret, or Redirect URI is missing." };
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: cfg.clientId,
      client_secret: cfg.secrets.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokens = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokens.access_token) {
    const err = tokens.error_description || tokens.error || `HTTP ${tokenRes.status}`;
    await db.integrationConfig.update({
      where: { id: cfg.id },
      data: { connectionStatus: "Error", lastError: err },
    });
    return { ok: false, message: `Google token exchange failed: ${err}` };
  }

  let connectedEmail = cfg.secrets.connectedEmail || "";
  try {
    const uRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (uRes.ok) {
      const u = (await uRes.json()) as { email?: string };
      if (u.email) connectedEmail = u.email;
    }
  } catch {
    // non-fatal
  }

  const bundle: GoogleSecretBundle = {
    clientSecret: cfg.secrets.clientSecret,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || cfg.secrets.refreshToken,
    tokenExpiry: Date.now() + (tokens.expires_in ?? 3500) * 1000,
    connectedEmail,
  };

  await db.integrationConfig.update({
    where: { id: cfg.id },
    data: {
      enabled: true,
      encryptedSecret: encryptSecret(JSON.stringify(bundle)),
      connectionStatus: "Connected",
      lastSyncAt: new Date(),
      lastError: "",
    },
  });

  return {
    ok: true,
    email: connectedEmail,
    message: connectedEmail
      ? `Connected Google Calendar & Meet as ${connectedEmail}!`
      : "Google Calendar & Meet connected!",
  };
}

export async function getValidGoogleAccessToken(organizationId: string): Promise<{ token: string; error?: string }> {
  const cfg = await getGoogleConfig(organizationId);
  if (!cfg || !cfg.enabled) return { token: "", error: "Google integration is not connected." };
  if (!cfg.secrets.accessToken && !cfg.secrets.refreshToken) {
    return { token: "", error: "Please click 'Connect Google Account' to authorize." };
  }

  // Still valid (with 2-minute safety buffer)
  if (cfg.secrets.accessToken && cfg.secrets.tokenExpiry && cfg.secrets.tokenExpiry - Date.now() > 120_000) {
    return { token: cfg.secrets.accessToken };
  }

  // Refresh expired token
  if (cfg.secrets.refreshToken && cfg.clientId && cfg.secrets.clientSecret) {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.secrets.clientSecret,
        refresh_token: cfg.secrets.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    const data = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
    if (res.ok && data.access_token) {
      await saveGoogleSecretBundle(cfg.id, {
        ...cfg.secrets,
        accessToken: data.access_token,
        tokenExpiry: Date.now() + (data.expires_in ?? 3500) * 1000,
      });
      return { token: data.access_token };
    }
    return { token: "", error: `Token refresh failed: ${data.error || res.status}` };
  }

  return { token: cfg.secrets.accessToken || "" };
}

export async function createStandaloneMeetSpace(organizationId: string): Promise<{
  ok: boolean;
  meetingUri?: string;
  meetingCode?: string;
  message: string;
}> {
  const { token, error } = await getValidGoogleAccessToken(organizationId);
  if (!token) return { ok: false, message: error || "Google account not connected." };

  // Try Google Meet REST API v2 first
  const res = await fetch("https://meet.googleapis.com/v2/spaces", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  if (res.ok) {
    const space = (await res.json()) as { meetingUri?: string; meetingCode?: string };
    return {
      ok: true,
      meetingUri: space.meetingUri,
      meetingCode: space.meetingCode,
      message: `Live Google Meet created: ${space.meetingUri}`,
    };
  }
  const errText = await res.text();
  return { ok: false, message: `Google Meet API HTTP ${res.status}: ${errText.slice(0, 220)}` };
}

export async function syncInterviewToGoogleCalendar(params: {
  organizationId: string;
  interviewId: string;
  summary: string;
  description: string;
  date: string;
  time: string;
  durationMinutes: number;
  attendees: string[];
  existingEventId?: string;
  cancel?: boolean;
  sendUpdates?: "all" | "none";
}): Promise<{ synced: boolean; googleEventId: string; meetingLink: string; error?: string }> {
  const { token, error } = await getValidGoogleAccessToken(params.organizationId);
  if (!token) {
    return {
      synced: false,
      googleEventId: params.existingEventId || "",
      meetingLink: "",
      error: error || "Google Calendar OAuth not connected",
    };
  }

  // Filter out seeded demo/placeholder emails so Google Calendar never emails fake addresses like admin@attitude360.com or @example.com
  const realAttendees = params.attendees
    .map((e) => (e || "").trim())
    .filter((e) => {
      if (!e || !e.includes("@")) return false;
      const domain = e.toLowerCase().split("@")[1] || "";
      return (
        domain !== "example.com" &&
        domain !== "example.org" &&
        domain !== "example.net" &&
        domain !== "attitude360.com" &&
        domain !== "vertexlabs.com" &&
        domain !== "vertex-candidate.example" &&
        !domain.endsWith(".example")
      );
    });
  const notifyParam = params.sendUpdates === "none" || realAttendees.length === 0 ? "none" : "all";

  try {
    if (params.cancel && params.existingEventId) {
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(params.existingEventId)}?sendUpdates=${notifyParam}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok || res.status === 404 || res.status === 410) {
        return { synced: true, googleEventId: "", meetingLink: "" };
      }
      return { synced: false, googleEventId: params.existingEventId, meetingLink: "", error: `HTTP ${res.status}` };
    }

    const startDt = new Date(`${params.date}T${params.time}:00`);
    const endDt = new Date(startDt.getTime() + (params.durationMinutes || 45) * 60_000);

    const payload = {
      summary: params.summary,
      description: params.description,
      start: { dateTime: startDt.toISOString() },
      end: { dateTime: endDt.toISOString() },
      attendees: realAttendees.map((email) => ({ email })),
      conferenceData: {
        createRequest: {
          requestId: crypto.randomUUID(),
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      },
    };

    const isUpdate = Boolean(params.existingEventId);
    const url = isUpdate
      ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(params.existingEventId!)}?conferenceDataVersion=1&sendUpdates=${notifyParam}`
      : `https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${notifyParam}`;

    const res = await fetch(url, {
      method: isUpdate ? "PATCH" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        synced: false,
        googleEventId: params.existingEventId || "",
        meetingLink: "",
        error: `Google Calendar HTTP ${res.status}: ${errText.slice(0, 200)}`,
      };
    }

    const event = (await res.json()) as {
      id?: string;
      hangoutLink?: string;
      conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
    };
    const meetUrl =
      event.hangoutLink ||
      event.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri ||
      "";

    return {
      synced: true,
      googleEventId: event.id || params.existingEventId || "",
      meetingLink: meetUrl,
    };
  } catch (err) {
    return {
      synced: false,
      googleEventId: params.existingEventId || "",
      meetingLink: "",
      error: err instanceof Error ? err.message : "Google Calendar sync error",
    };
  }
}
