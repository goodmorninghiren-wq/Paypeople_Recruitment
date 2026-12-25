"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Code2,
  FileBadge2,
  Kanban,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PlugZap,
  Plus,
  Search,
  Settings,
  Sun,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/shared";
import { CommandPalette } from "@/components/command-palette";
import { ShortcutsDialog } from "@/components/shortcuts-dialog";
import {
  AssessmentSkeleton,
  CalendarSkeleton,
  CardsSkeleton,
  DashboardSkeleton,
  FormSkeleton,
  PipelineSkeleton,
  ProfileSkeleton,
  TableSkeleton,
} from "@/components/design/skeletons";
import { apiClient, NotificationItem, SessionUser } from "@/lib/client";
import { APP_NAME } from "@/lib/constants";
import { prefetchNavTarget, startGradualPostLoginWarmup } from "@/lib/prefetch";
import { navToHref, parseHrefToNav, type NavState } from "@/lib/routes";
import { cn } from "@/lib/utils";

export type { NavState } from "@/lib/routes";

// Route-level code splitting with layout-matched skeleton fallbacks
const DashboardView = dynamic(() => import("@/components/dashboard-view").then((m) => m.DashboardView), {
  loading: () => <DashboardSkeleton />,
});
const JobsView = dynamic(() => import("@/components/jobs-view").then((m) => m.JobsView), {
  loading: () => <CardsSkeleton count={6} />,
});
const JobDetailView = dynamic(() => import("@/components/jobs-view").then((m) => m.JobDetailView), {
  loading: () => <ProfileSkeleton />,
});
const CandidatesView = dynamic(() => import("@/components/candidates-view").then((m) => m.CandidatesView), {
  loading: () => <TableSkeleton rows={8} cols={6} />,
});
const CandidateDetailView = dynamic(() => import("@/components/candidates-view").then((m) => m.CandidateDetailView), {
  loading: () => <ProfileSkeleton />,
});
const ApplicationsView = dynamic(() => import("@/components/applications-view").then((m) => m.ApplicationsView), {
  loading: () => <PipelineSkeleton />,
});
const InterviewsView = dynamic(() => import("@/components/interviews-view").then((m) => m.InterviewsView), {
  loading: () => <CalendarSkeleton />,
});
const FeedbackView = dynamic(() => import("@/components/feedback-view").then((m) => m.FeedbackView), {
  loading: () => <CardsSkeleton count={4} cols="md:grid-cols-2" />,
});
const OffersView = dynamic(() => import("@/components/offers-view").then((m) => m.OffersView), {
  loading: () => <TableSkeleton rows={6} cols={7} />,
});
const JoiningView = dynamic(() => import("@/components/joining-view").then((m) => m.JoiningView), {
  loading: () => <CardsSkeleton count={4} cols="lg:grid-cols-2" />,
});
const AssessmentsView = dynamic(() => import("@/components/assessments-view").then((m) => m.AssessmentsView), {
  loading: () => <AssessmentSkeleton />,
});
const DocumentsView = dynamic(() => import("@/components/documents-view").then((m) => m.DocumentsView), {
  loading: () => <TableSkeleton rows={6} cols={5} />,
});
const IntegrationsView = dynamic(() => import("@/components/integrations-view").then((m) => m.IntegrationsView), {
  loading: () => <FormSkeleton />,
});
const DeveloperPortalView = dynamic(() => import("@/components/developer-portal-view").then((m) => m.DeveloperPortalView), {
  loading: () => <DashboardSkeleton />,
});
const ReportsView = dynamic(() => import("@/components/reports-view").then((m) => m.ReportsView), {
  loading: () => <TableSkeleton rows={7} cols={5} />,
});
const SettingsView = dynamic(() => import("@/components/settings-view").then((m) => m.SettingsView), {
  loading: () => <FormSkeleton />,
});

type NavEntry = {
  label: string;
  icon: typeof LayoutDashboard;
  nav: NavState;
  match: (s: NavState) => boolean;
  shortcut?: string;
};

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
      { label: "Assessments", icon: ClipboardCheck, nav: { view: "assessments" }, match: (s) => s.view === "assessments", shortcut: "GT" },
      { label: "Offers & Joining", icon: FileBadge2, nav: { view: "offers", tab: "offers" }, match: (s) => s.view === "offers" || s.view === "joining", shortcut: "GO" },
    ],
  },
  {
    heading: "Workspace",
    items: [
      { label: "Reports", icon: BarChart3, nav: { view: "reports", tab: "position_wise" }, match: (s) => s.view === "reports", shortcut: "GR" },
      { label: "Integrations", icon: PlugZap, nav: { view: "integrations", tab: "email" }, match: (s) => s.view === "integrations", shortcut: "GX" },
      { label: "Developer & API", icon: Code2, nav: { view: "developer" }, match: (s) => s.view === "developer", shortcut: "GV" },
      { label: "Settings", icon: Settings, nav: { view: "settings", tab: "org" }, match: (s) => s.view === "settings", shortcut: "GS" },
    ],
  },
];

