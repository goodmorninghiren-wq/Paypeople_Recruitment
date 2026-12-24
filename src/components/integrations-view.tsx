"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Download,
  Eye,
  EyeOff,
  Mail,
  PlugZap,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MotionPage, PageHeader } from "@/components/design/primitives";
import { FormSkeleton } from "@/components/design/skeletons";
import { apiClient, EmailLog, EmployeeTransfer, IntegrationConfig, SessionUser } from "@/lib/client";
import { DEFAULT_EMS_FIELD_MAPPING, TRANSFER_STATUS_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

export function IntegrationsView({
  user,
  initialTab = "email",
  onNavigate,
}: {
  user: SessionUser;
  initialTab?: string;
  onNavigate: (nav: NavState) => void;
}) {
  const queryClient = useQueryClient();
  const normalizedTab = initialTab === "gmail" ? "email" : initialTab === "google_meet" ? "google_calendar" : initialTab;
  const [tab, setTab] = useState(normalizedTab || "email");
  const isAdmin = ["ORG_ADMIN", "SUPER_ADMIN"].includes(user.role);

  // Email SMTP/IMAP state
  const [smtpEnabled, setSmtpEnabled] = useState(true);
  const [smtpEmail, setSmtpEmail] = useState("");
  const [smtpFromName, setSmtpFromName] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [revealedPass, setRevealedPass] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [imapHost, setImapHost] = useState("");
  const [imapPort, setImapPort] = useState(993);
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpStatus, setSmtpStatus] = useState("Not Connected");
  const [smtpLastSync, setSmtpLastSync] = useState<string | null>(null);
  const [smtpLastError, setSmtpLastError] = useState("");
  const [smtpHasSecret, setSmtpHasSecret] = useState(false);
  const [smtpMasked, setSmtpMasked] = useState("");
  const [testTo, setTestTo] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  // EMS state
  const [emsBaseUrl, setEmsBaseUrl] = useState("");
  const [emsAuthMethod, setEmsAuthMethod] = useState("bearer");
  const [emsSecret, setEmsSecret] = useState("");
  const [emsEnabled, setEmsEnabled] = useState(false);
  const [emsCreatePath, setEmsCreatePath] = useState("/api/employees");
  const [emsHealthPath, setEmsHealthPath] = useState("/api/health");
  const [mapping, setMapping] = useState<Record<string, string>>(DEFAULT_EMS_FIELD_MAPPING);
  const [testingEms, setTestingEms] = useState(false);

  // Google OAuth state
  const [gClientId, setGClientId] = useState("");
  const [gClientSecret, setGClientSecret] = useState("");
  const [gRevealedSecret, setGRevealedSecret] = useState<string | null>(null);
  const [gShowSecret, setGShowSecret] = useState(false);
  const [gRedirect, setGRedirect] = useState("http://localhost:3000/");
  const [gServiceAccount, setGServiceAccount] = useState("");
  const [gAltClientId, setGAltClientId] = useState("");
  const [gHasSecret, setGHasSecret] = useState(false);
  const [gMaskedSecret, setGMaskedSecret] = useState("");
  const [gAuthorized, setGAuthorized] = useState(false);
  const [gConnectedEmail, setGConnectedEmail] = useState("");
  const [gStatus, setGStatus] = useState("Not Connected");
  const [gLastSync, setGLastSync] = useState<string | null>(null);
  const [gLastError, setGLastError] = useState("");
  const [gTesting, setGTesting] = useState(false);
  const [gTestMeetUrl, setGTestMeetUrl] = useState("");

  useEffect(() => {
    const next = initialTab === "gmail" ? "email" : initialTab === "google_meet" ? "google_calendar" : initialTab;
    if (next) setTab(next);
  }, [initialTab]);

  const configsQuery = useQuery<IntegrationConfig[]>({
    queryKey: ["integrations-configs", user.organizationId],
    queryFn: () => apiClient.listIntegrations(),
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });
  const transfersQuery = useQuery<EmployeeTransfer[]>({
    queryKey: ["integrations-ems-transfers", user.organizationId],
    queryFn: () => apiClient.listEmsTransfers(),
    enabled: tab === "employee_management",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });
  const emailLogsQuery = useQuery<EmailLog[]>({
    queryKey: ["integrations-email-logs", user.organizationId],
    queryFn: () => apiClient.listEmailLogs(),
    enabled: tab === "email",
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  });
  const emailCfgQuery = useQuery({
    queryKey: ["integrations-email-cfg", user.organizationId],
    queryFn: () => apiClient.getEmailConfig(),
    enabled: isAdmin && tab === "email",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
    retry: false,
  });
  const googleCfgQuery = useQuery({
    queryKey: ["integrations-google-cfg", user.organizationId],
    queryFn: () => apiClient.getGoogleConfig(),
    enabled: isAdmin && tab === "google_calendar",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
    retry: false,
  });

  const configs = configsQuery.data ?? [];
  const transfers = transfersQuery.data ?? [];
  const emailLogs = emailLogsQuery.data ?? [];
  const loading = configsQuery.isLoading;

  useEffect(() => {
    const ems = configs.find((c) => c.provider === "employee_management");
    if (!ems) return;
    setEmsEnabled(ems.enabled);
    setEmsBaseUrl(ems.baseUrl);
    setEmsAuthMethod(ems.authMethod || "bearer");
    try {
      const s = JSON.parse(ems.settingsJson || "{}");
      if (s.createEmployeePath) setEmsCreatePath(s.createEmployeePath);
      if (s.healthPath) setEmsHealthPath(s.healthPath);
      if (s.fieldMapping) setMapping({ ...DEFAULT_EMS_FIELD_MAPPING, ...s.fieldMapping });
    } catch {}
  }, [configs]);

  useEffect(() => {
    const ec = emailCfgQuery.data;
    if (!ec) return;
    setSmtpEnabled(ec.enabled);
    setSmtpEmail(ec.email);
    setSmtpFromName(ec.fromName);
    setImapHost(ec.imapHost);
    setImapPort(ec.imapPort);
    setSmtpHost(ec.smtpHost);
    setSmtpPort(ec.smtpPort);
    setSmtpSecure(ec.secure);
    setSmtpStatus(ec.connectionStatus);
    setSmtpLastSync(ec.lastSyncAt || null);
    setSmtpLastError(ec.lastError);
    setSmtpHasSecret(ec.hasSecret);
    setSmtpMasked(ec.maskedSecret);
    setTestTo((prev) => prev || ec.email);
  }, [emailCfgQuery.data]);

  useEffect(() => {
    const gc = googleCfgQuery.data;
    if (!gc) return;
    setGClientId(gc.clientId);
    setGRedirect(gc.redirectUri || "http://localhost:3000/");
    setGServiceAccount(gc.serviceAccountEmail);
    setGAltClientId(gc.altClientId);
    setGHasSecret(gc.hasClientSecret);
    setGMaskedSecret(gc.maskedClientSecret);
    setGAuthorized(gc.isAuthorized);
    setGConnectedEmail(gc.connectedEmail);
    setGStatus(gc.connectionStatus);
    setGLastSync(gc.lastSyncAt || null);
    setGLastError(gc.lastError);
  }, [googleCfgQuery.data]);

  function load() {
    void queryClient.invalidateQueries({ queryKey: ["integrations-configs"] });
    void queryClient.invalidateQueries({ queryKey: ["integrations-ems-transfers"] });
    void queryClient.invalidateQueries({ queryKey: ["integrations-email-logs"] });
    void queryClient.invalidateQueries({ queryKey: ["integrations-email-cfg"] });
    void queryClient.invalidateQueries({ queryKey: ["integrations-google-cfg"] });
  }

  async function toggleRevealPassword() {
    if (showPass) {
      setShowPass(false);
      return;
    }
    try {
      const res = await apiClient.revealEmailPassword();
      setRevealedPass(res.password);
      setShowPass(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Not allowed to view password");
    }
  }

  async function saveSmtp() {
    setSavingEmail(true);
    try {
      await apiClient.saveEmailConfig({
        enabled: smtpEnabled,
        email: smtpEmail,
        fromName: smtpFromName,
        imapHost,
        imapPort: Number(imapPort) || 993,
        smtpHost,
        smtpPort: Number(smtpPort) || 465,
        secure: smtpSecure,
        password: smtpPassword || undefined,
      });
      setSmtpPassword("");
      setRevealedPass(null);
      setShowPass(false);
      toast.success("Email (SMTP / IMAP) settings saved securely");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSavingEmail(false);
    }
  }

  async function runSmtpTest(sendMail: boolean) {
    setTestingEmail(true);
    try {
      const res = await apiClient.testEmailConfig(sendMail ? testTo || smtpEmail : undefined);
      toast[res.ok ? "success" : "error"](res.message);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTestingEmail(false);
    }
  }

  const emsCfg = configs.find((c) => c.provider === "employee_management");

  if (loading && configs.length === 0) {
    return <FormSkeleton />;
  }

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Integrations"
        description="Manage Email (SMTP/IMAP), Employee Management API, and Google Calendar/Meet."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="email"><Mail className="mr-1.5 h-3.5 w-3.5" /> Email (SMTP / IMAP)</TabsTrigger>
          <TabsTrigger value="employee_management"><PlugZap className="mr-1.5 h-3.5 w-3.5" /> Employee Mgmt API</TabsTrigger>
          <TabsTrigger value="google_calendar"><CalendarDays className="mr-1.5 h-3.5 w-3.5" /> Google Calendar & Meet</TabsTrigger>
        </TabsList>

        {/* ---------------- EMAIL (SMTP / IMAP) ---------------- */}
        <TabsContent value="email" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Outgoing SMTP & Incoming IMAP Settings</CardTitle>
                  <CardDescription className="text-xs">
                    Manage your email credentials right here inside the portal. Passwords are AES-256-GCM encrypted at rest.
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className={
                    smtpStatus === "Connected"
                      ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : smtpStatus === "Error"
                      ? "border-red-500/40 bg-red-50 text-red-700"
                      : ""
                  }
                >
                  {smtpStatus === "Connected" ? "● Connected" : smtpStatus}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isAdmin && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-50/50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  Only Organisation Admin can view or update SMTP/IMAP credentials.
                </p>
              )}

              <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
                <div className="text-xs">
                  <p className="font-semibold">Enable Live Email Sending (SMTP)</p>
                  <p className="text-muted-foreground">
                    Used for interview invites, offer letters, acknowledgements & test emails.
                    {smtpLastSync && <span className="ml-1">Last verified: {new Date(smtpLastSync).toLocaleString()}</span>}
                  </p>
                </div>
                <Switch checked={smtpEnabled} onCheckedChange={setSmtpEnabled} disabled={!isAdmin} />
              </div>

              {smtpLastError && (
                <p className="rounded-md border border-red-500/30 bg-red-50/60 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                  Last error: {smtpLastError}
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Email Address</Label>
                  <Input value={smtpEmail} onChange={(e) => setSmtpEmail(e.target.value)} placeholder="hiren@hksinstitute.com" disabled={!isAdmin} />
                </div>
                <div className="space-y-1">
                  <Label>Sender Display Name</Label>
                  <Input value={smtpFromName} onChange={(e) => setSmtpFromName(e.target.value)} placeholder="paypeople recruitment" disabled={!isAdmin} />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label>
                    Email Password{" "}
                    {smtpHasSecret && <span className="text-[11px] font-normal text-emerald-600">(Encrypted & saved: {smtpMasked})</span>}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      type={showPass ? "text" : "password"}
                      value={smtpPassword || (showPass && revealedPass ? revealedPass : "")}
                      onChange={(e) => {
                        setShowPass(true);
                        setSmtpPassword(e.target.value);
                      }}
                      placeholder={smtpHasSecret ? "Click eye to check saved password, or type new password to change" : "Enter email password"}
                      disabled={!isAdmin}
                    />
                    {isAdmin && smtpHasSecret && (
                      <Button type="button" variant="outline" size="icon" onClick={toggleRevealPassword} title={showPass ? "Hide password" : "Show saved password (audit logged)"}>
                        {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-semibold">Incoming Server (IMAP — not POP3)</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[11px]">IMAP Host</Label>
                      <Input className="h-8 text-xs font-mono" value={imapHost} onChange={(e) => setImapHost(e.target.value)} placeholder="imap.hostinger.com" disabled={!isAdmin} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Port</Label>
                      <Input className="h-8 text-xs font-mono" type="number" value={imapPort} onChange={(e) => setImapPort(Number(e.target.value))} disabled={!isAdmin} />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold">Outgoing Server (SMTP)</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[11px]">SMTP Host</Label>
                      <Input className="h-8 text-xs font-mono" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.hostinger.com" disabled={!isAdmin} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Port</Label>
                      <Input
                        className="h-8 text-xs font-mono"
                        type="number"
                        value={smtpPort}
                        onChange={(e) => {
                          const p = Number(e.target.value);
                          setSmtpPort(p);
                          setSmtpSecure(p === 465);
                        }}
                        disabled={!isAdmin}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={saveSmtp} disabled={savingEmail}>
                    <ShieldCheck className="mr-1.5 h-4 w-4" /> {savingEmail ? "Saving…" : "Save Email Settings"}
                  </Button>
                  <Button variant="outline" onClick={() => runSmtpTest(false)} disabled={testingEmail}>
                    <RefreshCw className={`mr-1.5 h-4 w-4 ${testingEmail ? "animate-spin" : ""}`} /> Verify Connection
                  </Button>
                  <div className="ml-auto flex items-center gap-2">
                    <Input
                      className="h-9 w-56 text-xs"
                      type="email"
                      placeholder="Recipient for test email"
                      value={testTo}
                      onChange={(e) => setTestTo(e.target.value)}
                    />
                    <Button variant="secondary" onClick={() => runSmtpTest(true)} disabled={testingEmail || !testTo}>
                      <Send className="mr-1.5 h-3.5 w-3.5" /> Send Test Email
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Sent Email History ({emailLogs.length})</CardTitle></CardHeader>
            <CardContent className="divide-y p-0">
              {emailLogs.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No emails sent yet. Click &ldquo;Send Test Email&rdquo; above to verify live delivery.</p>
              ) : (
                emailLogs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{l.subject}</p>
                      <p className="text-[11px] text-muted-foreground">To: {l.toEmail} · via {l.provider.toUpperCase()} · {new Date(l.createdAt).toLocaleString()}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        l.status === "Sent"
                          ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 text-[10px]"
                          : l.status === "Failed"
                          ? "border-red-500/40 bg-red-50 text-red-700 text-[10px]"
                          : "text-[10px]"
                      }
                    >
                      {l.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- EMS API ---------------- */}
        <TabsContent value="employee_management" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Employee Management System API</CardTitle>
                  <CardDescription className="text-xs">Optional one-way transfer when a candidate joins. Recruitment always works even when disconnected.</CardDescription>
                </div>
                <Badge variant="outline">{emsCfg?.connectionStatus || "Not Connected"}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
                <div className="text-xs">
                  <p className="font-semibold">Enable Employee Management Integration</p>
                  <p className="text-muted-foreground">Use Excel export fallback anytime integration is disabled.</p>
                </div>
                <Switch checked={emsEnabled} onCheckedChange={setEmsEnabled} />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>API Base URL</Label><Input placeholder="https://ems.yourcompany.com" value={emsBaseUrl} onChange={(e) => setEmsBaseUrl(e.target.value)} /></div>
                <div className="space-y-1">
                  <Label>Authentication</Label>
                  <Select value={emsAuthMethod} onValueChange={setEmsAuthMethod}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bearer">Bearer Token</SelectItem>
                      <SelectItem value="api_key">API Key (X-API-Key)</SelectItem>
                      <SelectItem value="basic">Basic Auth</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>API Token {emsCfg?.hasSecret && <span className="text-emerald-600">(Saved: {emsCfg.maskedSecret})</span>}</Label>
                  <Input type="password" placeholder="Enter token to update" value={emsSecret} onChange={(e) => setEmsSecret(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label>Health Path</Label><Input value={emsHealthPath} onChange={(e) => setEmsHealthPath(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Employee Path</Label><Input value={emsCreatePath} onChange={(e) => setEmsCreatePath(e.target.value)} /></div>
                </div>
              </div>

              <div className="space-y-2 border-t pt-3">
                <Label className="text-xs font-semibold">Field Mapping</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {Object.entries(mapping).map(([local, target]) => (
                    <div key={local} className="flex items-center gap-1.5 text-xs">
                      <span className="w-28 shrink-0 text-muted-foreground">{local}</span>
                      <Input className="h-7 text-xs font-mono" value={target} onChange={(e) => setMapping((m) => ({ ...m, [local]: e.target.value }))} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={async () => {
                    await apiClient.saveIntegration({
                      provider: "employee_management",
                      enabled: emsEnabled,
                      baseUrl: emsBaseUrl,
                      authMethod: emsAuthMethod,
                      secret: emsSecret || undefined,
                      settings: { createEmployeePath: emsCreatePath, healthPath: emsHealthPath, fieldMapping: mapping, transferDocuments: true },
                    });
                    setEmsSecret("");
                    toast.success("EMS config saved");
                    load();
                  }}
                >
                  <ShieldCheck className="mr-1.5 h-4 w-4" /> Save Config
                </Button>
                <Button
                  variant="outline"
                  disabled={testingEms}
                  onClick={async () => {
                    setTestingEms(true);
                    try {
                      const res = await apiClient.testEms();
                      toast[res.ok ? "success" : "warning"](res.message);
                      load();
                    } finally {
                      setTestingEms(false);
                    }
                  }}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" /> Test Connection
                </Button>
                <a href="/api/integrations/ems/export?format=xls">
                  <Button variant="outline"><Download className="mr-1.5 h-4 w-4" /> Excel Export Fallback</Button>
                </a>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Transfer History ({transfers.length})</CardTitle></CardHeader>
            <CardContent className="divide-y p-0">
              {transfers.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No transfers logged yet.</p>
              ) : (
                transfers.map((tr) => (
                  <div key={tr.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div>
                      <button className="font-semibold hover:text-primary hover:underline" onClick={() => onNavigate({ view: "candidate-detail", candidateId: tr.candidateId })}>
                        {tr.candidate?.name}
                      </button>
                      <p className="text-[11px] text-muted-foreground">{tr.errorMessage || `External ID: ${tr.externalEmployeeId || "—"}`}</p>
                    </div>
                    <Badge variant="outline" className={`text-[10px] ${TRANSFER_STATUS_STYLES[tr.status] || ""}`}>{tr.status}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- GOOGLE CALENDAR & MEET ---------------- */}
        <TabsContent value="google_calendar">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Google Calendar &amp; Meet (OAuth 2.0)</CardTitle>
                  <CardDescription className="text-xs">
                    Manage your Google Cloud OAuth credentials right inside the portal. Client secret &amp; tokens are AES-256-GCM encrypted at rest.
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className={
                    gStatus === "Connected"
                      ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : gStatus === "Error"
                      ? "border-red-500/40 bg-red-50 text-red-700"
                      : ""
                  }
                >
                  {gStatus === "Connected" ? "● Connected" : gAuthorized ? "Authorized" : gHasSecret ? "Credentials Saved" : gStatus}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isAdmin && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-50/50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  Only Organisation Admin can view or update Google OAuth credentials.
                </p>
              )}

              {gConnectedEmail && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                  Connected Google Account: <strong>{gConnectedEmail}</strong>
                  {gLastSync && <span className="ml-2 opacity-75">· Last verified: {new Date(gLastSync).toLocaleString()}</span>}
                </div>
              )}

              {gLastError && (
                <p className="rounded-md border border-red-500/30 bg-red-50/60 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                  Last error: {gLastError}
                </p>
              )}

              {gTestMeetUrl && (
                <div className="flex items-center justify-between rounded-md border border-sky-500/30 bg-sky-50/60 px-3 py-2 text-xs text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                  <span>Test Google Meet link generated!</span>
                  <a href={gTestMeetUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                    {gTestMeetUrl}
                  </a>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1">
                  <Label>OAuth 2.0 Client ID (Active)</Label>
                  <Input
                    className="font-mono text-xs"
                    name="google-oauth-client-id"
                    autoComplete="off"
                    value={gClientId}
                    onChange={(e) => setGClientId(e.target.value)}
                    placeholder="xxxx.apps.googleusercontent.com"
                    disabled={!isAdmin}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label>
                    OAuth Client Secret{" "}
                    {gHasSecret && <span className="text-[11px] font-normal text-emerald-600">(Encrypted &amp; saved: {gMaskedSecret})</span>}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      className="font-mono text-xs"
                      name="google-oauth-client-secret"
                      autoComplete="new-password"
                      type={gShowSecret ? "text" : "password"}
                      value={gClientSecret || (gShowSecret && gRevealedSecret ? gRevealedSecret : "")}
                      onChange={(e) => {
                        setGShowSecret(true);
                        setGClientSecret(e.target.value);
                      }}
                      placeholder={gHasSecret ? "Click eye to check saved secret, or type new secret to change" : "GOCSPX-..."}
                      disabled={!isAdmin}
                    />
                    {isAdmin && gHasSecret && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        title={gShowSecret ? "Hide secret" : "Show saved secret (audit logged)"}
                        onClick={async () => {
                          if (gShowSecret) {
                            setGShowSecret(false);
                            return;
                          }
                          try {
                            const r = await apiClient.googleAction("reveal_secret");
                            setGRevealedSecret(r.clientSecret || "");
                            setGShowSecret(true);
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : "Forbidden");
                          }
                        }}
                      >
                        {gShowSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Authorized Redirect URI</Label>
                  <Input
                    className="font-mono text-xs"
                    value={gRedirect}
                    onChange={(e) => setGRedirect(e.target.value)}
                    placeholder="http://localhost:3000/"
                    disabled={!isAdmin}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Service Account Email (reference)</Label>
                  <Input
                    className="font-mono text-xs"
                    value={gServiceAccount}
                    onChange={(e) => setGServiceAccount(e.target.value)}
                    placeholder="firebase-adminsdk@..."
                    disabled={!isAdmin}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label>Alternate OAuth Client ID (reference)</Label>
                  <Input
                    className="font-mono text-xs"
                    value={gAltClientId}
                    onChange={(e) => setGAltClientId(e.target.value)}
                    placeholder="Optional secondary client ID"
                    disabled={!isAdmin}
                  />
                </div>
              </div>

              <div className="rounded-lg border bg-muted/30 p-3 text-[11px] text-muted-foreground space-y-1">
                <p><strong>Checklist in Google Cloud Console:</strong></p>
                <p>1. Enable <strong>Google Calendar API</strong> &amp; <strong>Google Meet REST API</strong> in your project.</p>
                <p>2. Keep Authorized Redirect URI matching <code className="font-mono">{gRedirect || "http://localhost:3000/"}</code>.</p>
                <p>3. Click <strong>Connect Google Account</strong> below to sign in and grant Calendar/Meet permission for your account.</p>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={async () => {
                      try {
                        await apiClient.saveGoogleConfig({
                          clientId: gClientId,
                          clientSecret: gClientSecret || undefined,
                          redirectUri: gRedirect,
                          serviceAccountEmail: gServiceAccount,
                          altClientId: gAltClientId,
                        });
                        setGClientSecret("");
                        setGRevealedSecret(null);
                        setGShowSecret(false);
                        toast.success("Google Meet & Calendar OAuth config saved securely");
                        load();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Failed to save");
                      }
                    }}
                  >
                    <ShieldCheck className="mr-1.5 h-4 w-4" /> Save OAuth Config
                  </Button>

                  <Button
                    variant="secondary"
                    disabled={!gClientId || !gHasSecret}
                    onClick={async () => {
                      try {
                        const res = await apiClient.googleAction("auth_url");
                        if (res.url) window.location.href = res.url;
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Could not start Google OAuth");
                      }
                    }}
                  >
                    <CalendarDays className="mr-1.5 h-4 w-4" /> {gAuthorized ? "Reconnect Google Account" : "Connect Google Account"}
                  </Button>

                  <Button
                    variant="outline"
                    disabled={gTesting}
                    onClick={async () => {
                      setGTesting(true);
                      setGTestMeetUrl("");
                      try {
                        const res = await apiClient.googleAction("test");
                        if (res.meetingUri) setGTestMeetUrl(res.meetingUri);
                        toast[res.ok ? "success" : "warning"](res.message || "Test complete");
                        load();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Test failed");
                      } finally {
                        setGTesting(false);
                      }
                    }}
                  >
                    <RefreshCw className={`mr-1.5 h-4 w-4 ${gTesting ? "animate-spin" : ""}`} /> Test Meet / Calendar
                  </Button>

                  {gAuthorized && (
                    <Button
                      variant="ghost"
                      className="text-destructive"
                      onClick={async () => {
                        const res = await apiClient.googleAction("disconnect");
                        toast.success(res.message || "Disconnected");
                        load();
                      }}
                    >
                      Disconnect
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
    </MotionPage>
  );
}
