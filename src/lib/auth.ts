// OpenRecruitOS SaaS — Multi-tenant JWT Authentication + RBAC Session Context

import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";

const COOKIE_NAME = "oroos_session";
const SESSION_DAYS = 7;
const SESSION_CACHE_TTL_MS = 20_000;

type AuthCacheEntry = { user: SessionUser | null; expiresAt: number };
const globalForAuth = globalThis as unknown as { __ppAuthCache?: Map<string, AuthCacheEntry> };
if (!globalForAuth.__ppAuthCache) {
  globalForAuth.__ppAuthCache = new Map<string, AuthCacheEntry>();
}
const authCache = globalForAuth.__ppAuthCache;

export function invalidateAuthCache(userId?: string, organizationId?: string) {
  if (!userId && !organizationId) {
    authCache.clear();
    return;
  }
  if (userId) authCache.delete(userId);
  if (organizationId) {
    for (const [k, v] of authCache.entries()) {
      if (v.user?.organizationId === organizationId) authCache.delete(k);
    }
  }
}

function secretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "openrecruitos-dev-secret-change-me-in-production";
  return new TextEncoder().encode(secret);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  primaryColor: string;
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string, organizationId: string, role: string): Promise<string> {
  return new SignJWT({ sub: userId, org: organizationId, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function getSessionUserFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub) return null;

    const cached = authCache.get(payload.sub);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }

    const user = await db.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        isActive: true,
        organizationId: true,
        organization: {
          select: { name: true, slug: true, primaryColor: true },
        },
      },
    });
    const sessionUser: SessionUser | null =
      !user || !user.isActive
        ? null
        : {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            department: user.department,
            organizationId: user.organizationId,
            organizationName: user.organization.name,
            organizationSlug: user.organization.slug,
            primaryColor: user.organization.primaryColor,
          };
    authCache.set(payload.sub, { user: sessionUser, expiresAt: Date.now() + SESSION_CACHE_TTL_MS });
    return sessionUser;
  } catch {
    return null;
  }
}

export async function getAuthUser(req: Request): Promise<SessionUser | null> {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_NAME}=`));
  const token = match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : undefined;
  return getSessionUserFromToken(token);
}

export const SESSION_COOKIE = {
  name: COOKIE_NAME,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  },
};
