// One local backend for the whole-system test, with no Docker and no internet:
//   - the real database: every migration in supabase/migrations, in embedded Postgres
//   - /rest/v1: the part of the Supabase REST protocol our apps use. Each
//     request runs as the caller's role and JWT, so the real RLS decides.
//   - /auth/v1: email sign-up and login with signed tokens, and Google login
//     with a made-up Google token (google-stub.js); Google itself is not called
//   - /storage/v1: photo upload and signed links; the real storage rules decide
//   - /llm: a scripted stand-in for the AI provider
// Not covered: Realtime, the Google account picker, push delivery.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import http from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const SECRET = 'e2e-only-secret';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const hmac = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');
export const sign = (claims) => {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: 4102444800, ...claims })}`;
  return `${body}.${hmac(body)}`;
};
const verify = (token) => {
  const [h, p, sig] = (token ?? '').split('.');
  const want = Buffer.from(hmac(`${h}.${p}`));
  const got = Buffer.from(sig ?? '');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return JSON.parse(Buffer.from(p, 'base64url').toString());
};
export const ANON_KEY = sign({ role: 'anon' });
export const SERVICE_KEY = sign({ role: 'service_role' });

/** What Supabase provides before our first migration runs. */
const PLATFORM_SQL = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text unique, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz);
create function auth.jwt() returns jsonb language sql stable as
  $$select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt() ->> 'sub')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid, bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(t text) returns text[] language sql as $$select string_to_array(t, '/')$$;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`;

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error(`bad identifier ${s}`), { code: 'PGRST100' });
  return `"${s}"`;
};

