"use server";

import { createFleetForSignedInUser, submitAccountRequest } from "@/lib/data/accounts";
import { AUTH_DICT } from "../auth-i18n";
import { getLang } from "../get-lang";
import { isAccountType, vehicleTypes, type FieldName, type LeadState } from "./types";

export async function submitAccount(_previous: LeadState, data: FormData): Promise<LeadState> {
  const t = AUTH_DICT[await getLang()].hesap;
  const errors: LeadState["errors"] = {};
  const type = data.get("type");
  if (!isAccountType(type)) return { errors: { type: t.badType }, success: false };
  const values = { name: "", phone: "", company: "", extra: "" };
  for (const key of Object.keys(values) as FieldName[]) {
    const value = data.get(key);
    values[key] = typeof value === "string" ? value.trim() : "";
    if (values[key].length > 120) errors[key] = t.tooLong;
  }
  if (!values.name) errors.name = t.name;
  const phone = values.phone.replace(/\s/g, "");
  if (!/^0?5\d{9}$/.test(phone)) errors.phone = t.phone;
  if (type !== "bireysel" && !values.company) errors.company = t.company;
  if (type === "bireysel" && values.extra && !(vehicleTypes as readonly string[]).includes(values.extra)) errors.extra = t.vehicle;
  if (type === "esnaf" && values.extra && !/^(10|[1-9])$/.test(values.extra)) errors.extra = t.shopCount;
  if (type === "filo" && values.extra && !/^[1-9]\d{0,4}$/.test(values.extra)) errors.extra = t.fleetCount;
  if (data.get("kvkk") !== "on") errors.kvkk = t.kvkk;
  if (Object.keys(errors).length) return { errors, success: false };
  const req = { ...values, type, phone, company: type === "bireysel" ? "" : values.company };
  // Staff always get the request (they call to verify); a signed-in plain
  // driver asking for a fleet also gets the pending fleet row via the RPC.
  if (!(await submitAccountRequest(req))) return { errors: { type: t.failed }, success: false };
  if (type === "filo") {
    const fleet = await createFleetForSignedInUser(req);
    if (fleet === "error") return { errors: { type: t.failed }, success: false };
    if (fleet === "ok") return { errors: {}, success: true, message: t.fleetCreated };
  }
  return { errors: {}, success: true };
}
