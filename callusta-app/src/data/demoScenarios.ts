// One-tap demo scenarios for the ⋯ menu: each signs in as the right seeded
// account, puts a job in exactly the state a screen needs, and says where
// to go. Saves replaying the whole flow (and waiting on the simulated
// counterparty) to show one screen during a pitch or a test pass.
import type { JobRow } from './jobsRepository';
import type { RootStackParamList } from '../navigation/types';
import { baseJob, db, insertQuote, newId, nowIso, simPausedJobIds, DEMO_PASSWORD, DemoRole, SIM_MECHANIC_ID, SIM_TOWING_ID } from './demoDb';
import { defaultDriverCoord, driverAccount, paymentState, setDriverPin, LineItem } from './fixtures';
import { switchActiveJobTo } from './jobsRepository';
import { signIn } from '../lib/demoAuth';

export type Scenario = {
  label: string;
  route: keyof RootStackParamList;
  params?: object;
  role: DemoRole;
  email: string;
  /** Creates the job for this scenario; omit for "just sign in". */
  job?: Partial<JobRow>;
  quote?: LineItem[];
  chat?: { fromDriver: boolean; text: string }[];
  /** Freeze the job so the simulated counterparty doesn't move it on. */
  paused?: boolean;
};

const DRIVER = 'driver@demo.callusta';
const FLEET = 'fleet@demo.callusta';
const MECHANIC = 'mechanic@demo.callusta';
const TOW = 'tow@demo.callusta';

const REPAIR: LineItem[] = [
  { key: 'diagnostic', amount: 1500 },
  { key: 'labor', amount: 4000 },
  { key: 'minorParts', amount: 1250 },
];
const TOW_PRICE: LineItem[] = [{ key: 'labor', amount: 9000 }];
const RANGE = { price_range_min: 5000, price_range_max: 8500, range_comment: 'Elektrik arızası gibi — muhtemelen gevşek şase bağlantısı ya da alternatör kayışı.' };
const ELECTRICAL = { category: 'electrical' as const, subcategory: 'dashLights', description: 'Gösterge ışıkları yanıp sönüyor, motor çalışıyor.' };
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export const scenarios: Scenario[] = [
  // — Driver (owner-operator) —
  { label: '1 · Sürücü: yeni talep (Home, konum hazır)', role: 'driver', email: DRIVER, route: 'Home' },
  { label: '2 · Sürücü: fiyat aralığı geldi', role: 'driver', email: DRIVER, route: 'Matching', job: { ...ELECTRICAL, mechanic_id: SIM_MECHANIC_ID, status: 'range_proposed', ...RANGE }, paused: true },
  { label: '3 · Sürücü: usta yolda', role: 'driver', email: DRIVER, route: 'Tracking', job: { ...ELECTRICAL, mechanic_id: SIM_MECHANIC_ID, status: 'mechanic_en_route', ...RANGE, range_accepted_at: ago(5) }, paused: true },
  { label: '4 · Sürücü: kesin fiyat geldi', role: 'driver', email: DRIVER, route: 'Quote', job: { ...ELECTRICAL, mechanic_id: SIM_MECHANIC_ID, status: 'quoted', repair_location: 'mobile', ...RANGE }, quote: REPAIR, paused: true },
  {
    label: '5 · Sürücü: onarım sürüyor + mesajlar', role: 'driver', email: DRIVER, route: 'Chat',
    job: { ...ELECTRICAL, mechanic_id: SIM_MECHANIC_ID, status: 'repairing', repair_location: 'mobile', ...RANGE }, quote: REPAIR, paused: true,
    chat: [
      { fromDriver: false, text: '6 dakikaya oradayım. Dilovası gişelerini geçtiniz mi?' },
      { fromDriver: true, text: 'Evet, beyaz Actros, 34 ABC 107. Dörtlüler yanıyor, emniyet şeridindeyim.' },
      { fromDriver: false, text: 'Tamam. Reflektörü koyun, araçtan uzak durun, geliyorum.' },
      { fromDriver: false, text: 'Şase topraklaması gevşemiş, sigorta kutusunu da değiştiriyorum. 30 dk sürer.' },
    ],
  },
  { label: '6 · Sürücü: iş bitti → ödeme', role: 'driver', email: DRIVER, route: 'Payment', job: { ...ELECTRICAL, mechanic_id: SIM_MECHANIC_ID, status: 'completed', repair_location: 'mobile' }, quote: REPAIR, paused: true },
  { label: '7 · Sürücü: fatura ve puan', role: 'driver', email: DRIVER, route: 'Invoice', job: { ...ELECTRICAL, mechanic_id: SIM_MECHANIC_ID, status: 'completed', repair_location: 'mobile' }, quote: REPAIR, paused: true },
  { label: '8 · Sürücü: tamir geçmişi', role: 'driver', email: DRIVER, route: 'RepairHistory' },

  // — Towing —
  {
    label: '9 · Sürücü: sadece çekici, fiyat geldi', role: 'driver', email: DRIVER, route: 'Quote',
    job: { request_type: 'tow_only', mobility: 'immobile', released_to_towing_companies: true, towing_company_id: SIM_TOWING_ID, status: 'quoted', dropoff_address: 'Dilovası Tır Parkı', description: 'Tır çalışmıyor.' },
    quote: TOW_PRICE, paused: true,
  },
  {
    label: '10 · Sürücü: çekici + tamir, çekici fiyatı', role: 'driver', email: DRIVER, route: 'Quote',
    job: { request_type: 'tow_and_repair', mobility: 'immobile', mechanic_id: SIM_MECHANIC_ID, status: 'quoted', description: 'Şanzıman kilitlendi.' },
    quote: TOW_PRICE, paused: true,
  },
  {
    label: '11 · Sürücü: kimse çekici kabul etmedi', role: 'driver', email: DRIVER, route: 'Matching',
    job: { request_type: 'tow_only', mobility: 'immobile', released_to_towing_companies: true, released_to_towing_mechanics: true, status: 'requested', dropoff_address: 'Gebze OSB', created_at: ago(10) },
    paused: true,
  },

  // — Fleet driver (approvals decided by the fleet manager) —
  { label: '12 · Filo şoförü: aralık filo onayında', role: 'driver', email: FLEET, route: 'Matching', job: { ...ELECTRICAL, fleet_id: 'demo-fleet', mechanic_id: SIM_MECHANIC_ID, status: 'range_pending_fleet_approval', fleet_pending_since: ago(2), ...RANGE }, paused: true },
  { label: '13 · Filo şoförü: onay gecikti (15 dk+)', role: 'driver', email: FLEET, route: 'Matching', job: { ...ELECTRICAL, fleet_id: 'demo-fleet', mechanic_id: SIM_MECHANIC_ID, status: 'range_pending_fleet_approval', fleet_pending_since: ago(22), ...RANGE }, paused: true },
  { label: '14 · Filo şoförü: kesin fiyat filo onayında', role: 'driver', email: FLEET, route: 'FleetApproval', job: { ...ELECTRICAL, fleet_id: 'demo-fleet', mechanic_id: SIM_MECHANIC_ID, status: 'fleet_approval_pending', fleet_pending_since: ago(3), ...RANGE }, quote: REPAIR, paused: true },
  {
    label: '15 · Filo şoförü: filo reddetti', role: 'driver', email: FLEET, route: 'Matching',
    job: { ...ELECTRICAL, fleet_id: 'demo-fleet', mechanic_id: SIM_MECHANIC_ID, status: 'cancelled', cancelled_by: 'fleet_manager', fleet_decision_reason: 'Bu tutar filo limitinin üstünde. Lütfen yetkili servise gidin.', ...RANGE },
    paused: true,
  },

  // — Edge cases —
  { label: '16 · Uç durum: yakında usta yok', role: 'driver', email: DRIVER, route: 'EdgeNoMechanic', job: { ...ELECTRICAL, status: 'requested' }, paused: true },
  { label: '17 · Uç durum: usta işi bıraktı', role: 'driver', email: DRIVER, route: 'EdgeDeclined' },

  // — Providers —
  { label: '18 · Usta: panel (açık işler)', role: 'mechanic', email: MECHANIC, route: 'MechanicDashboard' },
  {
    label: '19 · Usta: kabul edilen iş, yolda', role: 'mechanic', email: MECHANIC, route: 'MechanicTracking',
    job: { ...ELECTRICAL, driver_id: 'sim-driver', mechanic_id: 'demo-mechanic', status: 'accepted', repair_location: 'mobile', ...RANGE },
    quote: REPAIR, paused: true,
  },
  { label: '20 · Çekici firması: panel (açık çekici işleri)', role: 'towing_company', email: TOW, route: 'TowingCompanyDashboard' },
];

