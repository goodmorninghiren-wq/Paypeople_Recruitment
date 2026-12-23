"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Play,
  Search,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  API_DOC_GROUPS,
  API_DOCS_ENDPOINTS,
  API_ERROR_CODES,
  WEBHOOK_VERIFY_SNIPPET,
  type ApiDocEndpoint,
} from "@/lib/api-docs-catalog";
import { API_SCOPES, WEBHOOK_EVENTS } from "@/lib/developer-constants";

const METHOD_STYLE: Record<ApiDocEndpoint["method"], string> = {
  GET: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  POST: "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  PUT: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
};

function buildCurlCommand(origin: string, ep: ApiDocEndpoint) {
  const url = `${origin}/api/v1${ep.path}`;
  const lines = [
    `curl -X ${ep.method} "${url}"`,
    `  -H "Authorization: Bearer YOUR_API_KEY"`,
  ];
  if (ep.method !== "GET" && ep.requestExample) {
    lines.push(`  -H "Content-Type: application/json"`);
    lines.push(`  -d '${JSON.stringify(ep.requestExample, null, 2)}'`);
  }
  return lines.join(" \\\n");
}

function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={`h-7 text-[11px] ${className}`}
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        toast.success(`${label} copied`);
        setTimeout(() => setCopied(false), 1400);
      }}
    >
      {copied ? <Check className="mr-1 h-3 w-3 text-emerald-600" /> : <Copy className="mr-1 h-3 w-3" />}
      {copied ? "Copied" : label}
    </Button>
  );
}

