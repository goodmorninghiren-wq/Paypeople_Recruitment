"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bot,
  Code2,
  Copy,
  Download,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Webhook,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MotionPage, PageHeader } from "@/components/design/primitives";
import { DashboardSkeleton } from "@/components/design/skeletons";
import { API_SCOPES, CLAUDE_MODELS, CLAUDE_TASKS, CONNECTED_APP_TYPES, WEBHOOK_EVENTS } from "@/lib/developer-constants";
import { ApiDocsPanel } from "@/components/api-docs-panel";
import { CacheStatusCard } from "@/components/cache-status-card";
import type { SessionUser } from "@/lib/client";
import type { NavState } from "@/components/app-shell";

async function devFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export function DeveloperPortalView({
  user,
  onNavigate,
}: {
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
}) {
  const queryClient = useQueryClient();
  const isAdmin = ["ORG_ADMIN", "SUPER_ADMIN"].includes(user.role);
  const [tab, setTab] = useState("overview");
  const [logChannel, setLogChannel] = useState("all");
  const [logStatus, setLogStatus] = useState("all");

  // One-time secret modal
  const [revealedModal, setRevealedModal] = useState<{ title: string; value: string; hint: string } | null>(null);

  // Create API Key dialog
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keyApp, setKeyApp] = useState<string>("n8n Automation");
  const [keyExpires, setKeyExpires] = useState("90");
  const [keyIps, setKeyIps] = useState("");
  const [keyScopes, setKeyScopes] = useState<string[]>(["candidates:read", "jobs:read", "applications:read"]);

  // Create Webhook dialog
  const [whOpen, setWhOpen] = useState(false);
  const [whName, setWhName] = useState("");
  const [whUrl, setWhUrl] = useState("");
  const [whAuth, setWhAuth] = useState("hmac");
  const [whEvents, setWhEvents] = useState<string[]>(["candidate.created", "application.stage_changed", "interview.scheduled"]);

  // Claude state
  const [claudeEnabled, setClaudeEnabled] = useState(false);
  const [claudeKey, setClaudeKey] = useState("");
  const [claudeHasKey, setClaudeHasKey] = useState(false);
  const [claudeMasked, setClaudeMasked] = useState("");
  const [claudeModel, setClaudeModel] = useState<string>(CLAUDE_MODELS[0]);
  const [claudeMaxTokens, setClaudeMaxTokens] = useState(1024);
  const [claudeStatus, setClaudeStatus] = useState("Not Connected");
  const [claudeLogs, setClaudeLogs] = useState<{ id: string; taskType: string; model: string; inputTokens: number; outputTokens: number; status: string; createdAt: string }[]>([]);
  const [claudeTask, setClaudeTask] = useState<string>("candidate_summary");
  const [claudePrompt, setClaudePrompt] = useState("");
  const [claudeResult, setClaudeResult] = useState("");
  const [claudeBusy, setClaudeBusy] = useState(false);

  type DevOverview = {
    stats: Record<string, number>;
    integrations: { provider: string; enabled: boolean; connectionStatus: string; lastSyncAt?: string }[];
    recentLogs: { id: string; channel: string; method: string; path: string; statusCode: number; durationMs: number; callingApp: string; createdAt: string }[];
  };
  type ApiKeyRow = {
    id: string; name: string; keyPrefix: string; connectedApp: string; scopesJson: string;
    status: string; createdByName: string; createdAt: string; lastUsedAt?: string | null; expiresAt?: string | null;
  };
  type WebhookRow = {
    id: string; name: string; url: string; eventsJson: string; authMethod: string;
    isActive: boolean; _count: { deliveries: number };
  };
  type DeliveryRow = {
    id: string; eventName: string; status: string; httpStatus?: number | null;
    attempts: number; errorMessage: string; createdAt: string; endpoint: { name: string; url: string };
  };
  type N8nTemplateRow = { id: string; name: string; event: string; description: string; workflow: Record<string, unknown> };
  type LogRow = { id: string; channel: string; direction: string; method: string; path: string; statusCode: number; durationMs: number; callingApp: string; summary: string; errorMessage: string; createdAt: string };
  type ClaudeCfg = {
    enabled: boolean; hasApiKey: boolean; maskedApiKey: string; model: string;
    maxTokens: number; connectionStatus: string; logs: typeof claudeLogs;
  };

  const overviewQuery = useQuery<DevOverview>({
    queryKey: ["dev-overview", user.organizationId],
    queryFn: () => devFetch<DevOverview>("/api/developer/overview"),
    enabled: isAdmin && (tab === "overview" || tab === "apps"),
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  });
  const keysQuery = useQuery<ApiKeyRow[]>({
    queryKey: ["dev-keys", user.organizationId],
    queryFn: () => devFetch<ApiKeyRow[]>("/api/developer/api-keys"),
    enabled: isAdmin && tab === "api_keys",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });
  const webhooksQuery = useQuery<WebhookRow[]>({
    queryKey: ["dev-webhooks", user.organizationId],
    queryFn: () => devFetch<WebhookRow[]>("/api/developer/webhooks"),
    enabled: isAdmin && tab === "webhooks",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });
  const deliveriesQuery = useQuery<DeliveryRow[]>({
    queryKey: ["dev-deliveries", user.organizationId],
    queryFn: () => devFetch<DeliveryRow[]>("/api/developer/webhooks/deliveries"),
    enabled: isAdmin && tab === "webhooks",
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  });
  const templatesQuery = useQuery<N8nTemplateRow[]>({
    queryKey: ["dev-n8n-templates", user.organizationId],
    queryFn: () => devFetch<N8nTemplateRow[]>("/api/developer/n8n-templates"),
    enabled: isAdmin && tab === "n8n",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const logsQuery = useQuery<LogRow[]>({
    queryKey: ["dev-logs", user.organizationId, logChannel, logStatus],
    queryFn: () =>
      devFetch<LogRow[]>(
        `/api/developer/logs?${new URLSearchParams({
          ...(logChannel !== "all" ? { channel: logChannel } : {}),
          ...(logStatus !== "all" ? { status: logStatus } : {}),
        })}`
      ),
    enabled: isAdmin && tab === "logs",
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 15 * 60_000,
  });
  const claudeQuery = useQuery<ClaudeCfg>({
    queryKey: ["dev-claude", user.organizationId],
    queryFn: () => devFetch<ClaudeCfg>("/api/developer/claude"),
    enabled: isAdmin && tab === "claude",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  useEffect(() => {
    const cl = claudeQuery.data;
    if (!cl) return;
    setClaudeEnabled(cl.enabled);
    setClaudeHasKey(cl.hasApiKey);
    setClaudeMasked(cl.maskedApiKey);
    setClaudeModel(cl.model);
    setClaudeMaxTokens(cl.maxTokens);
    setClaudeStatus(cl.connectionStatus);
    setClaudeLogs(cl.logs);
  }, [claudeQuery.data]);

  const overview = overviewQuery.data ?? null;
  const apiKeys = keysQuery.data ?? [];
  const webhooks = webhooksQuery.data ?? [];
  const deliveries = deliveriesQuery.data ?? [];
  const templates = templatesQuery.data ?? [];
  const logs = logsQuery.data ?? [];
  const loading = overviewQuery.isFetching || keysQuery.isFetching || webhooksQuery.isFetching || logsQuery.isFetching;

  function loadAll() {
    void queryClient.invalidateQueries({ queryKey: ["dev-overview"] });
    void queryClient.invalidateQueries({ queryKey: ["dev-keys"] });
    void queryClient.invalidateQueries({ queryKey: ["dev-webhooks"] });
    void queryClient.invalidateQueries({ queryKey: ["dev-deliveries"] });
    void queryClient.invalidateQueries({ queryKey: ["dev-n8n-templates"] });
    void queryClient.invalidateQueries({ queryKey: ["dev-logs"] });
    void queryClient.invalidateQueries({ queryKey: ["dev-claude"] });
  }

  if (!isAdmin) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-muted-foreground">
          Developer Portal, API Keys, Webhooks &amp; Claude AI settings are restricted to Organisation Admins.
        </CardContent>
      </Card>
    );
  }

  if (overviewQuery.isLoading && !overview && tab === "overview") {
    return <DashboardSkeleton />;
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const st = overview?.stats;

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Developer & API Portal"
        description="Versioned /api/v1 architecture, hashed API keys, HMAC webhooks, n8n workflows & Anthropic Claude AI."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadAll}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <a href="/api/v1/openapi" target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm"><Download className="mr-1.5 h-3.5 w-3.5" /> OpenAPI JSON</Button>
            </a>
          </>
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview"><Activity className="mr-1.5 h-3.5 w-3.5" /> Overview</TabsTrigger>
          <TabsTrigger value="api_keys"><KeyRound className="mr-1.5 h-3.5 w-3.5" /> API Keys</TabsTrigger>
          <TabsTrigger value="webhooks"><Webhook className="mr-1.5 h-3.5 w-3.5" /> Webhooks</TabsTrigger>
          <TabsTrigger value="apps">Connected Apps</TabsTrigger>
          <TabsTrigger value="n8n"><Workflow className="mr-1.5 h-3.5 w-3.5" /> n8n</TabsTrigger>
          <TabsTrigger value="claude"><Bot className="mr-1.5 h-3.5 w-3.5" /> Claude AI</TabsTrigger>
          <TabsTrigger value="docs"><Code2 className="mr-1.5 h-3.5 w-3.5" /> API Docs</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
          <TabsTrigger value="security"><ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Security</TabsTrigger>
        </TabsList>

        {/* OVERVIEW */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ["Active API Keys", st?.activeApiKeys ?? 0],
              ["Revoked Keys", st?.revokedApiKeys ?? 0],
              ["Connected Apps", st?.connectedApps ?? 0],
              ["Active Webhooks", st?.activeWebhooks ?? 0],
              ["Deliveries OK", st?.deliveriesSucceeded ?? 0],
              ["Deliveries Failed", st?.deliveriesFailed ?? 0],
              ["API v1 Requests", st?.apiRequestVolume ?? 0],
              ["API Error Rate", `${st?.apiErrorRate ?? 0}%`],
              ["Claude Requests", st?.claudeRequests ?? 0],
              ["Claude Tokens", st?.claudeTokens ?? 0],
            ].map(([label, val]) => (
              <Card key={String(label)}>
                <CardContent className="p-3.5">
                  <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">{val}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Recent Integration Activity</CardTitle></CardHeader>
            <CardContent className="divide-y p-0">
              {(!overview?.recentLogs || overview.recentLogs.length === 0) ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No API/webhook/AI activity recorded yet.</p>
              ) : (
                overview.recentLogs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
                    <div className="min-w-0 truncate">
                      <Badge variant="outline" className="mr-2 text-[9px]">{l.channel}</Badge>
                      <span className="font-mono font-medium">{l.method} {l.path}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground">HTTP {l.statusCode} · {l.durationMs}ms</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* API KEYS */}
        <TabsContent value="api_keys" className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setKeyOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Generate API Key</Button>
          </div>
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Name / Prefix</th>
                    <th className="px-3 py-2.5">Connected App</th>
                    <th className="px-3 py-2.5">Scopes</th>
                    <th className="px-3 py-2.5">Last Used</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {apiKeys.length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No API keys created yet.</td></tr>
                  ) : (
                    apiKeys.map((k) => {
                      let sc: string[] = [];
                      try { sc = JSON.parse(k.scopesJson || "[]"); } catch {}
                      return (
                        <tr key={k.id}>
                          <td className="px-4 py-2.5">
                            <p className="font-semibold">{k.name}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">{k.keyPrefix}•••</p>
                          </td>
                          <td className="px-3 py-2.5">{k.connectedApp}</td>
                          <td className="px-3 py-2.5">{sc.length} scope(s)</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Never"}</td>
                          <td className="px-3 py-2.5"><Badge variant="outline" className="text-[10px]">{k.status}</Badge></td>
                          <td className="px-4 py-2.5 text-right space-x-1">
                            {k.status === "Active" && (
                              <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={async () => {
                                await devFetch("/api/developer/api-keys", { method: "PUT", body: JSON.stringify({ id: k.id, action: "revoke" }) });
                                toast.success("Key revoked");
                                loadAll();
                              }}>Revoke</Button>
                            )}
                            <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={async () => {
                              const res = await devFetch<{ secretKey: string }>("/api/developer/api-keys", { method: "PUT", body: JSON.stringify({ id: k.id, action: "regenerate" }) });
                              setRevealedModal({ title: "Regenerated API Key", value: res.secretKey, hint: "Copy this key now — it is hashed in the DB and will never be shown again." });
                              loadAll();
                            }}>Regenerate</Button>
                            <Button size="sm" variant="ghost" className="h-6 px-1.5 text-destructive" onClick={async () => {
                              await devFetch(`/api/developer/api-keys?id=${k.id}`, { method: "DELETE" });
                              loadAll();
                            }}><Trash2 className="h-3.5 w-3.5" /></Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* WEBHOOKS */}
        <TabsContent value="webhooks" className="space-y-4">
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={async () => {
              const r = await devFetch<{ message: string }>("/api/developer/webhooks/deliveries", { method: "POST", body: JSON.stringify({ action: "ping" }) });
              toast.success(r.message);
              setTimeout(loadAll, 800);
            }}>Send Test Ping</Button>
            <Button size="sm" onClick={() => setWhOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Add Webhook</Button>
          </div>
          <Card>
            <CardContent className="divide-y p-0">
              {webhooks.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No webhook endpoints configured yet.</p>
              ) : (
                webhooks.map((w) => (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold">{w.name} <Badge variant="outline" className="ml-1 text-[9px]">{w.authMethod.toUpperCase()}</Badge></p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">{w.url} · {w._count.deliveries} deliveries</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch checked={w.isActive} onCheckedChange={async (v) => {
                        await devFetch("/api/developer/webhooks", { method: "PUT", body: JSON.stringify({ id: w.id, isActive: v }) });
                        loadAll();
                      }} />
                      <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={async () => {
                        const r = await devFetch<{ signingSecret: string }>("/api/developer/webhooks", { method: "PUT", body: JSON.stringify({ id: w.id, action: "rotate_secret" }) });
                        setRevealedModal({ title: "New Webhook Signing Secret", value: r.signingSecret, hint: "Update this secret in n8n / your consumer immediately." });
                      }}>Rotate Secret</Button>
                      <Button size="sm" variant="ghost" className="h-7 px-1.5 text-destructive" onClick={async () => {
                        await devFetch(`/api/developer/webhooks?id=${w.id}`, { method: "DELETE" });
                        loadAll();
                      }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Delivery History &amp; Manual Retry</CardTitle></CardHeader>
            <CardContent className="divide-y p-0">
              {deliveries.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No webhook deliveries yet.</p>
              ) : (
                deliveries.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div>
                      <p className="font-medium">{d.eventName} → <span className="text-muted-foreground">{d.endpoint.name}</span></p>
                      <p className="text-[11px] text-muted-foreground">HTTP {d.httpStatus ?? "—"} · Attempts: {d.attempts} {d.errorMessage ? `· ${d.errorMessage}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{d.status}</Badge>
                      {d.status !== "Delivered" && (
                        <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={async () => {
                          const r = await devFetch<{ ok: boolean; status: string }>("/api/developer/webhooks/deliveries", { method: "POST", body: JSON.stringify({ action: "retry", deliveryId: d.id }) });
                          toast[r.ok ? "success" : "warning"](`Retry result: ${r.status}`);
                          loadAll();
                        }}>Retry</Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* CONNECTED APPS */}
        <TabsContent value="apps" className="grid gap-3 md:grid-cols-2">
          {(overview?.integrations || []).map((i) => (
            <Card key={i.provider}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm capitalize">{i.provider.replace(/_/g, " ")}</CardTitle>
                  <Badge variant="outline" className={i.connectionStatus === "Connected" ? "border-emerald-500/40 bg-emerald-50 text-emerald-700" : ""}>
                    {i.connectionStatus}
                  </Badge>
                </div>
                <CardDescription className="text-xs">{i.lastSyncAt ? `Last verified: ${new Date(i.lastSyncAt).toLocaleString()}` : "Not verified yet"}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button size="sm" variant="outline" onClick={() => onNavigate({ view: "integrations", tab: i.provider === "smtp_imap" ? "email" : i.provider })}>
                  Manage Settings →
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        {/* N8N TEMPLATES */}
        <TabsContent value="n8n" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">n8n Automation Setup</CardTitle>
              <CardDescription className="text-xs">
                Base URL: <code className="font-mono">{origin}/api/v1</code> · Header: <code className="font-mono">Authorization: Bearer rk_live_...</code> · Outbound webhook header: <code className="font-mono">X-Paypeople-Signature</code> (HMAC-SHA256).
              </CardDescription>
            </CardHeader>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {templates.map((t) => (
              <Card key={t.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">{t.name}</CardTitle>
                  <CardDescription className="text-xs">{t.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between">
                  <Badge variant="secondary" className="font-mono text-[10px]">{t.event}</Badge>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(t.workflow, null, 2));
                      toast.success("n8n workflow JSON copied");
                    }}><Copy className="mr-1 h-3 w-3" /> Copy</Button>
                    <Button size="sm" variant="secondary" className="h-7 text-[11px]" onClick={() => {
                      const blob = new Blob([JSON.stringify(t.workflow, null, 2)], { type: "application/json" });
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = `n8n-${t.id}.json`;
                      a.click();
                    }}><Download className="mr-1 h-3 w-3" /> JSON</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* CLAUDE AI */}
        <TabsContent value="claude" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Anthropic Claude AI Configuration</CardTitle>
                  <CardDescription className="text-xs">Supply your own Anthropic API key (stored AES-256-GCM encrypted). AI assists recruiters — never makes final hiring decisions.</CardDescription>
                </div>
                <Badge variant="outline" className={claudeStatus === "Connected" ? "border-emerald-500/40 bg-emerald-50 text-emerald-700" : ""}>
                  {claudeStatus}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3 text-xs">
                <span><strong>Enable Claude AI Integration</strong></span>
                <Switch checked={claudeEnabled} onCheckedChange={setClaudeEnabled} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1">
                  <Label>Anthropic API Key {claudeHasKey && <span className="text-[11px] text-emerald-600">(Saved: {claudeMasked})</span>}</Label>
                  <Input type="password" autoComplete="new-password" value={claudeKey} onChange={(e) => setClaudeKey(e.target.value)} placeholder="sk-ant-..." />
                </div>
                <div className="space-y-1">
                  <Label>Model</Label>
                  <Select value={claudeModel} onValueChange={setClaudeModel}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CLAUDE_MODELS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={async () => {
                  await devFetch("/api/developer/claude", { method: "PUT", body: JSON.stringify({ enabled: claudeEnabled, apiKey: claudeKey || undefined, model: claudeModel, maxTokens: claudeMaxTokens }) });
                  setClaudeKey("");
                  toast.success("Claude AI settings saved securely");
                  loadAll();
                }}>Save Config</Button>
                <Button variant="outline" disabled={claudeBusy} onClick={async () => {
                  setClaudeBusy(true);
                  try {
                    const r = await devFetch<{ ok: boolean; text?: string; error?: string }>("/api/developer/claude", { method: "POST", body: JSON.stringify({ action: "test" }) });
                    toast[r.ok ? "success" : "error"](r.ok ? `Connected! ${r.text}` : r.error);
                    loadAll();
                  } finally { setClaudeBusy(false); }
                }}>Test Connection</Button>
                <Button variant="secondary" onClick={async () => {
                  const r = await devFetch<{ result: unknown }>("/api/developer/claude", { method: "POST", body: JSON.stringify({ action: "tool", toolName: "get_recruitment_statistics", args: {} }) });
                  setClaudeResult(JSON.stringify(r.result, null, 2));
                  toast.success("Controlled tool executed");
                }}>Test Controlled Tool</Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Run Recruitment AI Assistant</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Select value={claudeTask} onValueChange={setClaudeTask}>
                <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
                <SelectContent>{CLAUDE_TASKS.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
              <Textarea rows={3} placeholder="Paste resume text, JD, interview feedback, or ask for a candidate email draft…" value={claudePrompt} onChange={(e) => setClaudePrompt(e.target.value)} />
              <Button disabled={claudeBusy || !claudePrompt.trim()} onClick={async () => {
                setClaudeBusy(true);
                try {
                  const r = await devFetch<{ ok: boolean; text?: string; error?: string }>("/api/developer/claude", { method: "POST", body: JSON.stringify({ action: "run", taskType: claudeTask, prompt: claudePrompt }) });
                  setClaudeResult(r.ok ? (r.text || "") : `Error: ${r.error}`);
                  loadAll();
                } finally { setClaudeBusy(false); }
              }}>Run Claude Assistant</Button>
              {claudeResult && <pre className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-xs">{claudeResult}</pre>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">AI Usage Logs ({claudeLogs.length})</CardTitle></CardHeader>
            <CardContent className="divide-y p-0">
              {claudeLogs.map((l) => (
                <div key={l.id} className="flex justify-between px-4 py-2 text-xs">
                  <span>{l.taskType} ({l.model})</span>
                  <span>{l.inputTokens + l.outputTokens} tok · {l.status}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* API DOCS & EXPLORER */}
        <TabsContent value="docs" className="space-y-4">
          <ApiDocsPanel origin={origin} onAfterRequest={loadAll} />
        </TabsContent>

        {/* LOGS */}
        <TabsContent value="logs" className="space-y-3">
          <div className="flex gap-2">
            <Select value={logChannel} onValueChange={setLogChannel}>
              <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Channels</SelectItem>
                <SelectItem value="api_v1">API v1</SelectItem>
                <SelectItem value="webhook">Webhooks</SelectItem>
                <SelectItem value="claude">Claude AI</SelectItem>
              </SelectContent>
            </Select>
            <Select value={logStatus} onValueChange={setLogStatus}>
              <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="ok">Success (2xx/3xx)</SelectItem>
                <SelectItem value="error">Errors (4xx/5xx)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Card>
            <CardContent className="divide-y p-0">
              {logs.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No integration logs match filter.</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
                    <div className="min-w-0">
                      <Badge variant="outline" className="mr-2 text-[9px]">{l.channel}</Badge>
                      <span className="font-mono font-medium">{l.method} {l.path}</span>
                      {l.errorMessage && <span className="ml-2 text-red-600">{l.errorMessage}</span>}
                    </div>
                    <span className="text-[11px] text-muted-foreground">HTTP {l.statusCode} · {l.durationMs}ms · {new Date(l.createdAt).toLocaleString()}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SECURITY & CACHE */}
        <TabsContent value="security" className="space-y-4">
          <CacheStatusCard />
          <Card>
            <CardHeader><CardTitle className="text-base">Active Platform Security Controls</CardTitle></CardHeader>
            <CardContent className="grid gap-2 text-xs sm:grid-cols-2">
              {[
                "API keys hashed with SHA-256 (never stored in plaintext)",
                "Secrets & OAuth tokens encrypted with AES-256-GCM",
                "Secret patterns scrubbed automatically from all logs",
                "Strict organisation-level multi-tenant isolation",
                "Least-privilege scope enforcement per API key",
                "HMAC-SHA256 webhook signatures + Unix timestamp replay guard",
                "SSRF protection blocking cloud metadata & private prod ranges",
                "Rate limiting (120 req/min per API key)",
                "Optional IP allowlist per API key",
                "Immutable Audit Log for key/webhook/AI admin operations",
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 rounded-md border bg-muted/20 p-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create API Key Dialog */}
      <Dialog open={keyOpen} onOpenChange={setKeyOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Generate API Key</DialogTitle>
            <DialogDescription>Least-privilege access: select only the scopes this application needs.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Key Name *</Label><Input placeholder="e.g. n8n Production Workflow" value={keyName} onChange={(e) => setKeyName(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Connected App</Label>
                <Select value={keyApp} onValueChange={setKeyApp}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CONNECTED_APP_TYPES.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Expires (days, 0=never)</Label><Input type="number" min={0} value={keyExpires} onChange={(e) => setKeyExpires(e.target.value)} /></div>
            </div>
            <div className="space-y-1"><Label>Allowed IPs (optional, comma-separated)</Label><Input placeholder="203.0.113.10, ..." value={keyIps} onChange={(e) => setKeyIps(e.target.value)} /></div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold">API Scopes</Label>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border p-2.5 text-xs">
                {API_SCOPES.map((sc) => (
                  <label key={sc.key} className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={keyScopes.includes(sc.key)}
                      onCheckedChange={(v) => setKeyScopes((prev) => (v ? [...prev, sc.key] : prev.filter((x) => x !== sc.key)))}
                    />
                    <span>{sc.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setKeyOpen(false)}>Cancel</Button>
              <Button disabled={!keyName.trim() || keyScopes.length === 0} onClick={async () => {
                const res = await devFetch<{ secretKey: string }>("/api/developer/api-keys", {
                  method: "POST",
                  body: JSON.stringify({ name: keyName, connectedApp: keyApp, expiresDays: Number(keyExpires), allowedIps: keyIps, scopes: keyScopes }),
                });
                setKeyOpen(false);
                setKeyName("");
                setRevealedModal({
                  title: "Copy Your New API Key Now",
                  value: res.secretKey,
                  hint: "This key is shown ONLY ONCE. Only its SHA-256 hash is stored in the database.",
                });
                loadAll();
              }}>Generate Key</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Webhook Dialog */}
      <Dialog open={whOpen} onOpenChange={setWhOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>Add Outbound Webhook</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Webhook Name *</Label><Input placeholder="n8n New Candidate Trigger" value={whName} onChange={(e) => setWhName(e.target.value)} /></div>
            <div className="space-y-1"><Label>Destination URL *</Label><Input placeholder="https://n8n.yourdomain.com/webhook/..." value={whUrl} onChange={(e) => setWhUrl(e.target.value)} /></div>
            <div className="space-y-1">
              <Label>Auth Method</Label>
              <Select value={whAuth} onValueChange={setWhAuth}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="hmac">HMAC-SHA256 Signing Secret (Recommended)</SelectItem>
                  <SelectItem value="bearer">Bearer Token</SelectItem>
                  <SelectItem value="none">None</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Event Subscriptions</Label>
              <div className="max-h-48 grid grid-cols-2 gap-1 overflow-y-auto rounded-lg border p-2 text-[11px]">
                {WEBHOOK_EVENTS.map((ev) => (
                  <label key={ev} className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={whEvents.includes(ev)}
                      onCheckedChange={(v) => setWhEvents((prev) => (v ? [...prev, ev] : prev.filter((x) => x !== ev)))}
                    />
                    <span className="truncate font-mono">{ev}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setWhOpen(false)}>Cancel</Button>
              <Button disabled={!whName.trim() || !whUrl.trim()} onClick={async () => {
                try {
                  const res = await devFetch<{ signingSecret: string }>("/api/developer/webhooks", {
                    method: "POST",
                    body: JSON.stringify({ name: whName, url: whUrl, authMethod: whAuth, events: whEvents }),
                  });
                  setWhOpen(false);
                  setWhName("");
                  setWhUrl("");
                  setRevealedModal({
                    title: "Copy Webhook Signing Secret",
                    value: res.signingSecret,
                    hint: "Verify incoming requests via X-Paypeople-Signature (HMAC-SHA256 of timestamp + '.' + rawBody).",
                  });
                  loadAll();
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Invalid URL");
                }
              }}>Save Webhook</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* One-time Secret Reveal Modal */}
      <Dialog open={Boolean(revealedModal)} onOpenChange={(o) => !o && setRevealedModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{revealedModal?.title}</DialogTitle>
            <DialogDescription>{revealedModal?.hint}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input value={revealedModal?.value || ""} readOnly className="font-mono text-xs" />
            <Button onClick={() => { navigator.clipboard.writeText(revealedModal?.value || ""); toast.success("Copied to clipboard"); }}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </MotionPage>
  );
}
