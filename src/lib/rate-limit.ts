// paypeople recruitment — Bounded sliding-window rate limiter (prevents memory leaks at scale)

const g = globalThis as unknown as { __paypeopleRateLimit?: Map<string, number[]> };
const buckets = g.__paypeopleRateLimit ?? (g.__paypeopleRateLimit = new Map<string, number[]>());
const MAX_KEYS = 5_000;
let ops = 0;

function pruneExpired(now: number, windowMs: number) {
  for (const [k, list] of buckets.entries()) {
    const active = list.filter((ts) => now - ts < windowMs);
    if (active.length === 0) buckets.delete(k);
    else buckets.set(k, active);
  }
  if (buckets.size > MAX_KEYS) {
    const drop = buckets.size - MAX_KEYS;
    let i = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      if (++i >= drop) break;
    }
  }
}

export function checkRateLimit(key: string, maxRequests = 15, windowMs = 60_000): { allowed: boolean; remaining: number } {
  const now = Date.now();
  if (++ops % 200 === 0 || buckets.size > MAX_KEYS) pruneExpired(now, windowMs);

  const prev = buckets.get(key) ?? [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    buckets.set(key, active);
    return { allowed: false, remaining: 0 };
  }
  active.push(now);
  buckets.set(key, active);
  return { allowed: true, remaining: Math.max(0, maxRequests - active.length) };
}
