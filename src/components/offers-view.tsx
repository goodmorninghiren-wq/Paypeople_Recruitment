"use client";

import { useEffect, useMemo, useState } from "react";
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
  const [offers, setOffers] = useState<Offer[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [templates, setTemplates] = useState<OfferTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(Boolean(quickCreate));
  const [prefillOffer, setPrefillOffer] = useState<Offer | null>(null);
  const [previewOffer, setPreviewOffer] = useState<Offer | null>(null);
  const [tplStudioOpen, setTplStudioOpen] = useState(false);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("active_offers");
  const [deptFilter, setDeptFilter] = useState("all");
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  const canManageTemplates = ["SUPER_ADMIN", "ORG_ADMIN", "HR_ADMIN", "RECRUITMENT_MANAGER"].includes(user.role);

  async function load() {
    setLoading(true);
    try {
      const [o, a, t] = await Promise.all([
        apiClient.listOffers(),
        apiClient.listApplications(),
        apiClient.listOfferTemplates(),
      ]);
      setOffers(o);
      setApps(a);
      setTemplates(t);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load offers");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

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
    const prev = offers;
    setOffers((cur) => cur.map((x) => (x.id === o.id ? { ...x, status } : x)));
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
      setOffers(prev);
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Offer Management</h1>
          <p className="text-sm text-muted-foreground">
            Customisable offer templates, multi-version letters, PDF export &amp; direct email delivery with PDF attached.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          {canManageTemplates && (
            <Button variant="outline" size="sm" onClick={() => setTplStudioOpen(true)}>
              <Settings2 className="mr-1.5 h-3.5 w-3.5" /> Offer Templates ({templates.length})
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              setPrefillOffer(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Create Offer
          </Button>
        </div>
      </div>

      {/* KPI STRIP */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Total Offers", val: kpis.total },
          { label: "Drafts / Approval", val: kpis.drafts },
          { label: "Released", val: kpis.released },
          { label: "Accepted", val: kpis.accepted },
          { label: "Acceptance Rate", val: `${kpis.rate}%` },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-3">
              <p className="text-[11px] text-muted-foreground">{k.label}</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{k.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* FILTERS */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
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
        </CardContent>
      </Card>

      {/* OFFERS TABLE */}
      <Card>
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
              {filteredOffers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-muted-foreground">
                    <FileBadge2 className="mx-auto mb-2 h-8 w-8 opacity-40" />
                    No offers match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredOffers.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 text-xs">
                      <button
                        className="font-semibold hover:text-primary hover:underline text-left"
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
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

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
    </div>
  );
}