const VIEW_TITLES: Record<NavState["view"], string> = {
  dashboard: "Recruitment Dashboard",
  jobs: "Job Openings",
  "job-detail": "Job Position Detail",
  candidates: "Candidates",
  "candidate-detail": "Candidate Profile",
  applications: "Applications",
  pipeline: "Recruitment Pipeline",
  interviews: "Interviews",
  feedback: "Interview Feedback",
  assessments: "Virtual Assessments",
  offers: "Offers",
  joining: "Joining Formalities",
  documents: "Candidate Documents",
  integrations: "Integrations",
  developer: "Developer & API",
  reports: "Recruitment Reports",
  settings: "Workspace Settings",
};

function SidebarContent({
  nav,
  onNavigate,
  onPrefetch,
  user,
  onLogoutClick,
  collapsed = false,
  onToggleCollapse,
}: {
  nav: NavState;
  onNavigate: (state: NavState) => void;
  onPrefetch?: (view: NavState["view"]) => void;
  user: SessionUser;
  onLogoutClick: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  return (
    <TooltipProvider delayDuration={120}>
      <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
        <div className={cn("flex items-center justify-between px-3.5 pb-4 pt-4", collapsed && "flex-col gap-2 px-2")}>
          <button
            className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring rounded-lg"
            onClick={() => onNavigate({ view: "dashboard" })}
          >
            <img src="/paypeople-logo.png" alt="Paypeople" className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-0.5 shadow-sm" />
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate font-display text-sm font-bold tracking-tight text-white">
                  {APP_NAME} <span className="font-normal text-cyan-300">recruitment</span>
                </span>
                <span className="block truncate text-[10px] text-slate-400">by HKS Workspace</span>
              </span>
            )}
          </button>
          {onToggleCollapse && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="h-7 w-7 shrink-0 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
          )}
        </div>

        <nav className="thin-scrollbar flex-1 space-y-5 overflow-y-auto px-2.5 pb-4 pt-1" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              {!collapsed ? (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400/80">
                  {group.heading}
                </div>
              ) : (
                <div className="mx-auto my-2 h-px w-6 bg-white/10" />
              )}
              <div className="space-y-1">
                {group.items.map(({ label, icon: Icon, nav: target, match, shortcut }) => {
                  const active = match(nav);
                  const href = navToHref(target);
                  const link = (
                    <a
                      key={label}
                      href={href}
                      onMouseEnter={() => onPrefetch?.(target.view)}
                      onFocus={() => onPrefetch?.(target.view)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        onNavigate(target);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                        collapsed && "justify-center px-0",
                        active
                          ? "text-white"
                          : "text-slate-300 hover:bg-white/8 hover:text-white"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebarActivePill"
                          transition={{ type: "spring", stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#0891B2] shadow-sm shadow-blue-950/40"
                        />
                      )}
                      <Icon className="relative z-10 h-4 w-4 shrink-0" />
                      {!collapsed && <span className="relative z-10 truncate">{label}</span>}
                      {!collapsed && shortcut && (
                        <span
                          className={cn(
                            "relative z-10 ml-auto hidden text-[9px] font-mono tracking-wider opacity-0 transition-opacity group-hover:opacity-75 xl:inline",
                            active && "opacity-80"
                          )}
                        >
                          {shortcut}
                        </span>
                      )}
                    </a>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip key={label}>
                        <TooltipTrigger asChild>{link}</TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          {label} {shortcut ? `(${shortcut})` : ""}
                        </TooltipContent>
                      </Tooltip>
                    );
                  }
                  return link;
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border p-3">
          <div className={cn("flex items-center justify-between gap-2", collapsed && "flex-col")}>
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-400/20 text-xs font-semibold text-cyan-200 ring-1 ring-inset ring-cyan-300/30">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-white">{user.name}</p>
                  <p className="truncate text-[10px] text-slate-400">{user.role.replace(/_/g, " ")}</p>
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Log out"
              title="Sign out"
              onClick={onLogoutClick}
              className="h-8 w-8 shrink-0 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </TooltipProvider>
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
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const [nav, setNav] = useState<NavState>(initialNav || { view: "dashboard" });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const gPressedRef = useRef<number>(0);

  const notifKey = ["notifications", user.organizationId, user.id] as const;
  const notifQuery = useQuery<{ items: NotificationItem[]; unread: number }>({
    queryKey: notifKey,
    queryFn: () => apiClient.listNotifications(),
    staleTime: 30_000,
    gcTime: 10 * 60_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
  const notifications = notifQuery.data?.items ?? [];
  const unread = notifQuery.data?.unread ?? 0;

  useEffect(() => {
    try {
      if (localStorage.getItem("pp_sidebar_collapsed") === "1") setCollapsed(true);
    } catch {}
  }, []);

  // Gradually warm Pipeline, Candidates, Jobs, Interviews, Offers & Assessments after login
  useEffect(() => {
    return startGradualPostLoginWarmup(queryClient, user, nav.view);
    // Run once per authenticated org/user session mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, user.id, user.organizationId]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("pp_sidebar_collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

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

  function refreshNotifications() {
    void queryClient.invalidateQueries({ queryKey: notifKey });
  }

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
  const currentTitle = VIEW_TITLES[nav.view] || "Workspace";

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:block",
          collapsed ? "w-[72px]" : "w-60"
        )}
      >
        <SidebarContent
          nav={nav}
          onNavigate={navigate}
          onPrefetch={(view) => {
            void prefetchNavTarget(queryClient, user, view);
          }}
          user={user}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          onLogoutClick={() => setLogoutOpen(true)}
        />
      </aside>

      <header
        className={cn(
          "sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur-md transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-[88px] lg:pr-6" : "lg:pl-64 lg:pr-6"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden shrink-0" aria-label="Open navigation menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="sr-only"><SheetTitle>Navigation</SheetTitle></SheetHeader>
              <SidebarContent
                nav={nav}
                onNavigate={navigate}
                onPrefetch={(view) => {
                  void prefetchNavTarget(queryClient, user, view);
                }}
                user={user}
                onLogoutClick={() => setLogoutOpen(true)}
              />
            </SheetContent>
          </Sheet>

          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs md:flex shrink-0">
            <button
              type="button"
              onClick={() => navigate({ view: "dashboard" })}
              className="font-medium text-muted-foreground hover:text-primary transition-colors"
            >
              Paypeople
            </button>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
            <span className="font-semibold text-foreground">{currentTitle}</span>
          </nav>

          {/* Global Search */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-44 items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted sm:w-64 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Search or jump to…</span>
            </span>
            <kbd className="hidden rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground/70 sm:inline">
              Ctrl K
            </kbd>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Quick-Create Action */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="h-8 gap-1 rounded-lg bg-[#2563EB] px-2.5 text-xs text-white hover:bg-[#1E3A8A]">
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Quick Create</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="text-[11px] text-muted-foreground">Create Recruitment Record</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ view: "jobs", quickCreate: true })}>
                <Briefcase className="mr-2 h-3.5 w-3.5 text-blue-600" /> New Job Opening
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ view: "candidates", quickCreate: true })}>
                <UserPlus className="mr-2 h-3.5 w-3.5 text-cyan-600" /> Add Candidate
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ view: "interviews", tab: "schedule", quickCreate: true })}>
                <CalendarDays className="mr-2 h-3.5 w-3.5 text-indigo-600" /> Schedule Interview
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ view: "offers", tab: "offers", quickCreate: true })}>
                <FileBadge2 className="mr-2 h-3.5 w-3.5 text-emerald-600" /> Create Offer Letter
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ view: "assessments" })}>
                <ClipboardCheck className="mr-2 h-3.5 w-3.5 text-violet-600" /> Virtual Assessments
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Badge variant="outline" className="hidden gap-1.5 rounded-full text-[11px] font-medium xl:inline-flex">
            <Building2 className="h-3 w-3 text-primary" />
            {user.organizationName}
          </Badge>

          <Button variant="ghost" size="icon" className="hidden h-8 w-8 sm:inline-flex" title="Keyboard shortcuts (?)" onClick={() => setShortcutsOpen(true)}>
            <Keyboard className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Toggle theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          <Popover onOpenChange={(o) => o && refreshNotifications()}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="relative h-8 w-8" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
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

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-2 rounded-full pl-1.5 pr-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#172554] text-[10px] font-bold text-white">
                  {user.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden max-w-[100px] truncate text-xs font-medium lg:inline">{user.name}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="text-xs font-semibold">{user.name}</div>
                <div className="text-[11px] font-normal text-muted-foreground">{user.email}</div>
                <div className="mt-1 text-[10px] font-medium text-primary">{user.organizationName} · {user.role.replace(/_/g, " ")}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ view: "settings", tab: "org" })}>
                <Settings className="mr-2 h-3.5 w-3.5" /> Workspace Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ view: "developer" })}>
                <Code2 className="mr-2 h-3.5 w-3.5" /> Developer &amp; API
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setLogoutOpen(true)} className="text-red-600 focus:text-red-600">
                <LogOut className="mr-2 h-3.5 w-3.5" /> Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <main className={cn("transition-[padding] duration-200 ease-out", collapsed ? "lg:pl-[72px]" : "lg:pl-60")}>
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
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
        title="Sign out of Paypeople Recruitment?"
        description="You will need to sign in again to access your workspace."
        confirmLabel="Sign out"
        destructive={false}
        onConfirm={handleLogout}
        busy={logoutBusy}
      />
    </div>
  );
}
