"use client";

import { useEffect, useState } from "react";
import { DatabaseZap, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type CacheStats = {
  backend: string;
  redisConfigured: boolean;
  redisMode: string;
  memoryKeys: number;
  maxMemoryKeys: number;
  hits: number;
  misses: number;
  hitRatePct: number;
  sets: number;
  invalidations: number;
  errors: number;
};

export function CacheStatusCard() {
  const [stats, setStats] = useState<CacheStats | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const res = await fetch("/api/system/cache", { cache: "no-store" });
      if (res.ok) setStats(await res.json());
    } catch {}
  }

  useEffect(() => {
    load();
  }, []);

  async function flush() {
    setBusy(true);
    try {
      const res = await fetch("/api/system/cache", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Flush failed");
      setStats(data.stats);
      toast.success(`Cleared ${data.clearedKeys} cached key(s)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Flush failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <DatabaseZap className="h-4 w-4 text-primary" /> Performance Cache &amp; Redis
            </CardTitle>
            <CardDescription className="text-xs">
              L1 bounded Memory LRU cache is active automatically. Set <code className="font-mono">REDIS_URL</code> (with <code className="font-mono">ioredis</code>) or <code className="font-mono">REDIS_REST_URL</code> + <code className="font-mono">REDIS_REST_TOKEN</code> in <code className="font-mono">.env</code> to enable distributed Redis.
            </CardDescription>
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={load}>
              <RefreshCw className="mr-1 h-3 w-3" /> Refresh
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px] text-destructive" disabled={busy} onClick={flush}>
              <Trash2 className="mr-1 h-3 w-3" /> Flush Cache
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5">
        <div className="rounded-md border bg-muted/20 p-2.5">
          <p className="text-[10px] text-muted-foreground">Active Backend</p>
          <Badge variant="outline" className="mt-1 font-mono text-[10px] uppercase">
            {stats?.backend || "memory"}
          </Badge>
        </div>
        <div className="rounded-md border bg-muted/20 p-2.5">
          <p className="text-[10px] text-muted-foreground">Hit Rate</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">{stats?.hitRatePct ?? 0}%</p>
        </div>
        <div className="rounded-md border bg-muted/20 p-2.5">
          <p className="text-[10px] text-muted-foreground">Hits / Misses</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums">{stats?.hits ?? 0} / {stats?.misses ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/20 p-2.5">
          <p className="text-[10px] text-muted-foreground">Memory Keys</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums">{stats?.memoryKeys ?? 0} / {stats?.maxMemoryKeys ?? 500}</p>
        </div>
        <div className="rounded-md border bg-muted/20 p-2.5">
          <p className="text-[10px] text-muted-foreground">Redis Status</p>
          <p className="mt-0.5 truncate text-[11px] font-medium">
            {stats?.redisConfigured ? `Connected (${stats.redisMode})` : "Not set (L1 active)"}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
