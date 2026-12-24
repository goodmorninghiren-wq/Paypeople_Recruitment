"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MessageSquareQuote,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { TableSkeleton } from "@/components/design/skeletons";
import { PaginationBar } from "@/components/pagination-bar";
import { apiClient, Application, Interview, OrgUser, SessionUser } from "@/lib/client";
import { FEEDBACK_RECOMMENDATIONS, INTERVIEW_STATUS_STYLES, INTERVIEW_TYPES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

function datePlusDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export function InterviewsView({
  user,
  onNavigate,
  quickCreate,
}: {
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
  quickCreate?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(Boolean(quickCreate));
  const [appSearch, setAppSearch] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [submittingFb, setSubmittingFb] = useState(false);

  const [fbItem, setFbItem] = useState<Interview | null>(null);
  const [rescheduleItem, setRescheduleItem] = useState<Interview | null>(null);
  const [form, setForm] = useState({
    applicationId: "",
    interviewType: "Technical",
    roundName: "Technical Round 1",
    interviewerId: "",
    interviewer: "",
    interviewerEmail: "",
    date: datePlusDays(1),
    time: "11:00",
    durationMinutes: 45,
    location: "Online (Google Meet)",
    meetingLink: "",
    instructions: "",
    sendInvite: false,
  });
  const [fbForm, setFbForm] = useState({
    technicalScore: 4, communicationScore: 4, problemSolvingScore: 4, experienceScore: 4, skillsScore: 4,
    strengths: "", weaknesses: "", comments: "", recommendation: "Recommended",
  });
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("upcoming");
  const [typeFilter, setTypeFilter] = useState("all");
  const [interviewerFilter, setInterviewerFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), q ? 200 : 0);
    return () => clearTimeout(t);
  }, [q]);

  const interviewsQueryKey = [
    "interviews",
    user.organizationId,
    { q: debouncedQ, statusFilter, typeFilter, interviewerFilter, dateFrom, dateTo, page, pageSize },
  ] as const;

  type InterviewPageData = {
    items: Interview[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    interviewers: string[];
  };

  const interviewsQuery = useQuery<InterviewPageData>({
    queryKey: interviewsQueryKey,
    queryFn: () =>
      apiClient.listInterviewsPage({
        q: debouncedQ || undefined,
        status: statusFilter,
        type: typeFilter === "all" ? undefined : typeFilter,
        interviewer: interviewerFilter === "all" ? undefined : interviewerFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  // Lazy-load compact applications & team users only when Schedule modal is opened
  const appsQuery = useQuery<Application[]>({
    queryKey: ["applications", user.organizationId, "compact-picker"],
    queryFn: () => apiClient.listApplications({ compact: true }),
    enabled: open,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  });
  const usersQuery = useQuery<OrgUser[]>({
    queryKey: ["org-users", user.organizationId],
    queryFn: () => apiClient.listUsers(),
    enabled: open,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  const items = interviewsQuery.data?.items ?? [];
  const total = interviewsQuery.data?.total ?? 0;
  const totalPages = interviewsQuery.data?.totalPages ?? 1;
  const serverInterviewers = interviewsQuery.data?.interviewers ?? [];
  const apps = appsQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const loading = interviewsQuery.isLoading;
  const refreshing = interviewsQuery.isFetching;
  const loadError = interviewsQuery.isError
    ? interviewsQuery.error instanceof Error
      ? interviewsQuery.error.message
      : "Failed to load interviews"
    : null;

  const filteredApps = useMemo(() => {
    const needle = appSearch.trim().toLowerCase();
    const list = apps.filter((a) => {
      if (!needle) return true;
      return (
        (a.candidate?.name || "").toLowerCase().includes(needle) ||
        (a.candidate?.email || "").toLowerCase().includes(needle) ||
        (a.candidate?.candidateCode || "").toLowerCase().includes(needle) ||
        (a.job?.title || "").toLowerCase().includes(needle) ||
        a.stage.toLowerCase().includes(needle)
      );
    });
    return list.slice(0, 50);
  }, [apps, appSearch]);

  const selectedApp = useMemo(() => apps.find((a) => a.id === form.applicationId) || null, [apps, form.applicationId]);

  async function schedule(e: React.FormEvent) {
    e.preventDefault();
    if (!form.applicationId || !form.interviewer.trim() || scheduling) return;
    setScheduling(true);
    try {
      const created = await apiClient.createInterview(form);
      queryClient.setQueryData<InterviewPageData>(interviewsQueryKey, (cur) =>
        cur ? { ...cur, items: [created, ...cur.items], total: cur.total + 1 } : cur
      );
      setOpen(false);
      setAppSearch("");
      toast.success(
        created.meetingLink
          ? form.sendInvite
            ? "Interview scheduled, Google Meet ready & invite queued!"
            : "Interview scheduled & Google Meet ready!"
          : form.sendInvite
            ? "Interview scheduled! Invite queued."
            : "Interview scheduled!"
      );
      void queryClient.invalidateQueries({ queryKey: ["interviews"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to schedule");
    } finally {
      setScheduling(false);
    }
  }

  async function cancelInterviewInstant(i: Interview) {
    const prev = queryClient.getQueryData<InterviewPageData>(interviewsQueryKey);
    // 0ms optimistic cache update
    queryClient.setQueryData<InterviewPageData>(interviewsQueryKey, (cur) => {
      if (!cur) return cur;
      const nextItems =
        statusFilter === "upcoming"
          ? cur.items.filter((x) => x.id !== i.id)
          : cur.items.map((x) => (x.id === i.id ? { ...x, status: "Cancelled" } : x));
      return {
        ...cur,
        items: nextItems,
        total: statusFilter === "upcoming" ? Math.max(0, cur.total - 1) : cur.total,
      };
    });
    toast.success("Interview cancelled");
    try {
      await apiClient.updateInterview(i.id, { status: "Cancelled" });
      void queryClient.invalidateQueries({ queryKey: ["interviews"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      if (prev) queryClient.setQueryData(interviewsQueryKey, prev);
      toast.error(err instanceof Error ? err.message : "Could not cancel interview");
    }
  }

  async function rescheduleInstant() {
    if (!rescheduleItem || rescheduling) return;
    const target = rescheduleItem;
    const prev = queryClient.getQueryData<InterviewPageData>(interviewsQueryKey);
    setRescheduling(true);
    // 0ms optimistic update + immediate modal close
    queryClient.setQueryData<InterviewPageData>(interviewsQueryKey, (cur) =>
      cur
        ? {
            ...cur,
            items: cur.items.map((x) => (x.id === target.id ? { ...x, date: newDate, time: newTime, status: "Rescheduled" } : x)),
          }
        : cur
    );
    setRescheduleItem(null);
    toast.success("Interview rescheduled");
    try {
      await apiClient.updateInterview(target.id, { date: newDate, time: newTime });
      void queryClient.invalidateQueries({ queryKey: ["interviews"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      if (prev) queryClient.setQueryData(interviewsQueryKey, prev);
      toast.error(err instanceof Error ? err.message : "Reschedule failed");
    } finally {
      setRescheduling(false);
    }
  }

  const interviewerNames = serverInterviewers.length > 0 ? serverInterviewers : [...new Set(items.map((i) => i.interviewer).filter(Boolean))].sort();
  const filteredItems = items;

  const resetInterviewFilters = () => {
    setQ("");
    setDebouncedQ("");
    setStatusFilter("upcoming");
    setTypeFilter("all");
    setInterviewerFilter("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Interview Calendar"
        description={`${total.toLocaleString()} matching interviews${statusFilter === "upcoming" ? " (default: Upcoming)" : ""} · Google Meet sync & instant scheduling.`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => interviewsQuery.refetch()}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
            </Button>
            {user.role !== "INTERVIEWER" && (
              <Button className="bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={() => setOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Schedule Interview
              </Button>
            )}
          </>
        }
      />

      <FilterBar className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input data-search="true" placeholder="Search candidate, job, round… (/)" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="h-8 pl-8 text-xs" />
          </div>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="upcoming">Upcoming (Scheduled)</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Scheduled">Scheduled</SelectItem>
              <SelectItem value="Rescheduled">Rescheduled</SelectItem>
              <SelectItem value="Completed">Completed</SelectItem>
              <SelectItem value="Cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {INTERVIEW_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={interviewerFilter} onValueChange={(v) => { setInterviewerFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Interviewer" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Interviewers</SelectItem>
              {interviewerNames.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="h-8 w-36 text-xs" aria-label="From date" />
          <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="h-8 w-36 text-xs" aria-label="To date" />
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={resetInterviewFilters}>
            <RotateCcw className="mr-1 h-3 w-3" /> Reset
          </Button>
      </FilterBar>

      {loading && items.length === 0 ? (
        <TableSkeleton rows={6} cols={7} />
      ) : loadError && items.length === 0 ? (
        <ErrorState title="Could not load interview calendar" message={loadError} onRetry={() => interviewsQuery.refetch()} />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No interviews match the selected filters"
          description="Schedule a new panel interview or switch the status filter above."
          action={
            <Button size="sm" variant="outline" onClick={resetInterviewFilters}>Reset Filters</Button>
          }
        />
      ) : (
      <Card className="pp-card overflow-hidden">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Date &amp; Time</th>
                <th className="px-3 py-2.5 font-medium">Candidate &amp; Position</th>
                <th className="px-3 py-2.5 font-medium">Round / Type</th>
                <th className="px-3 py-2.5 font-medium">Interviewer</th>
                <th className="px-3 py-2.5 font-medium">Meet / Sync</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredItems.map((i) => (
                  <tr key={i.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 text-xs">
                      <div className="font-semibold">{i.date}</div>
                      <div className="text-muted-foreground">{i.time} ({i.durationMinutes}m)</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <button
                        onMouseEnter={() => {
                          const cid = i.application?.candidate.id;
                          if (cid) {
                            void queryClient.prefetchQuery({
                              queryKey: ["candidate-detail", user.organizationId, cid],
                              queryFn: () => apiClient.getCandidate(cid),
                              staleTime: 2 * 60_000,
                            });
                          }
                        }}
                        onClick={() => i.application && onNavigate({ view: "candidate-detail", candidateId: i.application.candidate.id })}
                        className="font-semibold hover:text-primary hover:underline text-left"
                      >
                        {i.application?.candidate.name}
                      </button>
                      <div className="text-muted-foreground">{i.application?.job.title}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="font-medium">{i.roundName}</div>
                      <Badge variant="secondary" className="text-[10px]">{i.interviewType}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{i.interviewer}</td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="flex flex-col gap-1">
                        {i.meetingLink ? (
                          <a href={i.meetingLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                            <Video className="h-3 w-3" /> Join Meet <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">{i.location || "Online"}</span>
                        )}
                        <span className="text-[10px] text-muted-foreground">
                          {i.googleCalendarSynced ? "✓ Calendar Synced" : "Local schedule"}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className={`text-[10px] ${INTERVIEW_STATUS_STYLES[i.status] || ""}`}>{i.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setFbItem(i)}>
                          <MessageSquareQuote className="mr-1 h-3 w-3" /> Feedback
                        </Button>
                        {user.role !== "INTERVIEWER" && i.status !== "Cancelled" && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              title="Reschedule"
                              onClick={() => {
                                setRescheduleItem(i);
                                setNewDate(i.date);
                                setNewTime(i.time);
                              }}
                            >
                              <RefreshCw className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-destructive"
                              title="Cancel Interview"
                              onClick={() => cancelInterviewInstant(i)}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
            label="interviews"
          />
        </CardContent>
      </Card>
      )}

      {/* IMPROVED SEARCHABLE SCHEDULE INTERVIEW DIALOG */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <CalendarDays className="h-5 w-5 text-primary" /> Schedule Interview
            </DialogTitle>
            <DialogDescription>
              Search and select a candidate application, set timing &amp; interviewer, and auto-create Google Meet + email invitation.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={schedule} className="space-y-4 text-xs">
            {/* 1. SEARCHABLE CANDIDATE & APPLICATION PICKER */}
            <div className="space-y-2 rounded-xl border bg-muted/20 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  1. Search &amp; Select Candidate Application *
                </span>
                <span className="text-[10px] text-muted-foreground">{apps.length} total applications</span>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Search candidate by name, email, code, position or stage…"
                  className="h-8 bg-background pl-8 text-xs"
                />
              </div>

              {selectedApp && (
                <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-3 py-2">
                  <div>
                    <p className="font-semibold">{selectedApp.candidate?.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {selectedApp.candidate?.email} · {selectedApp.job?.title} ({selectedApp.stage})
                    </p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                </div>
              )}

              <div className="max-h-40 divide-y overflow-y-auto rounded-lg border bg-background">
                {filteredApps.length === 0 ? (
                  <p className="p-4 text-center text-muted-foreground">No applications match &ldquo;{appSearch}&rdquo;.</p>
                ) : (
                  filteredApps.map((a) => {
                    const active = form.applicationId === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, applicationId: a.id }))}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                          active ? "bg-primary/10 font-medium" : "hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                            {(a.candidate?.name || "?").slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{a.candidate?.name}</p>
                            <p className="truncate text-[10px] text-muted-foreground">
                              {a.job?.title} · {a.candidate?.email || "No email"}
                            </p>
                          </div>
                        </div>
                        <Badge variant="outline" className="shrink-0 text-[9px]">{a.stage}</Badge>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* 2. ROUND, INTERVIEWER & TIMING */}
            <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary" /> 2. Round, Interviewer &amp; Timing
                </span>
                <div className="flex flex-wrap gap-1">
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setForm((f) => ({ ...f, date: datePlusDays(0), time: "16:30" }))}>
                    Today 4:30 PM
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setForm((f) => ({ ...f, date: datePlusDays(1), time: "11:00" }))}>
                    Tomorrow 11 AM
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setForm((f) => ({ ...f, date: datePlusDays(1), time: "15:00" }))}>
                    Tomorrow 3 PM
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Interview Type</Label>
                  <Select value={form.interviewType} onValueChange={(v) => setForm({ ...form, interviewType: v, roundName: `${v} Round` })}>
                    <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>{INTERVIEW_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Round Name</Label>
                  <Input className="bg-background" value={form.roundName} onChange={(e) => setForm({ ...form, roundName: e.target.value })} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="flex items-center gap-1"><UserCheck className="h-3 w-3" /> Pick Team Interviewer</Label>
                  <Select
                    value={form.interviewerId || "custom"}
                    onValueChange={(v) => {
                      if (v === "custom") {
                        setForm({ ...form, interviewerId: "" });
                        return;
                      }
                      const u = users.find((x) => x.id === v);
                      if (u) setForm({ ...form, interviewerId: u.id, interviewer: u.name, interviewerEmail: u.email });
                    }}
                  >
                    <SelectTrigger className="bg-background"><SelectValue placeholder="Choose user" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="custom">Custom / External</SelectItem>
                      {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.role.replace(/_/g, " ")})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Interviewer Name *</Label>
                  <Input className="bg-background" value={form.interviewer} onChange={(e) => setForm({ ...form, interviewer: e.target.value })} placeholder="e.g. CA Hiren Soni" required />
                </div>
                <div className="space-y-1">
                  <Label>Interviewer Email</Label>
                  <Input type="email" className="bg-background" value={form.interviewerEmail} onChange={(e) => setForm({ ...form, interviewerEmail: e.target.value })} placeholder="partner@firm.com" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1"><Label>Date *</Label><Input type="date" className="bg-background" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></div>
                <div className="space-y-1"><Label>Time *</Label><Input type="time" className="bg-background" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required /></div>
                <div className="space-y-1">
                  <Label>Duration (min)</Label>
                  <Select value={String(form.durationMinutes)} onValueChange={(v) => setForm({ ...form, durationMinutes: Number(v) })}>
                    <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="30">30 minutes</SelectItem>
                      <SelectItem value="45">45 minutes</SelectItem>
                      <SelectItem value="60">60 minutes</SelectItem>
                      <SelectItem value="90">90 minutes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Location / Mode</Label>
                  <Input className="bg-background" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                </div>
              </div>
            </div>

            {/* 3. MEETING LINK, INSTRUCTIONS & EMAIL */}
            <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
              <div className="space-y-1">
                <Label>Online Meeting Link (optional — auto-created when Google Meet is connected)</Label>
                <Input className="bg-background" placeholder="Leave blank for automatic Google Meet link" value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Instructions for Candidate / Panel</Label>
                <Textarea rows={2} className="bg-background" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Topics to prepare, documents or GST portal samples to keep ready…" />
              </div>
              <label className="flex items-center justify-between rounded-lg border bg-background px-3 py-2">
                <span className="flex items-center gap-2 font-medium">
                  <Mail className="h-4 w-4 text-primary" /> Email invitation &amp; Meet link to candidate automatically
                </span>
                <Switch checked={form.sendInvite} onCheckedChange={(v) => setForm({ ...form, sendInvite: v })} />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={scheduling || !form.applicationId || !form.interviewer.trim()}>
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                {scheduling ? "Scheduling…" : "Schedule Interview"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reschedule Dialog */}
      <Dialog open={Boolean(rescheduleItem)} onOpenChange={(o) => !o && setRescheduleItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule Interview</DialogTitle>
            <DialogDescription>Updates existing Google Calendar event without creating duplicates.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>New Date</Label><Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} /></div>
            <div className="space-y-1"><Label>New Time</Label><Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRescheduleItem(null)}>Cancel</Button>
            <Button disabled={rescheduling} onClick={rescheduleInstant}>
              {rescheduling ? "Updating…" : "Update Schedule"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Feedback Submission Dialog */}
      <Dialog open={Boolean(fbItem)} onOpenChange={(o) => !o && setFbItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Submit Interview Feedback</DialogTitle>
            <DialogDescription>{fbItem?.application?.candidate.name} · {fbItem?.roundName}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
            {[
              ["technicalScore", "Technical (1-5)"],
              ["communicationScore", "Communication (1-5)"],
              ["problemSolvingScore", "Problem Solving"],
              ["experienceScore", "Experience (1-5)"],
              ["skillsScore", "Relevant Skills"],
            ].map(([k, label]) => (
              <div key={k} className="space-y-1">
                <Label className="text-[11px]">{label}</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={fbForm[k as keyof typeof fbForm] as number}
                  onChange={(e) => setFbForm({ ...fbForm, [k]: Number(e.target.value) })}
                />
              </div>
            ))}
            <div className="space-y-1">
              <Label className="text-[11px]">Recommendation</Label>
              <Select value={fbForm.recommendation} onValueChange={(v) => setFbForm({ ...fbForm, recommendation: v })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{FEEDBACK_RECOMMENDATIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <div><Label className="text-xs">Strengths</Label><Textarea rows={2} value={fbForm.strengths} onChange={(e) => setFbForm({ ...fbForm, strengths: e.target.value })} /></div>
            <div><Label className="text-xs">Weaknesses / Concerns</Label><Textarea rows={2} value={fbForm.weaknesses} onChange={(e) => setFbForm({ ...fbForm, weaknesses: e.target.value })} /></div>
            <div><Label className="text-xs">Comments</Label><Textarea rows={2} value={fbForm.comments} onChange={(e) => setFbForm({ ...fbForm, comments: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFbItem(null)}>Cancel</Button>
            <Button
              disabled={submittingFb}
              onClick={async () => {
                if (!fbItem || submittingFb) return;
                setSubmittingFb(true);
                try {
                  await apiClient.submitFeedback({ interviewId: fbItem.id, ...fbForm });
                  toast.success("Interview feedback recorded");
                  setFbItem(null);
                  void queryClient.invalidateQueries({ queryKey: ["interviews"] });
                  void queryClient.invalidateQueries({ queryKey: ["feedback"] });
                  void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed to submit feedback");
                } finally {
                  setSubmittingFb(false);
                }
              }}
            >
              {submittingFb ? "Submitting…" : "Submit Feedback"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </MotionPage>
  );
}
