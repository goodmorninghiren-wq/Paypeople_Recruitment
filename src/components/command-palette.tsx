"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileBadge2,
  Kanban,
  Keyboard,
  LayoutDashboard,
  Mail,
  MessageSquareQuote,
  Moon,
  PlugZap,
  Plus,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { apiClient, Candidate, Job } from "@/lib/client";
import type { NavState } from "@/components/app-shell";

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
  onOpenShortcuts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (nav: NavState) => void;
  onOpenShortcuts: () => void;
}) {
  const { theme, setTheme } = useTheme();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);

  useEffect(() => {
    if (!open) return;
    Promise.all([apiClient.listCandidates(), apiClient.listJobs()])
      .then(([c, j]) => {
        setCandidates(c.slice(0, 8));
        setJobs(j.slice(0, 8));
      })
      .catch(() => {});
  }, [open]);

  const go = (nav: NavState) => {
    onNavigate(nav);
    onOpenChange(false);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search candidates, jobs, pages, or commands… (type to filter)" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No matching commands or records.</CommandEmpty>

        <CommandGroup heading="Quick Actions">
          <CommandItem onSelect={() => go({ view: "jobs", quickCreate: true })}>
            <Plus className="mr-2 h-4 w-4 text-primary" /> New Job Opening
            <CommandShortcut>G J</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "candidates", quickCreate: true })}>
            <Plus className="mr-2 h-4 w-4 text-primary" /> Add Candidate / Parse Resume
            <CommandShortcut>G C</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "interviews", quickCreate: true })}>
            <CalendarDays className="mr-2 h-4 w-4 text-primary" /> Schedule Interview
            <CommandShortcut>G I</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "offers", quickCreate: true })}>
            <FileBadge2 className="mr-2 h-4 w-4 text-primary" /> Create Offer Letter
            <CommandShortcut>G O</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Navigation">
          <CommandItem onSelect={() => go({ view: "dashboard" })}>
            <LayoutDashboard className="mr-2 h-4 w-4" /> Recruitment Dashboard
            <CommandShortcut>G D</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "jobs" })}>
            <Briefcase className="mr-2 h-4 w-4" /> Job Openings
            <CommandShortcut>G J</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "candidates" })}>
            <Users className="mr-2 h-4 w-4" /> Candidates
            <CommandShortcut>G C</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "applications" })}>
            <ClipboardList className="mr-2 h-4 w-4" /> Applications Table
            <CommandShortcut>G A</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "pipeline" })}>
            <Kanban className="mr-2 h-4 w-4" /> Recruitment Pipeline (Kanban)
            <CommandShortcut>G P</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "interviews" })}>
            <CalendarDays className="mr-2 h-4 w-4" /> Interview Calendar
            <CommandShortcut>G I</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "assessments" })}>
            <ClipboardList className="mr-2 h-4 w-4" /> Virtual Interviews &amp; Assessments
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "feedback" })}>
            <MessageSquareQuote className="mr-2 h-4 w-4" /> Interview Feedback
            <CommandShortcut>G F</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "offers" })}>
            <FileBadge2 className="mr-2 h-4 w-4" /> Offers
            <CommandShortcut>G O</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "joining" })}>
            <CheckCircle2 className="mr-2 h-4 w-4" /> Joining Formalities
            <CommandShortcut>G N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "integrations", tab: "employee_management" })}>
            <PlugZap className="mr-2 h-4 w-4" /> Employee Management API Integration
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "integrations", tab: "email" })}>
            <Mail className="mr-2 h-4 w-4" /> Email (SMTP / IMAP) Settings &amp; Test
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "developer" })}>
            <LayoutDashboard className="mr-2 h-4 w-4" /> Developer Portal (API Keys, Webhooks, n8n, Claude AI)
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "reports", tab: "reports" })}>
            <BarChart3 className="mr-2 h-4 w-4" /> Recruitment Reports
            <CommandShortcut>G R</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => go({ view: "settings", tab: "org" })}>
            <Settings className="mr-2 h-4 w-4" /> Settings
            <CommandShortcut>G S</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        {jobs.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Job Openings">
              {jobs.map((j) => (
                <CommandItem key={j.id} value={`job ${j.title} ${j.jobCode} ${j.department}`} onSelect={() => go({ view: "job-detail", jobId: j.id })}>
                  <Briefcase className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate">{j.title}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">{j.jobCode}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {candidates.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Candidates">
              {candidates.map((c) => (
                <CommandItem key={c.id} value={`cand ${c.name} ${c.email} ${c.skills}`} onSelect={() => go({ view: "candidate-detail", candidateId: c.id })}>
                  <Users className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate">{c.name}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">{c.source}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="Preferences">
          <CommandItem
            onSelect={() => {
              setTheme(theme === "dark" ? "light" : "dark");
              onOpenChange(false);
            }}
          >
            {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
            Toggle {theme === "dark" ? "Light" : "Dark"} Mode
          </CommandItem>
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              onOpenShortcuts();
            }}
          >
            <Keyboard className="mr-2 h-4 w-4" /> View Keyboard Shortcuts
            <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
