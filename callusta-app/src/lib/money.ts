// Display-only TRY formatting. Done by hand instead of Intl so the
// output is identical on Hermes builds with or without full ICU data.
// ponytail: demo amounts are whole-lira numbers; integer kuruş belongs in
// the server/DB layer when Supabase comes back (Batch 2).
export function formatTRY(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const kurus = Math.round(Math.abs(amount) * 100);
  const lira = Math.floor(kurus / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rest = kurus % 100;
  return `${sign}₺${lira}${rest ? ',' + String(rest).padStart(2, '0') : ''}`;
}
