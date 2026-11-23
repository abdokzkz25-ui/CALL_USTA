// Landing page copy, Turkish (default) and English. Typed against `tr`, so a
// missing English string is a compile error. The signed-in fleet panel stays
// Turkish-only for now.
// Honesty rules: live today = heavy trucks in the Tuzla–Gebze–Dilovası–İzmit
// pilot (Yol Yardımı, Filo Paneli). Everything else is "Yakında"/"Planlanıyor".
// The pilot corridor is not guaranteed coverage. No stats, ratings, logos or
// testimonials; prices always VAT-inclusive; the provider sets the price.
export const LANGS = [
  { code: "tr", label: "TR", name: "Türkçe" },
  { code: "en", label: "EN", name: "English" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);

/** Segment ids double as the /hesap?tur= value. Copy arrays below follow this order. */
export const SEGMENTS = ["bireysel", "esnaf", "filo", "usta"] as const;
export type Segment = (typeof SEGMENTS)[number];
/** Index of the default (live) audience: Filo & Lojistik. */
export const DEFAULT_SEGMENT = 2;

const tr = {
  language: "Dil",
  tagline: "Yol yardımı · filo paneli",
  nav: {
    label: "Ana menü",
    services: "Hizmetler",
    how: "Nasıl çalışır",
    panel: "Filo paneli",
    area: "Pilot bölge",
    usta: "Usta olun",
    faq: "SSS",
    login: "Giriş yap",
    toPanel: "Panele git",
    signup: "Hesap açın",
  },
  hero: {
    pilot: "Pilot · Tuzla – Gebze – Dilovası – İzmit",
    h1: "Yolda kalan herkese,",
    h1accent: "en yakın usta.",
    segLabel: "Kimin için",
    whatsapp: "WhatsApp'tan bilgi alın",
    email: "E-posta ile bilgi alın",
    whatsappNote: "Pilot bölge ve hizmet uygunluğunu birlikte kontrol edelim.",
    photoAlt: "Atölyede açık tır motorunun başında çalışan usta",
    example: "Örnek",
    quoteLabel: "Örnek teklif",
    quoteTitle: "Ustanın fiyat aralığı",
    quoteRange: "₺5.000 – ₺8.500",
    quoteVat: "KDV dahil",
    quoteStatus: "Onay bekliyor",
    statusLabel: "Örnek durum",
    statusText: "Usta yolda",
  },
  /** Order = SEGMENTS. `live` picks the green status colour; `next` = what happens after sign-up. */
  segments: [
    { label: "Bireysel", live: false, status: "Yakında · bekleme listesi açık", title: "Bölgenizde açıldığımızda haberiniz olsun.", body: "Lastik, akü, çekici: otomobiller için yol yardımı hazırlanıyor. Fiyatı usta verir, KDV dahil; siz onaylamadan iş başlamaz.", cta: "Bekleme listesine katılın", next: "Kısa formu doldurun; bölgenizde açıldığımızda ilk siz haberdar olursunuz.", closing: "Bekleme listesinde yerinizi ayırın." },
    { label: "Esnaf & KOBİ", live: false, status: "Yakında · bekleme listesi açık", title: "Bölgenizde açıldığımızda haberiniz olsun.", body: "Panelvan, kamyonet, kurye motoru: ticari araçlar için yol yardımı hazırlanıyor. Faturalı, kayıtlı, şirketinize bağlı.", cta: "Bekleme listesine katılın", next: "Kısa formu doldurun; esnaf paketi açıldığında sizi arayacağız.", closing: "İşletmeniz için yerinizi ayırın." },
    { label: "Filo & Lojistik", live: true, status: "Canlı · ağır vasıta pilotu", title: "Tır ve kamyon filonuz için", body: "Tuzla–Gebze–Dilovası–İzmit pilot bölgesinde mobil usta, sanayi servisi ve çekiciye ulaşın. Fiyatı usta verir; iş sizin onayınızla ilerler.", cta: "Filo hesabı açın", next: "Hesap açmak yardım çağırmak değildir: önce filonuzu ve yöneticilerinizi tanımlarsınız, ardından şoförleriniz yardım isteyebilir.", closing: "Filonuz için ilk adımı atın." },
    { label: "Usta & Çekici", live: true, status: "Başvurular açık", title: "Bölgenizdeki işler, telefonunuza", body: "Mobil usta, sanayi servisi ya da çekici firması: fiyatınızı siz verirsiniz, ödemeyi doğrudan siz alırsınız.", cta: "Usta veya çekici olarak başvurun", next: "Başvurunuzdan sonra kimlik ve ustalık belgesi doğrulaması için sizinle iletişime geçeceğiz.", closing: "Bölgenizdeki işler için başvurun." },
  ],
  rules: ["Fiyatı usta verir", "Tüm fiyatlar KDV dahil", "Her onay kayıtlı", "Ödeme doğrudan ustaya", "Kimliği doğrulanan ustalar"],
  services: {
    eyebrow: "Hizmetler",
    title: "Arızanıza uygun yardım",
    items: [
      { t: "Mobil usta", b: "Yolda arıza tespiti ve onarım; usta aracınızın yanına gelir." },
      { t: "Çekici", b: "Hareket edemeyen tır ve kamyon için ağır çekici, ayrı fiyatlandırılır." },
      { t: "Lastik", b: "Patlak, inik ve dorse lastiği değişimi, mümkünse yerinde." },
      { t: "Elektrik ve motor", b: "Akü, alternatör, hava-fren ve motor arızalarında tespit ve onarım." },
    ],
    note: "Hizmet uygunluğu her talepte konuma ve arızaya göre teyit edilir. Her onarım yolda yapılamaz; gerekirse aracınız sanayi servisine taşınır.",
  },
  how: {
    eyebrow: "Nasıl çalışır",
    title: "Yardım isteyin. Fiyatı onaylayın. Yola devam edin.",
    steps: [
      { title: "Yardım isteyin", body: "Konumu, arızayı ve fotoğrafı tek kayıtta gönderin. Güvende değilseniz önce 112'yi arayın." },
      { title: "Ustanın fiyatını onaylayın", body: "Usta yola çıkmadan KDV dahil bir fiyat aralığı verir. Yerinde inceledikten sonra kalemli kesin fiyatı bildirir; iki adım da sizin onayınızla ilerler." },
      { title: "Hizmeti alın, kayıt sizde kalsın", body: "İş bitince tutar, usta ve fatura bilgisi (e-Arşiv / ETTN) iş geçmişinize kaydedilir." },
    ],
  },
  panel: {
    eyebrow: "Filo paneli",
    title: "Onaylar ve harcamalar, tek yerde.",
    lead: "Hangi iş onay bekliyor, tırlarınız nerede, bu ay nereye ne harcandı: filo yöneticisi her şeyi tek ekrandan görür.",
    shotLabel: "Gerçek panel · örnek verilerle",
    shotAlt: "Usta Çağır filo paneli: onay bekleyen işler, tır haritası ve aylık harcama, örnek verilerle",
    points: [
      "Her fiyat ve onay; kim, ne zaman, ne kadar bilgisiyle saklanır.",
      "Şoförler harcama onaylayamaz; onay filo yöneticisindedir.",
      "Harcama tır, kategori ve usta bazında; faturalar iş kaydında.",
    ],
    roadmapTitle: "Ürünler",
    live: "Canlı",
    soon: "Yakında",
    planned: "Planlanıyor",
    products: [
      { name: "Yol Yardımı", state: "live" },
      { name: "Filo Paneli", state: "live" },
      { name: "Bakım Vakti", state: "soon" },
      { name: "Araç Karnesi", state: "soon" },
      { name: "Parça Bul", state: "planned" },
    ] as { name: string; state: "live" | "soon" | "planned" }[],
  },
  area: {
    eyebrow: "Pilot bölge",
    title: "Pilot hizmet bölgemiz",
    body: "Pilotu TEM, D-100 ve Kuzey Marmara Otoyolu çevresinde, Tuzla ile İzmit arasında yürütüyoruz.",
    disclaimer: "Pilot bölge, garanti edilen bir hizmet alanı değildir. Her talepte usta ve çekici uygunluğu konuma, saate ve arızaya göre teyit edilir.",
    cta: "Konumunuz için bilgi alın",
  },
  usta: {
    eyebrow: "Ustalar ve çekici firmaları",
    title: "Bölgenizdeki işler için başvurun",
    body: "Mobil ustalar, sanayi servisleri ve çekici firmaları: yakınınızdaki talepleri görün, fiyatınızı siz verin, ödemeyi doğrudan siz alın.",
    steps: [
      { t: "Başvuru", b: "Hizmet türünüzü ve çalıştığınız bölgeyi bildirin." },
      { t: "Doğrulama", b: "Kimlik ve ustalık belgenizi sizinle birlikte kontrol ederiz." },
      { t: "Aktivasyon", b: "Onaylandığınızda bölgenizdeki talepler telefonunuza gelir." },
    ],
    perk: "Pilot dönemde katılan ustalara 6 ay komisyon yok",
    cta: "Usta veya çekici olarak başvurun",
    alt: "Sanayi sitesinde tır başında çalışan ustalar",
  },
  faq: {
    title: "Sık sorulan sorular",
    items: [
      { q: "Fiyatları kim belirliyor?", a: "Fiyatı her zaman usta verir; Usta Çağır fiyat tahmini yapmaz. Önce yola çıkmadan bir aralık, yerinde inceledikten sonra kalemli kesin fiyat gelir. Tüm fiyatlar KDV dahildir." },
      { q: "Ücreti kime ödüyorum?", a: "Şu an uygulama içinden ödeme alınmıyor. Ücreti doğrudan hizmeti veren usta, servis ya da çekici firmasına ödersiniz; tutar ve fatura iş kaydına eklenir." },
      { q: "Harcamayı kim onaylıyor?", a: "Filo şoförleri harcama onaylayamaz; fiyat aralığı ve kesin fiyat filo yöneticisinin onayına gelir. Kendi tırı olan sürücüler kendi onaylarını verir." },
      { q: "Hangi bölgelerde hizmet var?", a: "Pilot şu an Tuzla – Gebze – Dilovası – İzmit hattında. Bu bölgede de her talep için uygunluk ayrıca teyit edilir; bölge dışında hizmet sözü vermiyoruz." },
      { q: "Konum bilgisi nasıl kullanılıyor?", a: "Konum yalnızca yardım talebi sırasında ve iş süresince kullanılır; şoför davranışı puanlanmaz. Ayrıntılar KVKK Aydınlatma Metni'nde." },
    ],
  },
  closing: { contact: "Sorunuz mu var? Bize yazın:" },
  sticky: { label: "Hızlı işlem" },
  footer: {
    label: "Alt menü",
    about: "Tır ve kamyonlar için yol yardımı ve filo onay paneli. Pilot: Tuzla – İzmit.",
    legal: "Yasal",
    kvkk: "KVKK Aydınlatma Metni",
    cookies: "Çerez Politikası",
    contact: "İletişim",
    whatsapp: "WhatsApp",
  },
  wa: { label: "WhatsApp'tan yazın", text: "Merhaba, Usta Çağır pilotu ve konumumda hizmet olup olmadığı hakkında bilgi almak istiyorum." },
};

const en: typeof tr = {
  language: "Language",
  tagline: "Roadside help · fleet panel",
  nav: {
    label: "Main menu",
    services: "Services",
    how: "How it works",
    panel: "Fleet panel",
    area: "Pilot area",
    usta: "For mechanics",
    faq: "FAQ",
    login: "Log in",
    toPanel: "Go to panel",
    signup: "Sign up",
  },
  hero: {
    pilot: "Pilot · Tuzla – Gebze – Dilovası – İzmit",
    h1: "Stuck on the road?",
    h1accent: "The nearest mechanic is coming.",
    segLabel: "Who it's for",
    whatsapp: "Ask on WhatsApp",
    email: "Ask by email",
    whatsappNote: "We'll check pilot coverage and service availability with you.",
    photoAlt: "A mechanic working on an open truck engine in a workshop",
    example: "Example",
    quoteLabel: "Example quote",
    quoteTitle: "Provider's price range",
    quoteRange: "₺5,000 – ₺8,500",
    quoteVat: "VAT included",
    quoteStatus: "Awaiting approval",
    statusLabel: "Example status",
    statusText: "Mechanic en route",
  },
  segments: [
    { label: "Individuals", live: false, status: "Coming soon · waitlist open", title: "Hear when we launch in your area.", body: "Tyres, battery, towing: roadside help for cars is on its way. The mechanic sets the price, VAT included; nothing starts without your approval.", cta: "Join the waitlist", next: "Fill in a short form; you'll be the first to know when we open in your area.", closing: "Save your place on the waitlist." },
    { label: "Small business", live: false, status: "Coming soon · waitlist open", title: "Hear when we launch in your area.", body: "Panel vans, pickups, courier bikes: roadside help for work vehicles is on its way. Invoiced, recorded, linked to your company.", cta: "Join the waitlist", next: "Fill in a short form; we'll call you when the small-business plan opens.", closing: "Save a place for your business." },
    { label: "Fleet & Logistics", live: true, status: "Live · heavy-vehicle pilot", title: "For your truck and lorry fleet", body: "Connect with mobile mechanics, workshops and towing services in the Tuzla–Gebze–Dilovası–İzmit pilot area. The provider sets the price; work proceeds with your approval.", cta: "Create a fleet account", next: "Opening an account is not a call for help: first you set up your fleet and managers, then your drivers can request help.", closing: "Take the first step for your fleet." },
    { label: "Mechanic & Tow", live: true, status: "Applications open", title: "Jobs in your area, on your phone", body: "Mobile mechanic, workshop or towing company: you set your price and get paid directly.", cta: "Apply as a mechanic or towing provider", next: "After you apply, we'll contact you to verify your ID and trade certificate.", closing: "Apply for jobs in your area." },
  ],
  rules: ["The provider sets the price", "All prices include VAT", "Every approval on record", "Pay the provider directly", "ID-verified mechanics"],
  services: {
    eyebrow: "Services",
    title: "Help for your breakdown",
    items: [
      { t: "Mobile mechanic", b: "Roadside diagnosis and repair; the mechanic comes to your vehicle." },
      { t: "Tow truck", b: "Heavy towing for trucks that can't move, priced separately." },
      { t: "Tyres", b: "Blown, flat and trailer tyres replaced, on the spot where possible." },
      { t: "Electrical & engine", b: "Diagnosis and repair of battery, alternator, air-brake and engine faults." },
    ],
    note: "Availability is confirmed for each request, based on location and fault. Not every repair can be done at the roadside; if needed, your vehicle is taken to a workshop.",
  },
  how: {
    eyebrow: "How it works",
    title: "Request help. Approve the price. Get moving.",
    steps: [
      { title: "Request help", body: "Send the location, fault and a photo in one record. If you're not safe, call 112 first." },
      { title: "Approve the provider's price", body: "Before setting off, the mechanic gives a VAT-inclusive price range. After inspecting on site, they send an itemised firm price; both steps need your approval." },
      { title: "Get the job done, keep the record", body: "When the job is finished, the amount, mechanic and invoice details (e-Arşiv / ETTN) are saved to your job history." },
    ],
  },
  panel: {
    eyebrow: "Fleet panel",
    title: "Approvals and spending, in one place.",
    lead: "Which job is waiting for approval, where your trucks are, where this month's money went: the fleet manager sees it all on one screen.",
    shotLabel: "Real panel · sample data",
    shotAlt: "The Usta Çağır fleet panel: jobs awaiting approval, truck map and monthly spend, with sample data",
    points: [
      "Every price and approval is stored with who, when and how much.",
      "Drivers can't approve spend; approval stays with the fleet manager.",
      "Spend by truck, category and mechanic; invoices kept on each job.",
    ],
    roadmapTitle: "Products",
    live: "Live",
    soon: "Coming soon",
    planned: "Planned",
    products: [
      { name: "Roadside Help", state: "live" },
      { name: "Fleet Panel", state: "live" },
      { name: "Service Time", state: "soon" },
      { name: "Vehicle Record", state: "soon" },
      { name: "Find Parts", state: "planned" },
    ],
  },
  area: {
    eyebrow: "Pilot area",
    title: "Our pilot service area",
    body: "We run the pilot around the TEM, D-100 and Northern Marmara Motorway, between Tuzla and İzmit.",
    disclaimer: "The pilot area is not guaranteed coverage. For every request, mechanic and tow availability is confirmed for the location, time and fault.",
    cta: "Check service at your location",
  },
  usta: {
    eyebrow: "Mechanics and tow firms",
    title: "Apply for jobs in your area",
    body: "Mobile mechanics, workshops and tow firms: see requests near you, set your own price and get paid directly.",
    steps: [
      { t: "Apply", b: "Tell us your service type and the area you work in." },
      { t: "Verification", b: "We check your ID and trade certificate with you." },
      { t: "Activation", b: "Once approved, requests in your area come to your phone." },
    ],
    perk: "No commission for 6 months for mechanics who join during the pilot",
    cta: "Apply as a mechanic or towing provider",
    alt: "Mechanics working on a truck at an industrial estate",
  },
  faq: {
    title: "Frequently asked questions",
    items: [
      { q: "Who sets the prices?", a: "Always the mechanic; Usta Çağır never estimates prices. First a range before setting off, then an itemised firm price after inspecting. All prices include VAT." },
      { q: "Who do I pay?", a: "Payments aren't taken in the app yet. You pay the mechanic, workshop or tow firm directly; the amount and invoice are added to the job record." },
      { q: "Who approves spend?", a: "Fleet drivers can't approve spend; the price range and firm price go to the fleet manager. Owner-drivers approve their own." },
      { q: "Where do you operate?", a: "The pilot currently runs on the Tuzla – Gebze – Dilovası – İzmit line. Even there, availability is confirmed for each request; we don't promise service outside this area." },
      { q: "How is location used?", a: "Location is only used during a help request and while the job runs; driver behaviour is not scored. Details in the KVKK privacy notice." },
    ],
  },
  closing: { contact: "Questions? Write to us:" },
  sticky: { label: "Quick action" },
  footer: {
    label: "Footer menu",
    about: "Roadside help and a fleet approval panel for trucks and lorries. Pilot: Tuzla – İzmit.",
    legal: "Legal",
    kvkk: "KVKK privacy notice",
    cookies: "Cookie policy",
    contact: "Contact",
    whatsapp: "WhatsApp",
  },
  wa: { label: "Message us on WhatsApp", text: "Hello, I'd like to know more about the Usta Çağır pilot and whether you serve my location." },
};

export const DICT: Record<Lang, typeof tr> = { tr, en };
export type LandingCopy = typeof tr;
