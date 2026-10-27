import { db } from "@/lib/demo/db";
import { CreateFleetForm } from "./CreateFleetForm";

export default async function CreateFleetPage() {
  const paymentMethods = [...db.payment_methods].sort((a, b) => a.name.localeCompare(b.name, "tr"));

  return (
    <div className="card p-6 sm:p-8">
      <h1 className="mb-1 text-xl font-bold">Filonuzu oluşturun</h1>
      <p className="mb-6 text-sm text-muted">
        Şirketinizi tanıyalım. Her yeni filoyu, şoförleri iş talebi açmadan önce inceliyoruz — ama
        şoförleriniz beklemeden hemen katılıp kendi profillerini doldurmaya başlayabilir.
      </p>
      <CreateFleetForm paymentMethods={paymentMethods} />
    </div>
  );
}
