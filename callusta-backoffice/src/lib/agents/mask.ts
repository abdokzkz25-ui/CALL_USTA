// KVKK: strip direct identifiers from free text before it reaches the LLM, the run log or any console.
const L = "A-Za-zÇĞİÖŞÜçğıöşü";
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[A-Za-z]{2,}/g;
// optional +90/0090/90, optional trunk 0, area/operator 2xx-5xx, then 3-2-2 digits; any space/dash/paren/dot between.
const PHONE = /(?<![\d+])(?:(?:\+|00)?90[\s\-.]*)?\(?(?:0\s?)?\(?[2-5]\d{2}\)?[\s\-.]*\d{3}[\s\-.]*\d{2}[\s\-.]*\d{2}(?!\d)/g;
const TCKN = /(?<!\d)[1-9]\d{10}(?!\d)/g;
// province 01-81, 1-3 letters, 2-4 digits; unit words like "20 km 100" are excluded.
// ponytail: unit blacklist is a heuristic, a plate-like "34 TON 500" stays unmasked; extend the list if it shows up.
const PLATE = new RegExp(
  `(?<![${L}\\d])(?:0[1-9]|[1-7]\\d|8[01])\\s?(?!(?:km|kg|tl|lt|dk|sn|mt|cm|mm|ay|sa|ton|bar)\\s?\\d)[A-Za-z]{1,3}\\s?\\d{2,4}(?![${L}\\d])`,
  "gi",
);

function tcknOk(s: string): boolean {
  const d = s.split("").map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const c10 = (((odd * 7 - even) % 10) + 10) % 10;
  return c10 === d[9] && (odd + even + d[9]) % 10 === d[10];
}

export function maskPii(text: string): string {
  return text
    .replace(EMAIL, "[EPOSTA]")
    .replace(PHONE, "[TEL]")
    .replace(TCKN, (m) => (tcknOk(m) ? "[TCKN]" : m))
    .replace(PLATE, "[PLAKA]");
}