/** Signs in, builds the scenario's job and returns where to navigate. */
export function runScenario(s: Scenario): { route: keyof RootStackParamList; params?: object } {
  signIn(s.email, DEMO_PASSWORD, s.role);
  const userId = db.profiles.find((p) => p.email === s.email)!.id;

  if (s.role === 'driver') {
    // A placed pin, so Home's YARDIM works straight away.
    setDriverPin({ ...defaultDriverCoord }, 'manual');
    const isFleet = s.email === FLEET;
    driverAccount.employmentType = isFleet ? 'company-driver' : 'owner-operator';
    driverAccount.fleetName = isFleet ? 'Yılmaz Lojistik' : '';
    paymentState.method = isFleet ? 'fleet' : 'card';
  }

  if (s.job) {
    const job = baseJob({ driver_id: userId, lat: defaultDriverCoord.latitude, lng: defaultDriverCoord.longitude, ...s.job });
    db.jobs.push(job);
    if (s.quote) {
      insertQuote({
        job_id: job.id,
        mechanic_id: job.mechanic_id,
        towing_company_id: job.towing_company_id,
        line_items: s.quote,
        total: s.quote.reduce((sum, li) => sum + li.amount, 0),
        status: ['accepted', 'repairing', 'completed'].includes(job.status) ? 'accepted' : 'pending',
      });
    }
    for (const m of s.chat ?? []) {
      db.chat_messages.push({ id: newId('msg'), job_id: job.id, sender_id: m.fromDriver ? userId : job.mechanic_id ?? SIM_MECHANIC_ID, text: m.text, created_at: nowIso() });
    }
    if (s.paused) simPausedJobIds.add(job.id);
    switchActiveJobTo(job.id);
  } else {
    switchActiveJobTo(null);
  }
  return { route: s.route, params: s.params };
}
