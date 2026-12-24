"use client";

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, Mail, Search, Send, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { CardsSkeleton } from "@/components/design/skeletons";
import { apiClient, JoiningRecord, SessionUser } from "@/lib/client";
import { JOINING_STATUSES, JOINING_STATUS_STYLES, TRANSFER_STATUS_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

type CheckItem = { label: string; completed: boolean; required: boolean };

export function JoiningView({ user, onNavigate }: { user: SessionUser; onNavigate: (nav: NavState) => void }) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [signedFilter, setSignedFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sendingId, setSendingId] = useState<string | null>(null);

  const joiningKey = ["joining", user.organizationId] as const;
  const joiningQuery = useQuery<JoiningRecord[]>({
    queryKey: joiningKey,
    queryFn: () => apiClient.listJoining(),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  const items = joiningQuery.data ?? [];
  const loading = joiningQuery.isLoading;
  const loadError = joiningQuery.isError
    ? joiningQuery.error instanceof Error
      ? joiningQuery.error.message
      : "Failed to load joining records"
    : null;

  const depts = [...new Set(items.map((j) => j.department).filter(Boolean))].sort();
  const filtered = items.filter((j) => {
    if (statusFilter === "in_progress" && ["Joined", "Did Not Join"].includes(j.status)) return false;
    if (statusFilter !== "all" && statusFilter !== "in_progress" && j.status !== statusFilter) return false;
    if (deptFilter !== "all" && j.department !== deptFilter) return false;
    if (signedFilter === "yes" && !j.signedOfferReceived) return false;
    if (signedFilter === "no" && j.signedOfferReceived) return false;
    if (dateFrom && (!j.confirmedJoiningDate || j.confirmedJoiningDate < dateFrom)) return false;
    if (dateTo && (!j.confirmedJoiningDate || j.confirmedJoiningDate > dateTo)) return false;
    if (q.trim()) {
      const needle = q.toLowerCase();
      if (
        !(j.candidate?.name || "").toLowerCase().includes(needle) &&
        !j.offeredDesignation.toLowerCase().includes(needle) &&
        !j.department.toLowerCase().includes(needle)
      ) return false;
    }
    return true;
  });

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Joining Formalities"
        description={`Showing ${filtered.length} of ${items.length} joining records · Document checklist & Employee Management API transfer.`}
        actions={
          <a href="/api/integrations/ems/export?format=xls">
            <Button variant="outline" size="sm"><Download className="mr-1.5 h-3.5 w-3.5" /> Export Joined (Excel)</Button>
          </a>
        }
      />

      <FilterBar className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input data-search="true" placeholder="Search candidate, designation… (/)" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 pl-8 text-xs" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-48 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="in_progress">Pending &amp; In Progress</SelectItem>
              {JOINING_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={deptFilter} onValueChange={setDeptFilter}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {depts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={signedFilter} onValueChange={setSignedFilter}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Signed Offer" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Signed: Any</SelectItem>
              <SelectItem value="yes">Signed: Received</SelectItem>
              <SelectItem value="no">Signed: Pending</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8 w-36 text-xs" aria-label="Joining date from" />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8 w-36 text-xs" aria-label="Joining date to" />
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setQ(""); setStatusFilter("all"); setDeptFilter("all"); setSignedFilter("all"); setDateFrom(""); setDateTo(""); }}>Reset</Button>
      </FilterBar>

      {loading && items.length === 0 ? (
        <CardsSkeleton count={4} cols="lg:grid-cols-2" />
      ) : loadError && items.length === 0 ? (
        <ErrorState title="Could not load joining records" message={loadError} onRetry={() => joiningQuery.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No joining records match the selected filters"
          description="Accepted offers appear here for document verification and Employee Management handoff."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((j) => {
            let checklist: CheckItem[] = [];
            try { checklist = JSON.parse(j.checklistJson || "[]"); } catch {}
            const tr = j.application?.employeeTransfers?.[0];
            return (
              <Card key={j.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">
                        <button
                          className="hover:text-primary hover:underline"
                          onMouseEnter={() => {
                            void queryClient.prefetchQuery({
                              queryKey: ["candidate-detail", user.organizationId, j.candidateId],
                              queryFn: () => apiClient.getCandidate(j.candidateId),
                              staleTime: 2 * 60_000,
                            });
                          }}
                          onClick={() => onNavigate({ view: "candidate-detail", candidateId: j.candidateId })}
                        >
                          {j.candidate?.name}
                        </button>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {j.offeredDesignation} · {j.department} · {j.location} · Date: {j.confirmedJoiningDate || "TBD"}
                      </CardDescription>
                    </div>
                    <Select
                      value={j.status}
                      onValueChange={async (status) => {
                        const prev = queryClient.getQueryData<JoiningRecord[]>(joiningKey);
                        queryClient.setQueryData<JoiningRecord[]>(joiningKey, (cur) => cur?.map((x) => (x.id === j.id ? { ...x, status } : x)));
                        toast.success(`Joining status updated: ${status}`);
                        try {
                          await apiClient.updateJoining(j.id, { status });
                          void queryClient.invalidateQueries({ queryKey: joiningKey });
                          void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                        } catch (err) {
                          if (prev) queryClient.setQueryData(joiningKey, prev);
                          toast.error(err instanceof Error ? err.message : "Could not update status");
                        }
                      }}
                    >
                      <SelectTrigger className={`h-7 w-48 text-[11px] ${JOINING_STATUS_STYLES[j.status] || ""}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{JOINING_STATUSES.map((s) => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="space-y-1.5 rounded-lg bg-muted/30 p-3">
                    {checklist.map((item, idx) => (
                      <label key={item.label} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={item.completed}
                          onCheckedChange={async (checked) => {
                            const updated = checklist.map((c, i) => (i === idx ? { ...c, completed: Boolean(checked) } : c));
                            const prev = queryClient.getQueryData<JoiningRecord[]>(joiningKey);
                            queryClient.setQueryData<JoiningRecord[]>(joiningKey, (cur) =>
                              cur?.map((x) => (x.id === j.id ? { ...x, checklistJson: JSON.stringify(updated) } : x))
                            );
                            try {
                              await apiClient.updateJoining(j.id, { checklist: updated });
                              void queryClient.invalidateQueries({ queryKey: joiningKey });
                            } catch (err) {
                              if (prev) queryClient.setQueryData(joiningKey, prev);
                              toast.error(err instanceof Error ? err.message : "Could not update checklist");
                            }
                          }}
                        />
                        <span className={item.completed ? "line-through text-muted-foreground" : ""}>
                          {item.label} {item.required && <span className="text-red-500">*</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {tr ? (
                      <Badge variant="outline" className={`text-[10px] ${TRANSFER_STATUS_STYLES[tr.status] || ""}`}>
                        EMS: {tr.status} {tr.externalEmployeeId ? `(${tr.externalEmployeeId})` : ""}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">Ready for EMS Transfer / Export</Badge>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <a href={apiClient.joiningPdfUrl(j.id, true)} title="Download Joining Confirmation Letter PDF">
                        <Button size="sm" variant="outline" className="h-8 text-xs">
                          <Download className="mr-1 h-3 w-3" /> Joining PDF
                        </Button>
                      </a>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        disabled={sendingId === j.id}
                        onClick={async () => {
                          setSendingId(j.id);
                          try {
                            const r = await apiClient.updateJoining(j.id, { action: "send_joining_letter" });
                            toast[r.emailStatus === "Sent" ? "success" : "warning"](r.emailMessage || `Email: ${r.emailStatus}`);
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : "Failed to email joining letter");
                          } finally {
                            setSendingId(null);
                          }
                        }}
                      >
                        {sendingId === j.id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Mail className="mr-1 h-3 w-3" />}
                        {sendingId === j.id ? "Sending…" : "Email Letter"}
                      </Button>
                      <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => onNavigate({ view: "candidate-detail", candidateId: j.candidateId })}>
                        <Send className="mr-1.5 h-3 w-3" /> EMS Transfer
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </MotionPage>
  );
}
