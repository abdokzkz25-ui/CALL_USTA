// The driver's vehicle: what we ask for, how it is checked and how it is shown.
// No react-native imports, so vehicle.test.ts runs with plain tsx.
export const vehicleTypes = ['tractor', 'truck', 'van', 'car', 'other'] as const;
export type VehicleType = (typeof vehicleTypes)[number];

/** What the form holds. The year is text while it is being typed. */
export type VehicleForm = { type: VehicleType | null; make: string; model: string; year: string; plate: string };
export const emptyVehicle: VehicleForm = { type: null, make: '', model: '', year: '', plate: '' };

/** Snapshot on a job (jobs.vehicle). It never holds the plate. */
export type JobVehicle = { type: VehicleType | null; make: string | null; model: string | null; year: number | null };

/** Arabic and Persian keyboards type their own digits; a plate and a year are stored with 0-9. */
export const asciiDigits = (s: string) =>
  s.replace(/[٠-٩۰-۹]/g, (c) => String((c.codePointAt(0)! - (c >= '۰' ? 0x06f0 : 0x0660))));

export const cleanVehicle = (v: VehicleForm): VehicleForm => ({
  type: v.type,
  make: v.make.trim(),
  model: v.model.trim(),
  year: asciiDigits(v.year).trim(),
  plate: asciiDigits(v.plate).trim().replace(/\s+/g, ' ').toUpperCase(),
});

/** i18n key of the first thing wrong with the form, or null when it can be saved. */
export function vehicleProblem(form: VehicleForm, thisYear = new Date().getFullYear()): string | null {
  const v = cleanVehicle(form);
  if (!v.type || !v.make || !v.model || !v.year || !v.plate) return 'vehicle.missing';
  const year = Number(v.year);
  if (!/^\d{4}$/.test(v.year) || year < 1950 || year > thisYear + 1) return 'vehicle.badYear';
  // Foreign trucks use the app too, so only the general shape is checked.
  if (!/^[\p{L}\d][\p{L}\d -]{2,14}$/u.test(v.plate) || !/\d/.test(v.plate)) return 'vehicle.badPlate';
  return null;
}

export type VehicleRowLike = { type?: string | null; make: string | null; model: string | null; year: number | null; plate: string | null };

export const vehicleFromRow = (r: VehicleRowLike | null | undefined): VehicleForm =>
  r
    ? {
        type: vehicleTypes.find((x) => x === r.type) ?? null,
        make: r.make ?? '', model: r.model ?? '', year: r.year == null ? '' : String(r.year), plate: r.plate ?? '',
      }
    : emptyVehicle;

export const vehicleToRow = (form: VehicleForm) => {
  const v = cleanVehicle(form);
  return { type: v.type, make: v.make, model: v.model, year: Number(v.year), plate: v.plate };
};

/** "Volvo FH 500 · 2018 · Çekici (TIR)", or null when the job has no vehicle. */
export function vehicleLabel(v: JobVehicle | null | undefined, t: (key: string) => string): string | null {
  if (!v) return null;
  return [[v.make, v.model].filter(Boolean).join(' '), v.year, v.type && t(`vehicle.types.${v.type}`)].filter(Boolean).join(' · ') || null;
}
