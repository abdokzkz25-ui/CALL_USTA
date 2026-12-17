// Whole-system test. Real phone app and real website (production builds) run
// against one real database, each person in their own browser.
//   npm test                 build both apps, then run
//   SKIP_BUILD=1 npm test    reuse the last build
//   HEADED=1 npm test        watch it
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import http from 'node:http';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { ANON_KEY, SERVICE_KEY, startBackend } from './lib/backend.mjs';
import { buildApp, buildWeb } from './lib/build.mjs';
import trModule from '../callusta-app/src/i18n/tr';
import { FLEET_DICT } from '../callusta-backoffice/src/app/fleet/fleet-i18n';

// The app has no "type": "module", so tsx hands over its CommonJS wrapper.
const tr: typeof trModule = (trModule as any).default ?? trModule;
const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'e2e/.build');
// Fixed ports: both apps bake the backend address in at build time.
const API = 'http://127.0.0.1:54390';
const WEB = 'http://127.0.0.1:3990';
const APP = 'http://127.0.0.1:8190';
const PASSWORD = 'e2e-password-1';
const web = FLEET_DICT.tr;

let backend: Awaited<ReturnType<typeof startBackend>>;
let browser: Browser;
let webServer: ChildProcess;
let appServer: http.Server;
const pages: [string, Page][] = [];

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));
const lira = (n: number) => `₺${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

// ---------- People ----------
async function open(who: string, url: string): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: url.startsWith(APP) ? { width: 400, height: 860 } : { width: 1280, height: 900 },
    locale: 'tr-TR', geolocation: { latitude: 40.8028, longitude: 29.4307 }, permissions: ['geolocation'], reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  pages.push([who, page]);
  // Usta Bot opens by itself when a job appears; its own test turns it on.
  if (url.startsWith(APP) && !who.includes('AI')) await page.addInitScript(() => localStorage.setItem('ustaBot.enabled', 'false'));
  await page.goto(url);
  return page;
}
const errors: string[] = [];

/** Taps the visible control with this text; waits until it is there and enabled. */
const tap = (p: Page, text: string | RegExp) => p.getByText(text, { exact: typeof text === 'string' }).locator('visible=true').last().click();
const see = (p: Page, text: string | RegExp) => p.getByText(text, { exact: typeof text === 'string' }).locator('visible=true').last().waitFor();
const inputs = (p: Page) => p.locator('input:visible, textarea:visible');

type Service = 'svcRepair' | 'svcTow' | 'svcBoth';
const ACTROS = { type: tr.vehicle.types.tractor, make: 'Mercedes-Benz', model: 'Actros', year: '2019', plate: '34 abc 123' };
async function fillVehicle(p: Page, v: Partial<typeof ACTROS> = ACTROS) {
  if (v.type) await tap(p, v.type);
  for (const k of ['make', 'model', 'year', 'plate'] as const) {
    if (v[k] != null) await p.getByPlaceholder(tr.vehicle[`${k}Placeholder`], { exact: true }).locator('visible=true').fill(v[k]);
  }
}
const vehicles = (email: string) =>
  backend.sql(`select v.type, v.make, v.model, v.year, v.plate from vehicles v join profiles p on p.id = v.driver_id where p.email = $1`, [email]);
/** From Welcome to the login / sign-up screen. */
async function toAuth(p: Page, service?: Service) {
  await tap(p, service ? tr.welcome.ustaTileSub : tr.welcome.driverTileSub);
  if (service) await tap(p, tr.welcome[service]);
  await p.getByRole('button').filter({ hasText: tr.welcome.continueAs }).last().click();
}
/** Signs a new person up through the phone app's own screens. */
async function signUp(who: string, email: string, service?: Service, url = APP, before?: (p: Page) => Promise<void>) {
  const p = await open(who, url);
  await toAuth(p, service);
  await tap(p, tr.auth.signupTab);
  await inputs(p).nth(0).fill(who);
  await inputs(p).nth(1).fill(email);
  await inputs(p).nth(2).fill(PASSWORD);
  if (!service) await fillVehicle(p);
  await before?.(p);
  await tap(p, tr.auth.createAccountBtn);
  await see(p, service === 'svcTow' ? tr.towingDashboard.openRequests : service ? tr.mechanicDashboard.openRequests : tr.home.sosLabel);
  return p;
}
const goOnline = (p: Page) => p.getByRole('switch').locator('visible=true').first().click();

// ---------- Job steps ----------
async function askForHelp(p: Page, category: string, issue: string) {
  await tap(p, category);
  await tap(p, issue);
  await tap(p, tr.home.sosLabel);
  await see(p, tr.matching.title);
}
async function sendRange(p: Page, summary: string | RegExp, min: number, max: number) {
  await tap(p, summary);
  await tap(p, tr.mechanicJob.accept);
  await inputs(p).nth(0).fill(String(min));
  await inputs(p).nth(1).fill(String(max));
  await inputs(p).nth(2).fill('Yedek lastik gerekebilir');
  await tap(p, tr.mechanicJob.sendRange);
  await see(p, tr.mechanicJob.awaitingRangeTitle);
}
async function priceOnSite(p: Page, price: number) {
  await tap(p, tr.mechanicJob.fixHere);
  await inputs(p).last().fill(String(price));
  await tap(p, tr.mechanicJob.sendQuote);
  await see(p, tr.mechanicJob.towAwaitingTitle);
}
async function doTheWork(p: Page, arrived: boolean) {
  const [arrive, start, finish] = tr.mechanicTracking.nextActions;
  if (!arrived) await tap(p, arrive);
  await tap(p, start);
  await tap(p, finish);
  await see(p, tr.mechanicTracking.jobCompleted);
}
const job = async (email: string, type = 'repair') =>
  (await backend.sql(
    `select j.*, j.status::text status, (select json_agg(q order by q.created_at) from quotes q where q.job_id = j.id) quotes
     from jobs j join profiles p on p.id = j.driver_id where p.email = $1 and j.request_type::text = $2 order by j.created_at desc limit 1`, [email, type]))[0];

/** A signed-in person calling the API by hand, like a modified app would. */
async function attacker(email: string) {
  const s = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify({ email, password: PASSWORD }) })).json();
  const call = (method: string, path: string, body?: object) => fetch(`${API}/rest/v1/${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: ANON_KEY, authorization: `Bearer ${s.access_token}`, 'content-type': 'application/json', prefer: 'return=representation' },
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  return { call, token: s.access_token as string };
}

