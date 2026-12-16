// Run: npx tsx src/lib/chunkedStorage.test.ts
import { chunkedStorage } from './chunkedStorage';

const m = new Map<string, string>();
const dels: string[] = [];
const s = chunkedStorage({
  get: async (k) => m.get(k) ?? null,
  set: async (k, v) => {
    if (v.length > 2048) throw new Error('value too large');
    m.set(k, v);
  },
  del: async (k) => {
    dels.push(k);
    m.delete(k);
  },
});
(async () => {
  const big = 'x'.repeat(5000) + 'é';
  await s.setItem('sess', big);
  if ((await s.getItem('sess')) !== big) throw new Error('roundtrip failed');
  await s.setItem('sess', 'small');
  if (Array.from(m.keys()).length !== 2) throw new Error('stale chunks left');
  // shrinking 9 -> 1 chunks deletes only the stale indexes
  const big2 = 'y'.repeat(5000);
  await s.setItem('s2', big2);
  dels.length = 0;
  await s.setItem('s2', 'z'.repeat(600));
  if (dels.some((k) => k === 's2.0' || k === 's2.n')) throw new Error('live chunk deleted on overwrite');
  if (dels.length !== 8) throw new Error('expected only stale chunks deleted, got ' + dels.length);
  await s.removeItem('s2');
  // concurrent writers on one key end in a consistent state (last queued wins)
  const A = 'a'.repeat(3000), B = 'b'.repeat(700);
  await Promise.all([s.setItem('c', A), s.setItem('c', B), s.getItem('c')]);
  if ((await s.getItem('c')) !== B || Array.from(m.keys()).filter((k) => k.startsWith('c.')).length !== 3) throw new Error('concurrent writes corrupted state');
  await s.removeItem('c');
  await s.removeItem('sess');
  if (Array.from(m.keys()).length !== 0 || (await s.getItem('sess')) !== null) throw new Error('remove failed');
  console.log('chunkedStorage ok');
})();