export function ApiDocsPanel({
  origin,
  onAfterRequest,
}: {
  origin: string;
  onAfterRequest?: () => void;
}) {
  const explorerRef = useRef<HTMLDivElement>(null);

  // Explorer state
  const [expMethod, setExpMethod] = useState<string>("GET");
  const [expPath, setExpPath] = useState<string>("/api/v1/candidates?page=1&pageSize=25");
  const [expApiKey, setExpApiKey] = useState<string>("");
  const [expBody, setExpBody] = useState<string>("");
  const [expBusy, setExpBusy] = useState<boolean>(false);
  const [expMeta, setExpMeta] = useState<{ status: number; ms: number } | null>(null);
  const [expOut, setExpOut] = useState<string>("");

  // Filter / search / expand state
  const [search, setSearch] = useState<string>("");
  const [activeGroup, setActiveGroup] = useState<string>("All");
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(API_DOCS_ENDPOINTS.filter((e) => e.group === "Candidates").map((e) => [e.id, true]))
  );

  const filteredEndpoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (activeGroup === "Reference") return [];
    return API_DOCS_ENDPOINTS.filter((ep) => {
      if (activeGroup !== "All" && ep.group !== activeGroup) return false;
      if (!q) return true;
      const haystack = [
        ep.group,
        ep.method,
        ep.path,
        ep.title,
        ep.summary,
        ep.description,
        ep.scope || "",
        ...(ep.params || []).map((p) => `${p.name} ${p.description}`),
        ...(ep.webhookEvents || []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeGroup, search]);

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ep of API_DOCS_ENDPOINTS) {
      counts[ep.group] = (counts[ep.group] ?? 0) + 1;
    }
    return counts;
  }, []);

  const showReference = activeGroup === "Reference" || (activeGroup === "All" && !search.trim());

  function toggleEndpoint(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function loadInExplorer(ep: ApiDocEndpoint) {
    setExpMethod(ep.method);
    setExpPath(ep.explorerPath);
    setExpBody(ep.method !== "GET" && ep.requestExample ? JSON.stringify(ep.requestExample, null, 2) : "");
    setExpMeta(null);
    explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    toast.info(`Loaded ${ep.method} /api/v1${ep.path} into Explorer`);
  }

  async function executeExplorer() {
    setExpBusy(true);
    const started = performance.now();
    try {
      const headers: Record<string, string> = {};
      if (expMethod !== "GET" && expBody.trim()) headers["Content-Type"] = "application/json";
      if (expApiKey.trim()) headers["X-API-Key"] = expApiKey.trim();

      const res = await fetch(expPath, {
        method: expMethod,
        headers: Object.keys(headers).length ? headers : undefined,
        body: expMethod !== "GET" && expBody.trim() ? expBody : undefined,
      });
      const ms = Math.round(performance.now() - started);
      setExpMeta({ status: res.status, ms });
      const text = await res.text();
      try {
        setExpOut(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setExpOut(text);
      }
      onAfterRequest?.();
    } catch (err) {
      setExpMeta(null);
      setExpOut(String(err));
    } finally {
      setExpBusy(false);
    }
  }

  async function downloadSpec() {
    try {
      const res = await fetch("/api/v1/openapi");
      const json = await res.json();
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "paypeople-recruitment-openapi-v1.json";
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("OpenAPI 3.1 JSON downloaded");
    } catch {
      toast.error("Failed to download OpenAPI spec");
    }
  }

  return (
    <div className="space-y-4">
      {/* BASE URL & QUICK SUMMARY */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-base">REST API v1 Documentation</CardTitle>
              <CardDescription className="text-xs">
                All {API_DOCS_ENDPOINTS.length} live endpoints for Candidates, Interviews, Offers, Applications, Jobs, Joining, Reports &amp; Auth — powered directly by OpenAPI 3.1.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={downloadSpec}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Download OpenAPI JSON
              </Button>
              <a href="/api/v1/openapi" target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> View Raw Spec
                </Button>
              </a>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 pt-0 text-xs">
          <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">Base URL</span>
            <code className="font-mono font-semibold">{origin}/api/v1</code>
            <CopyButton text={`${origin}/api/v1`} label="URL" className="h-6 px-2 text-[10px]" />
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            <KeyRound className="mr-1 h-3 w-3" /> Bearer rk_live_... / X-API-Key
          </Badge>
          <Badge variant="outline" className="text-[10px]">Rate limit: 120 req/min per key</Badge>
          <Badge variant="outline" className="text-[10px]">Tenant-isolated JSON envelope</Badge>
        </CardContent>
      </Card>

      {/* INTERACTIVE EXPLORER */}
      <div ref={explorerRef} className="scroll-mt-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Interactive /api/v1 Explorer</CardTitle>
            <CardDescription className="text-xs">
              Click <strong>Try in Explorer</strong> on any endpoint below to prefill it here. Leave API Key blank to use your active Admin session, or paste a scoped <code className="font-mono">rk_live_...</code> key to test permissions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Select value={expMethod} onValueChange={setExpMethod}>
                <SelectTrigger className="w-24 font-mono text-xs font-semibold"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="GET">GET</SelectItem>
                  <SelectItem value="POST">POST</SelectItem>
                  <SelectItem value="PUT">PUT</SelectItem>
                </SelectContent>
              </Select>
              <Input
                value={expPath}
                onChange={(e) => setExpPath(e.target.value)}
                placeholder="/api/v1/candidates"
                className="min-w-[220px] flex-1 font-mono text-xs"
              />
              <Input
                type="password"
                autoComplete="new-password"
                value={expApiKey}
                onChange={(e) => setExpApiKey(e.target.value)}
                placeholder="Optional X-API-Key (rk_live_...)"
                className="w-56 font-mono text-xs"
              />
              <Button disabled={expBusy} onClick={executeExplorer}>
                <Play className="mr-1.5 h-3.5 w-3.5" /> {expBusy ? "Sending…" : "Execute"}
              </Button>
            </div>
            {expMethod !== "GET" && (
              <Textarea
                rows={5}
                className="font-mono text-xs"
                placeholder='{"name": "Rohan Desai", "email": "rohan@example.com"}'
                value={expBody}
                onChange={(e) => setExpBody(e.target.value)}
              />
            )}
            {expOut && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    {expMeta && (
                      <Badge
                        variant="outline"
                        className={
                          expMeta.status < 300
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
                            : "border-red-500/40 bg-red-500/10 text-red-700"
                        }
                      >
                        HTTP {expMeta.status}
                      </Badge>
                    )}
                    {expMeta && <span className="text-muted-foreground">{expMeta.ms} ms</span>}
                  </div>
                  <CopyButton text={expOut} label="Response" className="h-6 px-2 text-[10px]" />
                </div>
                <pre className="max-h-80 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11px]">{expOut}</pre>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SEARCH & CATEGORY PILLS */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search endpoints, fields, scopes (e.g. candidate, skills, meet, offer)…"
              className="h-8 pl-8 text-xs"
            />
          </div>
          <div className="flex gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() => setExpanded(Object.fromEntries(API_DOCS_ENDPOINTS.map((e) => [e.id, true])))}
            >
              Expand All
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() => setExpanded({})}
            >
              Collapse All
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={activeGroup === "All" ? "default" : "outline"}
            className="h-7 rounded-full px-3 text-[11px]"
            onClick={() => setActiveGroup("All")}
          >
            All ({API_DOCS_ENDPOINTS.length})
          </Button>
          {API_DOC_GROUPS.map((grp) => (
            <Button
              key={grp}
              size="sm"
              variant={activeGroup === grp ? "default" : "outline"}
              className="h-7 rounded-full px-3 text-[11px]"
              onClick={() => {
                setActiveGroup(grp);
                setExpanded((prev) => ({
                  ...prev,
                  ...Object.fromEntries(API_DOCS_ENDPOINTS.filter((e) => e.group === grp).map((e) => [e.id, true])),
                }));
              }}
            >
              {grp} ({groupCounts[grp] || 0})
            </Button>
          ))}
          <Button
            size="sm"
            variant={activeGroup === "Reference" ? "default" : "outline"}
            className="h-7 rounded-full px-3 text-[11px]"
            onClick={() => setActiveGroup("Reference")}
          >
            Webhooks, Scopes &amp; Errors
          </Button>
        </div>
      </div>

      {/* ENDPOINT LIST */}
      {activeGroup !== "Reference" && (
        <div className="space-y-2.5">
          {filteredEndpoints.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                No endpoints match &ldquo;{search}&rdquo;.
              </CardContent>
            </Card>
          ) : (
            API_DOC_GROUPS.filter((g) => filteredEndpoints.some((e) => e.group === g)).map((group) => {
              const items = filteredEndpoints.filter((e) => e.group === group);
              return (
                <div key={group} className="space-y-2">
                  <div className="flex items-center gap-2 pt-2">
                    <h3 className="text-sm font-semibold tracking-tight">{group}</h3>
                    <Badge variant="secondary" className="text-[10px]">{items.length} endpoint{items.length > 1 ? "s" : ""}</Badge>
                    {group === "Candidates" && (
                      <Badge variant="outline" className="border-primary/30 text-[10px] text-primary">Core Resource</Badge>
                    )}
                  </div>
                  {items.map((ep) => {
                    const isOpen = Boolean(expanded[ep.id]);
                    return (
                      <Card key={ep.id} className="overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleEndpoint(ep.id)}
                          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            )}
                            <Badge variant="outline" className={`w-14 justify-center font-mono text-[10px] font-bold ${METHOD_STYLE[ep.method]}`}>
                              {ep.method}
                            </Badge>
                            <code className="font-mono text-xs font-semibold">/api/v1{ep.path}</code>
                            <span className="text-xs text-muted-foreground">— {ep.title}</span>
                          </div>
                          <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                            {ep.scope ? ep.scope : "any valid key"}
                          </Badge>
                        </button>

                        {isOpen && (
                          <CardContent className="space-y-3 border-t bg-muted/10 pt-3.5 text-xs">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">{ep.description}</p>
                              <div className="flex shrink-0 gap-1.5">
                                <Button size="sm" className="h-7 text-[11px]" onClick={() => loadInExplorer(ep)}>
                                  <Play className="mr-1 h-3 w-3" /> Try in Explorer
                                </Button>
                                <CopyButton text={buildCurlCommand(origin, ep)} label="cURL" />
                              </div>
                            </div>

                            {ep.params && ep.params.length > 0 && (
                              <div className="overflow-x-auto rounded-md border bg-background">
                                <table className="w-full text-[11px]">
                                  <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                                    <tr>
                                      <th className="px-3 py-1.5 font-medium">Field / Param</th>
                                      <th className="px-2 py-1.5 font-medium">In</th>
                                      <th className="px-2 py-1.5 font-medium">Type</th>
                                      <th className="px-3 py-1.5 font-medium">Description</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y">
                                    {ep.params.map((p) => (
                                      <tr key={`${p.in}-${p.name}`}>
                                        <td className="whitespace-nowrap px-3 py-1.5 font-mono font-semibold">
                                          {p.name}
                                          {p.required && <span className="ml-1 text-[10px] font-bold text-red-600">*</span>}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          <Badge variant="secondary" className="text-[9px]">{p.in}</Badge>
                                        </td>
                                        <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[10px] text-muted-foreground">{p.type}</td>
                                        <td className="px-3 py-1.5 text-muted-foreground">{p.description}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            <div className={`grid gap-3 ${ep.requestExample ? "lg:grid-cols-2" : ""}`}>
                              {ep.requestExample && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold">Sample Request Body (JSON)</span>
                                    <CopyButton text={JSON.stringify(ep.requestExample, null, 2)} label="JSON" className="h-6 px-2 text-[10px]" />
                                  </div>
                                  <pre className="max-h-64 overflow-auto rounded-md border bg-background p-2.5 font-mono text-[11px]">
                                    {JSON.stringify(ep.requestExample, null, 2)}
                                  </pre>
                                </div>
                              )}
                              <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-semibold">
                                    Sample Response <Badge variant="outline" className="ml-1 text-[9px]">HTTP {ep.responseStatus}</Badge>
                                  </span>
                                  <CopyButton text={JSON.stringify(ep.responseExample, null, 2)} label="JSON" className="h-6 px-2 text-[10px]" />
                                </div>
                                <pre className="max-h-64 overflow-auto rounded-md border bg-background p-2.5 font-mono text-[11px]">
                                  {JSON.stringify(ep.responseExample, null, 2)}
                                </pre>
                              </div>
                            </div>

                            {ep.webhookEvents && ep.webhookEvents.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <Webhook className="h-3.5 w-3.5 text-muted-foreground" />
                                <span className="text-muted-foreground">Emits webhook:</span>
                                {ep.webhookEvents.map((ev) => (
                                  <Badge key={ev} variant="secondary" className="font-mono text-[10px]">{ev}</Badge>
                                ))}
                              </div>
                            )}

                            {ep.notes && ep.notes.length > 0 && (
                              <div className="space-y-1 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                                {ep.notes.map((n) => (
                                  <p key={n}>{n}</p>
                                ))}
                              </div>
                            )}
                          </CardContent>
                        )}
                      </Card>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SCOPES, ERRORS & WEBHOOK REFERENCE */}
      {showReference && (
        <div className="grid gap-4 pt-2 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <KeyRound className="h-4 w-4" /> Available API Scopes ({API_SCOPES.length})
              </CardTitle>
              <CardDescription className="text-xs">Assign only the minimum scopes needed per API key.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-[11px]">
                <thead className="border-y bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-1.5 font-medium">Scope</th>
                    <th className="px-3 py-1.5 font-medium">Group</th>
                    <th className="px-4 py-1.5 font-medium">Allows</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {API_SCOPES.map((s) => (
                    <tr key={s.key}>
                      <td className="px-4 py-1.5 font-mono font-medium">{s.key}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{s.group}</td>
                      <td className="px-4 py-1.5 text-muted-foreground">{s.label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <ShieldAlert className="h-4 w-4" /> Standard Error Codes
                </CardTitle>
                <CardDescription className="text-xs">
                  Errors return <code className="font-mono">{`{ "ok": false, "apiVersion": "v1", "error": { "code", "message" } }`}</code>.
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y p-0 text-[11px]">
                {API_ERROR_CODES.map((e) => (
                  <div key={e.code} className="flex items-start gap-3 px-4 py-2">
                    <Badge variant="outline" className="shrink-0 font-mono text-[10px]">{e.code}</Badge>
                    <div>
                      <span className="font-semibold">{e.name}</span>
                      <span className="ml-1.5 text-muted-foreground">— {e.meaning}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Webhook className="h-4 w-4" /> Webhook Signature Verification
                  </CardTitle>
                  <CopyButton text={WEBHOOK_VERIFY_SNIPPET} label="Code" className="h-6 px-2 text-[10px]" />
                </div>
                <CardDescription className="text-xs">
                  Verify <code className="font-mono">X-Paypeople-Signature</code> with HMAC-SHA256 before processing webhook payloads.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <pre className="max-h-52 overflow-auto rounded-md border bg-muted/40 p-2.5 font-mono text-[10px]">
                  {WEBHOOK_VERIFY_SNIPPET}
                </pre>
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold">All Supported Webhook Events ({WEBHOOK_EVENTS.length})</p>
                  <div className="flex flex-wrap gap-1">
                    {WEBHOOK_EVENTS.map((ev) => (
                      <Badge key={ev} variant="secondary" className="font-mono text-[9px]">{ev}</Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
