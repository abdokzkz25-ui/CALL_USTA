// Client for the backoffice /api/agents/* routes (agents spec §4).
// The AI key never lives here: the phone only knows the backoffice URL and
// a demo token. Off unless EXPO_PUBLIC_AGENTS_ENABLED=true.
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
const TOKEN = process.env.EXPO_PUBLIC_AGENTS_TOKEN ?? '';

export const agentsEnabled = () => process.env.EXPO_PUBLIC_AGENTS_ENABLED === 'true' && !!URL_BASE;

/** Never throws: any network error, non-2xx or timeout becomes a fallback,
 * so the manual form is always what the driver falls back to. */
export async function postIntake(body: FormData | object, timeoutMs = 20000): Promise<IntakeResponse> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const request = fetch(`${URL_BASE}/api/agents/intake`, {
    method: 'POST',
    headers: isForm ? { 'x-agents-token': TOKEN } : { 'x-agents-token': TOKEN, 'Content-Type': 'application/json' },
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
  } catch {
    return { status: 'fallback', reason: timedOut ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export function reportDecision(runId: string, decision: 'confirmed' | 'edited' | 'discarded'): void {
  fetch(`${URL_BASE}/api/agents/runs/${runId}/decision`, {
    method: 'POST',
    headers: { 'x-agents-token': TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  }).catch(() => {});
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