// ---------- Start and stop ----------
before(async () => {
  mkdirSync(OUT, { recursive: true });
  if (!process.env.SKIP_BUILD) {
    console.log('building the phone app');
    buildApp(ROOT, OUT, {
      EXPO_PUBLIC_SUPABASE_URL: API, EXPO_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY, EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'e2e',
      EXPO_PUBLIC_AGENTS_ENABLED: 'true', EXPO_PUBLIC_AGENTS_URL: APP, // passed on to the website below
    });
    console.log('building the website');
    buildWeb(ROOT, OUT, { NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY, NEXT_PUBLIC_SITE_URL: WEB });
  }
  backend = await startBackend(join(ROOT, 'callusta-backoffice/supabase/migrations'), 54390);

  webServer = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3990'], {
    cwd: join(OUT, 'web'), stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env, NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY, NEXT_PUBLIC_SITE_URL: WEB,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, AGENTS_ENABLED: 'true',
      LLM_CHAIN: '', LLM_PROVIDER: 'openai-compatible', LLM_BASE_URL: `${API}/llm`, LLM_API_KEY: 'e2e', LLM_MODEL: 'scripted',
    },
  });
  const dist = join(OUT, 'app/dist');
  appServer = http.createServer((q, r) => {
    // A phone can call the website directly; a browser would need CORS headers
    // the website rightly does not send. So AI calls go through this server.
    if (q.url!.startsWith('/api/agents/')) {
      q.pipe(http.request(WEB + q.url, { method: q.method, headers: q.headers }, (up) => { r.writeHead(up.statusCode!, up.headers); up.pipe(r); }));
      return;
    }
    const f = join(dist, decodeURIComponent(new URL(q.url!, APP).pathname));
    const file = f.startsWith(dist) && existsSync(f) && statSync(f).isFile() ? f : join(dist, 'index.html');
    r.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    createReadStream(file).pipe(r);
  }).listen(8190, '127.0.0.1');

  for (let i = 0; ; i++) {
    if (await fetch(`${WEB}/login`).then((r) => r.ok, () => false)) break;
    assert.ok(i < 60 && webServer.exitCode === null, 'the website did not start');
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.E2E_CHROMIUM || undefined });
});

after(async () => {
  await browser?.close();
  appServer?.closeAllConnections();
  appServer?.close();
  webServer?.kill();
  await backend?.stop();
});

