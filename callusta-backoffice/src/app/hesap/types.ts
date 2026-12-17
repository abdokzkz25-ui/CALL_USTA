export const accountTypes = [
      { id: 'bireysel', label: 'Bireysel', badge: 'Yakında', desc: 'Kendi aracım için: otomobil, SUV, motosiklet.', company: false, companyLabel: '', extraLabel: 'Araç türü', extraHint: 'Örn. otomobil, SUV, motosiklet', cta: 'Bekleme listesine katıl', note: 'Bölgenize açıldığımızda ilk siz haberdar olursunuz.', noteColor: '#a83f15' },
      { id: 'esnaf', label: 'Esnaf & KOBİ', badge: 'Yakında', desc: 'İşletmemin 1–10 ticari aracı: panelvan, kamyonet, kurye.', company: true, companyLabel: 'İşletme adı', extraLabel: 'Araç sayısı', extraHint: 'Örn. 3', cta: 'Bekleme listesine katıl', note: 'Esnaf paketi açıldığında sizi arayacağız.', noteColor: '#a83f15' },
      { id: 'filo', label: 'Filo & Lojistik', badge: 'Canlı', desc: 'Nakliye, ithalat-ihracat, tır ve kamyon filosu.', company: true, companyLabel: 'Firma ünvanı', extraLabel: 'Tır / kamyon sayısı', extraHint: 'Örn. 40', cta: 'Filo hesabı talep et', note: 'E-postanızı doğrulayın; firmanızı inceledikten sonra e-posta ve şifrenizle giriş yaparsınız.', noteColor: '#157347' },
      { id: 'usta', label: 'Usta & Çekici', badge: 'Kayıtlar açık', desc: 'Mobil usta, sanayi servisi ya da çekici firması.', company: true, companyLabel: 'Dükkan / firma adı', extraLabel: 'Uzmanlık', extraHint: 'Örn. elektrik, fren, ağır çekici', cta: 'Usta başvurusu yap', note: 'Kimlik ve ustalık belgesi doğrulaması sonrası iş almaya başlarsınız.', noteColor: '#157347' }
    ] as const;

export type AccountType = (typeof accountTypes)[number]['id'];
export type FieldName = 'name' | 'phone' | 'company' | 'extra' | 'email';
export type LeadState = {
  errors: Partial<Record<FieldName | 'password' | 'fleetCsv' | 'kvkk' | 'type', string>>;
  success: boolean;
  message?: string;
};

/** Bireysel waitlist asks for a vehicle category only (no plate: KVKK data minimisation). */
export const vehicleTypes = ['Otomobil', 'SUV', 'Hafif ticari', 'Motosiklet'] as const;

export function isAccountType(value: unknown): value is AccountType {
  return accountTypes.some((type) => type.id === value);
}
