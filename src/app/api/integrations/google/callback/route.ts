import { NextResponse } from "next/server";
import { exchangeGoogleAuthCode } from "@/lib/google";
import { handle, json, readJson, requireAuth, str, ApiError } from "@/lib/api";

// Supports GET redirect when Redirect URI is /api/integrations/google/callback
export const GET = async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const code = sp.get("code");
  const state = sp.get("state") || "";
  const err = sp.get("error");

  if (err || !code) {
    return NextResponse.redirect(new URL(`/?oauth_error=${encodeURIComponent(err || "missing_code")}`, req.url));
  }

  const [organizationId] = state.split(":");
  if (!organizationId) {
    return NextResponse.redirect(new URL("/?oauth_error=invalid_state", req.url));
  }

  const result = await exchangeGoogleAuthCode({ organizationId, code });
  if (result.ok) {
    return NextResponse.redirect(new URL(`/?oauth_success=google_calendar`, req.url));
  }
  return NextResponse.redirect(new URL(`/?oauth_error=${encodeURIComponent(result.message)}`, req.url));
};

// Supports POST exchange when Redirect URI is http://localhost:3000/ (root page catches ?code=&state=)
export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const body = await readJson(req);
    const code = str(body.code).trim();
    const state = str(body.state).trim();
    if (!code) throw new ApiError(400, "Missing authorization code");
    const [orgId] = state.split(":");
    if (orgId && orgId !== user.organizationId) {
      throw new ApiError(403, "OAuth state mismatch for current organisation");
    }
    const result = await exchangeGoogleAuthCode({ organizationId: user.organizationId, code });
    if (!result.ok) throw new ApiError(400, result.message);
    return json(result);
  });
