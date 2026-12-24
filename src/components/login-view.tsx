"use client";

import { useState } from "react";
import { Loader2, Lock, Mail, Shield } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient, SessionUser } from "@/lib/client";
import { APP_COMPANY, APP_NAME } from "@/lib/constants";

const DEMO_ACCOUNTS = [
  { label: "Org Admin", email: "admin@attitude360.com", org: "paypeople" },
  { label: "HR Admin", email: "hr@attitude360.com", org: "paypeople" },
  { label: "Manager", email: "manager@attitude360.com", org: "paypeople" },
  { label: "Recruiter", email: "recruiter@attitude360.com", org: "paypeople" },
  { label: "Interviewer", email: "interviewer@attitude360.com", org: "paypeople" },
  { label: "Tenant 2 Admin", email: "admin@vertexlabs.com", org: "Vertex Labs" },
];

export function LoginView({
  onLogin,
  firstRun,
  onSignUp,
  onBackToLanding,
}: {
  onLogin: (user: SessionUser) => void;
  firstRun?: boolean;
  onSignUp: () => void;
  onBackToLanding?: () => void;
}) {
  const [email, setEmail] = useState("admin@attitude360.com");
  const [password, setPassword] = useState("admin123");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await apiClient.login(email, password);
      toast.success(`Welcome to ${user.organizationName}, ${user.name}`);
      onLogin(user);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  async function quickLogin(accEmail: string) {
    setEmail(accEmail);
    setPassword("admin123");
    setBusy(true);
    try {
      const user = await apiClient.login(accEmail, "admin123");
      toast.success(`Signed in as ${user.role.replace(/_/g, " ")} (${user.organizationName})`);
      onLogin(user);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#0f172a] p-4">
      <Card className="w-full max-w-md border-white/15 bg-card shadow-2xl">
        <CardHeader className="space-y-2 text-center">
          {onBackToLanding && (
            <div className="flex justify-start">
              <button
                type="button"
                onClick={onBackToLanding}
                className="text-xs font-medium text-muted-foreground hover:text-primary transition-colors"
              >
                ← Back to Paypeople Home
              </button>
            </div>
          )}
          <div className="mx-auto flex items-center justify-center gap-2.5">
            <img src="/paypeople-logo.png" alt="paypeople" className="h-12 w-12 rounded-xl bg-white object-contain p-0.5 shadow-sm border" />
            <div className="text-left">
              <CardTitle className="font-display text-xl font-bold tracking-tight">Paypeople <span className="font-medium text-muted-foreground">Recruitment</span></CardTitle>
              <p className="text-[11px] font-medium text-muted-foreground">by HKS Workspace</p>
            </div>
          </div>
          <CardDescription>
            {firstRun ? "No accounts found — create your organisation below." : "Multi-tenant Applicant Tracking & Hiring Platform"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Work Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9"
                  required
                  autoFocus
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Shield className="mr-2 h-4 w-4" />}
              Sign in to workspace
            </Button>
          </form>

          <div className="space-y-2">
            <p className="text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Quick Demo Access (password: admin123)
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <Button
                  key={acc.email}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => quickLogin(acc.email)}
                  className="h-auto flex-col items-start py-1.5 text-left"
                >
                  <span className="text-[11px] font-semibold">{acc.label}</span>
                  <span className="text-[10px] text-muted-foreground">{acc.org}</span>
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span>{APP_COMPANY}</span>
            <button type="button" onClick={onSignUp} className="font-medium text-primary hover:underline">
              Create new organisation →
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
