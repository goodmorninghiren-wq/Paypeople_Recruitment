// OpenRecruitOS SaaS — API helpers (auth, RBAC guard, tenant audit, activity, notifications)

import { getAuthUser, SessionUser } from "@/lib/auth";
import { hasPermission, Permission } from "@/lib/rbac";
import { db } from "@/lib/db";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireAuth(req: Request): Promise<SessionUser> {
  const user = await getAuthUser(req);
  if (!user) throw new ApiError(401, "Unauthorized — please sign in");
  return user;
}

export async function requirePermission(req: Request, perm: Permission): Promise<SessionUser> {
  const user = await requireAuth(req);
  if (!hasPermission(user.role, perm)) {
    throw new ApiError(403, `Forbidden — missing permission: ${perm}`);
  }
  return user;
}

export async function requireRoles(req: Request, roles: string[]): Promise<SessionUser> {
  const user = await requireAuth(req);
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "Forbidden — insufficient role access");
  }
  return user;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("[api]", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
}

export function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

export function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function auditLog(params: {
  organizationId: string;
  userId?: string;
  userName?: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
}) {
  try {
    await db.auditLog.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId ?? null,
        userName: params.userName ?? "System",
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? "",
        detailsJson: JSON.stringify(params.details ?? {}),
      },
    });
  } catch (err) {
    console.error("[auditLog]", err);
  }
}

export async function recordActivity(params: {
  organizationId: string;
  candidateId: string;
  applicationId?: string | null;
  type: string;
  title: string;
  description?: string;
  actorName?: string;
}) {
  try {
    await db.candidateActivity.create({
      data: {
        organizationId: params.organizationId,
        candidateId: params.candidateId,
        applicationId: params.applicationId ?? null,
        type: params.type,
        title: params.title,
        description: params.description ?? "",
        actorName: params.actorName ?? "System",
      },
    });
  } catch (err) {
    console.error("[recordActivity]", err);
  }
}

export async function createNotification(params: {
  organizationId: string;
  userId?: string | null;
  eventType: string;
  title: string;
  message: string;
  linkView?: string;
  linkId?: string;
}) {
  try {
    const setting = await db.notificationSetting.findUnique({
      where: {
        organizationId_eventType: {
          organizationId: params.organizationId,
          eventType: params.eventType,
        },
      },
    });
    if (setting && !setting.inAppEnabled) return;
    await db.notification.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId ?? null,
        eventType: params.eventType,
        title: params.title,
        message: params.message,
        linkView: params.linkView ?? "",
        linkId: params.linkId ?? "",
      },
    });
  } catch (err) {
    console.error("[createNotification]", err);
  }
}