export async function startBackend(migrationsDir, port) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(PLATFORM_SQL);
  for (const f of readdirSync(migrationsDir).sort()) {
    try {
      await db.exec(readFileSync(`${migrationsDir}/${f}`, 'utf8'));
    } catch (e) {
      throw new Error(`migration ${f}: ${e.message}`);
    }
  }

  const users = new Map(); // id -> { id, email, password, user_metadata }
  const llmCalls = [];
  let llmReply = () => ({});

  // ---------- REST ----------
  const embed = async (tx, table, name, cols) => {
    const { rows } = await tx.query(
      `select a.attname col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
       where c.contype = 'f' and c.conrelid = $1::regclass and c.confrelid = $2::regclass`,
      [`public.${table}`, `public.${name}`],
    );
    if (rows.length !== 1) throw Object.assign(new Error(`cannot embed ${name} in ${table}`), { code: 'PGRST200' });
    return `(select row_to_json(e) from (select ${cols.split(',').map((c) => ident(c.trim())).join(',')} from public.${ident(name)} x where x.id = t.${ident(rows[0].col)}) e) as ${ident(name)}`;
  };
  const selectList = async (tx, table, select) => {
    if (!select || select === '*') return 't.*';
    const out = [];
    for (const part of select.match(/\w+\([^)]*\)|[^,]+/g)) {
      const m = part.trim().match(/^(\w+)\(([^)]*)\)$/);
      out.push(m ? await embed(tx, table, m[1], m[2]) : part.trim() === '*' ? 't.*' : `t.${ident(part.trim())}`);
    }
    return out.join(', ');
  };
  const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
  const where = (params, args) => {
    const out = [];
    for (const [k, raw] of params) {
      if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
      const not = raw.startsWith('not.');
      const [op, ...rest] = (not ? raw.slice(4) : raw).split('.');
      const v = rest.join('.');
      let c;
      if (op === 'is' && ['null', 'true', 'false'].includes(v)) c = `t.${ident(k)} is ${v}`;
      else if (op === 'in') c = `t.${ident(k)}::text = any($${args.push(v.slice(1, -1).split(',').map((s) => s.replace(/^"|"$/g, '')))}::text[])`;
      else if (OPS[op]) c = `t.${ident(k)} ${OPS[op]} $${args.push(v)}`;
      else throw Object.assign(new Error(`operator ${op} is not supported by the test backend`), { code: 'PGRST100' });
      out.push(not ? `not (${c})` : c);
    }
    return out.length ? ` where ${out.join(' and ')}` : '';
  };

  async function rest(req, url, body) {
    const claims = verify((req.headers.authorization ?? '').replace(/^Bearer /i, '')) ?? verify(req.headers.apikey);
    if (!claims) return [401, { code: 'PGRST301', message: 'invalid JWT' }];
    const path = url.pathname.replace('/rest/v1/', '');
    const q = [...url.searchParams];
    const prefer = req.headers.prefer ?? '';
    const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    try {
      return await db.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
        await tx.exec(`set local role ${ident(claims.role)}`);
        const json = async (sql, args) => (await tx.query(`with r as (${sql}) select coalesce(json_agg(r), '[]') j from r`, args)).rows[0].j;

        if (path.startsWith('rpc/')) {
          const fn = path.slice(4);
          const meta = (await tx.query(
            `select p.proretset, p.prorettype = 'void'::regtype is_void, coalesce(p.proargnames, '{}') names,
               array(select format_type(x, null) from unnest(p.proargtypes) with ordinality u(x, n) order by n) types
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [fn])).rows[0];
          if (!meta) return [404, { code: 'PGRST202', message: `no function ${fn}` }];
          const args = [];
          const named = Object.entries(body ?? {}).map(([k, v]) => {
            const type = meta.types[meta.names.indexOf(k)];
            if (!type) throw Object.assign(new Error(`${fn} has no argument ${k}`), { code: 'PGRST202' });
            return `${ident(k)} := $${args.push(v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v))}::text::${type}`;
          });
          const call = `public.${ident(fn)}(${named.join(', ')})`;
          if (meta.is_void) { await tx.query(`select ${call}`, args); return [204, null]; }
          if (meta.proretset) return [200, await json(`select * from ${call}`, args)];
          return [200, (await tx.query(`select to_json(${call}) j`, args)).rows[0].j];
        }

        const t = `public.${ident(path)}`;
        const args = [];
        let rows;
        if (req.method === 'GET') {
          const order = url.searchParams.get('order');
          const limit = url.searchParams.get('limit');
          const by = order ? ` order by ${order.split(',').map((o) => { const [c, d] = o.split('.'); return `t.${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(', ')}` : '';
          rows = await json(`select ${await selectList(tx, path, url.searchParams.get('select'))} from ${t} t${where(q, args)}${by}${limit ? ` limit ${Number(limit)}` : ''}`, args);
        } else {
          // Like PostgREST: RETURNING (which also needs read access) only when the client asks for the rows.
          const back = prefer.includes('return=representation') ? ` returning ${await selectList(tx, path, url.searchParams.get('select'))}` : '';
          let sql;
          if (req.method === 'POST') {
            const list = Array.isArray(body) ? body : [body];
            const cols = Object.keys(list[0]).map(ident).join(', ');
            sql = `insert into ${t} as t (${cols}) select ${cols} from json_populate_recordset(null::${t}, $${args.push(JSON.stringify(list))})`;
          } else if (req.method === 'PATCH') {
            const cols = Object.keys(body).map(ident);
            const n = args.push(JSON.stringify(body));
            sql = `update ${t} as t set ${cols.map((c) => `${c} = p.${c}`).join(', ')} from json_populate_record(null::${t}, $${n}) p${where(q, args)}`;
          } else if (req.method === 'DELETE') {
            sql = `delete from ${t} as t${where(q, args)}`;
          } else return [405, { message: 'method' }];
          if (!back) { await tx.query(sql, args); return [204, null]; }
          rows = await json(sql + back, args);
        }
        if (!single) return [200, rows];
        return rows.length === 1 ? [200, rows[0]] : [406, { code: 'PGRST116', message: `${rows.length} rows`, details: `The result contains ${rows.length} rows` }];
      });
    } catch (e) {
      const status = { 42501: 403, 23505: 409, 23503: 409 }[e.code] ?? 400;
      return [status, { code: e.code ?? 'XX000', message: e.message, details: null, hint: null }];
    }
  }

  // ---------- Storage ----------
  const files = new Map(); // "bucket/path" -> { type, data }
  async function storage(req, url, body, raw) {
    const [, signed, key] = decodeURIComponent(url.pathname).match(/^\/storage\/v1\/object\/(sign\/)?(.+)$/) ?? [];
    if (!key) return [404, { message: 'not found' }];
    if (req.method === 'GET') {
      const link = verify(url.searchParams.get('token'));
      return link?.key === key && files.has(key) ? [200, files.get(key)] : [400, { message: 'invalid link' }];
    }
    const claims = verify((req.headers.authorization ?? '').replace(/^Bearer /i, ''));
    if (!claims) return [401, { message: 'invalid JWT' }];
    const [bucket, name] = [key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1)];
    const asCaller = (sql) => db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await tx.exec(`set local role ${ident(claims.role)}`);
      return (await tx.query(sql, [bucket, name])).rows.length;
    });
    if (signed) {
      const seen = await asCaller('select 1 from storage.objects where bucket_id = $1 and name = $2');
      return seen ? [200, { signedURL: `/object/sign/${key}?token=${sign({ key })}` }] : [400, { statusCode: '404', error: 'not_found', message: 'Object not found' }];
    }
    try {
      await asCaller('insert into storage.objects (id, bucket_id, name) values (gen_random_uuid(), $1, $2) returning 1');
    } catch (e) {
      return [400, { statusCode: '403', error: 'Unauthorized', message: e.message }];
    }
    files.set(key, { type: req.headers['content-type'], data: raw });
    return [200, { Id: randomUUID(), Key: key }];
  }

  // ---------- Auth ----------
  const pub = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.user_metadata, app_metadata: { provider: 'email' }, identities: [], created_at: '2026-01-01T00:00:00Z', is_anonymous: false });
  const session = (u) => ({ access_token: sign({ sub: u.id, role: 'authenticated', email: u.email, session_id: randomUUID() }), refresh_token: `refresh:${u.id}`, token_type: 'bearer', expires_in: 86400, expires_at: 4102444800, user: pub(u) });
  async function auth(req, url, body) {
    const route = url.pathname.replace('/auth/v1/', '');
    const byEmail = (email) => [...users.values()].find((u) => u.email === email.toLowerCase());
    const create = async (email, password, user_metadata) => {
      const u = { id: randomUUID(), email: email.toLowerCase(), password, user_metadata };
      // confirm…@ addresses wait for "Confirm email"; every other one is confirmed at once.
      await db.query('insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1, $2, $3, $4)',
        [u.id, u.email, JSON.stringify(u.user_metadata), u.email.startsWith('confirm') ? null : new Date().toISOString()]);
      users.set(u.id, u);
      return u;
    };
    if (route === 'signup') {
      if (byEmail(body.email)) return [422, { code: 'user_already_exists', message: 'exists' }];
      const u = await create(body.email, body.password, body.data ?? {});
      // As with "Confirm email" switched on: no session until they log in.
      return [200, u.email.startsWith('confirm') ? pub(u) : session(u)];
    }
    if (route === 'token' && url.searchParams.get('grant_type') === 'id_token') {
      // Like Supabase: the first Google login creates the account, with the name from Google.
      const g = JSON.parse(Buffer.from(body.id_token, 'base64url').toString());
      return [200, session(byEmail(g.email) ?? await create(g.email, null, { full_name: g.name, name: g.name }))];
    }
    if (route === 'token') {
      const u = url.searchParams.get('grant_type') === 'password'
        ? [...users.values()].find((x) => x.email === body.email.toLowerCase() && x.password === body.password)
        : users.get(String(body.refresh_token).replace('refresh:', ''));
      if (!u) return [400, { code: 'invalid_credentials', message: 'Invalid login credentials' }];
      // Logging in stands for having clicked the confirmation link (fires the on-confirm triggers).
      await db.query('update auth.users set email_confirmed_at = now() where id = $1 and email_confirmed_at is null', [u.id]);
      return [200, session(u)];
    }
    const u = users.get(verify((req.headers.authorization ?? '').replace(/^Bearer /i, ''))?.sub);
    if (!u) return [401, { code: 'bad_jwt', message: 'invalid token' }];
    if (route === 'logout') return [204, null];
    if (route === 'user') {
      if (req.method === 'PUT') {
        if (body.password) u.password = body.password;
        u.user_metadata = { ...u.user_metadata, ...(body.data ?? {}) };
        return [200, pub(u)];
      }
      return [200, pub(u)];
    }
    return [404, { message: route }];
  }

  const server = http.createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
    const url = new URL(req.url, 'http://x');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    let body = null;
    try { body = JSON.parse(raw.toString()); } catch { /* empty or not JSON */ }
    let out;
    try {
      if (url.pathname.startsWith('/rest/v1/')) out = await rest(req, url, body);
      else if (url.pathname.startsWith('/storage/v1/')) out = await storage(req, url, body, raw);
      else if (url.pathname.startsWith('/auth/v1/')) out = await auth(req, url, body);
      else if (url.pathname === '/llm/chat/completions') {
        llmCalls.push(body);
        out = [200, { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(llmReply(body)) } }], usage: { prompt_tokens: 900, completion_tokens: 120 } }];
      } else out = [404, { message: 'not found' }];
    } catch (e) {
      console.error('[backend]', req.method, req.url, e);
      out = [500, { message: e.message }];
    }
    if (Buffer.isBuffer(out[1]?.data)) return res.writeHead(out[0], { ...cors, 'content-type': out[1].type }).end(out[1].data);
    res.writeHead(out[0], { ...cors, 'content-type': 'application/json' });
    res.end(out[0] === 204 ? undefined : JSON.stringify(out[1]));
  });
  await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));

  return {
    /** Direct query as the database owner: for checks and for what staff do by hand. */
    sql: async (text, args) => (await db.query(text, args)).rows,
    llmCalls,
    onLlm: (fn) => { llmReply = fn; },
    stop: async () => { server.closeAllConnections(); server.close(); await db.close(); },
  };
}
