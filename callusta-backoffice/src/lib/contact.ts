// Public contact details shown on the landing page, footer and KVKK page.
// TODO(launch): replace every placeholder below with the real company
// details — the WhatsApp/phone links stay hidden until PHONE_E164 is set.
export const CONTACT = {
  /** E.164 without "+", e.g. "905321234567". Empty = WhatsApp/phone links hidden. */
  PHONE_E164: "",
  PHONE_DISPLAY: "0 (5XX) XXX XX XX",
  EMAIL: "iletisim@ustacagir.com",
  LEGAL_NAME: "[Şirket ünvanı] A.Ş.",
  ADDRESS: "[Adres], Gebze / Kocaeli",
  MERSIS: "[MERSİS no]",
  TAX: "[Vergi dairesi / no]",
};

export const whatsappHref = (text = "Merhaba, Usta Çağır pilotu hakkında bilgi almak istiyorum.") =>
  CONTACT.PHONE_E164 ? `https://wa.me/${CONTACT.PHONE_E164}?text=${encodeURIComponent(text)}` : null;

export const phoneHref = () => (CONTACT.PHONE_E164 ? `tel:+${CONTACT.PHONE_E164}` : null);
