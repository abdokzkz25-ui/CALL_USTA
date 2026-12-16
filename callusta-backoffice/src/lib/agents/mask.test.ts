// Run: npx tsx src/lib/agents/mask.test.ts
import assert from "node:assert/strict";
import { maskPii } from "./mask";

for (const p of ["34 ABC 123", "06A1234", "34abc123", "34 abc 123", "81 AB 12", "01 ABC 1234", "35 A 1234", "06 A 1234"])
  assert.equal(maskPii(`aracım ${p} yolda kaldı`), "aracım [PLAKA] yolda kaldı", p);

for (const p of ["+90 532 123 45 67", "0532 123 45 67", "5321234567", "0212 555 11 22", "0 (532) 123-45-67", "+905321234567", "532-123-45-67", "(0212) 555 12 34"])
  assert.equal(maskPii(`ara ${p} lütfen`), "ara [TEL] lütfen", p);

assert.equal(maskPii("tc 10000000146 dir"), "tc [TCKN] dir");
assert.equal(maskPii("tc 10000000147 dir"), "tc 10000000147 dir"); // bad checksum
assert.equal(maskPii("mail ali.veli@firma.com.tr gönder"), "mail [EPOSTA] gönder");
assert.equal(maskPii("34 ABC 123 ve 05321234567 ve a@b.co"), "[PLAKA] ve [TEL] ve [EPOSTA]");

for (const s of ["1500 TL tutar", "20 km 100 metre", "2019 model Actros", "Lastik patladı, 3 bar basınç", "yaklaşık 250000 km yapmış", "10 ay 2019", "Ankara yolunda 45 dakikadır bekliyorum", "fiyat 12500 TL"])
  assert.equal(maskPii(s), s, s);
console.log("mask: all passed");
