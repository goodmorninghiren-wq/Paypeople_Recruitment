"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileQuestion,
  KeyRound,
  Plus,
  Printer,
  RefreshCw,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AssessmentTemplateStudio } from "@/components/assessment-template-studio";
import type { StudioTemplate } from "@/components/assessment-template-modals";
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
import { apiClient, Candidate, Job, SessionUser } from "@/lib/client";

type Template = StudioTemplate;
type Assignment = {
  id: string; title: string; scheduledDate: string; availableFrom: string; availableUntil: string;
  durationMinutes: number; totalMarks: number; status: string; tempLoginId: string; revokedAt?: string | null;
  enableCamera: boolean; enableMicrophone: boolean;
  candidate: { id: string; name: string; email: string } | null;
  job: { id: string; title: string } | null;
  template: { id: string; name: string };
  latestAttempt: { id: string; status: string; finalScore: number; percentage: number; passStatus: string; evaluationStatus: string; submissionRef: string } | null;
  activityCount: number;
};
type AttemptRow = {
  id: string; submissionRef: string; status: string; evaluationStatus: string; passStatus: string;
  objectiveScore: number; descriptiveScore: number; negativeMarksTotal: number; finalScore: number;
  totalPossibleMarks: number; percentage: number; timeTakenSeconds: number; startedAt: string;
  submittedAt: string | null; questionSnapshotJson: string; sectionAnalyticsJson: string; topicAnalyticsJson: string;
  candidate: { name: string; email: string } | null;
  job: { title: string } | null;
  assignment: { title: string; template: { name: string } };
  answers: { id: string; questionId: string; answerJson: string; marksAwarded: number; isCorrect: boolean | null; evaluationStatus: string; evaluatorComment: string }[];
  activityLogs: { id: string; eventType: string; detail: string; createdAt: string }[];
  markAudits: { id: string; previousMarks: number; updatedMarks: number; changedByName: string; reason: string; createdAt: string }[];
};

