"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MotionPage, PageHeader } from "@/components/design/primitives";
import { FormSkeleton } from "@/components/design/skeletons";
import {
  apiClient,
  AuditLogEntry,
  ChecklistItem,
  DocCategory,
  EmailTemplate,
  FeedbackTemplate,
  NotificationSetting,
  Organization,
  OrgUser,
  PipelineStageConfig,
  SessionUser,
} from "@/lib/client";
import { NOTIFICATION_EVENTS, ROLES } from "@/lib/constants";

export function SettingsView({
  user,
  onUserChange,
  initialTab = "org",
}: {
  user: SessionUser;
  onUserChange: (u: SessionUser) => void;
  initialTab?: string;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(initialTab);
  const [orgDraft, setOrgDraft] = useState<Organization | null>(null);
  const [emailDrafts, setEmailDrafts] = useState<Record<string, { subject: string; body: string }>>({});

  const [newUser, setNewUser] = useState({ name: "", email: "", role: "RECRUITER", department: "", password: "" });
  const [newStage, setNewStage] = useState("");
  const [newStageDays, setNewStageDays] = useState(3);
  const [newStageTerminal, setNewStageTerminal] = useState(false);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editStageForm, setEditStageForm] = useState({ name: "", reminderDays: 3, isTerminal: false });
  const [newCheck, setNewCheck] = useState("");
  const [newCat, setNewCat] = useState("");

  useEffect(() => { setTab(initialTab); }, [initialTab]);

  const orgQuery = useQuery<Organization>({
    queryKey: ["meta", "organization", user.organizationId],
    queryFn: () => apiClient.getOrganization(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const usersQuery = useQuery<OrgUser[]>({
    queryKey: ["org-users", user.organizationId],
    queryFn: () => apiClient.listUsers(),
    enabled: tab === "users",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const stagesQuery = useQuery<PipelineStageConfig[]>({
    queryKey: ["pipeline-stages", user.organizationId],
    queryFn: () => apiClient.listPipelineStages(),
    enabled: tab === "pipeline",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const emailTplsQuery = useQuery<EmailTemplate[]>({
    queryKey: ["meta", "email-templates", user.organizationId],
    queryFn: () => apiClient.listEmailTemplates(),
    enabled: tab === "email_templates",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const fbTplsQuery = useQuery<FeedbackTemplate[]>({
    queryKey: ["meta", "feedback-templates", user.organizationId],
    queryFn: () => apiClient.listFeedbackTemplates(),
    enabled: tab === "interview_templates",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const checklistQuery = useQuery<ChecklistItem[]>({
    queryKey: ["meta", "joining-checklist", user.organizationId],
    queryFn: () => apiClient.listJoiningChecklist(),
    enabled: tab === "checklist",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const docCatsQuery = useQuery<DocCategory[]>({
    queryKey: ["document-categories", user.organizationId],
    queryFn: () => apiClient.listDocumentCategories(),
    enabled: tab === "doc_categories",
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
  const notifSettingsQuery = useQuery<NotificationSetting[]>({
    queryKey: ["meta", "notification-settings", user.organizationId],
    queryFn: () => apiClient.listNotificationSettings(),
    enabled: tab === "notifications",
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });
  const auditLogsQuery = useQuery<AuditLogEntry[]>({
    queryKey: ["meta", "audit-logs", user.organizationId],
    queryFn: () => apiClient.listAuditLogs(),
    enabled: tab === "notifications",
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });

  const org = orgDraft ?? orgQuery.data ?? null;
  const users = usersQuery.data ?? [];
  const stages = stagesQuery.data ?? [];
  const templates = emailTplsQuery.data ?? [];
  const fbTemplates = fbTplsQuery.data ?? [];
  const checklist = checklistQuery.data ?? [];
  const docCats = docCatsQuery.data ?? [];
  const notifSettings = notifSettingsQuery.data ?? [];
  const auditLogs = auditLogsQuery.data ?? [];

  const setOrg = (next: Organization) => setOrgDraft(next);
  const setStages = (next: PipelineStageConfig[]) =>
    queryClient.setQueryData(["pipeline-stages", user.organizationId], next);

  function load() {
    void queryClient.invalidateQueries({ queryKey: ["meta"] });
    void queryClient.invalidateQueries({ queryKey: ["org-users"] });
    void queryClient.invalidateQueries({ queryKey: ["pipeline-stages"] });
    void queryClient.invalidateQueries({ queryKey: ["document-categories"] });
  }

  if (orgQuery.isLoading && !org) {
    return <FormSkeleton />;
  }

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Workspace Settings"
        description="Configure organisation isolation, RBAC, pipeline stages, templates & compliance."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="org">Organisation</TabsTrigger>
          <TabsTrigger value="users">Users & Roles</TabsTrigger>
          <TabsTrigger value="pipeline">Pipeline Stages</TabsTrigger>
          <TabsTrigger value="email_templates">Email Templates</TabsTrigger>
          <TabsTrigger value="interview_templates">Interview Templates</TabsTrigger>
          <TabsTrigger value="checklist">Joining Checklist</TabsTrigger>
          <TabsTrigger value="doc_categories">Doc Categories</TabsTrigger>
          <TabsTrigger value="notifications">Notifications & Audit</TabsTrigger>
        </TabsList>

        <TabsContent value="org">
          {org && (
            <Card>
              <CardHeader><CardTitle className="text-base">Organisation Settings</CardTitle></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>Organisation Name</Label><Input value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} /></div>
                <div className="space-y-1"><Label>Organisation Slug</Label><Input value={org.slug} readOnly className="font-mono text-xs" /></div>
                <div className="space-y-1"><Label>Website</Label><Input value={org.website} onChange={(e) => setOrg({ ...org, website: e.target.value })} /></div>
                <div className="space-y-1"><Label>Industry</Label><Input value={org.industry} onChange={(e) => setOrg({ ...org, industry: e.target.value })} /></div>
                <div className="space-y-1"><Label>Timezone</Label><Input value={org.timezone} onChange={(e) => setOrg({ ...org, timezone: e.target.value })} /></div>
                <div className="space-y-1"><Label>Data Retention (days)</Label><Input type="number" value={org.dataRetentionDays} onChange={(e) => setOrg({ ...org, dataRetentionDays: Number(e.target.value) })} /></div>
                <div className="sm:col-span-2 space-y-1"><Label>About Organisation</Label><Textarea rows={3} value={org.description} onChange={(e) => setOrg({ ...org, description: e.target.value })} /></div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button
                    onClick={async () => {
                      const updated = await apiClient.updateOrganization(org);
                      onUserChange({ ...user, organizationName: updated.name });
                      toast.success("Organisation updated");
                    }}
                  >
                    Save Settings
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Add Team Member</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-5">
              <Input placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} />
              <Input placeholder="Email" type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
              <Input placeholder="Department" value={newUser.department} onChange={(e) => setNewUser({ ...newUser, department: e.target.value })} />
              <Select value={newUser.role} onValueChange={(v) => setNewUser({ ...newUser, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
              <Button
                onClick={async () => {
                  try {
                    await apiClient.createUser(newUser);
                    toast.success("User added (default password: Temp@1234)");
                    setNewUser({ name: "", email: "", role: "RECRUITER", department: "", password: "" });
                    load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed");
                  }
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> Add
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="divide-y p-0">
              {users.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold">{u.name} {u.id === user.id && <Badge variant="secondary" className="ml-1 text-[9px]">You</Badge>}</p>
                    <p className="text-muted-foreground">{u.email} · {u.department || "—"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={u.role}
                      onValueChange={async (role) => {
                        await apiClient.updateUser(u.id, { role });
                        toast.success("Role updated");
                        load();
                      }}
                    >
                      <SelectTrigger className="h-7 w-44 text-[11px]"><SelectValue /></SelectTrigger>
                      <SelectContent>{ROLES.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pipeline" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Add Custom Pipeline Stage</CardTitle>
              <CardDescription className="text-xs">
                Add, rename, reorder, set reminder days, mark terminal, or delete stages. All changes apply live to the Pipeline Kanban board &amp; Applications table.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Stage name (e.g. Partner Round, ICAI Verification)…"
                value={newStage}
                onChange={(e) => setNewStage(e.target.value)}
                className="flex-1 min-w-[220px]"
              />
              <Input
                type="number"
                min={0}
                value={newStageDays}
                onChange={(e) => setNewStageDays(Number(e.target.value))}
                className="w-24"
                title="Reminder days"
                placeholder="Days"
              />
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Switch checked={newStageTerminal} onCheckedChange={setNewStageTerminal} />
                Terminal
              </label>
              <Button
                disabled={!newStage.trim()}
                onClick={async () => {
                  try {
                    await apiClient.createPipelineStage({ name: newStage.trim(), reminderDays: newStageDays, isTerminal: newStageTerminal });
                    toast.success(`Added stage "${newStage.trim()}"`);
                    setNewStage("");
                    setNewStageDays(3);
                    setNewStageTerminal(false);
                    load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Could not add stage");
                  }
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> Add Stage
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="divide-y p-0">
              {stages.map((s, idx) => {
                const isEditing = editingStageId === s.id;
                return (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    {isEditing ? (
                      <>
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <span className="w-6 font-mono text-muted-foreground">{idx + 1}.</span>
                          <Input
                            className="h-8 w-56 text-xs"
                            value={editStageForm.name}
                            onChange={(e) => setEditStageForm({ ...editStageForm, name: e.target.value })}
                            autoFocus
                          />
                          <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            Reminder (d)
                            <Input
                              type="number"
                              min={0}
                              className="h-8 w-16 text-xs"
                              value={editStageForm.reminderDays}
                              onChange={(e) => setEditStageForm({ ...editStageForm, reminderDays: Number(e.target.value) })}
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <Switch
                              checked={editStageForm.isTerminal}
                              onCheckedChange={(v) => setEditStageForm({ ...editStageForm, isTerminal: v })}
                            />
                            Terminal
                          </label>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={async () => {
                              try {
                                const res = await apiClient.updatePipelineStage({
                                  id: s.id,
                                  name: editStageForm.name.trim(),
                                  reminderDays: editStageForm.reminderDays,
                                  isTerminal: editStageForm.isTerminal,
                                });
                                toast.success(
                                  res.movedApplications
                                    ? `Renamed stage & synced ${res.movedApplications} application(s)`
                                    : "Stage updated"
                                );
                                setEditingStageId(null);
                                load();
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Could not update stage");
                              }
                            }}
                          >
                            <Check className="mr-1 h-3.5 w-3.5" /> Save
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditingStageId(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-mono text-muted-foreground">{idx + 1}.</span>
                          <span className="font-medium">{s.name}</span>
                          {s.isTerminal && <Badge variant="outline" className="text-[9px]">Terminal</Badge>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="mr-2 text-muted-foreground">Reminder: {s.reminderDays}d</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Move up"
                            disabled={idx === 0}
                            onClick={async () => {
                              const ids = stages.map((x) => x.id);
                              [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
                              setStages(await apiClient.reorderPipelineStages(ids));
                              toast.success("Stage order updated");
                            }}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Move down"
                            disabled={idx === stages.length - 1}
                            onClick={async () => {
                              const ids = stages.map((x) => x.id);
                              [ids[idx], ids[idx + 1]] = [ids[idx + 1], ids[idx]];
                              setStages(await apiClient.reorderPipelineStages(ids));
                              toast.success("Stage order updated");
                            }}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Edit stage"
                            onClick={() => {
                              setEditingStageId(s.id);
                              setEditStageForm({ name: s.name, reminderDays: s.reminderDays, isTerminal: s.isTerminal });
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            title="Delete stage"
                            disabled={stages.length <= 1}
                            onClick={async () => {
                              try {
                                const res = await apiClient.deletePipelineStage(s.id);
                                toast.success(
                                  res.movedApplications > 0
                                    ? `Deleted "${s.name}" & moved ${res.movedApplications} application(s) to the first stage`
                                    : `Deleted "${s.name}"`
                                );
                                load();
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Could not delete stage");
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="email_templates" className="space-y-3">
          {templates.map((t) => {
            const draft = emailDrafts[t.id] ?? { subject: t.subject, body: t.body };
            return (
            <Card key={t.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{t.name}</CardTitle>
                <CardDescription className="text-xs font-mono">Placeholders: {"{{candidateName}} {{jobTitle}} {{interviewDate}} {{interviewTime}} {{interviewLink}} {{recruiterName}} {{organizationName}} {{joiningDate}}"}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <Input
                  value={draft.subject}
                  onChange={(e) => setEmailDrafts((prev) => ({ ...prev, [t.id]: { ...draft, subject: e.target.value } }))}
                />
                <Textarea
                  rows={4}
                  value={draft.body}
                  onChange={(e) => setEmailDrafts((prev) => ({ ...prev, [t.id]: { ...draft, body: e.target.value } }))}
                />
                <Button
                  size="sm"
                  onClick={async () => {
                    await apiClient.updateEmailTemplate({ id: t.id, subject: draft.subject, body: draft.body });
                    void queryClient.invalidateQueries({ queryKey: ["meta", "email-templates"] });
                    toast.success(`Saved "${t.name}"`);
                  }}
                >
                  Save Template
                </Button>
              </CardContent>
            </Card>
          );})}
        </TabsContent>

        <TabsContent value="interview_templates" className="grid gap-3 md:grid-cols-3">
          {fbTemplates.map((ft) => (
            <Card key={ft.id}>
              <CardHeader>
                <CardTitle className="text-sm">{ft.name}</CardTitle>
                <CardDescription className="text-xs">{ft.interviewType}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {(() => {
                  try {
                    const fields = JSON.parse(ft.fieldsJson || "[]") as { label: string }[];
                    return <ul className="list-disc pl-4 space-y-1">{fields.map((f) => <li key={f.label}>{f.label}</li>)}</ul>;
                  } catch {
                    return null;
                  }
                })()}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="checklist" className="space-y-4">
          <Card>
            <CardContent className="flex gap-2 p-3">
              <Input placeholder="New joining checklist item…" value={newCheck} onChange={(e) => setNewCheck(e.target.value)} />
              <Button
                disabled={!newCheck.trim()}
                onClick={async () => {
                  await apiClient.addJoiningChecklistItem({ label: newCheck, isMandatory: true });
                  setNewCheck("");
                  load();
                }}
              >
                Add
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="divide-y p-0">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span>{item.label} {item.isMandatory && <Badge variant="secondary" className="ml-1 text-[9px]">Mandatory</Badge>}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={async () => { await apiClient.deleteJoiningChecklistItem(item.id); load(); }}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="doc_categories" className="space-y-4">
          <Card>
            <CardContent className="flex gap-2 p-3">
              <Input placeholder="New recruitment document category…" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <Button
                disabled={!newCat.trim()}
                onClick={async () => {
                  await apiClient.addDocumentCategory({ name: newCat });
                  setNewCat("");
                  load();
                }}
              >
                Add
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="divide-y p-0">
              {docCats.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span>{cat.name} {cat.isMandatory && <Badge variant="secondary" className="ml-1 text-[9px]">Mandatory</Badge>}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={async () => { await apiClient.deleteDocumentCategory(cat.id); load(); }}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Automated Notification Rules</CardTitle></CardHeader>
            <CardContent className="divide-y p-0">
              {NOTIFICATION_EVENTS.map((ev) => {
                const s = notifSettings.find((x) => x.eventType === ev.key);
                return (
                  <div key={ev.key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
                    <span className="font-medium">{ev.label}</span>
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-1.5">
                        <Switch
                          checked={s?.inAppEnabled ?? true}
                          onCheckedChange={async (v) => {
                            await apiClient.updateNotificationSetting({ eventType: ev.key, inAppEnabled: v });
                            load();
                          }}
                        /> In-app
                      </label>
                      <label className="flex items-center gap-1.5">
                        <Switch
                          checked={s?.emailEnabled ?? true}
                          onCheckedChange={async (v) => {
                            await apiClient.updateNotificationSetting({ eventType: ev.key, emailEnabled: v });
                            load();
                          }}
                        /> Email
                      </label>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm">Recent Security Audit Trail</CardTitle></CardHeader>
            <CardContent className="max-h-64 divide-y overflow-y-auto p-0">
              {auditLogs.map((l) => (
                <div key={l.id} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span><strong>{l.userName}</strong> · {l.action} ({l.entityType})</span>
                  <span className="text-[11px] text-muted-foreground">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </MotionPage>
  );
}
