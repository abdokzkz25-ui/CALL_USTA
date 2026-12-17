// Real truck-breakdown taxonomy (researched — see docs/architecture/SAD.md scope amendment),
// not a guess: tires/brakes/electrical/engine cause the large majority of
// roadside breakdowns industry-wide, and these are the specific terms a
// mechanic or dispatcher actually uses for each. Ids map to i18n keys
// (`category.<id>` and `issue.<categoryId>.<subId>`) so the picker is
// fully translated, not just the top-level chips.
import type { FinishedJob } from './fixtures';

export type IssueCategoryId = 'electrical' | 'engine' | 'brakes' | 'tire' | 'diesel' | 'transmission' | 'trailer' | 'reefer';

export const issueCategoryIds: IssueCategoryId[] = [
  'electrical',
  'engine',
  'brakes',
  'tire',
  'diesel',
  'transmission',
  'trailer',
  'reefer',
];

export const subissueIdsByCategory: Record<IssueCategoryId, string[]> = {
  electrical: ['wontStart', 'alternator', 'fuse', 'wiring', 'dashLights', 'lights'],
  engine: ['wontStart', 'overheating', 'lossOfPower', 'checkEngine', 'smoke', 'oilLeak'],
  brakes: ['airLeak', 'warningLight', 'padsWorn', 'dragging'],
  tire: ['blowout', 'flat', 'valveStem', 'unevenWear'],
  diesel: ['fuelGelling', 'cloggedFilter', 'defFault', 'injector'],
  transmission: ['wontShift', 'slipping', 'clutch', 'grinding'],
  trailer: ['landingGear', 'lights', 'doorSeal', 'coupling'],
  reefer: ['notCooling', 'wontStart', 'alarmCode', 'compressor'],
};

/** Builds the "Electrical — dash lights flickering" style summary from a
 * translation function and the ids captured on Home — never a hardcoded
 * English string, so it re-renders correctly in whatever language is
 * active wherever it's shown (Quote, MechanicJob, MechanicTracking). */
/** Title of a finished job in a list. */
export function finishedJobTitle(t: (key: string) => string, j: FinishedJob): string {
  if (j.titleKey) return t(j.titleKey);
  return j.isTow && !j.category ? t('towingDashboard.towOnlyTag') : describeIssue(t, j.category ?? null, j.subcategory ?? null, '').summary;
}

export function describeIssue(
  t: (key: string, vars?: Record<string, string | number>) => string,
  categoryId: IssueCategoryId | null,
  subissueId: string | null,
  description: string
): { summary: string; note: string } {
  if (!categoryId) {
    return { summary: t('issue.notSure'), note: description || '' };
  }
  const categoryLabel = t(`category.${categoryId}`);
  const subLabel = subissueId ? t(`issue.${categoryId}.${subissueId}`) : null;
  const summary = subLabel ? `${categoryLabel} — ${subLabel}` : categoryLabel;
  const note = description || (subLabel ?? t('issue.notSure'));
  return { summary, note };
}