/** On failure, saves what every person was looking at. */
function journey(name: string, options: { todo?: string }, body: () => Promise<void>) {
  test(name, { timeout: 180_000, ...options }, async () => {
    pages.length = 0;
    errors.length = 0;
    try {
      await body();
      assert.deepEqual(errors, [], 'no page crashed');
    } catch (e) {
      mkdirSync(join(OUT, 'failures'), { recursive: true });
      for (const [who, p] of pages) await p.screenshot({ path: join(OUT, 'failures', `${name} - ${who}.png`.replace(/[^\w .-]+/g, '_')) }).catch(() => {});
      throw e;
    } finally {
      for (const [, p] of pages) await p.context().close().catch(() => {});
    }
  });
}

describe('whole system', { concurrency: 1 }, () => {
  journey('1. independent driver: request, range, price, repair, cash, rating', {}, async () => {
    const usta = await signUp('Hasan Usta', 'hasan@e2e.test', 'svcRepair');
    await goOnline(usta);
    const driver = await signUp('Ahmet Sürücü', 'ahmet@e2e.test');

    await askForHelp(driver, tr.category.tire, tr.issue.tire.blowout);
    await sendRange(usta, new RegExp(tr.issue.tire.blowout), 5000, 8000);
    await see(driver, 'Hasan Usta');
    await tap(driver, tr.matching.acceptRange);

    await priceOnSite(usta, 7250);
    assert.equal((await job('ahmet@e2e.test')).status, 'quoted');
    const start = usta.getByRole('button').filter({ hasText: tr.mechanicTracking.nextActions[1] });
    assert.equal(await start.isDisabled(), true, 'the usta cannot start before the driver accepts');

    await tap(driver, fill(tr.quote.acceptBtn, { amount: lira(7250) }));
    await doTheWork(usta, true);

    await tap(driver, fill(tr.payment.cashBtn, { amount: lira(7250) }));
    await driver.getByPlaceholder(tr.invoice.leaveNote).fill('Hızlı ve temiz iş');
    await tap(driver, tr.invoice.submitRating);
    await see(driver, tr.home.sosLabel);

    const j = await job('ahmet@e2e.test');
    assert.equal(j.status, 'completed');
    assert.deepEqual(j.quotes.map((q: any) => [q.total, q.status]), [[7250, 'accepted']]);
    const [review] = await backend.sql('select rating, comment from reviews where job_id = $1', [j.id]);
    assert.deepEqual(review, { rating: 4, comment: 'Hızlı ve temiz iş' });
    const [m] = await backend.sql(`select rating_avg::float avg, rating_count n from mechanic_profiles m join profiles p using (id) where p.email = 'hasan@e2e.test'`);
    assert.deepEqual(m, { avg: 4, n: 1 });

    // Both see this job, not sample data.
    await tap(usta, tr.mechanicTracking.backToDashboard);
    await see(usta, `+${lira(7250)}`);
    await driver.getByLabel(tr.repairHistory.title).locator('visible=true').last().click();
    await see(driver, 'Hasan Usta');
    await see(driver, new RegExp(tr.issue.tire.blowout));
    assert.equal(await driver.getByText(tr.repairHistory.job.h1).count(), 0);
  });

  journey('2. fleet: the manager signs up on the web, invites a driver and approves both prices', {}, async () => {
    const manager = await open('Ayşe Müdür', `${WEB}/signup`);
    await manager.fill('input[name=email]', 'ayse@e2e.test');
    await manager.fill('input[name=password]', PASSWORD);
    await manager.locator('form:has(input[name=password]) button[type=submit]').click();
    await manager.locator('input[name=password]').waitFor({ state: 'detached' });

    await manager.goto(`${WEB}/hesap?tur=filo`);
    await manager.fill('input[name=name]', 'Ayşe Müdür');
    await manager.fill('input[name=phone]', '05321234567');
    await manager.fill('input[name=company]', 'Marmara Lojistik');
    // The application lists the trucks: their number and a CSV with one row each.
    await manager.fill('input[name=extra]', '1');
    await manager.locator('input[name=fleet_csv]').setInputFiles({ name: 'trucks.csv', mimeType: 'text/csv', buffer: Buffer.from(
      'plate,truck_type,make,model,year,depot_name,depot_address,depot_latitude,depot_longitude\n34 MRM 101,Tır,MAN,TGX,2021,Tuzla Depo,Tuzla İstanbul,40.8167,29.3000\n') });
    await manager.check('input[name=kvkk]');
    await manager.locator('form:has(input[name=kvkk]) button[type=submit]').click();
    await manager.locator('input[name=kvkk]').waitFor({ state: 'detached' });
    // No screen approves a fleet yet, so staff do this by hand.
    assert.equal((await backend.sql(`update fleets set status = 'approved' where name = 'Marmara Lojistik' returning id`)).length, 1);

    await manager.goto(`${WEB}/fleet`);
    await tap(manager, web.team.createInvite);
    const link = manager.locator('code').filter({ hasText: 'join-fleet?token=' }).first();
    const token = (await link.innerText()).split('token=')[1];

    const driver = await signUp('Mehmet Şoför', 'mehmet@e2e.test', undefined, `${APP}/join-fleet?token=${token}`);
    await see(driver, tr.toast.fleetLinked);
    await manager.reload();
    await see(manager, 'Mehmet Şoför');

    const usta = await signUp('Kemal Usta', 'kemal@e2e.test', 'svcRepair');
    await goOnline(usta);
    await askForHelp(driver, tr.category.brakes, tr.issue.brakes.airLeak);
    await sendRange(usta, new RegExp(tr.issue.brakes.airLeak.replace(/[()]/g, '.')), 3000, 6000);
    await see(driver, tr.matching.fleetRangePending);

    await manager.goto(`${WEB}/fleet?tab=pending`);
    await see(manager, web.jobs.gateRange);
    await see(manager, /34 ABC 123/);
    await tap(manager, web.jobs.approve);
    await priceOnSite(usta, 5400);
    await see(driver, tr.fleetApproval.title);
    await manager.goto(`${WEB}/fleet?tab=pending`);
    await see(manager, web.jobs.gateFirm);
    await see(manager, new RegExp(lira(5400).replace('.', '\\.')));
    await tap(manager, web.jobs.approve);

    await tap(driver, tr.fleetApproval.continueBtn);
    await doTheWork(usta, true);
    await tap(driver, tr.payment.fleetBtn);
    await see(driver, tr.invoice.jobCompleted);

    const j = await job('mehmet@e2e.test');
    const [boss] = await backend.sql(`select id from profiles where email = 'ayse@e2e.test'`);
    assert.equal(j.status, 'completed');
    assert.equal(j.range_approved_by, boss.id);
    assert.equal(j.quote_approved_by, boss.id);
    assert.deepEqual(j.quotes.map((q: any) => [q.total, q.status]), [[5400, 'accepted']]);
  });

  journey('3. fleet manager declines: the driver sees the reason', {}, async () => {
    const driver = await open('Mehmet Şoför', APP);
    await logIn(driver, 'mehmet@e2e.test');
    const usta = await open('Kemal Usta', APP);
    await logIn(usta, 'kemal@e2e.test', 'svcRepair'); // still online from journey 2
    await askForHelp(driver, tr.category.engine, tr.issue.engine.overheating);
    await sendRange(usta, new RegExp(tr.issue.engine.overheating), 20000, 40000);

    const manager = await open('Ayşe Müdür', `${WEB}/login`);
    await manager.fill('input[name=email]', 'ayse@e2e.test');
    await manager.fill('input[name=password]', PASSWORD);
    await manager.locator('form:has(input[name=password]) button[type=submit]').click();
    await manager.waitForURL(/\/fleet/);
    await manager.fill('input[name=reason]', 'Yetkili servise gidin');
    await tap(manager, web.jobs.decline);

    await see(driver, 'Yetkili servise gidin');
    await see(usta, tr.mechanicDashboard.openRequests);
    assert.equal((await job('mehmet@e2e.test')).status, 'cancelled');
  });

  journey('4. truck cannot move: the usta tows it, then repairs it in the shop', {}, async () => {
    const usta = await signUp('Veli Usta', 'veli@e2e.test', 'svcBoth', APP, (p) => p.getByPlaceholder(tr.auth.shopAddressPlaceholder).fill('Gebze Sanayi 12'));
    await goOnline(usta);
    const driver = await signUp('Ali Sürücü', 'ali@e2e.test');
    await tap(driver, tr.home.mobilityImmobile);
    await tap(driver, tr.home.towAndRepairLabel);
    await tap(driver, tr.home.sosLabel);

    await tap(usta, tr.mechanicDashboard.includesTowTag);
    await tap(usta, tr.mechanicJob.accept);
    await inputs(usta).last().fill('4200');
    await tap(usta, tr.mechanicJob.sendTowPrice);
    await tap(driver, fill(tr.quote.acceptBtn, { amount: lira(4200) }));
    await doTheWork(usta, false);

    await tap(usta, tr.mechanicTracking.backToDashboard);
    await tap(usta, tr.mechanicDashboard.continueJob);
    await inputs(usta).last().fill('9800');
    await tap(usta, tr.mechanicJob.sendQuote);
    await tap(driver, fill(tr.quote.acceptBtn, { amount: lira(9800) }));
    await doTheWork(usta, true);
    await see(driver, fill(tr.payment.cashBtn, { amount: lira(9800) }));

    const tow = await job('ali@e2e.test', 'tow_and_repair');
    const repair = await job('ali@e2e.test', 'repair');
    assert.deepEqual([tow.status, repair.status], ['completed', 'completed']);
    assert.equal(tow.dropoff_address, 'Gebze Sanayi 12');
    assert.equal(repair.related_job_id, tow.id);
    assert.equal(repair.mechanic_id, tow.mechanic_id);
  });

  journey('5. tow only: a towing company delivers the truck', { todo: 'known gap: since Aymen\'s 20261216215243, claim_job refuses tows and the app has no truck picker for rpc_claim_tow (docs/STATUS.md)' }, async () => {
    const company = await signUp('Körfez Çekici', 'korfez@e2e.test', 'svcTow');
    await goOnline(company);
    const driver = await signUp('Can Sürücü', 'can@e2e.test');
    await tap(driver, tr.home.mobilityImmobile);
    await tap(driver, tr.home.towOnlyLabel);
    await driver.getByPlaceholder(tr.home.towDropoffPlaceholder).fill('Dilovası Tır Parkı');
    await tap(driver, tr.home.sosLabel);

    await tap(company, tr.towingDashboard.towOnlyTag);
    await tap(company, tr.towingJob.accept);
    await inputs(company).last().fill('6100');
    await tap(company, tr.towingJob.sendPrice);
    await tap(driver, fill(tr.quote.acceptBtn, { amount: lira(6100) }));
    await tap(company, tr.towingJob.markDelivered);
    await see(driver, fill(tr.payment.cashBtn, { amount: lira(6100) }));
    assert.equal((await job('can@e2e.test', 'tow_only')).status, 'completed');
  });

  journey('6. chat reaches the other person', {}, async () => {
    const usta = await open('Hasan Usta', APP);
    await logIn(usta, 'hasan@e2e.test', 'svcRepair');
    const driver = await open('Ahmet Sürücü', APP);
    await logIn(driver, 'ahmet@e2e.test');
    await askForHelp(driver, tr.category.electrical, tr.issue.electrical.fuse);
    await sendRange(usta, new RegExp(tr.issue.electrical.fuse.replace(/[()]/g, '.')), 1000, 2000);
    await tap(driver, tr.matching.acceptRange);
    await priceOnSite(usta, 1500);
    await tap(driver, tr.quote.chatBtn);
    await driver.getByPlaceholder(tr.chat.placeholder).fill('Dörtlüler yanıyor');
    await driver.getByPlaceholder(tr.chat.placeholder).press('Enter');
    await see(driver, 'Dörtlüler yanıyor');

    const other = await attacker('ali@e2e.test');
    assert.deepEqual((await other.call('GET', 'chat_messages?select=text')).body, [], 'another driver cannot read it');
    const me = await attacker('hasan@e2e.test');
    assert.deepEqual((await me.call('GET', 'chat_messages?select=text')).body, [{ text: 'Dörtlüler yanıyor' }], 'the usta can');
  });

  test('7. a modified app cannot cheat', async () => {
    const driver = await attacker('ahmet@e2e.test');
    const j = await job('ahmet@e2e.test'); // quoted at 1500 in journey 6
    assert.equal(j.status, 'quoted');
    assert.deepEqual((await driver.call('PATCH', `quotes?job_id=eq.${j.id}&select=id`, { total: 1 })).body, [], 'price is fixed');
    assert.equal((await driver.call('PATCH', `jobs?id=eq.${j.id}&select=id`, { status: 'completed' })).status, 400);
    assert.equal((await driver.call('POST', 'reviews?select=id', { job_id: j.id, author_id: j.driver_id, rating: 1 })).status, 403);

    const usta = await attacker('hasan@e2e.test');
    assert.equal((await usta.call('PATCH', `jobs?id=eq.${j.id}&select=id`, { status: 'repairing' })).status, 400);

    const colleague = await attacker('mehmet@e2e.test'); // a fleet driver, not the manager
    assert.deepEqual((await colleague.call('GET', 'fleet_invites?select=token')).body, []);
    assert.equal((await colleague.call('PATCH', `profiles?id=eq.${j.driver_id}&select=id`, { role: 'admin' })).body.length, 0);

    const after = await job('ahmet@e2e.test');
    assert.deepEqual([after.status, after.quotes[0].total], ['quoted', 1500]);
  });

  test('8. AI intake: login required, personal data masked, every call logged', async () => {
    const url = `${WEB}/api/agents/intake`;
    const text = 'Lastik patladı, numaram 0532 123 45 67, plaka 34 ABC 123';
    const draft = { category: 'tire', subcategory: 'blowout', descriptionTr: 'Lastik patlamış.', descriptionOriginal: 'Lastik patladı', canMove: 'no', serviceType: 'repair', safetyFlags: ['injury'], landmark: null, truckDetails: null, uncertainFields: [], followUpQuestions: [], offTopic: false };
    backend.onLlm(() => ({ ...draft, price: 5 }));
    const post = (token?: string) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify({ text, language: 'tr' }) });

    assert.equal((await post()).status, 401);
    assert.equal((await post('forged.token.x')).status, 401);

    const { token, call } = await attacker('ahmet@e2e.test');
    const r = await (await post(token)).json();
    assert.equal(r.status, 'ok');
    assert.equal(r.draft.category, 'tire');
    assert.equal(r.draft.needs112, true, 'an injury asks the driver to call 112');
    assert.equal('price' in r.draft, false, 'the AI cannot set a price');

    const sent = JSON.stringify(backend.llmCalls.at(-1));
    assert.ok(!sent.includes('123 45 67') && !sent.includes('34 ABC 123'), 'the AI provider never sees phone or plate');
    const runs = (await call('GET', 'agent_runs?select=transcript,status,human_decision')).body;
    assert.equal(runs.length, 1);
    assert.match(runs[0].transcript, /\[TEL\].*\[PLAKA\]/);

    const decide = await fetch(`${WEB}/api/agents/runs/${r.runId}/decision`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{"decision":"confirmed"}' });
    assert.equal(decide.status, 204);
    const stranger = await attacker('ali@e2e.test');
    const steal = await fetch(`${WEB}/api/agents/runs/${r.runId}/decision`, { method: 'POST', headers: { authorization: `Bearer ${stranger.token}`, 'content-type': 'application/json' }, body: '{"decision":"discarded"}' });
    assert.equal(steal.status, 404);

    let last = 200;
    for (let i = 0; i < 6; i++) last = (await post(token)).status;
    assert.equal(last, 429, 'rate limited after 5 calls a minute');
  });

  journey('9. the driver describes the breakdown to the AI assistant; the usta sees the summary and the warning', {}, async () => {
    backend.onLlm(() => ({ category: 'tire', subcategory: 'blowout', descriptionTr: 'Lastik patlamış.', descriptionOriginal: 'Lastik patladı', canMove: 'unknown', serviceType: 'repair', safetyFlags: ['highway_shoulder'], landmark: null, truckDetails: null, uncertainFields: [], followUpQuestions: [], offTopic: false }));
    const driver = await signUp('Deniz AI', 'deniz@e2e.test');
    await driver.getByLabel(tr.bot.talk).last().click();
    await driver.getByPlaceholder(tr.agent.typeHere).fill('lastik patladı');
    await tap(driver, tr.agent.send);
    await tap(driver, tr.agent.apply);
    await tap(driver, tr.home.sosLabel);
    await see(driver, tr.matching.title);
    const j = await job('deniz@e2e.test');
    assert.deepEqual([j.category, j.description_tr, j.safety_flags], ['tire', 'Lastik patlamış.', ['highway_shoulder']]);

    const usta = await open('Hasan Usta', APP);
    await logIn(usta, 'hasan@e2e.test', 'svcRepair');
    await tap(usta, /Mercedes-Benz/); // only open requests show a vehicle
    await see(usta, new RegExp(tr.agent.flag.highway_shoulder));
    await see(usta, /Lastik patlamış\./);
    await backend.sql(`update jobs set status = 'cancelled' where id = $1`, [j.id]);
  });

  journey('10. a driver must add a vehicle and sends a photo; the usta sees both, the plate only after taking the job', {}, async () => {
    const driver = await open('Selim Sürücü', APP);
    await toAuth(driver);
    await tap(driver, tr.auth.signupTab);
    await inputs(driver).nth(0).fill('Selim Sürücü');
    await inputs(driver).nth(1).fill('selim@e2e.test');
    await inputs(driver).nth(2).fill(PASSWORD);
    await tap(driver, tr.auth.createAccountBtn);
    await see(driver, tr.vehicle.missing);
    await fillVehicle(driver, { ...ACTROS, year: '1890' });
    await tap(driver, tr.auth.createAccountBtn);
    await see(driver, tr.vehicle.badYear);
    assert.equal((await backend.sql(`select 1 from profiles where email = 'selim@e2e.test'`)).length, 0, 'no account before the vehicle is right');
    await fillVehicle(driver, { year: '2019' });
    await tap(driver, tr.auth.createAccountBtn);
    await see(driver, tr.home.sosLabel);
    assert.deepEqual(await vehicles('selim@e2e.test'), [{ type: 'tractor', make: 'Mercedes-Benz', model: 'Actros', year: 2019, plate: '34 ABC 123' }]);

    // Changed later, in Settings.
    await driver.getByLabel(tr.settings.title).locator('visible=true').last().click();
    await tap(driver, tr.vehicle.mine);
    await driver.waitForFunction((ph) => [...document.querySelectorAll('input')].some((i) => i.placeholder === ph && i.value === 'Actros'), tr.vehicle.modelPlaceholder);
    await fillVehicle(driver, { model: 'Arocs', plate: '34 xyz 77' });
    await tap(driver, tr.vehicle.saveBtn);
    await see(driver, tr.vehicle.saved);
    assert.deepEqual((await vehicles('selim@e2e.test')).map((v: any) => [v.model, v.plate]), [['Arocs', '34 XYZ 77']], 'changed, not added twice');
    await driver.reload();
    await see(driver, tr.home.sosLabel);

    // A photo goes with the request, and reaches the usta before they give a price.
    await tap(driver, tr.home.addDetailsLink);
    const chooser = driver.waitForEvent('filechooser');
    await tap(driver, tr.home.addPhoto);
    await (await chooser).setFiles(join(ROOT, 'callusta-app/assets/icon.png'));
    await see(driver, tr.home.photoAttached);
    await askForHelp(driver, tr.category.tire, tr.issue.tire.blowout);
    const j = await job('selim@e2e.test');
    assert.deepEqual(j.photos, [`${j.id}/photo.jpg`]);
    const usta = await open('Hasan Usta', APP);
    await logIn(usta, 'hasan@e2e.test', 'svcRepair');
    await tap(usta, /Mercedes-Benz/); // only open requests show a vehicle
    await see(usta, /Mercedes-Benz Arocs · 2019/);
    assert.equal(await usta.getByText('34 XYZ 77').count(), 0, 'no plate before the job is taken');
    await usta.waitForFunction(() => [...document.images].some((i) => i.src.includes('/storage/v1/object/sign/job-media/') && i.naturalWidth > 0));
    await tap(usta, tr.mechanicJob.accept);
    await inputs(usta).nth(0).fill('1000');
    await inputs(usta).nth(1).fill('2000');
    await inputs(usta).nth(2).fill('Bakmam lazım');
    await tap(usta, tr.mechanicJob.sendRange);
    await see(usta, fill(tr.vehicle.plate, { plate: '34 XYZ 77' }));
    await backend.sql(`update jobs set status = 'cancelled' where id = $1`, [j.id]);
  });

  journey('11. sign up with Google: driver and usta, each asked once for what is missing', {}, async () => {
    const google = (p: Page, email: string, name: string) => p.evaluate((v) => localStorage.setItem('e2e.google', v), JSON.stringify({ email, name }));
    const driver = await open('Gül Sürücü', APP);
    await toAuth(driver);
    await tap(driver, tr.auth.continueWithGoogle); // closes the Google window
    await driver.waitForTimeout(500);
    await see(driver, tr.auth.continueWithGoogle);
    await google(driver, 'gul@e2e.test', 'Gül Şahin');
    await tap(driver, tr.auth.continueWithGoogle);
    await see(driver, tr.vehicle.setupBody);

    // Closing the app here does not skip the question.
    await driver.reload();
    await see(driver, tr.vehicle.setupBody);
    await tap(driver, tr.vehicle.saveBtn);
    await see(driver, tr.vehicle.missing);
    await fillVehicle(driver);
    await tap(driver, tr.vehicle.saveBtn);
    await see(driver, tr.home.sosLabel);
    const [p] = await backend.sql(`select full_name, role::text, role_chosen, employment_type::text from profiles where email = 'gul@e2e.test'`);
    assert.deepEqual(p, { full_name: 'Gül Şahin', role: 'driver', role_chosen: true, employment_type: 'owner-operator' });
    assert.equal((await vehicles('gul@e2e.test')).length, 1);

    // Second time, on another phone: straight in.
    const again = await open('Gül Sürücü 2', APP);
    await google(again, 'gul@e2e.test', 'Gül Şahin');
    await toAuth(again);
    await tap(again, tr.auth.continueWithGoogle);
    await see(again, tr.home.sosLabel);

    const usta = await open('Okan Usta', APP);
    await google(usta, 'okan@e2e.test', 'Okan Usta');
    await toAuth(usta, 'svcBoth');
    await tap(usta, tr.auth.continueWithGoogle);
    await see(usta, tr.vehicle.setupBody);
    await tap(usta, tr.category.tire);
    await usta.getByPlaceholder(tr.auth.shopAddressPlaceholder).fill('Gebze Sanayi 5');
    await tap(usta, tr.vehicle.saveBtn);
    await see(usta, tr.mechanicDashboard.openRequests);
    const [m] = await backend.sql(`select services, offers_towing, shop_address from mechanic_profiles join profiles p using (id) where p.email = 'okan@e2e.test'`);
    assert.deepEqual(m, { services: ['tire'], offers_towing: true, shop_address: 'Gebze Sanayi 5' });
  });

  journey('12. an account confirmed by email gets the details from the sign-up form', {}, async () => {
    const driver = await open('Nur Sürücü', APP);
    await toAuth(driver);
    await tap(driver, tr.auth.signupTab);
    await inputs(driver).nth(0).fill('Nur Sürücü');
    await inputs(driver).nth(1).fill('confirm-nur@e2e.test');
    await inputs(driver).nth(2).fill(PASSWORD);
    await fillVehicle(driver);
    await tap(driver, tr.auth.createAccountBtn);
    await see(driver, tr.auth.checkEmailBody);
    assert.equal((await vehicles('confirm-nur@e2e.test')).length, 0);
    await tap(driver, tr.auth.loginTab);
    await tap(driver, tr.auth.logInBtn);
    await see(driver, tr.home.sosLabel);
    assert.deepEqual((await vehicles('confirm-nur@e2e.test')).map((v: any) => v.plate), ['34 ABC 123']);
  });

  journey('13. closing the app in the middle of a job does not lose it', {}, async () => {
    const driver = await open('Ahmet Sürücü', APP);
    await backend.sql(`update jobs set status = 'cancelled' where status::text not in ('completed', 'cancelled')`);
    await logIn(driver, 'ahmet@e2e.test');
    const usta = await open('Hasan Usta', APP);
    await logIn(usta, 'hasan@e2e.test', 'svcRepair');
    await askForHelp(driver, tr.category.tire, tr.issue.tire.blowout);
    await driver.reload();
    await see(driver, tr.matching.title);
    await sendRange(usta, /Mercedes-Benz/, 1000, 2000);
    await tap(driver, tr.matching.acceptRange);
    await priceOnSite(usta, 1800);
    await see(driver, fill(tr.quote.acceptBtn, { amount: lira(1800) }));

    await driver.reload();
    await tap(driver, fill(tr.quote.acceptBtn, { amount: lira(1800) }));
    await usta.reload();
    await tap(usta, tr.mechanicDashboard.continueJob);
    await doTheWork(usta, true);
    await tap(driver, fill(tr.payment.cashBtn, { amount: lira(1800) }));

    await usta.reload();
    await see(usta, tr.mechanicDashboard.openRequests);
    await tap(usta, tr.mechanicDashboard.logOut);
    await see(usta, tr.welcome.ustaTileSub);
    await usta.reload();
    await see(usta, tr.welcome.ustaTileSub);
  });
});

async function logIn(p: Page, email: string, service?: Service) {
  await toAuth(p, service);
  await inputs(p).nth(0).fill(email);
  await inputs(p).nth(1).fill(PASSWORD);
  await tap(p, tr.auth.logInBtn);
  await see(p, service ? tr.mechanicDashboard.openRequests : tr.home.sosLabel);
}
