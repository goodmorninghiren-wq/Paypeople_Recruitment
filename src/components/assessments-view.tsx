"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  Award,
  BarChart3,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  FileQuestion,
  KeyRound,
  Loader2,
  Mail,
  Mic,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AssessmentTemplateStudio } from "@/components/assessment-template-studio";
import type { StudioTemplate } from "@/components/assessment-template-modals";
import {
  AssignVirtualInterviewDialog,
  CredentialsRevealDialog,
  type CreatedCredentialItem,
} from "@/components/assessment-assign-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MotionPage, PageHeader } from "@/components/design/primitives";
import { AssessmentSkeleton } from "@/components/design/skeletons";
import { apiClient, Candidate, Job, SessionUser } from "@/lib/client";

type Template = StudioTemplate;
type Assignment = {
  id: string;
  title: string;
  scheduledDate: string;
  availableFrom: string;
  availableUntil: string;
  durationMinutes: number;
  totalMarks: number;
  status: string;
  tempLoginId: string;
  revokedAt?: string | null;
  enableCamera: boolean;
  enableMicrophone: boolean;
  candidate: { id: string; name: string; email: string; candidateCode?: string } | null;
  job: { id: string; title: string } | null;
  template: { id: string; name: string };
  latestAttempt: {
    id: string;
    status: string;
    finalScore: number;
    percentage: number;
    passStatus: string;
    evaluationStatus: string;
    submissionRef: string;
  } | null;
  activityCount: number;
};

type AttemptRow = {
  id: string;
  submissionRef: string;
  status: string;
  evaluationStatus: string;
  passStatus: string;
  objectiveScore: number;
  descriptiveScore: number;
  negativeMarksTotal: number;
  finalScore: number;
  totalPossibleMarks: number;
  percentage: number;
  timeTakenSeconds: number;
  startedAt: string;
  submittedAt: string | null;
  questionSnapshotJson: string;
  sectionAnalyticsJson: string;
  topicAnalyticsJson: string;
  candidate: { name: string; email: string } | null;
  job: { title: string } | null;
  assignment: { title: string; template: { name: string } };
  answers: {
    id: string;
    questionId: string;
    answerJson: string;
    marksAwarded: number;
    isCorrect: boolean | null;
    evaluationStatus: string;
    evaluatorComment: string;
  }[];
  activityLogs: { id: string; eventType: string; detail: string; createdAt: string }[];
  markAudits: { id: string; previousMarks: number; updatedMarks: number; changedByName: string; reason: string; createdAt: string }[];
};

const ASSIGN_STATUS_STYLE: Record<string, string> = {
  Active: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  Upcoming: "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  Completed: "border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400",
  Expired: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Cancelled: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
  Revoked: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
};

const PASS_STYLE: Record<string, string> = {
  Pass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  Fail: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
  "Pending Evaluation": "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
};

const EMPTY_CANDIDATES: Candidate[] = [];

