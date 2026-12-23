"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Code2,
  FileBadge2,
  Kanban,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlugZap,
  Search,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/shared";
import { CommandPalette } from "@/components/command-palette";
import { ShortcutsDialog } from "@/components/shortcuts-dialog";
import { apiClient, NotificationItem, SessionUser } from "@/lib/client";
import { APP_NAME } from "@/lib/constants";
import { navToHref, parseHrefToNav, type NavState } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { DashboardView } from "@/components/dashboard-view";
import { JobsView, JobDetailView } from "@/components/jobs-view";
import { CandidatesView, CandidateDetailView } from "@/components/candidates-view";
import { ApplicationsView } from "@/components/applications-view";
import { InterviewsView } from "@/components/interviews-view";
import { AssessmentsView } from "@/components/assessments-view";
import { FeedbackView } from "@/components/feedback-view";
import { OffersView } from "@/components/offers-view";
import { JoiningView } from "@/components/joining-view";
import { DocumentsView } from "@/components/documents-view";
import { IntegrationsView } from "@/components/integrations-view";
import { DeveloperPortalView } from "@/components/developer-portal-view";
import { ReportsView } from "@/components/reports-view";
import { SettingsView } from "@/components/settings-view";

export type { NavState } from "@/lib/routes";

type NavEntry = {
  label: string;
  icon: typeof LayoutDashboard;
  nav: NavState;
  match: (s: NavState) => boolean;
  shortcut?: string;
};

// Clean, focused 10-item sidebar (zero duplication, recruitment-only)
const NAV_GROUPS: { heading: string; items: NavEntry[] }[] = [
  {
    heading: "Overview",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, nav: { view: "dashboard" }, match: (s) => s.view === "dashboard", shortcut: "GD" },
    ],
  },
  {
    heading: "Recruitment",
    items: [
      { label: "Job Openings", icon: Briefcase, nav: { view: "jobs" }, match: (s) => s.view === "jobs" || s.view === "job-detail", shortcut: "GJ" },
      { label: "Candidates", icon: Users, nav: { view: "candidates" }, match: (s) => s.view === "candidates" || s.view === "candidate-detail", shortcut: "GC" },
      { label: "Pipeline", icon: Kanban, nav: { view: "pipeline" }, match: (s) => s.view === "pipeline" || s.view === "applications", shortcut: "GP" },
      { label: "Interviews", icon: CalendarDays, nav: { view: "interviews", tab: "schedule" }, match: (s) => s.view === "interviews" || s.view === "feedback", shortcut: "GI" },
      { label: "Assessments", icon: ClipboardCheck, nav: { view: "assessments" }, match: (s) => s.view === "assessments" },
      { label: "Offers & Joining", icon: FileBadge2, nav: { view: "offers", tab: "offers" }, match: (s) => s.view === "offers" || s.view === "joining", shortcut: "GO" },
    ],
  },
  {
    heading: "Workspace",
    items: [
      { label: "Reports", icon: BarChart3, nav: { view: "reports", tab: "position_wise" }, match: (s) => s.view === "reports", shortcut: "GR" },
      { label: "Integrations", icon: PlugZap, nav: { view: "integrations", tab: "email" }, match: (s) => s.view === "integrations" },
      { label: "Developer & API", icon: Code2, nav: { view: "developer" }, match: (s) => s.view === "developer" },
      { label: "Settings", icon: Settings, nav: { view: "settings", tab: "org" }, match: (s) => s.view === "settings", shortcut: "GS" },
    ],
  },
];

