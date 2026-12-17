// Client for the backoffice /api/agents/* routes (agents spec §4).
// The AI key never lives here: the phone only knows the backoffice URL and
// the user's Supabase access token. Off unless EXPO_PUBLIC_AGENTS_ENABLED=true.
import type { IssueCategoryId } from '../data/issues';
import type { RequestMobility, RequestType } from '../data/fixtures';

export type IntakeDraft = {
  category: IssueCategoryId | null;
  subcategory: string | null;
  descriptionTr: string;
  descriptionOriginal: string;
  canMove: 'yes' | 'no' | 'unknown';
  serviceType: RequestType;
  safetyFlags: string[];
  landmark: string | null;
  truckDetails: { make?: string; model?: string; plate?: string } | null;
  uncertainFields: string[];
  followUpQuestions: string[];
  needs112: boolean;
};

export type IntakeResponse =
  | { status: 'ok'; runId: string; draft: IntakeDraft; transcript: string }
  | { status: 'fallback'; runId?: string; reason: string };

export type HomeForm = {
  description: string;
  selected: IssueCategoryId | null;
  subissue: string | null;
  blockingTraffic: boolean;
  mobility: RequestMobility;
  requestType: RequestType;
};

const URL_BASE = process.env.EXPO_PUBLIC_AGENTS_URL ?? '';

/** The signed-in user's Supabase token; null in demo mode. Loaded here and not
 * at the top of the file, so agentsClient.test.ts runs without react-native. */
export async function getAccessToken(): Promise<string | null> {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return null;
  const { supabase } = require('./supabase') as typeof import('./supabase');
  return (await supabase?.auth.getSession())?.data.session?.access_token ?? null;
}
async function authHeader(): Promise<Record<string, string>> {
  const t = await getAccessToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

export const agentsEnabled = () => process.env.EXPO_PUBLIC_AGENTS_ENABLED === 'true' && !!URL_BASE;

/** Never throws: any network error, non-2xx or timeout becomes a fallback,
 * so the manual form is always what the driver falls back to. */
export async function postIntake(body: FormData | object, timeoutMs = 20000): Promise<IntakeResponse> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const auth = await authHeader();
  const request = fetch(`${URL_BASE}/api/agents/intake`, {
    method: 'POST',
    headers: isForm ? auth : { ...auth, 'Content-Type': 'application/json' },
    body: isForm ? (body as FormData) : JSON.stringify(body),
    signal: ctrl.signal,
  }).then(async (res) => {
    if (!res.ok) return { status: 'fallback', reason: 'network' } as IntakeResponse;
    return (await res.json()) as IntakeResponse;
  });
  // Race too, so a fetch that ignores abort still can't hang the UI.
  const timeout = new Promise<IntakeResponse>((resolve) =>
    setTimeout(() => resolve({ status: 'fallback', reason: 'timeout' }), timeoutMs + 10));
  try {
    return await Promise.race([request, timeout]);
  } catch (e) {
    console.log('[agent] intake request failed', String(e));
    return { status: 'fallback', reason: timedOut ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export function reportDecision(runId: string, decision: 'confirmed' | 'edited' | 'discarded'): void {
  authHeader().then((auth) => fetch(`${URL_BASE}/api/agents/runs/${runId}/decision`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  })).catch(() => {});
}

/** Fill the Home form from a draft. Never erases what the driver already
 * typed or picked; safety toggles only switch on. */
export function mergeDraft(form: HomeForm, d: IntakeDraft): HomeForm {
  const said = d.descriptionOriginal.trim();
  return {
    description: form.description.trim() ? (said ? `${form.description}\n${said}` : form.description) : said,
    // Fill only what the driver left empty/default (review I-2).
    selected: form.selected ?? d.category,
    subissue: form.selected ? form.subissue : d.subcategory,
    blockingTraffic: form.blockingTraffic || d.safetyFlags.includes('blocking_traffic'),
    mobility: d.canMove === 'no' ? 'immobile' : form.mobility,
    requestType: form.requestType === 'repair' ? d.serviceType : form.requestType,
  };
}

/** Speech-to-text only (usta hands-free replies, driver voice answers). Never throws. */
export async function postTranscribe(fd: FormData, timeoutMs = 15000): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${URL_BASE}/api/agents/transcribe`, { method: 'POST', headers: await authHeader(), body: fd, signal: ctrl.signal });
    if (!res.ok) return null;
    const j = await res.json();
    return j.status === 'ok' && typeof j.text === 'string' ? j.text : null;
  } catch (e) {
    console.log('[agent] transcribe request failed', String(e));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** expo-speech voice for the app language. */
export const speechLang = (lang: string) => ({ tr: 'tr-TR', en: 'en-US', ar: 'ar-SA', ru: 'ru-RU', fa: 'fa-IR' } as Record<string, string>)[lang] ?? 'tr-TR';

/** Usta hands-free: map a short spoken reply to a job number (1-based) or 'skip'. */
export function pickFromSpeech(said: string, count: number): number | 'skip' | null {
  // Whole-word match: JS  is ASCII-only, so "üç"/"geç" need token compares.
  const words = said.toLocaleLowerCase('tr').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const has = (list: string[]) => words.some((w) => list.some((x) => w === x || (x.length > 3 && w.startsWith(x))));
  if (has(['geç', 'gec', 'hayır', 'hayir', 'sonra', 'pas', 'skip', 'next', 'no', 'нет', 'потом', 'لا', 'نه'])) return 'skip';
  const nums: [string[], number][] = [
    [['1', 'bir', 'birinci', 'one', 'first', 'один', 'перв', 'واحد', 'یک', 'اول'], 1],
    [['2', 'iki', 'ikinci', 'two', 'second', 'два', 'втор', 'اثنين', 'دو', 'دوم'], 2],
    [['3', 'üç', 'uc', 'üçüncü', 'three', 'third', 'три', 'трет', 'ثلاثة', 'سه', 'سوم'], 3],
  ];
  for (const [list, n] of nums) if (has(list) && n <= count) return n;
  return null;
}

/** "Tamam" / "evet" after the summary means "use it" — not a new breakdown message. */
export function isYes(said: string): boolean {
  const w = said.toLocaleLowerCase('tr').split(/[^\p{L}]+/u).filter(Boolean);
  return w.length > 0 && w.length <= 3 && w.some((x) => ['evet', 'tamam', 'tmm', 'olur', 'ekle', 'kullan', 'yes', 'ok', 'okay', 'да', 'نعم', 'بله', 'آره'].includes(x));
}
