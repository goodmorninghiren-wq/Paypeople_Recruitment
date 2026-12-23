import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSessionToken, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { auditLog, handle, readJson, str, ApiError } from "@/lib/api";
import { checkRateLimit } from "@/lib/rate-limit";

export const POST = async (req: Request) =>
  handle(async () => {
    const ip = req.headers.get("x-forwarded-for") || "local";
    if (!checkRateLimit(`login:${ip}`, 25, 60_000).allowed) {
      throw new ApiError(429, "Too many login attempts. Please wait a minute.");
    }
    const body = await readJson(req);
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password);
    if (!email || !password) throw new ApiError(400, "Email and password are required");

    const user = await db.user.findUnique({
      where: { email },
      include: { organization: { select: { name: true, slug: true, primaryColor: true } } },
    });
    if (!user || !user.isActive || !(await verifyPassword(password, user.password))) {
      throw new ApiError(401, "Invalid email or password");
    }

    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "login",
      entityType: "user",
      entityId: user.id,
    });

    const token = await createSessionToken(user.id, user.organizationId, user.role);
    const res = NextResponse.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      organizationId: user.organizationId,
      organizationName: user.organization.name,
      organizationSlug: user.organization.slug,
      primaryColor: user.organization.primaryColor,
    });
    res.cookies.set(SESSION_COOKIE.name, token, SESSION_COOKIE.options);
    return res;
  });
