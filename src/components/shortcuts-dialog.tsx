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
      { keys: ["G", "O"], label: "Offers" },
      { keys: ["G", "N"], label: "Joining Formalities" },
      { keys: ["G", "R"], label: "Recruitment Reports" },
      { keys: ["G", "S"], label: "Settings" },
    ],
  },
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-primary" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>Navigate and work across paypeople recruitment without touching the mouse.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 py-2">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.title}</h4>
              <div className="divide-y rounded-lg border">
                {group.items.map((item) => (
                  <div key={item.label} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-foreground/90">{item.label}</span>
                    <span className="flex items-center gap-1">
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
