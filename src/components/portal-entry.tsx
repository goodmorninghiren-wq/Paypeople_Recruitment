"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiClient, SessionUser } from "@/lib/client";
import { LandingPage } from "@/components/landing-page";
import { LoginView } from "@/components/login-view";
import { SignupView } from "@/components/signup-view";
import { AppShell } from "@/components/app-shell";
import { ShellBootSkeleton } from "@/components/design/skeletons";
import { parseHrefToNav, type NavState } from "@/lib/routes";

type AuthMode = "landing" | "signin" | "signup";

export function PortalEntry({ initialNav }: { initialNav?: NavState }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>(() => (initialNav ? "signin" : "landing"));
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
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <ShellBootSkeleton />;
  }

  if (!user) {
    if (mode === "landing") {
      return (
        <LandingPage
          firstRun={firstRun}
          onSignIn={() => setMode(firstRun ? "signup" : "signin")}
          onSignUp={() => setMode("signup")}
        />
      );
    }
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
        onBackToLanding={() => setMode("landing")}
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
        setMode("landing");
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", "/");
        }
      }}
    />
  );
}
