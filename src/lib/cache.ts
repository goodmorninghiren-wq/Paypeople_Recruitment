// paypeople recruitment — High-Speed Hybrid Caching Layer (L1 Memory LRU + Optional L2 Redis/Upstash)
// - Always works out of the box with sub-millisecond bounded L1 Memory LRU + TTL cache.
// - Automatically upgrades to Upstash Redis REST when REDIS_REST_URL + REDIS_REST_TOKEN are set.
// - Automatically supports TCP Redis (REDIS_URL) when `ioredis` is installed.
// - Never throws or breaks an API request if Redis is temporarily unavailable.

import { invalidateAuthCache } from "@/lib/auth";

type CacheEntry = {
  value: string;
  expiresAt: number;
  lastAccessed: number;
};

type CacheBackend = "memory" | "upstash" | "redis";

const MAX_MEMORY_ENTRIES = 500;

type GlobalCacheState = {
  memoryStore: Map<string, CacheEntry>;
  stats: {
    hits: number;
    misses: number;
    sets: number;
    invalidations: number;
    errors: number;
    startedAt: string;
  };
};

// Share L1 cache & live metrics across all Next.js App Router route chunks in the same process.
const g = globalThis as unknown as { __paypeopleCache?: GlobalCacheState };
if (!g.__paypeopleCache) {
  g.__paypeopleCache = {
    memoryStore: new Map<string, CacheEntry>(),
    stats: {
      hits: 0,
      misses: 0,
      sets: 0,
      invalidations: 0,
      errors: 0,
      startedAt: new Date().toISOString(),
    },
  };
}
const memoryStore = g.__paypeopleCache.memoryStore;
const stats = g.__paypeopleCache.stats;

type RedisClientLike = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, mode: string, ttl: number) => Promise<unknown>;
  del: (...keys: string[]) => Promise<unknown>;
  keys: (pattern: string) => Promise<string[]>;
};

let redisClientPromise: Promise<RedisClientLike | null> | null = null;

function hasUpstash(): boolean {
  return Boolean(process.env.REDIS_REST_URL && process.env.REDIS_REST_TOKEN);
}

function getActiveBackend(): CacheBackend {
  if (hasUpstash()) return "upstash";
  if (process.env.REDIS_URL && redisClientPromise) return "redis";
  return "memory";
}

async function getRedisClient(): Promise<RedisClientLike | null> {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redisClientPromise) {
    redisClientPromise = (async () => {
      try {
        // Optional dynamic import so deployments without `ioredis` still build & run cleanly.
        const modName = "ioredis";
        const mod = await import(/* webpackIgnore: true */ modName);
        const RedisCtor = (mod.default || mod.Redis) as new (u: string, opts?: Record<string, unknown>) => RedisClientLike;
        return new RedisCtor(url, {
          lazyConnect: false,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 1500,
        });
      } catch {
        return null;
      }
    })();
  }
  return redisClientPromise;
}

async function upstashCmd<T>(args: (string | number)[]): Promise<T | null> {
  const baseUrl = process.env.REDIS_REST_URL;
  const token = process.env.REDIS_REST_TOKEN;
  if (!baseUrl || !token) return null;
  try {
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: T };
    return data.result ?? null;
  } catch {
    stats.errors++;
    return null;
  }
}

function pruneMemory() {
  const now = Date.now();
  for (const [k, v] of memoryStore.entries()) {
    if (v.expiresAt <= now) memoryStore.delete(k);
  }
  if (memoryStore.size <= MAX_MEMORY_ENTRIES) return;
  const entries = [...memoryStore.entries()].sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);
  const toRemove = memoryStore.size - MAX_MEMORY_ENTRIES;
  for (let i = 0; i < toRemove; i++) {
    memoryStore.delete(entries[i][0]);
  }
}

