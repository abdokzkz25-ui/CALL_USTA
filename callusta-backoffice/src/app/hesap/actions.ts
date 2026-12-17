"use server";

import { submitAccountRequest, submitFleetApplication } from "@/lib/data/accounts";
import { AUTH_DICT } from "../auth-i18n";
import { getLang } from "../get-lang";
import { getProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import { isPublicDemoBuild, isSupabaseConfigured, siteUrl } from "@/lib/supabase/config";
import { isAccountType, vehicleTypes, type FieldName, type LeadState } from "./types";
import { MAX_FLEET_CSV_BYTES, parseFleetTruckCsv } from "@/lib/data/fleet-csv";

export async function submitAccount(_previous: LeadState, data: FormData): Promise<LeadState> {
  const t = AUTH_DICT[await getLang()].hesap;
  if (isPublicDemoBuild()) return { errors: { type: t.demoDisabled }, success: false };
  const errors: LeadState["errors"] = {};
  const type = data.get("type");
  if (!isAccountType(type)) return { errors: { type: t.badType }, success: false };
  const values = { name: "", phone: "", company: "", extra: "", email: "" };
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
  if (type === "filo" && (!/^[1-9]\d{0,2}$/.test(values.extra) || Number(values.extra) > 500)) errors.extra = t.fleetCount;
  // Signed-in state comes from the server session, never the form.
  const account = type === "filo" ? await getProfile() : null;
  if (account) values.email = account.email ?? "";
  const password = typeof data.get("password") === "string" ? String(data.get("password")) : "";
  if (type === "filo" && !account && (password.length < 8 || password.length > 72)) errors.password = t.fleetPasswordWeak;
  if (type === "filo" && (!values.email || values.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))) errors.email = t.fleetEmail;
  if (data.get("kvkk") !== "on") errors.kvkk = t.kvkk;
  if (Object.keys(errors).length) return { errors, success: false };

  if (type === "filo") {
    const upload = data.get("fleet_csv");
    if (!(typeof File !== "undefined" && upload instanceof File) || upload.size === 0) {
      return { errors: { fleetCsv: t.fleetCsvRequired }, success: false };
    }
    if (upload.size > MAX_FLEET_CSV_BYTES) return { errors: { fleetCsv: t.fleetCsvTooLarge }, success: false };
    if (!upload.name.toLowerCase().endsWith(".csv")) return { errors: { fleetCsv: t.fleetCsvInvalid }, success: false };

    const parsed = parseFleetTruckCsv(await upload.text(), Number(values.extra));
    if (parsed.error) {
      const messages = {
        empty: t.fleetCsvInvalid,
        malformed: t.fleetCsvInvalid,
        headers: t.fleetCsvHeaders,
        tooManyRows: t.fleetCsvRows,
        rowShape: t.fleetCsvRowShape,
        invalidPlate: t.fleetCsvPlate,
        duplicatePlate: t.fleetCsvDuplicate,
        invalidYear: t.fleetCsvYear,
        invalidLocation: t.fleetCsvLocation,
        invalidText: t.fleetCsvText,
        countMismatch: t.fleetCsvCount,
      };
      return { errors: { fleetCsv: messages[parsed.error] }, success: false };
    }

    if (!account) {
      let emailRedirectTo: string;
      try {
        emailRedirectTo = `${siteUrl()}/auth/callback`;
      } catch {
        return { errors: { type: t.failed }, success: false };
      }
      // Supabase answers success for an existing email; never tell the user whether it is registered.
      const { error } = isSupabaseConfigured()
        ? await (await createClient()).auth.signUp({ email: values.email.toLowerCase(), password, options: { emailRedirectTo, data: { fleet_application: "true" } } })
        : { error: { code: "unconfigured" } };
      if (error) return { errors: error.code === "weak_password" ? { password: t.fleetPasswordWeak } : { type: t.failed }, success: false };
    }
    const result = await submitFleetApplication({
      name: values.name,
      phone,
      company: values.company,
      email: values.email.toLowerCase(),
      truckCount: Number(values.extra),
      trucks: parsed.rows,
    });
    if (result === "duplicate") return { errors: { type: t.fleetDuplicate }, success: false };
    if (result !== "ok") return { errors: { type: t.failed }, success: false };
    return { errors: {}, success: true, message: account ? t.fleetCreated : t.fleetCheckEmail };
  }

  const req = { ...values, type, phone, company: type === "bireysel" ? "" : values.company };
  if (!(await submitAccountRequest(req))) return { errors: { type: t.failed }, success: false };
  return { errors: {}, success: true };
}
