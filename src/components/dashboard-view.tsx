"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  Briefcase,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileBadge2,
  Filter,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  UserCheck,
  UserMinus,
  Users,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient, DashboardData, SessionUser } from "@/lib/client";
import { APPLICATION_STATUSES, CANDIDATE_SOURCES, STAGE_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

const PIE_COLORS = ["#06a2f5", "#0fe4a5", "#6366f1", "#f59e0b", "#ec4899", "#14b8a6", "#64748b", "#ef4444"];

export function DashboardView({
  user,
  onNavigate,
}: {
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    from: "",
    to: "",
    department: "",
    jobId: "",
    recruiterId: "",
    source: "",
    status: "",
  });

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.dashboard(
        Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v || undefined]))
      );
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const s = data?.stats;

  const kpis = s
    ? [
        { label: "Total Candidates", value: s.totalCandidates, icon: Users, tone: "text-sky-600", nav: { view: "candidates" } as NavState },
        { label: "New Applications", value: s.newApplications, icon: Briefcase, tone: "text-blue-600", nav: { view: "applications" } as NavState },
        { label: "Active Openings", value: s.activeJobOpenings, icon: Briefcase, tone: "text-emerald-600", nav: { view: "jobs" } as NavState },
        { label: "Under Screening", value: s.underScreening, icon: Filter, tone: "text-sky-600", nav: { view: "pipeline" } as NavState },
        { label: "Shortlisted", value: s.shortlisted, icon: UserCheck, tone: "text-indigo-600", nav: { view: "pipeline" } as NavState },
        { label: "Interviews Scheduled", value: s.interviewsScheduled, icon: CalendarClock, tone: "text-violet-600", nav: { view: "interviews" } as NavState },
        { label: "Interviews Completed", value: s.interviewsCompleted, icon: CalendarCheck2, tone: "text-emerald-600", nav: { view: "feedback" } as NavState },
        { label: "Selected", value: s.selectedCandidates, icon: UserCheck, tone: "text-cyan-600", nav: { view: "offers" } as NavState },
        { label: "Offers Released", value: s.offersReleased, icon: FileBadge2, tone: "text-teal-600", nav: { view: "offers" } as NavState },
        { label: "Offers Accepted", value: s.offersAccepted, icon: CheckCircle2, tone: "text-emerald-600", nav: { view: "joining" } as NavState },
        { label: "Candidates Joined", value: s.candidatesJoined, icon: CheckCircle2, tone: "text-emerald-700", nav: { view: "joining" } as NavState },
        { label: "Rejected", value: s.rejectedCandidates, icon: UserX, tone: "text-red-600", nav: { view: "applications" } as NavState },
        { label: "On Hold", value: s.onHoldCandidates, icon: PauseCircle, tone: "text-amber-600", nav: { view: "pipeline" } as NavState },
        { label: "Dropouts / DNJ", value: s.candidateDropouts, icon: UserMinus, tone: "text-rose-600", nav: { view: "joining" } as NavState },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Recruitment Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {user.organizationName} · Live hiring funnel, conversions & pipeline overview
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "jobs", quickCreate: true })}>
            + Job
          </Button>
          <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "candidates", quickCreate: true })}>
            + Candidate
          </Button>
          <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "interviews", quickCreate: true })}>
            + Interview
          </Button>
          <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "assessments" })}>
            Assessments
          </Button>
          <Button variant="outline" size="sm" onClick={load} title="Refresh live metrics">
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button size="sm" onClick={() => onNavigate({ view: "pipeline" })}>
            Open Pipeline <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Filters bar */}
      <Card>
        <CardContent className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 lg:grid-cols-6">
          <Input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            aria-label="Date from"
            className="h-8 text-xs"
          />
          <Input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            aria-label="Date to"
            className="h-8 text-xs"
          />
          <Select value={filters.department || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, department: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {data?.filters.departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.jobId || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, jobId: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Position" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Positions</SelectItem>
              {data?.filters.jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.source || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, source: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              {CANDIDATE_SOURCES.map((src) => <SelectItem key={src} value={src}>{src}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.status || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, status: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {APPLICATION_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
            </SelectContent>
          </Select>
          {activeFilterCount > 0 && (
            <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-3 lg:col-span-6">
              <span className="text-[11px] text-muted-foreground">{activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""} active</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setFilters({ from: "", to: "", department: "", jobId: "", recruiterId: "", source: "", status: "" })}
              >
                <RotateCcw className="mr-1 h-3 w-3" /> Reset Filters
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ratio Highlights */}
      {s && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Interview Conversion</p>
              <p className="mt-1 text-2xl font-bold text-primary">{s.interviewConversionRatio}%</p>
            </CardContent>
          </Card>
          <Card className="border-cyan-500/20 bg-gradient-to-br from-cyan-500/5 to-transparent">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Selection Ratio</p>
              <p className="mt-1 text-2xl font-bold text-cyan-600 dark:text-cyan-400">{s.selectionRatio}%</p>
            </CardContent>
          </Card>
          <Card className="border-emerald-500/20 bg-gradient-to-br from-emerald-500/5 to-transparent">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Offer Acceptance Ratio</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">{s.offerAcceptanceRatio}%</p>
            </CardContent>
          </Card>
          <Card className="border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-transparent">
            <CardContent className="p-4">
              <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><Clock className="h-3.5 w-3.5" /> Avg. Time to Hire</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                {s.avgTimeToHire > 0 ? `${s.avgTimeToHire} days` : "—"}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 14 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {loading
          ? Array.from({ length: 14 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)
          : kpis.map((k) => {
              const Icon = k.icon;
              return (
                <button
                  key={k.label}
                  onClick={() => onNavigate(k.nav)}
                  className="rounded-xl border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center justify-between">
                    <Icon className={`h-4 w-4 ${k.tone}`} />
                    <span className="text-xl font-bold tabular-nums">{k.value}</span>
                  </div>
                  <p className="mt-2 truncate text-[11px] font-medium text-muted-foreground">{k.label}</p>
                </button>
              );
            })}
      </div>

      {/* Charts Grid */}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Monthly Applications</CardTitle>
              <CardDescription className="text-xs">Last 6 months inflow</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.monthlyApplications}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="month" fontSize={11} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#06a2f5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recruitment Funnel</CardTitle>
              <CardDescription className="text-xs">Stage progression from application to joining</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.funnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis type="number" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" fontSize={11} width={72} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0fe4a5" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Position-Wise Applications</CardTitle>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.positionWise}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="position" fontSize={10} tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 14)}…` : v)} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Source-Wise Applications</CardTitle>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.charts.sourceWise} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={48} outerRadius={80} paddingAngle={2}>
                    {data.charts.sourceWise.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recruiter Performance + Recent Activity */}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recruiter-Wise Performance</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-y bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Recruiter</th>
                    <th className="px-3 py-2 font-medium">Jobs</th>
                    <th className="px-3 py-2 font-medium">Applications</th>
                    <th className="px-4 py-2 font-medium">Hires</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.charts.recruiterPerformance.map((r) => (
                    <tr key={r.recruiter} className="hover:bg-muted/30">
                      <td className="px-4 py-2 font-medium">{r.recruiter}</td>
                      <td className="px-3 py-2 tabular-nums">{r.jobs}</td>
                      <td className="px-3 py-2 tabular-nums">{r.applications}</td>
                      <td className="px-4 py-2 font-semibold text-emerald-600 tabular-nums">{r.hires}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recent Pipeline Activity</CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {data.recentActivity.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No pipeline movements yet.</p>
              ) : (
                data.recentActivity.slice(0, 7).map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {a.candidate} <span className="font-normal text-muted-foreground">· {a.job}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {a.previousStage ? `${a.previousStage} → ` : ""}
                        <span className="font-medium text-foreground">{a.newStage}</span>
                        {a.changedByName ? ` · by ${a.changedByName}` : ""}
                      </p>
                    </div>
                    <Badge variant="outline" className={`shrink-0 text-[10px] ${STAGE_STYLES[a.newStage] || ""}`}>
                      {a.newStage}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
