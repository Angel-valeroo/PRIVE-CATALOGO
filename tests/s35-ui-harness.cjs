// S35: base común de las pruebas de pantalla (páginas reales contra la base LOCAL). La usan tests/s35-*-ui.cjs.
// Todo el tráfico se intercepta: las llamadas a Supabase se responden con psql y RLS; nada sale a la red.
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const root = path.join(__dirname, '..'), pg = process.env.S35_PG, shots = process.env.S35_OUT;
if (!pg) throw new Error('Ejecuta S35_UI=1 bash tests/s35-migration-local.sh');
const quote = v => v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
const sql = (db, text) => execFileSync('psql', ['-X', '-q', '-A', '-t', '-h', pg, '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', text],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } }).trim();
const as = (db, user, text) => sql(db, `begin; set local role authenticated; set local "request.jwt.claim.sub"='${user}'; ${text}; commit;`);
const id = Object.fromEntries(['admin', 'a', 'own', 'nuevo', 'p1', 'p2', 'corte'].map(k => [k, randomUUID()]));

function api(db, user, method, url, body) {
  try {
    if (url.pathname === '/auth/v1/user') return [200, { id: user, email: 'cuenta@local.test' }];
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (rpc) {
      const fn = JSON.parse(sql(db, `select coalesce((select json_build_object('set',proretset,'args',(select json_object_agg(n,format_type(t,null)) from unnest(proargnames[1:pronargs],proargtypes::oid[]) x(n,t))) from pg_proc where pronamespace='public'::regnamespace and proname='${rpc}' limit 1),'null')`));
      if (!fn) return [404, { code: 'PGRST202', message: `Could not find the function public.${rpc}` }];
      const args = Object.entries(body || {}).map(([k, v]) => {
        assert.ok(fn.args?.[k], `argumento desconocido ${rpc}.${k}`);
        const json = /^json/.test(fn.args[k]);
        return `${k} => ${quote(json ? JSON.stringify(v) : Array.isArray(v) ? `{${v.map(x => JSON.stringify(x)).join(',')}}` : v)}::${fn.args[k]}`;
      }).join(',');
      const out = as(db, user, fn.set ? `select coalesce(json_agg(t),'[]') from public.${rpc}(${args}) t` : `select coalesce(to_json(public.${rpc}(${args})),'null')`);
      return [200, out ? JSON.parse(out) : null];
    }
    const table = url.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1];
    if (table && method === 'GET') {
      if (sql(db, `select to_regclass('public.${table}') is null`) === 't') return [404, { code: 'PGRST205', message: `Could not find the table public.${table}` }];
      const where = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit', 'offset'].includes(k)).map(([k, v]) => `${k}=${quote(v.replace(/^eq\./, ''))}`);
      const q = url.searchParams, tail = (q.get('order') ? 'order by ' + q.get('order').replace(/\.(asc|desc)/g, ' $1') : '') + (q.get('limit') ? ' limit ' + Number(q.get('limit')) : '') + (q.get('offset') ? ' offset ' + Number(q.get('offset')) : '');
      return [200, JSON.parse(as(db, user, `select coalesce(json_agg(t),'[]') from (select ${url.searchParams.get('select') || '*'} from public.${table} ${where.length ? 'where ' + where.join(' and ') : ''} ${tail}) t`))];
    }
    return [404, { message: 'no simulado' }];
  } catch (error) {
    const m = /ERROR:\s+(\w{5}): (.*)/.exec(error.stderr || '');
    if (!m) throw error;
    return [400, { code: m[1], message: m[2] }];
  }
}

async function open(browser, db, page_, options = {}, user = id.admin) {
  const { stub, ...view } = options;
  const failures = { drop: null, calls: [] };
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce', deviceScaleFactor: shots ? 2 : 1, ...view });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'local.test') {
      const file = path.join(root, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
    }
    if (url.hostname.endsWith('.supabase.co')) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      const extra = stub?.(url, route.request());
      if (url.pathname.startsWith('/rest/v1/rpc/')) failures.calls.push(url.pathname.slice(13));
      const [status, body] = extra || api(db, user, route.request().method(), url, url.pathname.startsWith('/storage/') ? null : route.request().postDataJSON());
      if (failures.drop && url.pathname.endsWith(failures.drop)) { failures.drop = null; return route.abort(); } // respuesta perdida tras ejecutarse
      return route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    }
    return route.abort();
  });
  await context.addInitScript(([key, value]) => localStorage.setItem(key, value), ['prive-portal-session-v1',
    JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 9999, user: { id: user } })]);
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('https://local.test' + page_);
  return { page, errors, failures, context };
}
const shot = async (page, name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); } };
const toast = (page, text) => page.getByText(text).first().waitFor({ timeout: 10000 }).catch(async error => {
  throw new Error(`No apareció "${text}". Aviso actual: ${await page.locator('#status, #toast').allTextContents()}`, { cause: error });
});

module.exports = { root, sql, as, id, open, shot, toast };
