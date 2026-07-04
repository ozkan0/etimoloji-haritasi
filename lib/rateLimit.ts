const buckets = new Map<string, number[]>();

export const isRateLimited = (key: string, maxHits = 5, windowMs = 60_000): boolean => {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter(t => now - t < windowMs);

  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.every(t => now - t >= windowMs)) buckets.delete(k);
    }
  }

  if (hits.length >= maxHits) {
    buckets.set(key, hits);
    return true;
  }

  hits.push(now);
  buckets.set(key, hits);
  return false;
};

export const clientIpFrom = (forwarded: string | string[] | undefined, fallback: string | undefined): string => {
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  if (Array.isArray(forwarded) && forwarded.length > 0) return forwarded[0].split(',')[0].trim();
  return fallback || 'unknown';
};
