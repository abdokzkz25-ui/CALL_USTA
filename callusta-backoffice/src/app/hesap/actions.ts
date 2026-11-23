"use server";

import { addLead } from "@/lib/demo/db";
import { isAccountType, vehicleTypes, type FieldName, type LeadState } from "./types";

export async function submitAccount(_previous: LeadState, data: FormData): Promise<LeadState> {
  const errors: LeadState["errors"] = {};
  const type = data.get("type");
  // Fleet requests land here too: staff verify the company, then create the
  // fleet_manager account from the back office (no self-serve signup).
  if (!isAccountType(type)) {
    return { errors: { type: "Lütfen geçerli bir hesap türü seçin." }, success: false };
  }
  const values = { name: "", phone: "", company: "", extra: "" };
  for (const key of Object.keys(values) as FieldName[]) {
    const value = data.get(key);
    values[key] = typeof value === "string" ? value.trim() : "";
    if (values[key].length > 120) errors[key] = "En fazla 120 karakter girin.";
  }
  if (!values.name) errors.name = "Adınızı ve soyadınızı girin.";
  const phone = values.phone.replace(/\s/g, "");
  if (!/^0?5\d{9}$/.test(phone)) errors.phone = "Geçerli bir cep telefonu girin (05XX XXX XX XX).";
  if (type !== "bireysel" && !values.company) errors.company = "İşletme / firma adınızı girin.";
  if (type === "bireysel" && values.extra && !(vehicleTypes as readonly string[]).includes(values.extra)) errors.extra = "Listeden bir araç türü seçin.";
  if (type === "esnaf" && values.extra && !/^(10|[1-9])$/.test(values.extra)) errors.extra = "1 ile 10 arasında bir sayı girin.";
  if (type === "filo" && values.extra && !/^[1-9]\d{0,4}$/.test(values.extra)) errors.extra = "Tır / kamyon sayısını rakamla girin.";
  if (data.get("kvkk") !== "on") errors.kvkk = "Devam etmek için KVKK onayınızı verin.";
  if (Object.keys(errors).length) return { errors, success: false };
  addLead({ ...values, type, phone, company: type === "bireysel" ? "" : values.company });
  return { errors: {}, success: true };
}
