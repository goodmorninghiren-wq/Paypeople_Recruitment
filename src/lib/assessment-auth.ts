// paypeople recruitment — Isolated Candidate Assessment Authentication
// Uses separate HttpOnly cookie (pp_assess_session) with scope="candidate_assessment".
// Candidates can NEVER access admin recruitment APIs or other candidates' interviews.

import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";

const COOKIE_NAME = "pp_assess_session";

function secretKey(): Uint8Array {
  const secret =
    process.env.ASSESSMENT_JWT_SECRET ||
    process.env.JWT_SECRET ||
    "openrecruitos-dev-secret-change-me-in-production";
  return new TextEncoder().encode(`assess::${secret}`);
}

export function hashAccessToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateCandidateCredentials(sequenceNum: number): {
  accessToken: string;
  accessTokenHash: string;
  tempLoginId: string;
  tempPassword: string;
} {
  const accessToken = crypto.randomBytes(24).toString("base64url");
  const year = new Date().getFullYear();
  const tempLoginId = `INT-${year}-${String(sequenceNum).padStart(6, "0")}`;
  // Easy-to-type yet strong 10-char password avoiding ambiguous chars
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(10);
  let tempPassword = "";
  for (let i = 0; i < 10; i++) tempPassword += alphabet[bytes[i] % alphabet.length];
  return {
    accessToken,
    accessTokenHash: hashAccessToken(accessToken),
    tempLoginId,
    tempPassword,
  };
}

export async function hashTempPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyTempPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export type CandidateSession = {
  assignmentId: string;
  candidateId: string;
  organizationId: string;
  tempLoginId: string;
};

export async function createCandidateSessionToken(s: CandidateSession): Promise<string> {
  return new SignJWT({
    sub: s.assignmentId,
    cid: s.candidateId,
    org: s.organizationId,
    lid: s.tempLoginId,
    scope: "candidate_assessment",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secretKey());
}

export async function getCandidateSession(req: Request): Promise<CandidateSession | null> {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_NAME}=`));
  const token = match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : "";
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (payload.scope !== "candidate_assessment" || !payload.sub || !payload.cid || !payload.org) return null;
    return {
      assignmentId: String(payload.sub),
      candidateId: String(payload.cid),
      organizationId: String(payload.org),
      tempLoginId: String(payload.lid || ""),
    };
  } catch {
    return null;
  }
}

export const ASSESS_COOKIE = {
  name: COOKIE_NAME,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 8 * 60 * 60,
  },
};