function SidebarContent({
  nav,
  onNavigate,
  user,
  onLogoutClick,
}: {
  nav: NavState;
  onNavigate: (state: NavState) => void;
  user: SessionUser;
  onLogoutClick: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <button
        className="flex items-center gap-3 px-4 pb-4 pt-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onNavigate({ view: "dashboard" })}
      >
        <img src="/paypeople-logo.png" alt="paypeople" className="h-9 w-9 rounded-lg bg-white object-contain p-0.5 shadow-sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold tracking-tight lowercase">{APP_NAME} <span className="font-normal text-sidebar-foreground/75">recruitment</span></span>
          <span className="block truncate text-[10px] text-sidebar-foreground/60">by hksworkspace</span>
        </span>
      </button>

      <nav className="thin-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-1" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
              {group.heading}
            </div>
            <div className="space-y-1">
              {group.items.map(({ label, icon: Icon, nav: target, match, shortcut }) => {
                const active = match(nav);
                const href = navToHref(target);
                return (
                  <a
                    key={label}
                    href={href}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      onNavigate(target);
                    }}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                    {shortcut && (
                      <span
                        className={cn(
                          "ml-auto hidden text-[9px] font-mono tracking-wider opacity-0 transition-opacity group-hover:opacity-70 xl:inline",
                          active && "opacity-75"
                        )}
                      >
                        {shortcut}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/25 text-xs font-semibold text-primary-foreground ring-1 ring-inset ring-white/15">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">{user.name}</p>
              <p className="truncate text-[10px] text-sidebar-foreground/60">{user.role.replace(/_/g, " ")}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Log out"
            onClick={onLogoutClick}
            className="h-8 w-8 text-sidebar-foreground/80 hover:bg-white/10 hover:text-sidebar-foreground"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  initialNav,
  onUserChange,
  onLogout,
}: {
  user: SessionUser;
  initialNav?: NavState;
  onUserChange: (user: SessionUser) => void;
  onLogout: () => void;
}) {
  const { theme, setTheme } = useTheme();
  const [nav, setNav] = useState<NavState>(initialNav || { view: "dashboard" });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const gPressedRef = useRef<number>(0);

  const navigate = (state: NavState) => {
    setNav(state);
    setMobileOpen(false);
    const targetHref = navToHref(state);
    if (typeof window !== "undefined") {
      const currentHref = window.location.pathname + window.location.search;
      if (currentHref !== targetHref) {
        window.history.pushState(null, "", targetHref);
      }
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    // If mounted on `/` directly, reflect the active view cleanly without breaking OAuth query params
    if (window.location.pathname === "/" && !window.location.search) {
      window.history.replaceState(null, "", navToHref(nav));
    }
    const onPopState = () => {
      const parsed = parseHrefToNav(window.location.pathname, window.location.search);
      if (parsed) setNav(parsed);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  async function refreshNotifications() {
    try {
      const data = await apiClient.listNotifications();
      setNotifications(data.items);
      setUnread(data.unread);
    } catch {}
  }

  useEffect(() => {
    refreshNotifications();
    const t = setInterval(refreshNotifications, 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (inInput) return;
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }
      if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>('input[data-search="true"], input[placeholder*="Search" i]');
        if (search) {
          e.preventDefault();
          search.focus();
          search.select();
        }
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "g") {
        gPressedRef.current = Date.now();
        return;
      }
      if (Date.now() - gPressedRef.current < 1200) {
        gPressedRef.current = 0;
        const map: Record<string, NavState> = {
          d: { view: "dashboard" },
          j: { view: "jobs" },
          c: { view: "candidates" },
          a: { view: "applications" },
          p: { view: "pipeline" },
          i: { view: "interviews", tab: "schedule" },
          f: { view: "interviews", tab: "feedback" },
          t: { view: "assessments" },
          o: { view: "offers", tab: "offers" },
          n: { view: "offers", tab: "joining" },
          v: { view: "developer" },
          x: { view: "integrations", tab: "email" },
          r: { view: "reports", tab: "position_wise" },
          s: { view: "settings", tab: "org" },
        };
        if (map[key]) {
          e.preventDefault();
          navigate(map[key]);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLogout() {
    setLogoutBusy(true);
    try {
      await apiClient.logout();
      toast.success("Signed out");
      onLogout();
    } catch {
      toast.error("Could not sign out.");
      setLogoutBusy(false);
    }
  }

  const interviewTab = nav.view === "feedback" ? "feedback" : nav.view === "interviews" && nav.tab === "feedback" ? "feedback" : "schedule";
  const offersTab = nav.view === "joining" ? "joining" : nav.view === "offers" && nav.tab === "joining" ? "joining" : "offers";

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-sidebar-border bg-sidebar lg:block">
        <SidebarContent nav={nav} onNavigate={navigate} user={user} onLogoutClick={() => setLogoutOpen(true)} />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-card/90 px-4 backdrop-blur lg:pl-64 lg:pr-6">
        <div className="flex items-center gap-2">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open navigation menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="sr-only"><SheetTitle>Navigation</SheetTitle></SheetHeader>
              <SidebarContent nav={nav} onNavigate={navigate} user={user} onLogoutClick={() => setLogoutOpen(true)} />
            </SheetContent>
          </Sheet>

          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-48 items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted sm:w-72 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Search or jump to…</span>
            </span>
            <kbd className="hidden rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground/70 sm:inline">
              Ctrl K
            </kbd>
          </button>
          <span className="hidden rounded-md bg-muted/60 px-2 py-1 text-[11px] font-medium text-muted-foreground xl:inline-flex">
            {nav.view.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="hidden gap-1.5 text-[11px] font-medium md:inline-flex">
            <Building2 className="h-3 w-3 text-primary" />
            {user.organizationName}
          </Badge>
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Keyboard shortcuts (?)" onClick={() => setShortcutsOpen(true)}>
            <Keyboard className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Popover onOpenChange={(o) => o && refreshNotifications()}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="relative h-8 w-8" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">
              <div className="flex items-center justify-between border-b px-3 py-2.5">
                <span className="text-xs font-semibold">Notifications</span>
                {unread > 0 && (
                  <button
                    className="text-[11px] font-medium text-primary hover:underline"
                    onClick={async () => { await apiClient.markNotificationRead(undefined, true); refreshNotifications(); }}
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 divide-y overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="p-4 text-center text-xs text-muted-foreground">All caught up.</p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={async () => {
                        await apiClient.markNotificationRead(n.id);
                        refreshNotifications();
                        if (n.linkView === "candidate-detail" && n.linkId) navigate({ view: "candidate-detail", candidateId: n.linkId });
                        else if (n.linkView === "interviews") navigate({ view: "interviews", tab: "schedule" });
                        else if (n.linkView === "jobs") navigate({ view: "jobs" });
                        else if (n.linkView === "joining") navigate({ view: "offers", tab: "joining" });
                      }}
                      className={cn("flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-muted/60", !n.isRead && "bg-primary/5")}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-medium">
                        {!n.isRead && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                        {n.title}
                      </span>
                      <span className="text-[11px] text-muted-foreground">{n.message}</span>
                    </button>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
          {nav.view === "dashboard" && <DashboardView user={user} onNavigate={navigate} />}
          {nav.view === "jobs" && <JobsView onNavigate={navigate} quickCreate={nav.quickCreate} />}
          {nav.view === "job-detail" && <JobDetailView jobId={nav.jobId} onNavigate={navigate} />}
          {nav.view === "candidates" && <CandidatesView onNavigate={navigate} quickCreate={nav.quickCreate} />}
          {nav.view === "candidate-detail" && <CandidateDetailView candidateId={nav.candidateId} user={user} onNavigate={navigate} />}
          {nav.view === "applications" && <ApplicationsView onNavigate={navigate} defaultMode="table" focusApplicationId={nav.focusApplicationId} />}
          {nav.view === "pipeline" && <ApplicationsView onNavigate={navigate} defaultMode="kanban" />}
          {(nav.view === "interviews" || nav.view === "feedback") && (
            <Tabs value={interviewTab} onValueChange={(t) => navigate({ view: "interviews", tab: t as "schedule" | "feedback" })}>
              <TabsList className="mb-4">
                <TabsTrigger value="schedule">Schedule & Calendar</TabsTrigger>
                <TabsTrigger value="feedback">Interview Feedback</TabsTrigger>
              </TabsList>
              <TabsContent value="schedule">
                <InterviewsView user={user} onNavigate={navigate} quickCreate={nav.view === "interviews" && nav.quickCreate} />
              </TabsContent>
              <TabsContent value="feedback">
                <FeedbackView user={user} onNavigate={navigate} />
              </TabsContent>
            </Tabs>
          )}
          {(nav.view === "offers" || nav.view === "joining") && (
            <Tabs value={offersTab} onValueChange={(t) => navigate({ view: "offers", tab: t as "offers" | "joining" })}>
              <TabsList className="mb-4">
                <TabsTrigger value="offers">Offers</TabsTrigger>
                <TabsTrigger value="joining">Joining Formalities</TabsTrigger>
              </TabsList>
              <TabsContent value="offers">
                <OffersView user={user} onNavigate={navigate} quickCreate={nav.view === "offers" && nav.quickCreate} />
              </TabsContent>
              <TabsContent value="joining">
                <JoiningView user={user} onNavigate={navigate} />
              </TabsContent>
            </Tabs>
          )}
          {nav.view === "assessments" && <AssessmentsView user={user} />}
          {nav.view === "documents" && <DocumentsView user={user} onNavigate={navigate} />}
          {nav.view === "integrations" && <IntegrationsView user={user} initialTab={nav.tab} onNavigate={navigate} />}
          {nav.view === "developer" && <DeveloperPortalView user={user} onNavigate={navigate} />}
          {nav.view === "reports" && <ReportsView user={user} initialTab={nav.tab} />}
          {nav.view === "settings" && <SettingsView user={user} onUserChange={onUserChange} initialTab={nav.tab} />}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onNavigate={navigate} onOpenShortcuts={() => setShortcutsOpen(true)} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="Sign out of paypeople recruitment?"
        description="You will need to sign in again to access your workspace."
        confirmLabel="Sign out"
        destructive={false}
        onConfirm={handleLogout}
        busy={logoutBusy}
      />
    </div>
  );
}