async function jfetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export function AssessmentsView({ user }: { user: SessionUser }) {
  const [tab, setTab] = useState("overview");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [analytics, setAnalytics] = useState<Record<string, number>>({});
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);

  // Template Create Dialog trigger (handled by AssessmentTemplateStudio)
  const [tplOpen, setTplOpen] = useState(false);

  // Schedule Assignment Dialog
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    title: "", candidateIds: [] as string[], jobId: "", templateId: "",
    availableFrom: new Date(Date.now() - 10 * 60_000).toISOString().slice(0, 16),
    availableUntil: new Date(Date.now() + 2 * 24 * 60 * 60_000).toISOString().slice(0, 16),
    durationMinutes: 45, enableCamera: true, enableMicrophone: true,
    allowNavigation: true, randomiseQuestions: false, sendEmail: true,
  });

  // One-time credentials reveal modal
  const [credsModal, setCredsModal] = useState<{
    candidateName: string; accessUrl: string; tempLoginId: string; tempPassword: string; emailStatus?: string;
  }[] | null>(null);

  // Evaluation detail drawer/dialog
  const [evalAttempt, setEvalAttempt] = useState<AttemptRow | null>(null);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { marks: number; comment: string; reason: string }>>({});

  // Candidate comparison selection
  const [compareIds, setCompareIds] = useState<string[]>([]);

  async function load() {
    const [t, a, ev, c, j] = await Promise.all([
      jfetch<Template[]>("/api/assessments/templates"),
      jfetch<Assignment[]>("/api/assessments/assignments"),
      jfetch<{ analytics: Record<string, number>; attempts: AttemptRow[] }>("/api/assessments/evaluations"),
      apiClient.listCandidates(),
      apiClient.listJobs(),
    ]);
    setTemplates(t);
    setAssignments(a);
    setAttempts(ev.attempts);
    setAnalytics(ev.analytics);
    setCandidates(c);
    setJobs(j);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const compareData = attempts
    .filter((a) => compareIds.includes(a.id))
    .map((a) => ({
      name: a.candidate?.name || a.submissionRef,
      percentage: a.percentage,
      objective: a.objectiveScore,
      descriptive: a.descriptiveScore,
    }));

  const chartData = attempts.slice(0, 8).map((a) => ({
    name: a.candidate?.name?.split(" ").slice(-1)[0] || a.submissionRef,
    score: a.percentage,
  }));

  function printResultPdf(a: AttemptRow) {
    const secs = JSON.parse(a.sectionAnalyticsJson || "[]") as { name: string; obtained: number; max: number; percentage: number }[];
    const tops = JSON.parse(a.topicAnalyticsJson || "[]") as { topic: string; percentage: number; tag: string }[];
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) return;
    win.document.write(`<html><head><title>Assessment Report — ${a.candidate?.name}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:32px auto;color:#111;line-height:1.5}h1{color:#001f5b;border-bottom:2px solid #06a2f5;padding-bottom:8px}table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}th,td{border:1px solid #ddd;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style></head><body><h1>${user.organizationName} — Assessment Performance Report</h1><p><strong>Candidate:</strong> ${a.candidate?.name || "-"} &nbsp;|&nbsp; <strong>Position:</strong> ${a.job?.title || "-"}<br/><strong>Template:</strong> ${a.assignment.template.name} &nbsp;|&nbsp; <strong>Ref:</strong> ${a.submissionRef}<br/><strong>Final Score:</strong> ${a.finalScore} / ${a.totalPossibleMarks} (${a.percentage}%) &nbsp;|&nbsp; <strong>Status:</strong> ${a.passStatus} (${a.evaluationStatus})</p><h3>Section-wise Performance</h3><table><tr><th>Section</th><th>Marks</th><th>Percentage</th></tr>${secs.map((s) => `<tr><td>${s.name}</td><td>${s.obtained} / ${s.max}</td><td>${s.percentage}%</td></tr>`).join("")}</table><h3>Topic-wise Analysis</h3><table><tr><th>Topic</th><th>Score %</th><th>Standing</th></tr>${tops.map((t) => `<tr><td>${t.topic}</td><td>${t.percentage}%</td><td>${t.tag}</td></tr>`).join("")}</table><script>window.print()</script></body></html>`);
    win.document.close();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Virtual Interviews &amp; Assessments</h1>
          <p className="text-sm text-muted-foreground">
            Reusable MCQ/Dropdown/Descriptive templates, expiring candidate credentials, server-side timer, live camera self-view &amp; auto-analytics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => load()}><RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh</Button>
          <Button variant="outline" size="sm" onClick={() => { setTab("templates"); setTplOpen(true); }}><Plus className="mr-1.5 h-3.5 w-3.5" /> New Template</Button>
          <Button size="sm" onClick={() => setAssignOpen(true)}><Video className="mr-1.5 h-3.5 w-3.5" /> Assign Virtual Interview</Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview"><BarChart3 className="mr-1.5 h-3.5 w-3.5" /> Monitoring &amp; Analytics</TabsTrigger>
          <TabsTrigger value="templates"><FileQuestion className="mr-1.5 h-3.5 w-3.5" /> Templates ({templates.length})</TabsTrigger>
          <TabsTrigger value="scheduled"><Video className="mr-1.5 h-3.5 w-3.5" /> Scheduled ({assignments.length})</TabsTrigger>
          <TabsTrigger value="evaluations"><ClipboardCheck className="mr-1.5 h-3.5 w-3.5" /> Evaluations &amp; Results ({attempts.length})</TabsTrigger>
        </TabsList>

        {/* OVERVIEW & ANALYTICS */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              ["Scheduled", assignments.length, Video],
              ["Active Now", analytics.activeAttempts ?? 0, Clock],
              ["Completed", analytics.totalCompleted ?? 0, CheckCircle2],
              ["Pending Eval", analytics.pendingEvaluation ?? 0, ClipboardCheck],
              ["Avg Score", `${analytics.avgScore ?? 0}%`, Award],
              ["Highest", `${analytics.highestScore ?? 0}%`, Award],
              ["Passed", analytics.passCount ?? 0, CheckCircle2],
              ["Failed", analytics.failCount ?? 0, XCircle],
            ].map(([label, val, Icon]) => {
              const I = Icon as typeof Award;
              return (
                <Card key={String(label)}>
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <I className="h-3.5 w-3.5 text-primary" />
                      <span className="text-lg font-bold tabular-nums">{val as string | number}</span>
                    </div>
                    <p className="mt-1 truncate text-[10px] font-medium text-muted-foreground">{label as string}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recent Assessment Scores (%)</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                {chartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No completed attempts yet.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" fontSize={11} />
                      <YAxis fontSize={11} domain={[0, 100]} />
                      <Tooltip />
                      <Bar dataKey="score" fill="#06a2f5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Candidate Comparison Chart</CardTitle>
                <CardDescription className="text-xs">Check candidates in Evaluations tab to compare scores side-by-side.</CardDescription>
              </CardHeader>
              <CardContent className="h-60">
                {compareData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Select 2+ attempts in Evaluations &amp; Results to compare.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" fontSize={10} />
                      <YAxis fontSize={11} domain={[0, 100]} />
                      <Tooltip />
                      <Bar dataKey="percentage" fill="#0fe4a5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TEMPLATES STUDIO */}
        <TabsContent value="templates" className="space-y-4">
          <AssessmentTemplateStudio
            templates={templates}
            jobs={jobs}
            onReload={load}
            createOpenExternal={tplOpen}
            onCreateOpenChange={setTplOpen}
            onAssignTemplate={(tpl) => {
              setAssignForm((prev) => ({
                ...prev,
                templateId: tpl.id,
                jobId: tpl.jobId || prev.jobId,
                durationMinutes: tpl.durationMinutes || 45,
                title: tpl.name,
              }));
              setAssignOpen(true);
            }}
          />
        </TabsContent>

        {/* SCHEDULED */}
        <TabsContent value="scheduled" className="space-y-3">
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Candidate / Temp ID</th>
                    <th className="px-3 py-2.5">Interview / Template</th>
                    <th className="px-3 py-2.5">Availability Window</th>
                    <th className="px-3 py-2.5">Duration</th>
                    <th className="px-3 py-2.5">Status / Score</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {assignments.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No virtual interviews scheduled yet.</td></tr>
                  ) : (
                    assignments.map((a) => (
                      <tr key={a.id} className="hover:bg-muted/30">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold">{a.candidate?.name}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{a.tempLoginId}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{a.title}</p>
                          <p className="text-[11px] text-muted-foreground">{a.template.name}</p>
                        </td>
                        <td className="px-3 py-2.5 text-[11px]">
                          <div>{new Date(a.availableFrom).toLocaleString()}</div>
                          <div className="text-muted-foreground">to {new Date(a.availableUntil).toLocaleString()}</div>
                        </td>
                        <td className="px-3 py-2.5">{a.durationMinutes} min</td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline" className="text-[10px]">{a.revokedAt ? "Revoked" : a.status}</Badge>
                          {a.latestAttempt && (
                            <div className="mt-1 text-[10px] font-medium">
                              {a.latestAttempt.finalScore}/{a.totalMarks} ({a.latestAttempt.percentage}%)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-1">
                          <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" title="Regenerate credentials" onClick={async () => {
                            const r = await jfetch<{ accessUrl: string; tempLoginId: string; tempPassword: string }>("/api/assessments/assignments", {
                              method: "PUT",
                              body: JSON.stringify({ id: a.id, action: "regenerate" }),
                            });
                            setCredsModal([{ candidateName: a.candidate?.name || "Candidate", ...r }]);
                            load();
                          }}><KeyRound className="mr-1 h-3 w-3" /> New Creds</Button>
                          <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={async () => {
                            await jfetch("/api/assessments/assignments", { method: "PUT", body: JSON.stringify({ id: a.id, action: "extend", extraMinutes: 30 }) });
                            toast.success("Extended by 30 minutes");
                            load();
                          }}>+30m</Button>
                          {a.status !== "Cancelled" && (
                            <Button size="sm" variant="ghost" className="h-6 px-2 text-destructive text-[10px]" onClick={async () => {
                              await jfetch("/api/assessments/assignments", { method: "PUT", body: JSON.stringify({ id: a.id, action: "cancel" }) });
                              toast.success("Interview cancelled");
                              load();
                            }}>Cancel</Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* EVALUATIONS & RESULTS */}
        <TabsContent value="evaluations" className="space-y-3">
          <div className="flex justify-end">
            <a href="/api/assessments/evaluations?format=xls">
              <Button variant="outline" size="sm"><Download className="mr-1.5 h-3.5 w-3.5" /> Export Excel (.xls)</Button>
            </a>
          </div>
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Compare</th>
                    <th className="px-3 py-2.5">Ref / Candidate</th>
                    <th className="px-3 py-2.5">Template</th>
                    <th className="px-3 py-2.5">Obj / Desc / Neg</th>
                    <th className="px-3 py-2.5">Final Score</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {attempts.length === 0 ? (
                    <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No assessment submissions yet.</td></tr>
                  ) : (
                    attempts.map((a) => (
                      <tr key={a.id} className="hover:bg-muted/30">
                        <td className="px-3 py-2.5">
                          <Checkbox
                            checked={compareIds.includes(a.id)}
                            onCheckedChange={(v) => setCompareIds((prev) => (v ? [...prev, a.id] : prev.filter((x) => x !== a.id)))}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold">{a.candidate?.name}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{a.submissionRef}</p>
                        </td>
                        <td className="px-3 py-2.5">{a.assignment.template.name}</td>
                        <td className="px-3 py-2.5 tabular-nums">{a.objectiveScore} / {a.descriptiveScore} / -{a.negativeMarksTotal}</td>
                        <td className="px-3 py-2.5 font-semibold tabular-nums">{a.finalScore}/{a.totalPossibleMarks} ({a.percentage}%)</td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline" className="text-[10px]">{a.passStatus}</Badge>
                          <div className="text-[10px] text-muted-foreground">{a.evaluationStatus}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-1">
                          <Button size="sm" variant="secondary" className="h-6 text-[10px]" onClick={() => setEvalAttempt(a)}>Review / Grade</Button>
                          <Button size="sm" variant="ghost" className="h-6 px-1.5" title="Print PDF Report" onClick={() => printResultPdf(a)}>
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Assign Virtual Interview Dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Schedule &amp; Assign Virtual Interview</DialogTitle>
            <DialogDescription>Generates unique expiring link, temporary ID, and secure password for each candidate.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1"><Label>Interview Title (optional)</Label><Input value={assignForm.title} onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })} placeholder="Auto-filled from template & job" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Job Position *</Label>
                <Select value={assignForm.jobId} onValueChange={(v) => setAssignForm({ ...assignForm, jobId: v })}>
                  <SelectTrigger><SelectValue placeholder="Select position" /></SelectTrigger>
                  <SelectContent>{jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Question Template *</Label>
                <Select value={assignForm.templateId} onValueChange={(v) => {
                  const t = templates.find((x) => x.id === v);
                  setAssignForm({ ...assignForm, templateId: v, durationMinutes: t?.durationMinutes || 45 });
                }}>
                  <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
                  <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name} ({t.questions.length} Qs)</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Candidate(s) * (select one or bulk)</Label>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border p-2">
                {candidates.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={assignForm.candidateIds.includes(c.id)}
                      onCheckedChange={(v) =>
                        setAssignForm((prev) => ({
                          ...prev,
                          candidateIds: v ? [...prev.candidateIds, c.id] : prev.candidateIds.filter((x) => x !== c.id),
                        }))
                      }
                    />
                    <span>{c.name} <span className="text-muted-foreground">({c.email})</span></span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label>Available From</Label><Input type="datetime-local" value={assignForm.availableFrom} onChange={(e) => setAssignForm({ ...assignForm, availableFrom: e.target.value })} /></div>
              <div className="space-y-1"><Label>Available Until</Label><Input type="datetime-local" value={assignForm.availableUntil} onChange={(e) => setAssignForm({ ...assignForm, availableUntil: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label>Test Duration (minutes)</Label><Input type="number" min={5} value={assignForm.durationMinutes} onChange={(e) => setAssignForm({ ...assignForm, durationMinutes: Number(e.target.value) })} /></div>
              <div className="flex flex-col justify-end gap-1.5">
                <label className="flex items-center gap-2"><Switch checked={assignForm.enableCamera} onCheckedChange={(v) => setAssignForm({ ...assignForm, enableCamera: v })} /> Camera self-view</label>
                <label className="flex items-center gap-2"><Switch checked={assignForm.sendEmail} onCheckedChange={(v) => setAssignForm({ ...assignForm, sendEmail: v })} /> Send invite via SMTP</label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
              <Button
                disabled={!assignForm.jobId || !assignForm.templateId || assignForm.candidateIds.length === 0}
                onClick={async () => {
                  try {
                    const res = await jfetch<{ created: typeof credsModal }>("/api/assessments/assignments", {
                      method: "POST",
                      body: JSON.stringify(assignForm),
                    });
                    setAssignOpen(false);
                    setCredsModal(res.created);
                    toast.success(`Assigned ${res.created?.length || 0} interview(s)`);
                    load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed to assign");
                  }
                }}
              >
                Generate Credentials &amp; Assign
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* One-Time Candidate Credentials Modal */}
      <Dialog open={Boolean(credsModal)} onOpenChange={(o) => !o && setCredsModal(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Candidate Interview Credentials (Shown Once)</DialogTitle>
            <DialogDescription>Passwords are bcrypt-hashed in the database and never stored in plain text.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {credsModal?.map((c) => (
              <div key={c.tempLoginId} className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{c.candidateName}</span>
                  {c.emailStatus && <Badge variant="outline" className="text-[10px]">Email: {c.emailStatus}</Badge>}
                </div>
                <div className="font-mono text-[11px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">Link: {c.accessUrl}</span>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="outline" className="h-6 px-1.5" onClick={() => { navigator.clipboard.writeText(c.accessUrl); toast.success("Link copied"); }}><Copy className="h-3 w-3" /></Button>
                      <a href={c.accessUrl} target="_blank" rel="noreferrer"><Button size="sm" variant="outline" className="h-6 px-1.5"><ExternalLink className="h-3 w-3" /></Button></a>
                    </div>
                  </div>
                  <div>Temp ID: <strong>{c.tempLoginId}</strong></div>
                  <div>Temp Password: <strong>{c.tempPassword}</strong></div>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Evaluate Attempt Dialog */}
      <Dialog open={Boolean(evalAttempt)} onOpenChange={(o) => !o && setEvalAttempt(null)}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Evaluate: {evalAttempt?.candidate?.name} ({evalAttempt?.submissionRef})</DialogTitle>
            <DialogDescription>
              Score: {evalAttempt?.finalScore}/{evalAttempt?.totalPossibleMarks} ({evalAttempt?.percentage}%) · {evalAttempt?.passStatus} · {evalAttempt?.evaluationStatus}
            </DialogDescription>
          </DialogHeader>
          {evalAttempt && (() => {
            const snap = JSON.parse(evalAttempt.questionSnapshotJson || "[]") as { id: string; prompt: string; type: string; marks: number; correctAnswers: string[] }[];
            return (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={async () => {
                    await jfetch("/api/assessments/evaluations", { method: "PUT", body: JSON.stringify({ attemptId: evalAttempt.id, action: "recalculate" }) });
                    toast.success("Recalculated");
                    load();
                  }}>Recalculate</Button>
                  <Button size="sm" variant="secondary" onClick={async () => {
                    await jfetch("/api/assessments/evaluations", { method: "PUT", body: JSON.stringify({ attemptId: evalAttempt.id, action: "finalise" }) });
                    toast.success("Marked Final");
                    load();
                  }}>Finalise Result</Button>
                  <Button size="sm" onClick={async () => {
                    await jfetch("/api/assessments/evaluations", { method: "PUT", body: JSON.stringify({ attemptId: evalAttempt.id, action: "publish" }) });
                    toast.success("Published to candidate");
                    load();
                  }}>Publish Result</Button>
                  <Button size="sm" variant="outline" onClick={() => printResultPdf(evalAttempt)}><Printer className="mr-1 h-3.5 w-3.5" /> PDF Report</Button>
                </div>

                <div className="space-y-2.5">
                  {snap.map((q, idx) => {
                    const ans = evalAttempt.answers.find((a) => a.questionId === q.id);
                    const given = ans ? (JSON.parse(ans.answerJson || "[]") as string[]).join(", ") : "Unanswered";
                    const gInput = gradeInputs[q.id] ?? { marks: ans?.marksAwarded ?? 0, comment: ans?.evaluatorComment ?? "", reason: "" };
                    return (
                      <div key={q.id} className="space-y-1.5 rounded-lg border p-3">
                        <div className="flex justify-between">
                          <span className="font-semibold">Q{idx + 1}. {q.prompt}</span>
                          <Badge variant="outline" className="text-[10px]">{ans?.marksAwarded ?? 0}/{q.marks}</Badge>
                        </div>
                        <p><strong>Candidate Answer:</strong> {given}</p>
                        {q.type !== "descriptive" && <p className="text-emerald-700 dark:text-emerald-400"><strong>Correct Key:</strong> {q.correctAnswers.join(", ")}</p>}
                        {q.type === "descriptive" && ans && (
                          <div className="grid gap-2 pt-1 sm:grid-cols-4">
                            <Input type="number" min={0} max={q.marks} className="h-7 text-xs" value={gInput.marks} onChange={(e) => setGradeInputs((p) => ({ ...p, [q.id]: { ...gInput, marks: Number(e.target.value) } }))} />
                            <Input className="h-7 text-xs sm:col-span-2" placeholder="Evaluator comment" value={gInput.comment} onChange={(e) => setGradeInputs((p) => ({ ...p, [q.id]: { ...gInput, comment: e.target.value } }))} />
                            <Button size="sm" className="h-7 text-xs" onClick={async () => {
                              await jfetch("/api/assessments/evaluations", {
                                method: "PUT",
                                body: JSON.stringify({ attemptId: evalAttempt.id, answerId: ans.id, action: "grade_answer", marksAwarded: gInput.marks, evaluatorComment: gInput.comment, reason: "Manual descriptive evaluation" }),
                              });
                              toast.success("Marks saved & audited");
                              load();
                            }}>Save Marks</Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {evalAttempt.activityLogs.length > 0 && (
                  <div className="rounded-lg border p-3">
                    <p className="mb-1.5 font-semibold">Technical Activity Events ({evalAttempt.activityLogs.length})</p>
                    <div className="max-h-32 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                      {evalAttempt.activityLogs.map((l) => (
                        <div key={l.id}>{new Date(l.createdAt).toLocaleTimeString()} · <strong>{l.eventType}</strong>: {l.detail}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
