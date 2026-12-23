"use client";

import { useState } from "react";
import { Building2, Loader2, Lock, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient, SessionUser } from "@/lib/client";
import { APP_NAME } from "@/lib/constants";

export function SignupView({
  onSignup,
  onBackToSignIn,
}: {
  firstRun?: boolean;
  onSignup: (user: SessionUser) => void;
  onBackToSignIn: () => void;
}) {
  const [orgName, setOrgName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await apiClient.register(name, email, password, orgName);
      toast.success(`Organisation "${user.organizationName}" created!`);
      onSignup(user);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create organisation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-sky-50/40 to-emerald-50/30 p-4 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <img src="/paypeople-logo.png" alt="paypeople" className="mx-auto mb-2 h-12 w-12 rounded-xl bg-white object-contain p-0.5 shadow-sm border" />
          <CardTitle className="text-xl font-bold">Create Organisation Workspace</CardTitle>
          <CardDescription>Spin up an isolated {APP_NAME} recruitment tenant by hksworkspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="org">Organisation Name</Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input id="org" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Acme Corp" className="pl-9" required autoFocus />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">Admin Name</Label>
              <div className="relative">
                <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" className="pl-9" required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Work Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="pl-9" required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 6 characters" className="pl-9" required minLength={6} />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Isolated Workspace
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={onBackToSignIn}>
              ← Back to Sign In
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
