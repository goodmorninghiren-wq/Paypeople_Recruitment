"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ExternalLink, MessageSquareQuote, Plus, RefreshCw, Search, Video, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PaginationBar } from "@/components/pagination-bar";
import { apiClient, Application, Interview, OrgUser, SessionUser } from "@/lib/client";
import { FEEDBACK_RECOMMENDATIONS, INTERVIEW_STATUS_STYLES, INTERVIEW_TYPES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

export function InterviewsView({
  user,
  onNavigate,
  quickCreate,
}: {
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
  quickCreate?: boolean;
}) {
  const [items, setItems] = useState<Interview[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [users, setUsers] = useState<OrgUser[]>([]);
  const [open, setOpen] = useState(Boolean(quickCreate));
  const [fbItem, setFbItem] = useState<Interview | null>(null);
  const [rescheduleItem, setRescheduleItem] = useState<Interview | null>(null);
  const [form, setForm] = useState({
    applicationId: "",
    interviewType: "Technical",
    roundName: "Technical Round 1",
    interviewerId: "",
    interviewer: "",
    interviewerEmail: "",
    date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    time: "11:00",
    durationMinutes: 45,
    location: "Online",
    meetingLink: "",
    instructions: "",
    sendInvite: true,
  });
  const [fbForm, setFbForm] = useState({
    technicalScore: 4, communicationScore: 4, problemSolvingScore: 4, experienceScore: 4, skillsScore: 4,
    strengths: "", weaknesses: "", comments: "", recommendation: "Recommended",
  });
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("upcoming");
  const [typeFilter, setTypeFilter] = useState("all");
  const [interviewerFilter, setInterviewerFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [serverInterviewers, setServerInterviewers] = useState<string[]>([]);

  async function load(targetPage = page, targetSize = pageSize) {
    const res = await apiClient.listInterviewsPage({
      q: q.trim() || undefined,
      status: statusFilter,
      type: typeFilter === "all" ? undefined : typeFilter,
      interviewer: interviewerFilter === "all" ? undefined : interviewerFilter,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page: targetPage,
      pageSize: targetSize,
    });
    setItems(res.items);
    setTotal(res.total);
    setTotalPages(res.totalPages);
    setServerInterviewers(res.interviewers);
  }
  useEffect(() => {
    Promise.all([apiClient.listApplications(), apiClient.listUsers()]).then(([a, u]) => {
      setApps(a);
      setUsers(u);
    });
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      load(page, pageSize);
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, statusFilter, typeFilter, interviewerFilter, dateFrom, dateTo, page, pageSize]);

  async function schedule(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.createInterview(form);
      toast.success("Interview scheduled (Calendar invite queued/synced)");
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to schedule");
    }
  }

  const interviewerNames = serverInterviewers.length > 0 ? serverInterviewers : [...new Set(items.map((i) => i.interviewer).filter(Boolean))].sort();
  const filteredItems = items;

  const resetInterviewFilters = () => {
    setQ("");
    setStatusFilter("upcoming");
    setTypeFilter("all");
    setInterviewerFilter("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interview Calendar</h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{total.toLocaleString()}</span> matching interviews
            {statusFilter === "upcoming" ? " (default: Upcoming)" : ""} · Server-paginated for 200+ scale.
          </p>
        </div>
        {user.role !== "INTERVIEWER" && (
          <Button onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Schedule Interview</Button>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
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
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={resetInterviewFilters}>Reset</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Date & Time</th>
                <th className="px-3 py-2.5 font-medium">Candidate & Position</th>
                <th className="px-3 py-2.5 font-medium">Round / Type</th>
                <th className="px-3 py-2.5 font-medium">Interviewer</th>
                <th className="px-3 py-2.5 font-medium">Meet / Sync</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredItems.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">No interviews match the selected filters.</td></tr>
              ) : (
                filteredItems.map((i) => (
                  <tr key={i.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 text-xs">
                      <div className="font-semibold">{i.date}</div>
                      <div className="text-muted-foreground">{i.time} ({i.durationMinutes}m)</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <button
                        onClick={() => i.application && onNavigate({ view: "candidate-detail", candidateId: i.application.candidate.id })}
                        className="font-medium hover:text-primary hover:underline"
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
                              title="Cancel"
                              onClick={async () => {
                                await apiClient.updateInterview(i.id, { status: "Cancelled" });
                                toast.success("Interview cancelled");
                                load();
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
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

      {/* Schedule Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" /> Schedule Interview</DialogTitle>
            <DialogDescription>Creates Google Calendar & Meet link automatically when Google OAuth is connected.</DialogDescription>
          </DialogHeader>
          <form onSubmit={schedule} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1">
              <Label>Candidate & Position *</Label>
              <Select value={form.applicationId} onValueChange={(v) => setForm({ ...form, applicationId: v })}>
                <SelectTrigger><SelectValue placeholder="Select application" /></SelectTrigger>
                <SelectContent>
                  {apps.map((a) => <SelectItem key={a.id} value={a.id}>{a.candidate?.name} — {a.job?.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Interview Type</Label>
              <Select value={form.interviewType} onValueChange={(v) => setForm({ ...form, interviewType: v, roundName: `${v} Interview` })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{INTERVIEW_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Round Name</Label><Input value={form.roundName} onChange={(e) => setForm({ ...form, roundName: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1">
              <Label>Interviewer *</Label>
              <Select
                value={form.interviewerId || "custom"}
                onValueChange={(v) => {
                  const u = users.find((x) => x.id === v);
                  if (u) setForm({ ...form, interviewerId: u.id, interviewer: u.name, interviewerEmail: u.email });
                }}
              >
                <SelectTrigger><SelectValue placeholder="Pick team member" /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.role.replace(/_/g, " ")})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Date *</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></div>
            <div className="space-y-1"><Label>Time *</Label><Input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required /></div>
            <div className="space-y-1"><Label>Duration (min)</Label><Input type="number" min={15} value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} /></div>
            <div className="space-y-1"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Online Meeting Link (optional)</Label><Input placeholder="Auto-generated if Google Meet is connected" value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Instructions</Label><Textarea rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={!form.applicationId || !form.interviewer}>Schedule Interview</Button>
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
            <Button
              onClick={async () => {
                if (!rescheduleItem) return;
                await apiClient.updateInterview(rescheduleItem.id, { date: newDate, time: newTime });
                toast.success("Interview rescheduled");
                setRescheduleItem(null);
                load();
              }}
            >
              Update Schedule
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
              onClick={async () => {
                if (!fbItem) return;
                await apiClient.submitFeedback({ interviewId: fbItem.id, ...fbForm });
                toast.success("Interview feedback recorded");
                setFbItem(null);
                load();
              }}
            >
              Submit Feedback
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