export async function cacheGet<T>(key: string): Promise<{ hit: boolean; value: T | null; backend: CacheBackend }> {
  const now = Date.now();

  // 1. Check L1 Memory first (sub-ms)
  const mem = memoryStore.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      mem.lastAccessed = now;
      stats.hits++;
      return { hit: true, value: JSON.parse(mem.value) as T, backend: "memory" };
    }
    memoryStore.delete(key);
  }

  // 2. Check L2 Upstash Redis REST if configured
  if (hasUpstash()) {
    const raw = await upstashCmd<string>(["GET", key]);
    if (typeof raw === "string") {
      stats.hits++;
      memoryStore.set(key, { value: raw, expiresAt: now + 15_000, lastAccessed: now });
      return { hit: true, value: JSON.parse(raw) as T, backend: "upstash" };
    }
  }

  // 3. Check L2 TCP Redis if configured & installed
  if (process.env.REDIS_URL) {
    const client = await getRedisClient();
    if (client) {
      try {
        const raw = await client.get(key);
        if (typeof raw === "string") {
          stats.hits++;
          memoryStore.set(key, { value: raw, expiresAt: now + 15_000, lastAccessed: now });
          return { hit: true, value: JSON.parse(raw) as T, backend: "redis" };
        }
      } catch {
        stats.errors++;
      }
    }
  }

  stats.misses++;
  return { hit: false, value: null, backend: getActiveBackend() };
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds = 30): Promise<void> {
  const safeTtl = Math.max(5, Math.min(3600, Math.round(ttlSeconds)));
  const raw = JSON.stringify(value);
  const now = Date.now();

  memoryStore.set(key, { value: raw, expiresAt: now + safeTtl * 1000, lastAccessed: now });
  if (memoryStore.size > MAX_MEMORY_ENTRIES) pruneMemory();
  stats.sets++;

  if (hasUpstash()) {
    await upstashCmd(["SET", key, raw, "EX", safeTtl]);
    return;
  }
  if (process.env.REDIS_URL) {
    const client = await getRedisClient();
    if (client) {
      try {
        await client.set(key, raw, "EX", safeTtl);
      } catch {
        stats.errors++;
      }
    }
  }
}

export async function cacheInvalidatePrefix(prefix: string): Promise<number> {
  let removed = 0;
  for (const key of [...memoryStore.keys()]) {
    if (key.startsWith(prefix)) {
      memoryStore.delete(key);
      removed++;
    }
  }

  if (hasUpstash()) {
    const keys = await upstashCmd<string[]>(["KEYS", `${prefix}*`]);
    if (Array.isArray(keys) && keys.length > 0) {
      await upstashCmd(["DEL", ...keys]);
      removed = Math.max(removed, keys.length);
    }
  } else if (process.env.REDIS_URL) {
    const client = await getRedisClient();
    if (client) {
      try {
        const keys = await client.keys(`${prefix}*`);
        if (keys.length > 0) {
          await client.del(...keys);
          removed = Math.max(removed, keys.length);
        }
      } catch {
        stats.errors++;
      }
    }
  }

  stats.invalidations += removed;
  return removed;
}

export type CacheDomain =
  | "dashboard"
  | "reports"
  | "meta"
  | "jobs"
  | "job_detail"
  | "candidates"
  | "candidate_detail"
  | "applications"
  | "pipeline_stages"
  | "interviews"
  | "feedback"
  | "assessment_templates"
  | "assessment_assignments"
  | "assessment_evaluations"
  | "offers"
  | "joining"
  | "documents"
  | "integrations"
  | "notifications"
  | "developer";

/** Convenient org-scoped invalidation called after mutations (candidates, jobs, applications, interviews, offers, joining). */
export function invalidateOrgCache(organizationId: string, domains?: CacheDomain[]): void {
  if (!domains || domains.length === 0) {
    void cacheInvalidatePrefix(`org:${organizationId}:`);
    invalidateAuthCache(undefined, organizationId);
    return;
  }
  for (const d of domains) {
    void cacheInvalidatePrefix(`org:${organizationId}:${d}:`);
  }
  invalidateAuthCache(undefined, organizationId);
}

/** Helper to read through cache and return a JSON Response with X-Cache / X-Cache-Backend / X-Response-Time headers. */
export async function cachedJsonResponse<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<Response> {
  const started = Date.now();
  const cached = await cacheGet<T>(key);
  if (cached.hit && cached.value !== null) {
    return Response.json(cached.value, {
      headers: {
        "X-Cache": "HIT",
        "X-Cache-Backend": cached.backend,
        "X-Response-Time": `${Date.now() - started}ms`,
        "Cache-Control": "private, max-age=5, stale-while-revalidate=25",
      },
    });
  }

  const value = await loader();
  void cacheSet(key, value, ttlSeconds);

  return Response.json(value, {
    headers: {
      "X-Cache": "MISS",
      "X-Cache-Backend": getActiveBackend(),
      "X-Response-Time": `${Date.now() - started}ms`,
      "Cache-Control": "private, max-age=5, stale-while-revalidate=25",
    },
  });
}

export function getCacheStats() {
  pruneMemory();
  const totalLookups = stats.hits + stats.misses;
  return {
    backend: getActiveBackend(),
    redisConfigured: Boolean(process.env.REDIS_URL || hasUpstash()),
    redisMode: hasUpstash() ? "upstash_rest" : process.env.REDIS_URL ? "redis_tcp" : "none (L1 memory active)",
    memoryKeys: memoryStore.size,
    maxMemoryKeys: MAX_MEMORY_ENTRIES,
    hits: stats.hits,
    misses: stats.misses,
    hitRatePct: totalLookups > 0 ? Math.round((stats.hits / totalLookups) * 100) : 0,
    sets: stats.sets,
    invalidations: stats.invalidations,
    errors: stats.errors,
    startedAt: stats.startedAt,
  };
}
