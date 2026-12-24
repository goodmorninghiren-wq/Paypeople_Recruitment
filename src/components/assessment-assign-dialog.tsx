"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Mail,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiClient, type Candidate, type Job } from "@/lib/client";
import type { StudioTemplate } from "@/components/assessment-template-modals";

export type CreatedCredentialItem = {
  id?: string;
  candidateName: string;
  candidateEmail?: string;
  jobTitle?: string;
  title?: string;
  availableFrom?: string;
  availableUntil?: string;
  durationMinutes?: number;
  accessUrl: string;
  tempLoginId: string;
  tempPassword: string;
  emailStatus?: string;
  emailMessage?: string;
};

export type AssignFormState = {
  title: string;
  candidateIds: string[];
  jobId: string;
  templateId: string;
  availableFrom: string;
  availableUntil: string;
  timezone: string;
  durationMinutes: number;
  maxAttempts: number;
  passingMarks: string;
  enableCamera: boolean;
  enableMicrophone: boolean;
  allowNavigation: boolean;
  randomiseQuestions: boolean;
  strictWindowCap: boolean;
  sendEmail: boolean;
  customSubject: string;
  customMessage: string;
};

function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function makeDefaultAssignForm(): AssignFormState {
  return {
    title: "",
    candidateIds: [],
    jobId: "",
    templateId: "",
    availableFrom: toLocalInput(new Date(Date.now() - 5 * 60_000)),
    availableUntil: toLocalInput(new Date(Date.now() + 48 * 60 * 60_000)),
    timezone: "Asia/Kolkata",
    durationMinutes: 45,
    maxAttempts: 1,
    passingMarks: "",
    enableCamera: true,
    enableMicrophone: true,
    allowNavigation: true,
    randomiseQuestions: false,
    strictWindowCap: true,
    sendEmail: false,
    customSubject: "",
    customMessage: "",
  };
}

