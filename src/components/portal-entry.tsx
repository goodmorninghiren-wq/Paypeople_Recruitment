"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, SessionUser } from "@/lib/client";
import { LoginView } from "@/components/login-view";
import { SignupView } from "@/components/signup-view";
import { AppShell } from "@/components/app-shell";
import { parseHrefToNav, type NavState } from "@/lib/routes";

type AuthMode = "signin" | "signup";

export function PortalEntry({ initialNav }: { initialNav?: NavState }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [firstRun, setFirstRun] = useState(false);
  const [resolvedNav, setResolvedNav] = useState<NavState>(initialNav || { view: "dashboard" });

  useEffect(() => {
    // Capture exact URL (including query params like ?tab=feedback or ?tab=joining) on first mount
    const parsed = parseHrefToNav(window.location.pathname, window.location.search);
    if (parsed) setResolvedNav(parsed);

    let cancelled = false;
    apiClient
      .me()
      .then((u) => {
        if (!cancelled) setUser(u);
        // Handle Google OAuth callback when Redirect URI is set to http://localhost:3000/
        const sp = new URLSearchParams(window.location.search);
        const code = sp.get("code");
        const state = sp.get("state") || "";
        const oauthErr = sp.get("oauth_error");
        const oauthOk = sp.get("oauth_success");
        if (code && state.includes("google_calendar")) {
          window.history.replaceState({}, "", window.location.pathname);
          apiClient
            .exchangeGoogleCode(code, state)
            .then((res) => toast.success(res.message))
            .catch((err) => toast.error(err instanceof Error ? err.message : "Google OAuth failed"));
        } else if (oauthErr) {
          toast.error(`Google OAuth error: ${oauthErr}`);
          window.history.replaceState({}, "", window.location.pathname);
        } else if (oauthOk) {
          toast.success("Google Calendar & Meet connected!");
          window.history.replaceState({}, "", window.location.pathname);
        }
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    apiClient
      .authStatus()
      .then((s) => {
        if (!cancelled) {
          setFirstRun(s.firstRun);
          if (s.firstRun) setMode("signup");
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading paypeople recruitment…</p>
      </div>
    );
  }

  if (!user) {
    if (mode === "signup") {
      return (
        <SignupView
          firstRun={firstRun}
          onSignup={setUser}
          onBackToSignIn={() => setMode("signin")}
        />
      );
    }
    return (
      <LoginView
        onLogin={setUser}
        firstRun={firstRun}
        onSignUp={() => setMode("signup")}
      />
    );
  }

  return (
    <AppShell
      user={user}
      initialNav={resolvedNav}
      onUserChange={setUser}
      onLogout={() => {
        setUser(null);
        setMode("signin");
      }}
    />
  );
}
