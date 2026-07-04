import { supabaseAdmin } from './supabaseAdmin';

export const isRateLimited = async (key: string, maxHits = 5, windowMs = 60_000): Promise<boolean> => {
  const now = Date.now();
  try {
    const { data, error } = await supabaseAdmin
      .from('rate_limits')
      .select('hits, window_start')
      .eq('key', key)
      .maybeSingle();
    if (error) throw error;

    if (!data || now - new Date(data.window_start).getTime() >= windowMs) {
      const { error: upsertError } = await supabaseAdmin
        .from('rate_limits')
        .upsert({ key, hits: 1, window_start: new Date(now).toISOString() });
      if (upsertError) throw upsertError;

      if (Math.random() < 0.01) {
        supabaseAdmin
          .from('rate_limits')
          .delete()
          .lt('window_start', new Date(now - windowMs * 10).toISOString())
          .then(({ error: pruneError }) => {
            if (pruneError) console.error(`rate_limits prune failed: ${pruneError.message}`);
          });
      }
      return false;
    }

    if (data.hits >= maxHits) return true;

    const { error: updateError } = await supabaseAdmin
      .from('rate_limits')
      .update({ hits: data.hits + 1 })
      .eq('key', key);
    if (updateError) throw updateError;
    return false;
  } catch (error) {
    console.error(`rate limit check failed: ${error instanceof Error ? error.message : error}`);
    return false;
  }
};

export const clientIpFrom = (forwarded: string | string[] | undefined, fallback: string | undefined): string => {
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  if (Array.isArray(forwarded) && forwarded.length > 0) return forwarded[0].split(',')[0].trim();
  return fallback || 'unknown';
};
