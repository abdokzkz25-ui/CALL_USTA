"use client";

import { useActionState } from "react";
import { createFleet } from "./actions";

type PaymentMethod = { id: string; name: string };

export function CreateFleetForm({ paymentMethods }: { paymentMethods: PaymentMethod[] }) {
  const [state, formAction, pending] = useActionState<{ error: string | null }, FormData>(
    createFleet,
    { error: null }
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="text-xs font-semibold">
        Şirket unvanı
        <input name="name" required className="field" />
      </label>
      <label className="text-xs font-semibold">
        Vergi numarası
        <input name="tax_number" inputMode="numeric" className="field" />
      </label>
      <label className="text-xs font-semibold">
        Fatura yetkilisi adı soyadı
        <input name="billing_contact_name" required className="field" />
      </label>
      <label className="text-xs font-semibold">
        Fatura yetkilisi e-postası
        <input name="billing_contact_email" type="email" required className="field" />
      </label>
      <label className="text-xs font-semibold">
        Ödeme yöntemi
        <select name="payment_method_id" required defaultValue="" className="field">
          <option value="" disabled>
            Servise ödemede kullandığınız yöntem
          </option>
          {paymentMethods.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted">
        Usta Çağır ödeme almaz; ödemeyi doğrudan servise yaparsınız. Bu bilgi yalnızca kayıtlarınız içindir.
      </p>

      {state.error && <p className="text-sm text-red-700">{state.error}</p>}

      <button type="submit" disabled={pending} className="btn-primary mt-2">
        {pending ? "Oluşturuluyor…" : "Filoyu oluştur"}
      </button>
    </form>
  );
}
