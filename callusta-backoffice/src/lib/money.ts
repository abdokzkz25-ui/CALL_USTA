/** Turkish lira, formatted by hand: "." thousands, "," decimals, decimals only when non-zero.
 * formatTRY(6750) → "₺6.750", formatTRY(1234.5) → "₺1.234,50". */
export function formatTRY(n: number): string {
  const [int, dec] = Math.abs(n).toFixed(2).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}₺${grouped}${dec === "00" ? "" : `,${dec}`}`;
}
