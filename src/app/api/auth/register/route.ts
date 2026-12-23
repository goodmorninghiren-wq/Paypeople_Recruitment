import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSessionToken, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { bootstrapOrganizationDefaults } from "@/lib/tenant";
import { handle, readJson, str, ApiError } from "@/lib/api";

export const POST = async (req: Request) =>
  handle(async () => {
    const body = await readJson(req);
    const name = str(body.name).trim();
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password);
    const orgName = str(body.organizationName).trim() || `${name}'s Organisation`;

    if (!name || !email || password.length < 6) {
      throw new ApiError(400, "Name, valid email, and password (min 6 chars) are required");
    }
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) throw new ApiError(409, "An account with this email already exists");

    const baseSlug = orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "org";
    let slug = baseSlug;
    let suffix = 1;
    while (await db.organization.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const org = await db.organization.create({
      data: { name: orgName, slug },
    });
    await bootstrapOrganizationDefaults(org.id, org.name);

    const passwordHash = await hashPassword(password);
    const user = await db.user.create({
      data: {
        organizationId: org.id,
        name,
        email,
        password: passwordHash,
        role: "ORG_ADMIN",
        department: "Leadership",
      },
    });

    const token = await createSessionToken(user.id, org.id, user.role);
    const res = NextResponse.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      organizationId: org.id,
      organizationName: org.name,
      organizationSlug: org.slug,
      primaryColor: org.primaryColor,
    });
    res.cookies.set(SESSION_COOKIE.name, token, SESSION_COOKIE.options);
    return res;
  });