// =====================================================================
// 1. ASSIGN VIRTUAL INTERVIEW MODAL (WITH LIVE CANDIDATE SEARCH + EMAIL)
// =====================================================================
export function AssignVirtualInterviewDialog({
  open,
  onOpenChange,
  jobs,
  templates,
  initialCandidates,
  prefillTemplate,
  onAssigned,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  jobs: Job[];
  templates: StudioTemplate[];
  initialCandidates: Candidate[];
  prefillTemplate?: StudioTemplate | null;
  onAssigned: (created: CreatedCredentialItem[]) => void;
}) {
  const [form, setForm] = useState<AssignFormState>(makeDefaultAssignForm);
  const [candSearch, setCandSearch] = useState("");
  const [candResults, setCandResults] = useState<Candidate[]>(initialCandidates);
  const [candTotal, setCandTotal] = useState<number>(initialCandidates.length);
  const [selectedCache, setSelectedCache] = useState<Record<string, Candidate>>({});
  const [searchingCands, setSearchingCands] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Sync prefilled template whenever dialog opens
  useEffect(() => {
    if (!open) return;
    setCandSearch("");
    setCandResults(initialCandidates);
    if (prefillTemplate) {
      setForm((prev) => ({
        ...makeDefaultAssignForm(),
        templateId: prefillTemplate.id,
        jobId: prefillTemplate.jobId || prev.jobId,
        durationMinutes: prefillTemplate.durationMinutes || 45,
        title: prefillTemplate.name,
        allowNavigation: prefillTemplate.allowNavigation !== false,
        randomiseQuestions: Boolean(prefillTemplate.randomiseQuestions),
        passingMarks: prefillTemplate.passingMarks !== null && prefillTemplate.passingMarks !== undefined ? String(prefillTemplate.passingMarks) : "",
      }));
    } else {
      setForm(makeDefaultAssignForm());
    }
    setSelectedCache({});
  }, [open, prefillTemplate?.id]);

  // Server-backed candidate search (handles 1,000+ candidates smoothly)
  useEffect(() => {
    if (!open) return;
    let active = true;
    const t = setTimeout(async () => {
      setSearchingCands(true);
      try {
        const res = await apiClient.listCandidatesPage({
          q: candSearch.trim() || undefined,
          page: 1,
          pageSize: 40,
        });
        if (active) {
          setCandResults(res.items);
          setCandTotal(res.total);
        }
      } catch {
        if (active) setCandResults(initialCandidates);
      } finally {
        if (active) setSearchingCands(false);
      }
    }, candSearch.trim() ? 220 : 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [open, candSearch, initialCandidates]);

  const selectedList = useMemo(
    () => form.candidateIds.map((id) => selectedCache[id] || candResults.find((c) => c.id === id) || initialCandidates.find((c) => c.id === id)).filter(Boolean) as Candidate[],
    [form.candidateIds, selectedCache, candResults, initialCandidates]
  );

  const selectedTpl = templates.find((t) => t.id === form.templateId);
  const emailableCount = selectedList.filter((c) => Boolean(c.email?.trim())).length;

  function toggleCandidate(c: Candidate) {
    const exists = form.candidateIds.includes(c.id);
    if (!exists) {
      setSelectedCache((prev) => ({ ...prev, [c.id]: c }));
    }
    setForm((prev) => ({
      ...prev,
      candidateIds: exists ? prev.candidateIds.filter((x) => x !== c.id) : [...prev.candidateIds, c.id],
    }));
  }

  function applyWindowPreset(hours: number, startTomorrowNine = false) {
    const from = startTomorrowNine
      ? (() => {
          const d = new Date(Date.now() + 24 * 60 * 60_000);
          d.setHours(9, 0, 0, 0);
          return d;
        })()
      : new Date(Date.now() - 5 * 60_000);
    const until = new Date(from.getTime() + hours * 60 * 60_000);
    setForm((p) => ({ ...p, availableFrom: toLocalInput(from), availableUntil: toLocalInput(until) }));
  }

  async function submit() {
    if (!form.jobId || !form.templateId || form.candidateIds.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/assessments/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to assign interview");
      toast.success(`Assigned ${data.created?.length || 0} virtual interview(s)`);
      onOpenChange(false);
      onAssigned(data.created || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign interview");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Video className="h-5 w-5 text-primary" />
            Schedule &amp; Assign Virtual Interview
          </DialogTitle>
          <DialogDescription>
            Select a position &amp; template, search candidates, set the availability window, and email unique login credentials.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          {/* SECTION 1: POSITION & TEMPLATE */}
          <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                1. Position &amp; Assessment Template
              </span>
              {selectedTpl && (
                <Badge variant="secondary" className="text-[10px]">
                  {selectedTpl.questions.length} Qs · {selectedTpl.totalMarks} marks · {selectedTpl.durationMinutes} min
                </Badge>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Job Position *</Label>
                <Select value={form.jobId} onValueChange={(v) => setForm((p) => ({ ...p, jobId: v }))}>
                  <SelectTrigger className="bg-background"><SelectValue placeholder="Choose open position…" /></SelectTrigger>
                  <SelectContent>
                    {jobs.map((j) => (
                      <SelectItem key={j.id} value={j.id}>
                        {j.title} {j.jobCode ? `(${j.jobCode})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Question Template *</Label>
                <Select
                  value={form.templateId}
                  onValueChange={(v) => {
                    const t = templates.find((x) => x.id === v);
                    const jTitle = jobs.find((j) => j.id === (t?.jobId || form.jobId))?.title;
                    setForm((p) => ({
                      ...p,
                      templateId: v,
                      jobId: t?.jobId || p.jobId,
                      durationMinutes: t?.durationMinutes || p.durationMinutes,
                      allowNavigation: t?.allowNavigation !== false,
                      randomiseQuestions: Boolean(t?.randomiseQuestions),
                      passingMarks: t?.passingMarks !== null && t?.passingMarks !== undefined ? String(t.passingMarks) : "",
                      title: p.title || (t ? `${t.name}${jTitle ? ` — ${jTitle}` : ""}` : ""),
                    }));
                  }}
                >
                  <SelectTrigger className="bg-background"><SelectValue placeholder="Choose assessment template…" /></SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name} ({t.questions.length} Qs · {t.totalMarks}m)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Assessment Title (shown to candidate)</Label>
              <Input
                className="bg-background"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Auto-filled from template & position if left blank"
              />
            </div>
          </div>

          {/* SECTION 2: SEARCHABLE CANDIDATE PICKER */}
          <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-primary" />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  2. Search &amp; Select Candidates *
                </span>
                <Badge variant={form.candidateIds.length > 0 ? "default" : "outline"} className="text-[10px]">
                  {form.candidateIds.length} selected
                </Badge>
              </div>
              <div className="flex gap-1.5">
                {candResults.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => {
                      const nextMap = { ...selectedCache };
                      for (const c of candResults) nextMap[c.id] = c;
                      setSelectedCache(nextMap);
                      setForm((p) => ({
                        ...p,
                        candidateIds: Array.from(new Set([...p.candidateIds, ...candResults.map((c) => c.id)])),
                      }));
                    }}
                  >
                    Select Visible ({candResults.length})
                  </Button>
                )}
                {form.candidateIds.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => setForm((p) => ({ ...p, candidateIds: [] }))}
                  >
                    Clear All
                  </Button>
                )}
              </div>
            </div>

            {/* Selected Candidate Pills */}
            {selectedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-lg border bg-background p-2">
                {selectedList.map((c) => (
                  <Badge key={c.id} variant="secondary" className="gap-1 pr-1 text-[11px]">
                    <span>{c.name}</span>
                    {!c.email && <span title="No email address">(no email)</span>}
                    <button
                      type="button"
                      onClick={() => toggleCandidate(c)}
                      className="ml-0.5 rounded-full p-0.5 hover:bg-muted"
                      aria-label={`Remove ${c.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={candSearch}
                onChange={(e) => setCandSearch(e.target.value)}
                placeholder={`Search across ${candTotal.toLocaleString()} candidates by name, email, code, or skills…`}
                className="h-8 bg-background pl-8 text-xs"
              />
            </div>

            {/* Candidate Results List */}
            <div className="max-h-48 divide-y overflow-y-auto rounded-lg border bg-background">
              {searchingCands && candResults.length === 0 ? (
                <p className="p-4 text-center text-muted-foreground">Searching candidates…</p>
              ) : candResults.length === 0 ? (
                <p className="p-4 text-center text-muted-foreground">No candidates match &ldquo;{candSearch}&rdquo;.</p>
              ) : (
                candResults.map((c) => {
                  const checked = form.candidateIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 transition-colors ${
                        checked ? "bg-primary/5" : "hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Checkbox checked={checked} onCheckedChange={() => toggleCandidate(c)} />
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                          {c.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold">{c.name}</span>
                            {c.candidateCode && (
                              <span className="font-mono text-[10px] text-muted-foreground">{c.candidateCode}</span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {c.email || "No email on file"} {c.location ? `· ${c.location}` : ""}
                            {c.skills ? ` · ${c.skills.split(",").slice(0, 2).join(", ")}` : ""}
                          </p>
                        </div>
                      </div>
                      {checked && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* SECTION 3: WINDOW, DURATION & RULES */}
          <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <CalendarClock className="h-3.5 w-3.5 text-primary" />
                3. Availability Window &amp; Test Settings
              </span>
              <div className="flex flex-wrap gap-1">
                <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => applyWindowPreset(24)}>
                  Now · 24h
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => applyWindowPreset(48)}>
                  Now · 48h
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => applyWindowPreset(12, true)}>
                  Tomorrow 9 AM–9 PM
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Available From</Label>
                <Input type="datetime-local" className="bg-background" value={form.availableFrom} onChange={(e) => setForm((p) => ({ ...p, availableFrom: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Available Until</Label>
                <Input type="datetime-local" className="bg-background" value={form.availableUntil} onChange={(e) => setForm((p) => ({ ...p, availableUntil: e.target.value }))} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label>Duration (min)</Label>
                <Input type="number" min={5} className="bg-background" value={form.durationMinutes} onChange={(e) => setForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))} />
              </div>
              <div className="space-y-1">
                <Label>Max Attempts</Label>
                <Input type="number" min={1} max={5} className="bg-background" value={form.maxAttempts} onChange={(e) => setForm((p) => ({ ...p, maxAttempts: Number(e.target.value) }))} />
              </div>
              <div className="space-y-1">
                <Label>Passing Marks</Label>
                <Input type="number" min={0} step={0.5} className="bg-background" placeholder="Default" value={form.passingMarks} onChange={(e) => setForm((p) => ({ ...p, passingMarks: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Timezone</Label>
                <Select value={form.timezone} onValueChange={(v) => setForm((p) => ({ ...p, timezone: v }))}>
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                    <SelectItem value="America/New_York">America/New_York (EST)</SelectItem>
                    <SelectItem value="Europe/London">Europe/London (GMT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2 pt-1 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2">
                <span>Camera Self-View</span>
                <Switch checked={form.enableCamera} onCheckedChange={(v) => setForm((p) => ({ ...p, enableCamera: v }))} />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2">
                <span>Microphone Check</span>
                <Switch checked={form.enableMicrophone} onCheckedChange={(v) => setForm((p) => ({ ...p, enableMicrophone: v }))} />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2">
                <span>Free Navigation</span>
                <Switch checked={form.allowNavigation} onCheckedChange={(v) => setForm((p) => ({ ...p, allowNavigation: v }))} />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2">
                <span>Shuffle Order</span>
                <Switch checked={form.randomiseQuestions} onCheckedChange={(v) => setForm((p) => ({ ...p, randomiseQuestions: v }))} />
              </label>
            </div>
          </div>

          {/* SECTION 4: EMAIL INVITATION */}
          <div className="space-y-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <div>
                  <p className="font-semibold">Send Assessment Invitation Email (Link, ID &amp; Password)</p>
                  <p className="text-[11px] text-muted-foreground">
                    Delivers a formatted invitation with direct link, temporary ID, password, and test window via your connected SMTP/Gmail.
                  </p>
                </div>
              </div>
              <Switch checked={form.sendEmail} onCheckedChange={(v) => setForm((p) => ({ ...p, sendEmail: v }))} />
            </div>

            {form.sendEmail && (
              <div className="space-y-2 pt-1">
                {selectedList.length > 0 && emailableCount < selectedList.length && (
                  <div className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{selectedList.length - emailableCount} selected candidate(s) have no email address and will still get downloadable credentials.</span>
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Custom Email Subject (optional)</Label>
                    <Input
                      className="h-8 bg-background text-xs"
                      value={form.customSubject}
                      onChange={(e) => setForm((p) => ({ ...p, customSubject: e.target.value }))}
                      placeholder="Default: Virtual Interview Assessment — <Title>"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Personal Note to Candidate (optional)</Label>
                    <Textarea
                      rows={1}
                      className="min-h-8 bg-background text-xs"
                      value={form.customMessage}
                      onChange={(e) => setForm((p) => ({ ...p, customMessage: e.target.value }))}
                      placeholder="e.g. Please keep a calculator & stable internet handy."
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* FOOTER */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <span className="text-[11px] text-muted-foreground">
              {form.candidateIds.length === 0
                ? "Select at least 1 candidate to assign."
                : `${form.candidateIds.length} unique assessment link(s) will be created${form.sendEmail ? ` & emailed to ${emailableCount}` : ""}.`}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                disabled={submitting || !form.jobId || !form.templateId || form.candidateIds.length === 0}
                onClick={submit}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                {submitting
                  ? "Generating & Sending…"
                  : form.sendEmail
                    ? "Generate Credentials & Send Email"
                    : "Generate Credentials & Assign"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// 2. POLISHED CREDENTIALS & INVITE SUMMARY MODAL
// =====================================================================
export function CredentialsRevealDialog({
  items,
  onClose,
}: {
  items: CreatedCredentialItem[] | null;
  onClose: () => void;
}) {
  const [list, setList] = useState<CreatedCredentialItem[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>("");

  useEffect(() => {
    setList(items || []);
  }, [items]);

  if (!items || items.length === 0) return null;

  function copyVal(text: string, key: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`${label} copied`);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? "" : cur)), 1400);
  }

  function buildFullInvite(c: CreatedCredentialItem) {
    const winLine =
      c.availableFrom && c.availableUntil
        ? `Window: ${new Date(c.availableFrom).toLocaleString()} to ${new Date(c.availableUntil).toLocaleString()}`
        : "";
    return [
      `Hi ${c.candidateName},`,
      `You are invited to take your Virtual Interview Assessment${c.title ? `: ${c.title}` : ""}.`,
      ``,
      `Assessment Link: ${c.accessUrl}`,
      `Temporary Login ID: ${c.tempLoginId}`,
      `Temporary Password: ${c.tempPassword}`,
      winLine,
      c.durationMinutes ? `Duration: ${c.durationMinutes} minutes` : "",
      ``,
      `Note: Your timer begins only when you click Start Interview.`,
    ]
      .filter((line) => line !== undefined)
      .join("\n");
  }

  function downloadCsv() {
    const esc = (v: string | number | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      "Candidate Name,Email,Assessment Link,Temporary Login ID,Temporary Password,Duration (min),Email Status",
      ...list.map((c) =>
        [
          esc(c.candidateName),
          esc(c.candidateEmail),
          esc(c.accessUrl),
          esc(c.tempLoginId),
          esc(c.tempPassword),
          c.durationMinutes ?? "",
          esc(c.emailStatus || "Not Sent"),
        ].join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `virtual-interview-credentials-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success("Downloaded credentials CSV");
  }

  async function sendEmailNow(c: CreatedCredentialItem, idx: number) {
    if (!c.id) return toast.error("Cannot send email — assignment ID missing.");
    setSendingId(c.tempLoginId);
    try {
      const res = await fetch("/api/assessments/assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: c.id,
          action: "send_invite",
          accessUrl: c.accessUrl,
          tempPassword: c.tempPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to send email");
      setList((prev) =>
        prev.map((item, i) =>
          i === idx ? { ...item, emailStatus: data.emailStatus, emailMessage: data.emailMessage } : item
        )
      );
      toast[data.emailStatus === "Sent" ? "success" : "warning"](data.emailMessage || `Email status: ${data.emailStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setSendingId(null);
    }
  }

  const emailBadgeClass = (st?: string) => {
    if (st === "Sent") return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    if (st === "Failed") return "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400";
    if (st === "Queued" || st === "Skipped") return "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400";
    return "border-slate-400/40 bg-muted text-muted-foreground";
  };

  return (
    <Dialog open={Boolean(items)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <div className="flex items-start gap-3 pr-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-lg">
                Assessment Credentials Ready ({list.length})
              </DialogTitle>
              <DialogDescription className="text-xs">
                Save or email these details now — temporary passwords are <strong>bcrypt-hashed</strong> in the database and will never be displayed again.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            Share the link, ID &amp; password with the candidate via Email or copy the ready-to-send message.
          </span>
          <Button size="sm" variant="outline" className="h-7 shrink-0 text-[11px]" onClick={downloadCsv}>
            <Download className="mr-1 h-3 w-3" /> Export CSV
          </Button>
        </div>

        <div className="space-y-3 min-w-0">
          {list.map((c, idx) => (
            <div key={c.tempLoginId} className="space-y-3 rounded-xl border bg-card p-4 shadow-xs min-w-0">
              {/* Candidate Header */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {c.candidateName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{c.candidateName}</p>
                    <p className="break-words text-[11px] text-muted-foreground">
                      {c.candidateEmail || "No email address on file"}
                      {c.title ? ` · ${c.title}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Badge variant="outline" className={`text-[10px] ${emailBadgeClass(c.emailStatus)}`}>
                    <Mail className="mr-1 h-3 w-3" />
                    {c.emailStatus ? `Email: ${c.emailStatus}` : "Email: Not Sent"}
                  </Badge>
                  {c.id && c.candidateEmail && (
                    <Button
                      size="sm"
                      variant={c.emailStatus === "Sent" ? "outline" : "default"}
                      className="h-6 px-2 text-[10px]"
                      disabled={sendingId === c.tempLoginId}
                      onClick={() => sendEmailNow(c, idx)}
                    >
                      <Send className="mr-1 h-3 w-3" />
                      {sendingId === c.tempLoginId ? "Sending…" : c.emailStatus === "Sent" ? "Resend Email" : "Send Email Now"}
                    </Button>
                  )}
                </div>
              </div>

              {c.emailMessage && c.emailStatus && c.emailStatus !== "Sent" && (
                <p className="rounded-md bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                  {c.emailMessage}
                </p>
              )}

              {/* Direct Portal Link */}
              <div className="space-y-1.5 rounded-lg border bg-muted/30 p-2.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  <span className="flex items-center gap-1"><Link2 className="h-3 w-3" /> Assessment Portal Link</span>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => copyVal(c.accessUrl, `${c.tempLoginId}-url`, "Link")}
                    >
                      {copiedKey === `${c.tempLoginId}-url` ? <Check className="mr-1 h-3 w-3 text-emerald-600" /> : <Copy className="mr-1 h-3 w-3" />}
                      Copy Link
                    </Button>
                    <a href={c.accessUrl} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]">
                        <ExternalLink className="mr-1 h-3 w-3" /> Open
                      </Button>
                    </a>
                  </div>
                </div>
                <p className="break-all rounded bg-background/80 px-2 py-1.5 font-mono text-[11px] text-primary">{c.accessUrl}</p>
              </div>

              {/* Temporary ID & Password */}
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Temporary ID</p>
                    <p className="truncate font-mono text-sm font-bold tracking-tight">{c.tempLoginId}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 px-2 text-[11px]"
                    onClick={() => copyVal(c.tempLoginId, `${c.tempLoginId}-id`, "Temporary ID")}
                  >
                    {copiedKey === `${c.tempLoginId}-id` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Temporary Password</p>
                    <p className="truncate font-mono text-sm font-bold tracking-wide text-primary">{c.tempPassword}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 px-2 text-[11px]"
                    onClick={() => copyVal(c.tempPassword, `${c.tempLoginId}-pwd`, "Password")}
                  >
                    {copiedKey === `${c.tempLoginId}-pwd` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  </Button>
                </div>
              </div>

              {/* Window + Copy Full Invite */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {c.durationMinutes && (
                    <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {c.durationMinutes} min</span>
                  )}
                  {c.availableFrom && c.availableUntil && (
                    <span>
                      Window: {new Date(c.availableFrom).toLocaleString()} – {new Date(c.availableUntil).toLocaleString()}
                    </span>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 shrink-0 text-[11px]"
                  onClick={() => copyVal(buildFullInvite(c), `${c.tempLoginId}-all`, "Full Invitation")}
                >
                  <KeyRound className="mr-1 h-3 w-3" /> Copy Full Invite
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-1">
          <Button onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
