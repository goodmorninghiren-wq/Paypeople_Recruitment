"use client";

import { useEffect, useState } from "react";
import { Check, FileBadge2, Lock, Plus, Printer, Search, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient, Application, Offer, SessionUser } from "@/lib/client";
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
  const [open, setOpen] = useState(Boolean(quickCreate));
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("active_offers");
  const [deptFilter, setDeptFilter] = useState("all");
  const [form, setForm] = useState({
    applicationId: "", designation: "", offeredCompensation: "", currency: "INR",
    joiningDate: "", reportingManager: "", expiresAt: "", employmentTerms: "", sendEmail: false,
  });

  async function load() {
    const [o, a] = await Promise.all([apiClient.listOffers(), apiClient.listApplications()]);
    setOffers(o);
    setApps(a);
  }
  useEffect(() => { load(); }, []);

  function printOffer(o: Offer) {
    const win = window.open("", "_blank", "width=800,height=900");
    if (!win) return;
    const text = o.letterContent || `Dear ${o.candidate?.name},\n\nWe are pleased to offer you the position of ${o.designation} at ${user.organizationName}.\n\nCompensation: ${o.currency} ${o.offeredCompensation}\nJoining Date: ${o.joiningDate || "TBD"}\nReporting Manager: ${o.reportingManager || "TBD"}\n\n${o.employmentTerms}`;
    win.document.write(`<html><head><title>Offer Letter — ${o.candidate?.name}</title><style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;line-height:1.6;color:#111}h1{color:#001f5b;border-bottom:2px solid #06a2f5;padding-bottom:8px}pre{white-space:pre-wrap;font-family:inherit}</style></head><body><h1>${user.organizationName} — Offer Letter (v${o.version})</h1><pre>${text}</pre><script>window.print()</script></body></html>`);
    win.document.close();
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
        !o.designation.toLowerCase().includes(needle) &&
        !(o.job?.title || "").toLowerCase().includes(needle)
      ) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Offer Management</h1>
          <p className="text-sm text-muted-foreground">
            Showing <span className="font-semibold text-foreground">{filteredOffers.length}</span> of {offers.length} offers
            {statusFilter === "active_offers" ? " (default: Active)" : ""}.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Create Offer</Button>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input data-search="true" placeholder="Search candidate or designation… (/)" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 pl-8 text-xs" />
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
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setQ(""); setStatusFilter("active_offers"); setDeptFilter("all"); }}>Reset</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Candidate</th>
                <th className="px-3 py-2.5 font-medium">Position & Designation</th>
                <th className="px-3 py-2.5 font-medium">Version</th>
                <th className="px-3 py-2.5 font-medium">Compensation</th>
                <th className="px-3 py-2.5 font-medium">Joining Date</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredOffers.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">No offers match the selected filters.</td></tr>
              ) : (
                filteredOffers.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 text-xs">
                      <button
                        className="font-medium hover:text-primary hover:underline"
                        onClick={() => onNavigate({ view: "candidate-detail", candidateId: o.candidateId })}
                      >
                        {o.candidate?.name}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="font-medium">{o.designation}</div>
                      <div className="text-muted-foreground">{o.job?.title}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">v{o.version}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {o.offeredCompensation === "Restricted" ? (
                        <span className="inline-flex items-center gap-1 text-muted-foreground"><Lock className="h-3 w-3" /> Restricted</span>
                      ) : (
                        `${o.currency} ${o.offeredCompensation}`
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs">{o.joiningDate || "—"}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className={`text-[10px] ${OFFER_STATUS_STYLES[o.status] || ""}`}>{o.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        <Button size="sm" variant="ghost" className="h-7 px-2" title="Print / Save PDF" onClick={() => printOffer(o)}>
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                        {o.status === "Draft" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={async () => {
                              try {
                                await apiClient.updateOffer(o.id, { status: "Released", sendEmail: true });
                                toast.success("Offer released & logged");
                                load();
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Forbidden");
                              }
                            }}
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
                              onClick={async () => {
                                await apiClient.updateOffer(o.id, { status: "Accepted" });
                                toast.success("Offer accepted — joining record created!");
                                load();
                              }}
                            >
                              <Check className="mr-1 h-3 w-3" /> Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-destructive"
                              onClick={async () => {
                                await apiClient.updateOffer(o.id, { status: "Rejected" });
                                toast.success("Offer marked rejected");
                                load();
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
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
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><FileBadge2 className="h-4 w-4 text-primary" /> Create Offer Letter</DialogTitle>
            <DialogDescription>Automatically creates a new version if an offer already exists for this application.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1">
              <Label>Candidate & Position *</Label>
              <Select
                value={form.applicationId}
                onValueChange={(v) => {
                  const app = apps.find((a) => a.id === v);
                  setForm({ ...form, applicationId: v, designation: app?.job?.title || "" });
                }}
              >
                <SelectTrigger><SelectValue placeholder="Select application" /></SelectTrigger>
                <SelectContent>{apps.map((a) => <SelectItem key={a.id} value={a.id}>{a.candidate?.name} — {a.job?.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
            <div className="space-y-1"><Label>Compensation (Annual)</Label><Input placeholder="e.g. 22,00,000" value={form.offeredCompensation} onChange={(e) => setForm({ ...form, offeredCompensation: e.target.value })} /></div>
            <div className="space-y-1"><Label>Proposed Joining Date</Label><Input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>Offer Expiry</Label><Input type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Reporting Manager</Label><Input value={form.reportingManager} onChange={(e) => setForm({ ...form, reportingManager: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Employment Terms</Label><Textarea rows={3} value={form.employmentTerms} onChange={(e) => setForm({ ...form, employmentTerms: e.target.value })} /></div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button
                disabled={!form.applicationId}
                onClick={async () => {
                  await apiClient.createOffer(form);
                  toast.success("Offer letter created");
                  setOpen(false);
                  load();
                }}
              >
                Save Offer Draft
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
