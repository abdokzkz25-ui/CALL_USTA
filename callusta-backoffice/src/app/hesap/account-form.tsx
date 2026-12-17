"use client";

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { PasswordField } from "@/components/PasswordField";
import { submitAccount } from "./actions";
import { accountTypes, vehicleTypes, type AccountType, type FieldName, type LeadState } from "./types";

type PwLabels = { label: string; hint: string; show: string; hide: string; signedInNote: string };

export function AccountForm({ initialType, signedIn, pw }: { initialType: AccountType; signedIn: boolean; pw: PwLabels }) {
  const [type, setType] = useState(initialType);
  // Locked while a submission is in flight, so the type can't change under it.
  const [busy, setBusy] = useState(false);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  function onRadioKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (busy) return;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % accountTypes.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index + accountTypes.length - 1) % accountTypes.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = accountTypes.length - 1;
    else return;
    event.preventDefault();
    setType(accountTypes[next].id);
    radios.current[next]?.focus();
  }
  return (
    <>
      <div role="radiogroup" aria-label="Hesap türü" className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-3.5">
        {accountTypes.map((item, index) => {
          const selected = type === item.id;
          return (
            <button key={item.id} ref={(node) => { radios.current[index] = node; }} type="button" role="radio"
              aria-checked={selected} tabIndex={selected ? 0 : -1} aria-disabled={busy}
              onClick={() => { if (!busy) setType(item.id); }} onKeyDown={(event) => onRadioKey(event, index)}
              className={"flex min-h-[170px] cursor-pointer flex-col gap-2 rounded-3xl border-2 p-[22px] text-left " +
                (selected ? "border-ink bg-ink text-white" : "border-panel-line bg-white text-ink hover:border-ink")}>
              <span className={"self-start rounded-full px-2.5 py-[5px] text-[11px] font-bold " + (selected ? "bg-white/14" : "bg-panel text-muted")}>{item.badge}</span>
              <span className="text-[22px] font-extrabold">{item.label}</span>
              <span className={"text-sm leading-[1.45] " + (selected ? "text-white/75" : "text-muted")}>{item.desc}</span>
            </button>
          );
        })}
      </div>
      <DetailsForm key={type} type={type} onBusy={setBusy} signedIn={signedIn} pw={pw} />
    </>
  );
}

