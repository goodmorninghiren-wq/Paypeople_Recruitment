"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CopyPlus,
  Download,
  FileBadge2,
  FileText,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, MetricCard, MotionPage, PageHeader } from "@/components/design/primitives";
import { TableSkeleton } from "@/components/design/skeletons";
import {
  CreateOfferDialog,
  OfferLetterPreviewDialog,
  OfferTemplateStudioDialog,
} from "@/components/offer-modals";
import { apiClient, Application, Offer, OfferTemplate, SessionUser } from "@/lib/client";
import { OFFER_STATUSES, OFFER_STATUS_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

export function OffersView({
  user,
  onNavigate,
  quickCreate,
}: {
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
  quickCreate?: boolean;
}) {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(Boolean(quickCreate));
  const [prefillOffer, setPrefillOffer] = useState<Offer | null>(null);
  const [previewOffer, setPreviewOffer] = useState<Offer | null>(null);
  const [tplStudioOpen, setTplStudioOpen] = useState(false);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("active_offers");
  const [deptFilter, setDeptFilter] = useState("all");
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  const canManageTemplates = ["SUPER_ADMIN", "ORG_ADMIN", "HR_ADMIN", "RECRUITMENT_MANAGER"].includes(user.role);
  const offersKey = ["offers", user.organizationId] as const;
  const tplKey = ["offer-templates", user.organizationId] as const;

  const offersQuery = useQuery<Offer[]>({
    queryKey: offersKey,
    queryFn: () => apiClient.listOffers(),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  const templatesQuery = useQuery<OfferTemplate[]>({
    queryKey: tplKey,
    queryFn: () => apiClient.listOfferTemplates(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  // Lazy-load compact applications only when Create Offer dialog is opened
  const appsQuery = useQuery<Application[]>({
    queryKey: ["applications", user.organizationId, "compact-picker"],
    queryFn: () => apiClient.listApplications({ compact: true }),
    enabled: createOpen,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  });

  const offers = offersQuery.data ?? [];
  const templates = templatesQuery.data ?? [];
  const apps = appsQuery.data ?? [];
  const loading = offersQuery.isLoading;
  const refreshing = offersQuery.isFetching || templatesQuery.isFetching;
  const loadError = offersQuery.isError
    ? offersQuery.error instanceof Error
      ? offersQuery.error.message
      : "Failed to load offers"
    : null;

  async function load() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: offersKey }),
      queryClient.invalidateQueries({ queryKey: tplKey }),
      queryClient.invalidateQueries({ queryKey: ["joining"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  }

  const offerDepts = [...new Set(offers.map((o) => o.job?.department || "").filter(Boolean))].sort();
  const filteredOffers = offers.filter((o) => {
    if (statusFilter === "active_offers" && !["Draft", "Pending Approval", "Released", "Accepted"].includes(o.status)) return false;
    if (statusFilter !== "all" && statusFilter !== "active_offers" && o.status !== statusFilter) return false;
    if (deptFilter !== "all" && (o.job?.department || "") !== deptFilter) return false;
    if (q.trim()) {
      const needle = q.toLowerCase();
      if (
        !(o.candidate?.name || "").toLowerCase().includes(needle) &&
        !(o.candidate?.email || "").toLowerCase().includes(needle) &&
        !o.designation.toLowerCase().includes(needle) &&
        !(o.job?.title || "").toLowerCase().includes(needle)
      ) return false;
    }
    return true;
  });

  const kpis = useMemo(() => {
    const released = offers.filter((o) => ["Released", "Accepted", "Rejected", "Expired"].includes(o.status)).length;
    const accepted = offers.filter((o) => o.status === "Accepted").length;
    return {
      total: offers.length,
      drafts: offers.filter((o) => ["Draft", "Pending Approval"].includes(o.status)).length,
      released: offers.filter((o) => o.status === "Released").length,
      accepted,
      rate: released > 0 ? Math.round((accepted / released) * 100) : 0,
    };
  }, [offers]);

  async function quickEmailPdf(o: Offer) {
    if (!o.candidate?.email) return toast.error("Candidate has no email address on file.");
    setBusyOfferId(o.id);
    try {
      const res = await apiClient.updateOffer(o.id, { action: "send_email", attachPdf: true });
      toast[res.emailStatus === "Sent" ? "success" : "warning"](res.emailMessage || `Offer email: ${res.emailStatus}`);
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to email offer");
    } finally {
      setBusyOfferId(null);
    }
  }

  async function updateOfferStatusInstant(o: Offer, status: string, sendEmail = false) {
    const prev = queryClient.getQueryData<Offer[]>(offersKey);
    queryClient.setQueryData<Offer[]>(offersKey, (cur) => cur?.map((x) => (x.id === o.id ? { ...x, status } : x)));
    if (status === "Accepted") toast.success("Offer accepted — joining record created!");
    else if (status === "Rejected") toast.success("Offer marked rejected");
    else if (status === "Released") toast.info("Offer released — sending letter to candidate…");
    try {
      const res = await apiClient.updateOffer(o.id, { status, sendEmail });
      if (status === "Released") {
        toast.success(`Offer released & emailed (${res.emailStatus || "Sent"})`);
      }
      void load();
    } catch (err) {
      if (prev) queryClient.setQueryData(offersKey, prev);
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Offer Management"
        description="Customisable offer templates, multi-version letters, PDF export & direct email delivery with PDF attached."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
            </Button>
            {canManageTemplates && (
              <Button variant="outline" size="sm" onClick={() => setTplStudioOpen(true)}>
                <Settings2 className="mr-1.5 h-3.5 w-3.5" /> Offer Templates ({templates.length})
              </Button>
            )}
            <Button
              size="sm"
              className="bg-[#2563EB] hover:bg-[#1E3A8A]"
              onClick={() => {
                setPrefillOffer(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Create Offer
            </Button>
          </>
        }
      />

      {/* KPI STRIP */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <MetricCard label="Total Offers" value={loading && offers.length === 0 ? "—" : kpis.total} />
        <MetricCard label="Drafts / Approval" value={loading && offers.length === 0 ? "—" : kpis.drafts} />
        <MetricCard label="Released" value={loading && offers.length === 0 ? "—" : kpis.released} />
        <MetricCard label="Accepted" value={loading && offers.length === 0 ? "—" : kpis.accepted} />
        <MetricCard label="Acceptance Rate" value={loading && offers.length === 0 ? "—" : `${kpis.rate}%`} />
      </div>

      {/* FILTERS */}
      <FilterBar className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              data-search="true"
              placeholder="Search candidate, email, designation… (/)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active_offers">Active Offers</SelectItem>
              <SelectItem value="all">All Statuses</SelectItem>
              {OFFER_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={deptFilter} onValueChange={setDeptFilter}>
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {offerDepts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            onClick={() => { setQ(""); setStatusFilter("active_offers"); setDeptFilter("all"); }}
          >
            <RotateCcw className="mr-1 h-3 w-3" /> Reset
          </Button>
          <span className="ml-auto text-[11px] text-muted-foreground">
            Showing <strong className="text-foreground">{filteredOffers.length}</strong> of {offers.length}
          </span>
      </FilterBar>

      {/* OFFERS TABLE */}
      {loading && offers.length === 0 ? (
        <TableSkeleton rows={6} cols={7} />
      ) : loadError && offers.length === 0 ? (
        <ErrorState title="Could not load offers" message={loadError} onRetry={load} />
      ) : filteredOffers.length === 0 ? (
        <EmptyState
          icon={FileBadge2}
          title="No offers match the selected filters"
          description="Create a new versioned offer letter or switch filter status to view historical offers."
          action={
            <Button size="sm" variant="outline" onClick={() => { setQ(""); setStatusFilter("all"); setDeptFilter("all"); }}>
              Show All Offers
            </Button>
          }
        />
      ) : (
      <Card className="pp-card overflow-hidden">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Candidate</th>
                <th className="px-3 py-2.5 font-medium">Position &amp; Designation</th>
                <th className="px-3 py-2.5 font-medium">Ver</th>
                <th className="px-3 py-2.5 font-medium">Compensation</th>
                <th className="px-3 py-2.5 font-medium">Joining / Expiry</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredOffers.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 text-xs">
                      <button
                        className="font-semibold hover:text-primary hover:underline text-left"
                        onMouseEnter={() => {
                          void queryClient.prefetchQuery({
                            queryKey: ["candidate-detail", user.organizationId, o.candidateId],
                            queryFn: () => apiClient.getCandidate(o.candidateId),
                            staleTime: 2 * 60_000,
                          });
                        }}
                        onClick={() => onNavigate({ view: "candidate-detail", candidateId: o.candidateId })}
                      >
                        {o.candidate?.name}
                      </button>
                      {o.candidate?.email && <div className="text-[11px] text-muted-foreground">{o.candidate.email}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="font-medium">{o.designation}</div>
                      <div className="text-[11px] text-muted-foreground">{o.job?.title}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">v{o.version}</td>
                    <td className="px-3 py-2.5 text-xs font-medium">
                      {o.offeredCompensation === "Restricted" ? (
                        <span className="inline-flex items-center gap-1 text-muted-foreground"><Lock className="h-3 w-3" /> Restricted</span>
                      ) : (
                        `${o.currency} ${o.offeredCompensation}`
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div>{o.joiningDate || "—"}</div>
                      {o.expiresAt && <div className="text-[10px] text-muted-foreground">Exp: {o.expiresAt}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className={`text-[10px] ${OFFER_STATUS_STYLES[o.status] || ""}`}>{o.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" title="Preview & Edit Letter" onClick={() => setPreviewOffer(o)}>
                          <FileText className="mr-1 h-3 w-3" /> Letter
                        </Button>
                        <a href={apiClient.offerPdfUrl(o.id, true)} title="Download Offer Letter PDF">
                          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]">
                            <Download className="h-3 w-3" />
                          </Button>
                        </a>
                        <Button
                          size="sm"
                          variant="default"
                          className="h-7 px-2 text-[11px]"
                          title="Email Offer Letter with PDF attached"
                          disabled={busyOfferId === o.id}
                          onClick={() => quickEmailPdf(o)}
                        >
                          {busyOfferId === o.id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Mail className="mr-1 h-3 w-3" />}
                          {busyOfferId === o.id ? "Sending…" : "Email PDF"}
                        </Button>
                        {["Draft", "Pending Approval"].includes(o.status) && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => updateOfferStatusInstant(o, "Released", true)}
                          >
                            <Send className="mr-1 h-3 w-3" /> Release
                          </Button>
                        )}
                        {o.status === "Released" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px] text-emerald-600"
                              onClick={() => updateOfferStatusInstant(o, "Accepted")}
                            >
                              <Check className="mr-1 h-3 w-3" /> Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-destructive"
                              title="Mark Rejected"
                              onClick={() => updateOfferStatusInstant(o, "Rejected")}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          title="Create New Revision"
                          onClick={() => {
                            setPrefillOffer(o);
                            setCreateOpen(true);
                          }}
                        >
                          <CopyPlus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      )}

      <CreateOfferDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        user={user}
        apps={apps}
        templates={templates}
        prefillOffer={prefillOffer}
        onCreated={load}
      />

      <OfferLetterPreviewDialog
        offer={previewOffer}
        user={user}
        onClose={() => setPreviewOffer(null)}
        onUpdated={load}
      />

      <OfferTemplateStudioDialog
        open={tplStudioOpen}
        onOpenChange={setTplStudioOpen}
        user={user}
        templates={templates}
        onChanged={load}
      />
    </MotionPage>
  );
}
