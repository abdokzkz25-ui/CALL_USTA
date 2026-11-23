// COPY of callusta-app/src/data/issues.ts ids — keep in sync. The two apps
// share no package. ponytail: shared package when a monorepo exists.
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