function DetailsForm({ type, onBusy, signedIn, pw }: { type: AccountType; onBusy: (busy: boolean) => void; signedIn: boolean; pw: PwLabels }) {
  const current = accountTypes.find((item) => item.id === type)!;
  const [state, action, pending] = useActionState<LeadState, FormData>(submitAccount, { errors: {}, success: false });
  useEffect(() => onBusy(pending), [pending, onBusy]);
  const [values, setValues] = useState({ name: "", phone: "", company: "", extra: "", email: "" });
  const [consent, setConsent] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const [csvName, setCsvName] = useState("");
  const [draggingCsv, setDraggingCsv] = useState(false);
  useEffect(() => {
    if (state.success) successRef.current?.focus();
    else if (Object.keys(state.errors).length) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  if (state.success) {
    const message = type === "filo"
      ? "Başvurunuz alındı. Bilgilerinizi inceliyoruz; filo erişimi onaydan sonra açılır."
      : type === "usta"
      ? "Kimlik ve ustalık belgesi doğrulaması için sizinle iletişime geçeceğiz."
      : type === "esnaf"
        ? "Esnaf paketi açıldığında sizi arayacağız."
        : "Bölgenize açıldığımızda ilk siz haberdar olursunuz.";
    return (
      <div ref={successRef} tabIndex={-1} role="status" className="mt-10 rounded-[28px] border border-panel-line bg-white p-6 outline-offset-4 focus:outline-2 focus:outline-accent-dark sm:p-8">
        <span aria-hidden="true" className="mb-4 grid size-12 place-items-center rounded-full bg-signal text-2xl text-ink">✓</span>
        <h2 className="text-2xl font-extrabold">Kaydınız alındı</h2>
        <p className="mt-3 text-muted">{state.message ?? message}</p>
        <Link href="/" className="mt-5 inline-flex min-h-11 items-center font-semibold text-accent-dark underline">Ana sayfaya dön</Link>
      </div>
    );
  }

  function field(name: FieldName, label: string, placeholder?: string) {
    return (
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold" htmlFor={name}>
        {label}
        {name === "extra" && type === "bireysel" ? (
          <select id={name} name={name} value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })}
            aria-invalid={!!state.errors[name]} aria-describedby={state.errors[name] ? name + "-error" : undefined} className="field">
            <option value="">Seçin (isteğe bağlı)</option>
            {vehicleTypes.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        ) : (
        <input id={name} name={name} type={name === "phone" ? "tel" : name === "email" ? "email" : name === "extra" && type === "esnaf" ? "number" : "text"}
          min={name === "extra" && type === "esnaf" ? 1 : undefined} max={name === "extra" && type === "esnaf" ? 10 : undefined}
          autoComplete={name === "name" ? "name" : name === "phone" ? "tel" : name === "company" ? "organization" : name === "email" ? "email" : "off"}
          required={name !== "extra" || type === "filo"} maxLength={name === "email" ? 254 : 120} placeholder={placeholder}
          value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })}
          aria-invalid={!!state.errors[name]} aria-describedby={state.errors[name] ? name + "-error" : undefined}
          className="field" />
        )}
        {state.errors[name] && <span id={name + "-error"} className="font-normal text-red-700">{state.errors[name]}</span>}
      </label>
    );
  }

  return (
    <form ref={formRef} action={action} noValidate aria-busy={pending}
      className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-6 gap-y-[18px] rounded-[28px] border border-panel-line bg-white p-6 sm:p-8">
      <input type="hidden" name="type" value={type} />
      <p className="col-span-full text-[13px] font-extrabold tracking-[0.16em] text-accent-dark uppercase">Adım 2 / 2 · {current.label}</p>
      {field("name", "Ad soyad")}
      {field("phone", "Cep telefonu", "05XX XXX XX XX")}
      {current.company && field("company", current.companyLabel)}
      {field("extra", current.extraLabel, current.extraHint)}
      {type === "filo" && !signedIn && field("email", "E-posta", "ad@firma.com")}
      {type === "filo" && !signedIn && (
        <div className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold">
          <label htmlFor="password">{pw.label}</label>
          <PasswordField id="password" autoComplete="new-password" minLength={8} show={pw.show} hide={pw.hide}
            invalid={!!state.errors.password} describedBy={state.errors.password ? "password-error" : "password-hint"} />
          {state.errors.password
            ? <span id="password-error" className="font-normal text-red-700">{state.errors.password}</span>
            : <span id="password-hint" className="font-normal text-muted">{pw.hint}</span>}
        </div>
      )}
      {type === "filo" && signedIn && <p className="col-span-full text-sm text-muted">{pw.signedInNote}</p>}
      {type === "filo" && (
        <div className="col-span-full">
          <div
            onDragEnter={(event) => { event.preventDefault(); setDraggingCsv(true); }}
            onDragOver={(event) => { event.preventDefault(); setDraggingCsv(true); }}
            onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDraggingCsv(false); }}
            onDrop={(event) => {
              event.preventDefault();
              setDraggingCsv(false);
              const file = event.dataTransfer.files.item(0);
              if (!file || !csvInputRef.current) return;
              const transfer = new DataTransfer();
              transfer.items.add(file);
              csvInputRef.current.files = transfer.files;
              setCsvName(file.name);
            }}
            className={`rounded-2xl border-2 border-dashed p-5 transition ${draggingCsv ? "border-accent bg-accent/5" : "border-panel-line bg-panel/30"}`}
          >
            <input
              ref={csvInputRef}
              className="sr-only"
              type="file"
              name="fleet_csv"
              accept=".csv,text/csv"
              aria-label="Kamyon envanteri CSV dosyası"
              aria-invalid={!!state.errors.fleetCsv}
              aria-describedby={state.errors.fleetCsv ? "fleet-csv-error" : "fleet-csv-help"}
              onChange={(event) => setCsvName(event.target.files?.[0]?.name ?? "")}
            />
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold">Kamyon envanterinizi CSV olarak yükleyin</p>
                <p id="fleet-csv-help" className="mt-1 text-sm text-muted">Her satıra bir kamyon, bağlı olduğu depo ve depo koordinatlarını girin. En fazla 500 satır, 512 KB.</p>
                <p className="mt-1 text-xs text-muted">Sürücü kişisel bilgilerini veya canlı GPS konumunu eklemeyin. Canlı konum, sürücünün mobil uygulamasından gelir.</p>
              </div>
              <button type="button" className="min-h-11 rounded-xl border border-line bg-white px-4 font-semibold" onClick={() => csvInputRef.current?.click()}>
                {csvName || "CSV dosyasını seçin"}
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">Dosyanızı buraya sürükleyip bırakın veya <a className="font-semibold text-accent-dark underline" href="/fleet-trucks-template.csv" download>CSV şablonunu indirin</a>.</p>
          </div>
          {state.errors.fleetCsv && <p id="fleet-csv-error" className="mt-2 text-sm text-red-700">{state.errors.fleetCsv}</p>}
        </div>
      )}
      <div className="col-span-full">
        <div className="flex items-start gap-2.5 text-sm leading-[1.45] text-muted">
          <label htmlFor="kvkk" className="flex min-h-11 min-w-11 cursor-pointer items-start justify-center pt-0.5">
            <input id="kvkk" type="checkbox" name="kvkk" required checked={consent} onChange={(event) => setConsent(event.target.checked)}
              aria-invalid={!!state.errors.kvkk} aria-describedby={state.errors.kvkk ? "kvkk-error" : undefined}
              className="size-5 cursor-pointer accent-accent-dark" />
            <span className="sr-only">KVKK onayı</span>
          </label>
          <span><Link href="/kvkk" className="inline-flex min-h-11 items-center text-accent-dark underline hover:text-ink">KVKK Aydınlatma Metni</Link><label htmlFor="kvkk" className="cursor-pointer">&apos;ni okudum; hesabım için benimle iletişime geçilmesini kabul ediyorum.</label></span>
        </div>
        {state.errors.kvkk && <p id="kvkk-error" className="mt-1 text-sm text-red-700">{state.errors.kvkk}</p>}
      </div>
      {Object.keys(state.errors).length > 0 && <p role="alert" className="col-span-full text-sm text-red-700">{state.errors.type || "Lütfen işaretli alanları kontrol edin."}</p>}
      <div className="col-span-full flex flex-wrap items-center justify-between gap-3.5">
        <p className={"text-sm font-semibold " + (type === "filo" || type === "usta" ? "text-signal-dark" : "text-accent-dark")}>{current.note}</p>
        <button type="submit" disabled={pending} className="btn-primary w-full cursor-pointer disabled:cursor-wait sm:w-auto">
          {pending ? "Gönderiliyor…" : current.cta + " →"}
        </button>
      </div>
    </form>
  );
}
