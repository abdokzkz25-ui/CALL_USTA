import type { Metadata } from "next";
import { Logo } from "@/components/ui";
import { CONTACT } from "@/lib/contact";

export const metadata: Metadata = { title: "KVKK Aydınlatma Metni · Usta Çağır" };

// DRAFT structure only (KVKK Art. 10 headings). The wording must come from
// the company's lawyer before launch — the banner below says so on the page.
export default function KvkkPage() {
  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-panel-line bg-white">
        <div className="mx-auto max-w-3xl px-4 py-4 sm:px-6"><Logo size={34} /></div>
      </header>
      <article className="mx-auto max-w-3xl px-4 py-10 text-sm leading-relaxed text-ink sm:px-6 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_p]:mt-2 [&_li]:mt-1">
        <div className="rounded-xl border border-accent/40 bg-accent/5 p-4 font-semibold text-accent-dark">
          Taslak — bu metin hukuki inceleme ve avukat onayı gerektirir. Yayına almadan önce son hâli avukat tarafından verilmelidir.
        </div>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">KVKK Aydınlatma Metni</h1>

        <h2>1. Veri sorumlusu</h2>
        <p>{CONTACT.LEGAL_NAME} ({CONTACT.ADDRESS}, MERSİS {CONTACT.MERSIS}), 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında veri sorumlusudur.</p>

        <h2>2. İşlenen kişisel veriler</h2>
        <ul className="list-disc pl-5">
          <li>Kimlik ve iletişim: ad soyad, telefon, e-posta.</li>
          <li>Araç: plaka, marka/model.</li>
          <li>Konum: yalnızca yardım talebi sırasında ve iş süresince sürücünün/ustanın konumu.</li>
          <li>İş kaydı: arıza bilgisi, fotoğraflar, fiyat aralığı, kesin fiyat, onaylar, fatura bilgisi (ETTN).</li>
        </ul>

        <h2>3. İşleme amaçları ve hukuki sebepler</h2>
        <p>Yol yardımı talebinin en yakın usta, servis veya çekiciye iletilmesi; fiyat onaylarının kaydı; filo raporları. Hukuki sebepler (sözleşmenin ifası, meşru menfaat, açık rıza vb.) avukat tarafından belirlenecektir.</p>

        <h2>4. Aktarım</h2>
        <p>Talep bilgileri işi üstlenen usta/servis/çekici firmasıyla ve sürücünün bağlı olduğu filo yöneticisiyle paylaşılır. Yurt dışı aktarım ve barındırma bilgisi eklenecektir.</p>

        <h2>5. Saklama süresi</h2>
        <p>[Avukat ve mali müşavir ile belirlenecek.]</p>

        <h2>6. Haklarınız (KVKK md. 11)</h2>
        <p>Verilerinizin işlenip işlenmediğini öğrenme, düzeltilmesini veya silinmesini isteme ve diğer haklarınız için {CONTACT.EMAIL} adresine başvurabilirsiniz.</p>

        <h2 id="cerez">Çerezler</h2>
        <p>Bu site yalnızca oturum açmak için gerekli zorunlu çerezi kullanır; reklam veya analiz çerezi kullanılmaz. Analiz aracı eklenirse bu bölüm ve çerez onayı güncellenecektir.</p>
      </article>
    </main>
  );
}
