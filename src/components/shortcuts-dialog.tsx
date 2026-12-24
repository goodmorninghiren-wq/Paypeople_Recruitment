"use client";

import { Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const SHORTCUT_GROUPS = [
  {
    title: "Global",
    items: [
      { keys: ["Ctrl", "K"], label: "Open Command Palette & quick search" },
      { keys: ["?"], label: "Toggle this keyboard shortcuts sheet" },
      { keys: ["/"], label: "Focus search input on current view" },
      { keys: ["Esc"], label: "Close dialogs, drawers, or popovers" },
    ],
  },
  {
    title: "Go-To Navigation (press G, then key)",
    items: [
      { keys: ["G", "D"], label: "Recruitment Dashboard" },
      { keys: ["G", "J"], label: "Job Openings" },
      { keys: ["G", "C"], label: "Candidates" },
      { keys: ["G", "A"], label: "Applications Table" },
      { keys: ["G", "P"], label: "Recruitment Pipeline (Kanban)" },
      { keys: ["G", "I"], label: "Interview Calendar" },
      { keys: ["G", "F"], label: "Interview Feedback" },
      { keys: ["G", "T"], label: "Virtual Assessments" },
      { keys: ["G", "O"], label: "Offers" },
      { keys: ["G", "N"], label: "Joining Formalities" },
      { keys: ["G", "R"], label: "Recruitment Reports" },
      { keys: ["G", "X"], label: "Integrations" },
      { keys: ["G", "V"], label: "Developer & API" },
      { keys: ["G", "S"], label: "Settings" },
    ],
  },
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto thin-scrollbar">
        <DialogHeader className="pr-6">
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-primary" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>Navigate and work across Paypeople Recruitment without touching the mouse.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-1">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.title}</h4>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
                  >
                    <span className="truncate text-foreground/90">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k, i) => (
                        <span key={k} className="flex items-center gap-1">
                          {i > 0 && <span className="text-[10px] text-muted-foreground">then</span>}
                          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground shadow-xs">
                            {k}
                          </kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
