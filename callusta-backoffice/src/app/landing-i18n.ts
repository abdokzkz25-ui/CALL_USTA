// Landing page copy, Turkish (default) and English. Typed against `tr`, so a
// missing English string is a compile error. The signed-in fleet panel stays
// Turkish-only for now.
export const LANGS = [
  { code: "tr", label: "TR", name: "Türkçe" },
  { code: "en", label: "EN", name: "English" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);

const tr = {
  tagline: "Tır yol yardımı",
  nav: { how: "Nasıl çalışır?", fleets: "Filolar için", ustas: "Ustalar için", faq: "SSS", login: "Giriş yap", panel: "Panele git", call: "Hemen arayın" },
  hero: {
    eyebrow: "Yolda kaldığınızda",
    h1a: "Tırınız için",
    h1b: "yanınızdayız.",
    lead: "Usta Çağır, sürücüyü tek tuşla en yakın onaylı mobil ustaya, sanayi servisine ya da çekiciye bağlar. Fiyat usta yola çıkmadan önce gelir; filo yöneticisi onaylar, harcamayı tek panelden görür.",
    cta: "Filo hesabı oluştur",
    whatsapp: "WhatsApp'tan yazın",
    ticks: ["KDV dahil fiyat", "Onaylı ustalar", "Her onay kayıtlı", "Ödeme doğrudan ustaya"],
  },
  scene: {
    onTheWay: "Usta yolda",
    min: "dk",
    rangeTitle: "Fiyat aralığı onayınızda",
    rangeSub: "KDV dahil · elektrik arızası",
    approve: "Onayla",
    decline: "Reddet",
  },
  how: {
    eyebrow: "Nasıl çalışır?",
    title: "Arızadan onarıma üç adım, her adım kayıtlı.",
    steps: [
      { title: "Sürücü yardım ister", body: "Tır yolda kaldığında sürücü tek tuşla arızayı ve konumu bildirir. Güvende değilse uygulama önce 112'yi gösterir." },
      { title: "Usta fiyat aralığı verir, filo onaylar", body: "En yakın onaylı usta, yola çıkmadan önce KDV dahil fiyat aralığı verir. Yerinde inceleyince kalemli kesin fiyatı bildirir. İki adım da filo yöneticisinin onayına gelir." },
      { title: "İş biter, kayıt düşer", body: "Onarım ya da çekme bitince iş; tutarı, ustası ve fatura bilgisiyle (e-Arşiv / ETTN) filo geçmişine kaydedilir." },
    ],
  },
  services: [
    { t: "Mobil usta", b: "Yolda arıza tespiti ve onarım; usta aracınızın yanına gelir." },
    { t: "Çekici", b: "Hareket etmeyen tır için en yakın ağır çekici." },
    { t: "Lastik", b: "Patlak, inik ve dorse lastiği değişimi yolda." },
    { t: "Elektrik ve motor", b: "Akü, alternatör, hava-fren ve motor arızaları." },
  ],
  band: {
    eyebrow: "Yolda yanınızda",
    title: "Nerede kalırsanız kalın, en yakın usta bir dokunuş uzakta.",
    body: "Tuzla'dan İzmit'e, TEM, D-100 ve Kuzey Marmara Otoyolu üzerinde onaylı mobil ustalar, sanayi servisleri ve çekiciler.",
  },
  compare: {
    titleA: "Telefon trafiği yerine",
    titleB: "tek kayıt",
    oldLabel: "Bugün",
    newLabel: "Usta Çağır ile",
    old: [
      "Telefonla tek tek usta aramak",
      "WhatsApp gruplarında kaybolan konum ve fotoğraflar",
      "Fiyatı iş bittikten sonra öğrenmek, KDV'nin sonradan eklenmesi",
      "Kaybolan faturalar, kimin neye onay verdiği belirsiz",
      "Ay sonunda tır başına ne harcandığını bilmemek",
    ],
    new: [
      "Tek tuş: en yakın onaylı usta, sanayi servisi ya da çekici",
      "Konum, arıza ve fotoğraf tek kayıtta",
      "Usta yola çıkmadan önce KDV dahil fiyat aralığı",
      "Her onay kayıtlı: kim, ne zaman, ne kadar",
      "Tır, kategori ve usta bazında aylık harcama",
    ],
  },
  fleets: {
    eyebrow: "Filolar için",
    title: "Hiçbir iş onayınız olmadan ilerlemez.",
    lead: "Filo paneli: tırlarınız nerede, hangi iş onay bekliyor, bu ay nereye ne harcandı.",
    pending: "Onayınızı bekleyen",
    jobs: "2 iş",
    rows: [
      { t: "Elektrik — gösterge ışıkları", p: "34 ABC 123", v: "₺5.000 – ₺8.500", k: "Fiyat aralığı · usta henüz yola çıkmadı" },
      { t: "Fren — hava kaçağı", p: "41 KL 2045", v: "₺9.750", k: "Kesin fiyat · usta yerinde inceledi" },
    ],
    vat: "KDV dahil",
    approve: "Onayla",
    spend: "Bu ay harcama",
    spendSub: "KDV dahil · geçen ay ₺25.200",
    cats: ["Çekici", "Motor", "Lastik", "Elektrik"],
    mapTitle: "Canlı tır haritası",
    mapBody: "Yolda, duruyor, arızada ya da konumu eski: tek ekranda.",
    chips: ["Yolda 6", "Arızada 1", "Konum eski 1"],
    logTitle: "Onay kaydı",
    logBody: "Her fiyat ve onay; kim, ne zaman, ne kadar bilgisiyle saklanır. Şoförler harcama onaylayamaz.",
    invTitle: "Fatura ve iş geçmişi",
    invBody: "Tamamlanan her işte ustanın e-Arşiv / e-Fatura bilgisi (ETTN) iş kaydında.",
  },
  ustas: {
    eyebrow: "Ustalar ve çekici firmaları için",
    title: "Yakınınızdaki tır işleri, telefonunuza.",
    body: "Mobil ustalar, sanayi servisleri ve çekici firmaları: fiyatınızı siz verirsiniz, ödemeyi doğrudan siz alırsınız. Şimdi katılan ustalar için ilk 6 ay komisyon yok.",
    cta: "Usta olarak katılın",
    waText: "Merhaba, Usta Çağır'a usta / çekici olarak katılmak istiyorum.",
  },
  area: {
    title: "Hizmet bölgesi",
    body: "Şu an TEM, D-100 ve Kuzey Marmara Otoyolu çevresinde, Tuzla ile İzmit arasında hizmet veriyoruz. Yeni bölgeler eklendikçe burada duyuracağız.",
  },
  faq: {
    title: "Sık sorulan sorular",
    items: [
      { q: "Ücret nasıl ödeniyor?", a: "Şu an uygulama içinden kartla ödeme alınmıyor. Filo veya sürücü, ücreti doğrudan hizmeti veren usta, servis ya da çekici firmasına öder; tutar ve fatura iş kaydına eklenir." },
      { q: "Fiyatları kim belirliyor?", a: "Fiyatı her zaman ustanın kendisi verir; Usta Çağır fiyat tahmini yapmaz. Önce yola çıkmadan bir aralık, yerinde inceledikten sonra kalemli kesin fiyat gelir. Tüm fiyatlar KDV dahildir." },
      { q: "Şoförlerim harcama onaylayabilir mi?", a: "Hayır. Filo şoförleri harcama onaylayamaz; fiyat aralığı ve kesin fiyat filo yöneticisinin onayına gelir. Bağımsız (kendi tırı olan) sürücüler kendi onaylarını verir." },
      { q: "Hangi bölgelerde hizmet var?", a: "Şu an Tuzla – Gebze – Dilovası – İzmit hattında (TEM, D-100 ve Kuzey Marmara Otoyolu çevresi). Bu bölge dışında hizmet sözü vermiyoruz." },
      { q: "Şoförlerimin konumu izleniyor mu?", a: "Konum yalnızca yardım talebi sırasında ve işin süresince kullanılır; şoför davranışı puanlanmaz. Ayrıntılar KVKK aydınlatma metninde." },
    ],
  },
  cta: { title: "Filonuzla başlayın", body: "Hesabınızı oluşturun ya da bize yazın:", email: "E-posta gönderin" },
  footer: {
    about: "Tır ve kamyonlar için yol yardımı ve filo onay paneli.",
    legal: "Yasal",
    kvkk: "KVKK Aydınlatma Metni",
    cookies: "Çerez Politikası",
    contact: "İletişim",
  },
  waDefault: "Merhaba, Usta Çağır hakkında bilgi almak istiyorum.",
  language: "Dil",
};

const en: typeof tr = {
  tagline: "Truck roadside help",
  nav: { how: "How it works", fleets: "For fleets", ustas: "For mechanics", faq: "FAQ", login: "Log in", panel: "Open panel", call: "Call now" },
  hero: {
    eyebrow: "When you break down",
    h1a: "Right there",
    h1b: "for your truck.",
    lead: "Usta Çağır connects the driver, in one tap, to the nearest verified mobile mechanic, workshop or tow truck. The price comes before the mechanic sets off; the fleet manager approves it and sees all spend in one panel.",
    cta: "Create a fleet account",
    whatsapp: "Message us on WhatsApp",
    ticks: ["VAT-inclusive prices", "Verified mechanics", "Every approval logged", "Pay the mechanic directly"],
  },
  scene: {
    onTheWay: "Mechanic on the way",
    min: "min",
    rangeTitle: "Price range awaiting your approval",
    rangeSub: "VAT incl. · electrical fault",
    approve: "Approve",
    decline: "Decline",
  },
  how: {
    eyebrow: "How it works",
    title: "Three steps from breakdown to repair, every step on record.",
    steps: [
      { title: "The driver asks for help", body: "When the truck stops, the driver reports the fault and location in one tap. If they're not safe, the app shows 112 first." },
      { title: "The mechanic quotes a range, the fleet approves", body: "The nearest verified mechanic gives a VAT-inclusive price range before setting off, then an itemised firm price after inspecting. The fleet manager approves both." },
      { title: "Job done, record kept", body: "When the repair or tow is finished, the job is saved to the fleet history with the amount, the mechanic and the invoice details (e-Arşiv / ETTN)." },
    ],
  },
  services: [
    { t: "Mobile mechanic", b: "Roadside diagnosis and repair; the mechanic comes to your truck." },
    { t: "Tow truck", b: "The nearest heavy tow when the truck can't move." },
    { t: "Tyres", b: "Blown, flat and trailer tyres replaced on the road." },
    { t: "Electrical & engine", b: "Battery, alternator, air-brake and engine faults." },
  ],
  band: {
    eyebrow: "By your side on the road",
    title: "Wherever you stop, the nearest mechanic is one tap away.",
    body: "Verified mobile mechanics, workshops and tow trucks from Tuzla to İzmit, along the TEM, D-100 and Northern Marmara Motorway.",
  },
  compare: {
    titleA: "One record instead of",
    titleB: "phone chaos",
    oldLabel: "Today",
    newLabel: "With Usta Çağır",
    old: [
      "Calling mechanics one by one",
      "Locations and photos lost in WhatsApp groups",
      "Learning the price after the job, VAT added later",
      "Lost invoices, nobody knows who approved what",
      "No idea what each truck cost this month",
    ],
    new: [
      "One tap: nearest verified mechanic, workshop or tow truck",
      "Location, fault and photos in one record",
      "A VAT-inclusive price range before the mechanic sets off",
      "Every approval logged: who, when, how much",
      "Monthly spend by truck, category and mechanic",
    ],
  },
  fleets: {
    eyebrow: "For fleets",
    title: "No job moves without your approval.",
    lead: "The fleet panel: where your trucks are, which job is waiting for you, where this month's money went.",
    pending: "Waiting for your approval",
    jobs: "2 jobs",
    rows: [
      { t: "Electrical — dashboard lights", p: "34 ABC 123", v: "₺5,000 – ₺8,500", k: "Price range · mechanic not yet on the road" },
      { t: "Brakes — air leak", p: "41 KL 2045", v: "₺9,750", k: "Firm price · mechanic inspected on site" },
    ],
    vat: "VAT incl.",
    approve: "Approve",
    spend: "Spend this month",
    spendSub: "VAT incl. · last month ₺25,200",
    cats: ["Towing", "Engine", "Tyres", "Electrical"],
    mapTitle: "Live truck map",
    mapBody: "Moving, stopped, broken down or stale location: one screen.",
    chips: ["Moving 6", "Broken down 1", "Stale 1"],
    logTitle: "Approval log",
    logBody: "Every price and approval is stored with who, when and how much. Drivers can't approve spend.",
    invTitle: "Invoices and job history",
    invBody: "Each finished job keeps the mechanic's e-Arşiv / e-Fatura details (ETTN).",
  },
  ustas: {
    eyebrow: "For mechanics and tow firms",
    title: "Truck jobs near you, on your phone.",
    body: "Mobile mechanics, workshops and tow firms: you set your price and you get paid directly. No commission for the first 6 months for mechanics who join now.",
    cta: "Join as a mechanic",
    waText: "Hello, I'd like to join Usta Çağır as a mechanic / tow firm.",
  },
  area: {
    title: "Service area",
    body: "We currently serve the TEM, D-100 and Northern Marmara Motorway between Tuzla and İzmit. New areas will be announced here.",
  },
  faq: {
    title: "Frequently asked questions",
    items: [
      { q: "How is payment made?", a: "Card payments aren't taken in the app yet. The fleet or driver pays the mechanic, workshop or tow firm directly; the amount and invoice are added to the job record." },
      { q: "Who sets the prices?", a: "Always the mechanic; Usta Çağır never estimates prices. First a range before setting off, then an itemised firm price after inspecting. All prices include VAT." },
      { q: "Can my drivers approve spend?", a: "No. Fleet drivers can't approve spend; the price range and firm price go to the fleet manager. Independent owner-drivers approve their own." },
      { q: "Where do you operate?", a: "Currently the Tuzla – Gebze – Dilovası – İzmit line (around the TEM, D-100 and Northern Marmara Motorway). We don't promise service outside this area." },
      { q: "Do you track my drivers' location?", a: "Location is only used during a help request and while the job runs; driver behaviour is not scored. Details in the KVKK privacy notice." },
    ],
  },
  cta: { title: "Get started with your fleet", body: "Create your account or write to us:", email: "Send an email" },
  footer: {
    about: "Roadside help and a fleet approval panel for trucks and lorries.",
    legal: "Legal",
    kvkk: "KVKK privacy notice",
    cookies: "Cookie policy",
    contact: "Contact",
  },
  waDefault: "Hello, I'd like to know more about Usta Çağır.",
  language: "Language",
};

export const DICT: Record<Lang, typeof tr> = { tr, en };
export type LandingCopy = typeof tr;