async function jfetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export function AssessmentsView({ user }: { user: SessionUser }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("overview");

  // Template Create Dialog trigger (handled by AssessmentTemplateStudio)
  const [tplOpen, setTplOpen] = useState(false);

  // Schedule Assignment Dialog
  const [assignOpen, setAssignOpen] = useState(false);
  const [prefillTpl, setPrefillTpl] = useState<Template | null>(null);

  // One-time credentials reveal modal
  const [credsModal, setCredsModal] = useState<CreatedCredentialItem[] | null>(null);

  // Scheduled filters
  const [schedQ, setSchedQ] = useState("");
  const [schedStatus, setSchedStatus] = useState("all");
  const [schedTpl, setSchedTpl] = useState("all");

  // Evaluation filters + drawer
  const [evalQ, setEvalQ] = useState("");
  const [evalPassFilter, setEvalPassFilter] = useState("all");
  const [evalAttempt, setEvalAttempt] = useState<AttemptRow | null>(null);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { marks: number; comment: string; reason: string }>>({});
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [busyAssignId, setBusyAssignId] = useState<string | null>(null);
  const [evalBusy, setEvalBusy] = useState<string | null>(null);

  const tplKey = ["assessment-templates", user.organizationId] as const;
  const assignKey = ["assessment-assignments", user.organizationId] as const;
  const evalKey = ["assessment-evaluations", user.organizationId] as const;

  const templatesQuery = useQuery<Template[]>({
    queryKey: tplKey,
    queryFn: () => jfetch<Template[]>("/api/assessments/templates"),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  const assignmentsQuery = useQuery<Assignment[]>({
    queryKey: assignKey,
    queryFn: () => jfetch<Assignment[]>("/api/assessments/assignments"),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  const evaluationsQuery = useQuery<{ analytics: Record<string, number>; attempts: AttemptRow[] }>({
    queryKey: evalKey,
    queryFn: () => jfetch<{ analytics: Record<string, number>; attempts: AttemptRow[] }>("/api/assessments/evaluations"),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  // Jobs only needed in Templates studio or Assign dialog (shares ["jobs", "org"] cache with Jobs tab)
  const jobsQuery = useQuery<Job[]>({
    queryKey: ["jobs", "org"],
    queryFn: () => apiClient.listJobs(),
    enabled: tab === "templates" || assignOpen || tplOpen,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  const templates = templatesQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];
  const attempts = evaluationsQuery.data?.attempts ?? [];
  const analytics = evaluationsQuery.data?.analytics ?? {};
  const jobs = jobsQuery.data ?? [];

  const initialLoading =
    (templatesQuery.isLoading || assignmentsQuery.isLoading || evaluationsQuery.isLoading) &&
    templates.length === 0 &&
    assignments.length === 0 &&
    attempts.length === 0;
  const refreshing = templatesQuery.isFetching || assignmentsQuery.isFetching || evaluationsQuery.isFetching;

  const activeEvalAttempt = useMemo(
    () => (evalAttempt ? attempts.find((x) => x.id === evalAttempt.id) ?? evalAttempt : null),
    [evalAttempt, attempts]
  );

  async function load() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: tplKey }),
      queryClient.invalidateQueries({ queryKey: assignKey }),
      queryClient.invalidateQueries({ queryKey: evalKey }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  }

  const filteredAssignments = useMemo(() => {
    const q = schedQ.trim().toLowerCase();
    return assignments.filter((a) => {
      const effectiveStatus = a.revokedAt ? "Revoked" : a.status;
      if (schedStatus !== "all" && effectiveStatus !== schedStatus) return false;
      if (schedTpl !== "all" && a.template.id !== schedTpl) return false;
      if (!q) return true;
      return (
        (a.candidate?.name || "").toLowerCase().includes(q) ||
        (a.candidate?.email || "").toLowerCase().includes(q) ||
        a.tempLoginId.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        (a.job?.title || "").toLowerCase().includes(q)
      );
    });
  }, [assignments, schedQ, schedStatus, schedTpl]);

  const filteredAttempts = useMemo(() => {
    const q = evalQ.trim().toLowerCase();
    return attempts.filter((a) => {
      if (evalPassFilter !== "all" && a.passStatus !== evalPassFilter) return false;
      if (!q) return true;
      return (
        (a.candidate?.name || "").toLowerCase().includes(q) ||
        a.submissionRef.toLowerCase().includes(q) ||
        a.assignment.template.name.toLowerCase().includes(q) ||
        (a.job?.title || "").toLowerCase().includes(q)
      );
    });
  }, [attempts, evalQ, evalPassFilter]);

  const compareRows = attempts.filter((a) => compareIds.includes(a.id));
  const compareData = compareRows.map((a) => ({
    name: a.candidate?.name || a.submissionRef,
    percentage: a.percentage,
    objective: a.objectiveScore,
    descriptive: a.descriptiveScore,
  }));

  const chartData = attempts.slice(0, 8).map((a) => ({
    name: a.candidate?.name?.split(" ").slice(-1)[0] || a.submissionRef,
    score: a.percentage,
  }));

  const pendingEvals = attempts.filter((a) => a.evaluationStatus === "Pending Evaluation");
  const liveOrUpcoming = assignments.filter((a) => !a.revokedAt && ["Active", "Upcoming"].includes(a.status)).slice(0, 5);

  function printResultPdf(a: AttemptRow) {
    const secs = JSON.parse(a.sectionAnalyticsJson || "[]") as { name: string; obtained: number; max: number; percentage: number }[];
    const tops = JSON.parse(a.topicAnalyticsJson || "[]") as { topic: string; percentage: number; tag: string }[];
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) return;
    win.document.write(
      `<html><head><title>Assessment Report — ${a.candidate?.name}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:32px auto;color:#111;line-height:1.5}h1{color:#001f5b;border-bottom:2px solid #06a2f5;padding-bottom:8px}table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}th,td{border:1px solid #ddd;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style></head><body><h1>${user.organizationName} — Assessment Performance Report</h1><p><strong>Candidate:</strong> ${a.candidate?.name || "-"} &nbsp;|&nbsp; <strong>Position:</strong> ${a.job?.title || "-"}<br/><strong>Template:</strong> ${a.assignment.template.name} &nbsp;|&nbsp; <strong>Ref:</strong> ${a.submissionRef}<br/><strong>Final Score:</strong> ${a.finalScore} / ${a.totalPossibleMarks} (${a.percentage}%) &nbsp;|&nbsp; <strong>Status:</strong> ${a.passStatus} (${a.evaluationStatus})</p><h3>Section-wise Performance</h3><table><tr><th>Section</th><th>Marks</th><th>Percentage</th></tr>${secs.map((s) => `<tr><td>${s.name}</td><td>${s.obtained} / ${s.max}</td><td>${s.percentage}%</td></tr>`).join("")}</table><h3>Topic-wise Analysis</h3><table><tr><th>Topic</th><th>Score %</th><th>Standing</th></tr>${tops.map((t) => `<tr><td>${t.topic}</td><td>${t.percentage}%</td><td>${t.tag}</td></tr>`).join("")}</table><script>window.print()</script></body></html>`
    );
    win.document.close();
  }

  async function regenerateCredentials(a: Assignment, sendEmail: boolean) {
    setBusyAssignId(a.id);
    try {
      const r = await jfetch<CreatedCredentialItem>("/api/assessments/assignments", {
        method: "PUT",
        body: JSON.stringify({ id: a.id, action: "regenerate", sendEmail }),
      });
      setCredsModal([r]);
      if (sendEmail) {
        toast[r.emailStatus === "Sent" ? "success" : "warning"](r.emailMessage || `Credentials emailed (${r.emailStatus})`);
      } else {
        toast.success("Fresh credentials generated");
      }
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to regenerate credentials");
    } finally {
      setBusyAssignId(null);
    }
  }

  async function extendAssignmentInstant(a: Assignment) {
    const prev = queryClient.getQueryData<Assignment[]>(assignKey);
    const extendedIso = new Date(new Date(a.availableUntil).getTime() + 30 * 60_000).toISOString();
    queryClient.setQueryData<Assignment[]>(assignKey, (cur) => cur?.map((x) => (x.id === a.id ? { ...x, availableUntil: extendedIso } : x)));
    toast.success("Extended by 30 minutes");
    try {
      await jfetch("/api/assessments/assignments", {
        method: "PUT",
        body: JSON.stringify({ id: a.id, action: "extend", extraMinutes: 30 }),
      });
      void load();
    } catch (err) {
      if (prev) queryClient.setQueryData(assignKey, prev);
      toast.error(err instanceof Error ? err.message : "Could not extend window");
    }
  }

  async function cancelAssignmentInstant(a: Assignment) {
    const prev = queryClient.getQueryData<Assignment[]>(assignKey);
    queryClient.setQueryData<Assignment[]>(assignKey, (cur) => cur?.map((x) => (x.id === a.id ? { ...x, status: "Cancelled" } : x)));
    toast.success("Interview cancelled");
    try {
      await jfetch("/api/assessments/assignments", {
        method: "PUT",
        body: JSON.stringify({ id: a.id, action: "cancel" }),
      });
      void load();
    } catch (err) {
      if (prev) queryClient.setQueryData(assignKey, prev);
      toast.error(err instanceof Error ? err.message : "Could not cancel interview");
    }
  }

  if (initialLoading) {
    return <AssessmentSkeleton />;
  }

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Virtual Interviews & Assessments"
        description="Create question templates, assign timed assessments with email credentials, monitor attempts & auto-grade results."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={() => { setTab("templates"); setTplOpen(true); }}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> New Template
            </Button>
            <Button
              size="sm"
              className="bg-[#2563EB] hover:bg-[#1E3A8A]"
              onClick={() => {
                setPrefillTpl(null);
                setAssignOpen(true);
              }}
            >
              <Video className="mr-1.5 h-3.5 w-3.5" /> Assign Virtual Interview
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview"><BarChart3 className="mr-1.5 h-3.5 w-3.5" /> Monitoring &amp; Analytics</TabsTrigger>
          <TabsTrigger value="templates"><FileQuestion className="mr-1.5 h-3.5 w-3.5" /> Templates ({templates.length})</TabsTrigger>
          <TabsTrigger value="scheduled"><Video className="mr-1.5 h-3.5 w-3.5" /> Scheduled ({assignments.length})</TabsTrigger>
          <TabsTrigger value="evaluations"><ClipboardCheck className="mr-1.5 h-3.5 w-3.5" /> Evaluations &amp; Results ({attempts.length})</TabsTrigger>
        </TabsList>

        {/* OVERVIEW & ANALYTICS */}
        <TabsContent value="overview" className="space-y-4">
          {pendingEvals.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-amber-600" />
                <span>
                  <strong>{pendingEvals.length} assessment(s)</strong> have descriptive questions waiting for manual evaluation.
                </span>
              </div>
              <Button size="sm" variant="outline" className="h-7 bg-background text-xs" onClick={() => setTab("evaluations")}>
                Review Pending <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              { label: "Scheduled", val: assignments.length, Icon: Video, go: "scheduled" },
              { label: "Active Now", val: analytics.activeAttempts ?? 0, Icon: Clock, go: "scheduled" },
              { label: "Completed", val: analytics.totalCompleted ?? 0, Icon: CheckCircle2, go: "evaluations" },
              { label: "Pending Eval", val: analytics.pendingEvaluation ?? 0, Icon: ClipboardCheck, go: "evaluations" },
              { label: "Avg Score", val: `${analytics.avgScore ?? 0}%`, Icon: Award, go: "evaluations" },
              { label: "Highest", val: `${analytics.highestScore ?? 0}%`, Icon: Award, go: "evaluations" },
              { label: "Passed", val: analytics.passCount ?? 0, Icon: CheckCircle2, go: "evaluations" },
              { label: "Failed", val: analytics.failCount ?? 0, Icon: XCircle, go: "evaluations" },
            ].map(({ label, val, Icon, go }) => (
              <button
                key={label}
                type="button"
                onClick={() => setTab(go)}
                className="rounded-xl border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <Icon className="h-3.5 w-3.5 text-primary" />
                  <span className="text-lg font-bold tabular-nums">{val}</span>
                </div>
                <p className="mt-1 truncate text-[10px] font-medium text-muted-foreground">{label}</p>
              </button>
            ))}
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
                <CardDescription className="text-xs">Check candidates in Evaluations &amp; Results to compare scores side-by-side.</CardDescription>
              </CardHeader>
              <CardContent className="h-60">
                {compareData.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                    <span>Select 2+ attempts in Evaluations &amp; Results to compare.</span>
                    {attempts.length >= 2 && (
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setTab("evaluations")}>
                        Open Evaluations <ArrowRight className="ml-1 h-3 w-3" />
                      </Button>
                    )}
                  </div>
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

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Active &amp; Upcoming Assessments</CardTitle>
                  <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={() => setTab("scheduled")}>
                    View All →
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="divide-y p-0 text-xs">
                {liveOrUpcoming.length === 0 ? (
                  <p className="p-6 text-center text-muted-foreground">No active/upcoming assignments. Click Assign Virtual Interview to invite a candidate.</p>
                ) : (
                  liveOrUpcoming.map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{a.candidate?.name || "Candidate"}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{a.title} · {a.tempLoginId}</p>
                      </div>
                      <Badge variant="outline" className={`shrink-0 text-[10px] ${ASSIGN_STATUS_STYLE[a.status] || ""}`}>{a.status}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Recent Submissions &amp; Pending Grades</CardTitle>
                  <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={() => setTab("evaluations")}>
                    Open Evaluations →
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="divide-y p-0 text-xs">
                {attempts.length === 0 ? (
                  <p className="p-6 text-center text-muted-foreground">No candidate submissions yet.</p>
                ) : (
                  attempts.slice(0, 5).map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{a.candidate?.name || a.submissionRef}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{a.assignment.template.name} · {a.finalScore}/{a.totalPossibleMarks} ({a.percentage}%)</p>
                      </div>
                      <Button size="sm" variant="secondary" className="h-6 shrink-0 text-[10px]" onClick={() => setEvalAttempt(a)}>
                        Review
                      </Button>
                    </div>
                  ))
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
              setPrefillTpl(tpl);
              setAssignOpen(true);
            }}
          />
        </TabsContent>

        {/* SCHEDULED */}
        <TabsContent value="scheduled" className="space-y-3">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-2 p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search candidate, email, Temp ID, interview or job…"
                  value={schedQ}
                  onChange={(e) => setSchedQ(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select value={schedStatus} onValueChange={setSchedStatus}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Upcoming">Upcoming</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Expired">Expired</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                  <SelectItem value="Revoked">Revoked</SelectItem>
                </SelectContent>
              </Select>
              <Select value={schedTpl} onValueChange={setSchedTpl}>
                <SelectTrigger className="h-8 w-48 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Templates</SelectItem>
                  {templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {(schedQ || schedStatus !== "all" || schedTpl !== "all") && (
                <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setSchedQ(""); setSchedStatus("all"); setSchedTpl("all"); }}>
                  <RotateCcw className="mr-1 h-3 w-3" /> Reset
                </Button>
              )}
              <span className="ml-auto text-[11px] text-muted-foreground">
                Showing <strong className="text-foreground">{filteredAssignments.length}</strong> of {assignments.length}
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Candidate / Temp ID</th>
                    <th className="px-3 py-2.5">Interview / Template</th>
                    <th className="px-3 py-2.5">Availability Window</th>
                    <th className="px-3 py-2.5">Duration &amp; Media</th>
                    <th className="px-3 py-2.5">Status / Score</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredAssignments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
                        {assignments.length === 0
                          ? "No virtual interviews scheduled yet. Click Assign Virtual Interview above to invite candidates."
                          : "No scheduled assessments match your filters."}
                      </td>
                    </tr>
                  ) : (
                    filteredAssignments.map((a) => {
                      const statusLabel = a.revokedAt ? "Revoked" : a.status;
                      return (
                        <tr key={a.id} className="hover:bg-muted/30">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                                {(a.candidate?.name || "?").slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-semibold">{a.candidate?.name || "Unknown"}</p>
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <span className="font-mono">{a.tempLoginId}</span>
                                  <button
                                    type="button"
                                    title="Copy Temp ID"
                                    onClick={() => {
                                      navigator.clipboard.writeText(a.tempLoginId);
                                      toast.success("Temp ID copied");
                                    }}
                                    className="hover:text-foreground"
                                  >
                                    <Copy className="h-2.5 w-2.5" />
                                  </button>
                                  {a.candidate?.email && <span>· {a.candidate.email}</span>}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium">{a.title}</p>
                            <p className="text-[11px] text-muted-foreground">{a.template.name}</p>
                          </td>
                          <td className="px-3 py-2.5 text-[11px]">
                            <div>{new Date(a.availableFrom).toLocaleString()}</div>
                            <div className="text-muted-foreground">to {new Date(a.availableUntil).toLocaleString()}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium">{a.durationMinutes} min</div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                              {a.enableCamera && <Camera className="h-3 w-3 text-emerald-600" />}
                              {a.enableMicrophone && <Mic className="h-3 w-3 text-emerald-600" />}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant="outline" className={`text-[10px] ${ASSIGN_STATUS_STYLE[statusLabel] || ""}`}>
                              {statusLabel}
                            </Badge>
                            {a.latestAttempt && (
                              <div className="mt-1 text-[10px] font-medium">
                                {a.latestAttempt.finalScore}/{a.totalMarks} ({a.latestAttempt.percentage}%)
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            <Button
                              size="sm"
                              variant="default"
                              className="h-7 px-2 text-[10px]"
                              title="Issue new credentials & send invite email to candidate"
                              disabled={busyAssignId === a.id}
                              onClick={() => regenerateCredentials(a, true)}
                            >
                              {busyAssignId === a.id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Mail className="mr-1 h-3 w-3" />}
                              Email Creds
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px]"
                              title="Regenerate credentials (show only)"
                              disabled={busyAssignId === a.id}
                              onClick={() => regenerateCredentials(a, false)}
                            >
                              <KeyRound className="mr-1 h-3 w-3" /> New Creds
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px]"
                              title="Extend window & active deadline by 30 minutes"
                              onClick={() => extendAssignmentInstant(a)}
                            >
                              +30m
                            </Button>
                            {a.status !== "Cancelled" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[10px] text-destructive"
                                onClick={() => cancelAssignmentInstant(a)}
                              >
                                Cancel
                              </Button>
                            )}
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

        {/* EVALUATIONS & RESULTS */}
        <TabsContent value="evaluations" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search candidate, ref or template…"
                  value={evalQ}
                  onChange={(e) => setEvalQ(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select value={evalPassFilter} onValueChange={setEvalPassFilter}>
                <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Result Status</SelectItem>
                  <SelectItem value="Pending Evaluation">Pending Evaluation</SelectItem>
                  <SelectItem value="Pass">Pass</SelectItem>
                  <SelectItem value="Fail">Fail</SelectItem>
                </SelectContent>
              </Select>
              {(evalQ || evalPassFilter !== "all") && (
                <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setEvalQ(""); setEvalPassFilter("all"); }}>
                  <RotateCcw className="mr-1 h-3 w-3" /> Reset
                </Button>
              )}
            </div>
            <a href="/api/assessments/evaluations?format=xls">
              <Button variant="outline" size="sm"><Download className="mr-1.5 h-3.5 w-3.5" /> Export Excel (.xls)</Button>
            </a>
          </div>

          {compareRows.length >= 2 && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Side-by-Side Candidate Comparison ({compareRows.length})</CardTitle>
                  <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setCompareIds([])}>Clear</Button>
                </div>
              </CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-xs">
                  <thead className="border-y bg-background/70 text-left text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">Candidate</th>
                      <th className="px-3 py-2">Objective</th>
                      <th className="px-3 py-2">Descriptive</th>
                      <th className="px-3 py-2">Final Score</th>
                      <th className="px-3 py-2">Time Taken</th>
                      <th className="px-4 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-background">
                    {compareRows.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2 font-semibold">{c.candidate?.name || c.submissionRef}</td>
                        <td className="px-3 py-2 tabular-nums">{c.objectiveScore}</td>
                        <td className="px-3 py-2 tabular-nums">{c.descriptiveScore}</td>
                        <td className="px-3 py-2 font-bold tabular-nums">{c.finalScore}/{c.totalPossibleMarks} ({c.percentage}%)</td>
                        <td className="px-3 py-2 tabular-nums">{Math.max(1, Math.round(c.timeTakenSeconds / 60))} min</td>
                        <td className="px-4 py-2"><Badge variant="outline" className={`text-[10px] ${PASS_STYLE[c.passStatus] || ""}`}>{c.passStatus}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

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
                  {filteredAttempts.length === 0 ? (
                    <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No assessment submissions match your filters.</td></tr>
                  ) : (
                    filteredAttempts.map((a) => (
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
                          <Badge variant="outline" className={`text-[10px] ${PASS_STYLE[a.passStatus] || ""}`}>{a.passStatus}</Badge>
                          <div className="text-[10px] text-muted-foreground">{a.evaluationStatus}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-1">
                          <Button size="sm" variant="secondary" className="h-7 text-[10px]" onClick={() => setEvalAttempt(a)}>Review / Grade</Button>
                          <Button size="sm" variant="ghost" className="h-7 px-1.5" title="Print PDF Report" onClick={() => printResultPdf(a)}>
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

      {/* IMPROVED SEARCHABLE ASSIGN VIRTUAL INTERVIEW DIALOG */}
      <AssignVirtualInterviewDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        jobs={jobs}
        templates={templates}
        initialCandidates={EMPTY_CANDIDATES}
        prefillTemplate={prefillTpl}
        onAssigned={(created) => {
          setCredsModal(created);
          void load();
        }}
      />

      {/* IMPROVED CREDENTIALS & EMAIL STATUS MODAL */}
      <CredentialsRevealDialog items={credsModal} onClose={() => setCredsModal(null)} />

      {/* EVALUATE ATTEMPT DIALOG */}
      <Dialog open={Boolean(activeEvalAttempt)} onOpenChange={(o) => !o && setEvalAttempt(null)}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Evaluate: {activeEvalAttempt?.candidate?.name} ({activeEvalAttempt?.submissionRef})</DialogTitle>
            <DialogDescription>
              Score: {activeEvalAttempt?.finalScore}/{activeEvalAttempt?.totalPossibleMarks} ({activeEvalAttempt?.percentage}%) · {activeEvalAttempt?.passStatus} · {activeEvalAttempt?.evaluationStatus}
            </DialogDescription>
          </DialogHeader>
          {activeEvalAttempt && (() => {
            const currentAttempt = activeEvalAttempt;
            const snap = JSON.parse(currentAttempt.questionSnapshotJson || "[]") as { id: string; prompt: string; type: string; marks: number; correctAnswers: string[] }[];
            async function runEvalAction(
              busyKey: string,
              payload: Record<string, unknown>,
              successMsg: string,
              optimisticStatus?: string
            ) {
              const prevEval = queryClient.getQueryData<{ analytics: Record<string, number>; attempts: AttemptRow[] }>(evalKey);
              if (optimisticStatus) {
                setEvalAttempt((cur) => cur ? { ...cur, evaluationStatus: optimisticStatus } : cur);
                queryClient.setQueryData<{ analytics: Record<string, number>; attempts: AttemptRow[] }>(evalKey, (cur) =>
                  cur ? { ...cur, attempts: cur.attempts.map((x) => (x.id === currentAttempt.id ? { ...x, evaluationStatus: optimisticStatus } : x)) } : cur
                );
              }
              setEvalBusy(busyKey);
              try {
                await jfetch("/api/assessments/evaluations", { method: "PUT", body: JSON.stringify(payload) });
                toast.success(successMsg);
                void load();
              } catch (err) {
                if (prevEval) queryClient.setQueryData(evalKey, prevEval);
                toast.error(err instanceof Error ? err.message : "Evaluation update failed");
              } finally {
                setEvalBusy(null);
              }
            }
            return (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={evalBusy !== null}
                    onClick={() => runEvalAction("recalc", { attemptId: currentAttempt.id, action: "recalculate" }, "Recalculated")}
                  >
                    {evalBusy === "recalc" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                    Recalculate
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={evalBusy !== null}
                    onClick={() => runEvalAction("finalise", { attemptId: currentAttempt.id, action: "finalise" }, "Marked Final", "Final Result")}
                  >
                    {evalBusy === "finalise" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                    Finalise Result
                  </Button>
                  <Button
                    size="sm"
                    disabled={evalBusy !== null}
                    onClick={() => runEvalAction("publish", { attemptId: currentAttempt.id, action: "publish" }, "Published to candidate", "Published Result")}
                  >
                    {evalBusy === "publish" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                    Publish Result
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => printResultPdf(currentAttempt)}><Printer className="mr-1 h-3.5 w-3.5" /> PDF Report</Button>
                </div>

                <div className="space-y-2.5">
                  {snap.map((q, idx) => {
                    const ans = currentAttempt.answers.find((a) => a.questionId === q.id);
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
                            <Button
                              size="sm"
                              className="h-7 text-xs"
                              disabled={evalBusy !== null}
                              onClick={() => runEvalAction(
                                ans.id,
                                { attemptId: currentAttempt.id, answerId: ans.id, action: "grade_answer", marksAwarded: gInput.marks, evaluatorComment: gInput.comment, reason: "Manual descriptive evaluation" },
                                "Marks saved & audited"
                              )}
                            >
                              {evalBusy === ans.id ? "Saving…" : "Save Marks"}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {currentAttempt.activityLogs.length > 0 && (
                  <div className="rounded-lg border p-3">
                    <p className="mb-1.5 font-semibold">Technical Activity Events ({currentAttempt.activityLogs.length})</p>
                    <div className="max-h-32 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                      {currentAttempt.activityLogs.map((l) => (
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
    </MotionPage>
  );
}
