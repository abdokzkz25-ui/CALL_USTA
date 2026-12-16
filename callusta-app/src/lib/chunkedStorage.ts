// SecureStore caps values at ~2KB; Supabase sessions are bigger, so split across keys.
// 600 chars (not 1800): UTF-8 can take up to 3 bytes per UTF-16 unit, so 1800 could exceed 2KB.
export type KV = {
  get: (k: string) => Promise<string | null>;
  set: (k: string, v: string) => Promise<void>;
  del: (k: string) => Promise<void>;
};

const CHUNK = 600;

export function chunkedStorage(kv: KV) {
  // Supabase can fire getItem/setItem/removeItem concurrently (token refresh);
  // interleaved multi-key writes would corrupt a session, so run one op per key at a time.
  const tails = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const run = (tails.get(key) ?? Promise.resolve()).then(fn);
    tails.set(key, run.catch(() => {}));
    return run;
  };
  const count = async (key: string) => Number(await kv.get(`${key}.n`)) || 0;
  return {
    getItem: (key: string) =>
      serial(key, async () => {
        const n = await count(key);
        if (!n) return null;
        const parts = await Promise.all(Array.from({ length: n }, (_, i) => kv.get(`${key}.${i}`)));
        return parts.some((p) => p == null) ? null : parts.join('');
      }),
    setItem: (key: string, value: string) =>
      serial(key, async () => {
        const old = await count(key);
        const n = Math.ceil(value.length / CHUNK);
        for (let i = 0; i < n; i++) await kv.set(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
        await kv.set(`${key}.n`, String(n)); // commit point: readers only trust chunks below .n
        for (let i = n; i < old; i++) await kv.del(`${key}.${i}`); // only the stale tail
      }),
    removeItem: (key: string) =>
      serial(key, async () => {
        const n = await count(key);
        for (let i = 0; i < n; i++) await kv.del(`${key}.${i}`);
        await kv.del(`${key}.n`);
      }),
  };
}
