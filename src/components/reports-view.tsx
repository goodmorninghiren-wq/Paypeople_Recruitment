"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BarChart3, Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { TableSkeleton } from "@/components/design/skeletons";
import { apiClient, ReportData, SessionUser } from "@/lib/client";

const REPORT_TYPES = [
  { key: "position_wise", label: "Position-wise Candidate Report" },
  { key: "recruiter_performance", label: "Recruiter-wise Performance Report" },
  { key: "source_wise", label: "Source-wise Application Report" },
  { key: "application_status", label: "Application Status Report" },
  { key: "interview_schedule", label: "Interview Schedule Report" },
  { key: "interview_feedback", label: "Interview Feedback Report" },
  { key: "selection", label: "Selection Report" },
  { key: "rejection", label: "Rejection Report" },
  { key: "offer", label: "Offer Report" },
  { key: "offer_acceptance", label: "Offer Acceptance Report" },
  { key: "joining", label: "Joining Report" },
  { key: "did_not_join", label: "Did Not Join Report" },
  { key: "time_to_hire", label: "Time-to-Hire Report" },
  { key: "monthly", label: "Monthly Recruitment Report" },
  { key: "funnel", label: "Recruitment Funnel Report" },
  { key: "recruitment_cost", label: "Recruitment Cost Report" },
];

export function ReportsView({ user, initialTab = "position_wise" }: { user: SessionUser; initialTab?: string }) {
  const defaultType = REPORT_TYPES.some((r) => r.key === initialTab) ? initialTab : "position_wise";
  const [type, setType] = useState(defaultType);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    if (REPORT_TYPES.some((r) => r.key === initialTab)) setType(initialTab);
  }, [initialTab]);

  const reportQuery = useQuery<ReportData>({
    queryKey: ["report", user.organizationId, type, from, to],
    queryFn: () => apiClient.getReport(type, { from: from || undefined, to: to || undefined }),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  const report = reportQuery.data ?? null;
  const loading = reportQuery.isLoading;
  const updating = reportQuery.isFetching;
  const error = reportQuery.isError
    ? reportQuery.error instanceof Error
      ? reportQuery.error.message
      : "Failed to generate report"
    : null;

  const dl = (format: "csv" | "xls") => {
    const sp = new URLSearchParams({ type, format });
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    window.open(`/api/reports?${sp.toString()}`, "_blank");
  };

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Recruitment Reports"
        description="16 hiring & analytics reports with Excel, CSV, and print-to-PDF exports."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => dl("csv")}><Download className="mr-1.5 h-3.5 w-3.5" /> CSV</Button>
            <Button variant="outline" size="sm" onClick={() => dl("xls")}><Download className="mr-1.5 h-3.5 w-3.5" /> Excel (.xls)</Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="mr-1.5 h-3.5 w-3.5" /> PDF / Print</Button>
          </>
        }
      />

      <FilterBar className="flex flex-wrap gap-2">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-72 h-8 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {REPORT_TYPES.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40 h-8 text-xs" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40 h-8 text-xs" />
      </FilterBar>

      {loading && !report ? (
        <TableSkeleton rows={7} cols={5} />
      ) : error && !report ? (
        <ErrorState title="Could not load report" message={error} onRetry={() => reportQuery.refetch()} />
      ) : report && report.rows.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No records for selected filters"
          description="Adjust the date range or switch report category above."
        />
      ) : (
        <Card className="pp-card overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{report?.title || "Report"}</CardTitle>
            <CardDescription className="text-xs">
              {report?.totalRows ?? 0} row(s){updating ? " · Updating…" : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-xs">
              <thead className="border-y bg-muted/40 text-left text-muted-foreground">
                <tr>
                  {report?.headers.map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {report?.rows.map((row, i) => (
                  <tr key={i} className="hover:bg-muted/30 transition-colors">
                    {row.map((cell, ci) => <td key={ci} className="px-4 py-2.5">{String(cell ?? "")}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </MotionPage>
  );
}
