// S35 contra un Supabase LOCAL y desechable: imagen oficial de PostgreSQL 17, GoTrue (sesiones reales),
// PostgREST (la API real) y las Edge Functions en Deno. Datos sintéticos. No usa ningún proyecto de Supabase.
// Requiere Docker, psql, pdftotext, Playwright y Deno:  S35_DENO=/ruta/a/deno node tests/s35-supabase-local.cjs
// Opcional: S35_MODULES (carpeta con xlsx-js-style) y S35_OUT (guarda reportes y capturas).
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { randomUUID, createHmac } = require('node:crypto');
const { createRequire } = require('node:module');
const root = path.join(__dirname, '..'), out = process.env.S35_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 's35-sb-'));
fs.mkdirSync(out, { recursive: true });
const deno = process.env.S35_DENO || 'deno', secret = 'solo-para-pruebas-locales-de-s35-0123456789';
const PG = 'supabase/postgres:17.6.1.054', AUTH = 'supabase/gotrue:v2.180.0', REST = 'postgrest/postgrest:v13.0.4';
const run = `s35-${process.pid}`, containers = [], children = [];
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
let checks = 0;
const ok = text => { checks++; console.log('OK ' + text); };
const equal = (text, a, b) => { assert.deepEqual(a, b, text); ok(text); };
const until = async (what, fn) => { for (let i = 0; i < 120; i++) { try { if (await fn()) return; } catch {} await sleep(500); } throw new Error('No arrancó: ' + what); };

function container(name, image, env, port) {
  docker('run', '-d', '--name', `${run}-${name}`, '--network', run, '-p', `127.0.0.1::${port}`, ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), image);
  containers.push(`${run}-${name}`);
  return Number(docker('port', `${run}-${name}`, `${port}/tcp`).split('\n')[0].split(':').pop());
}
const psql = (port, args, user = 'postgres', input) => execFileSync('psql', ['-X', '-q', '-h', '127.0.0.1', '-p', port, '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', ...args],
  { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PGPASSWORD: 'local', PGOPTIONS: '-c client_min_messages=warning' } }).trim();
const file = name => path.join(root, name);
function base(port) {
  // Supabase ya trae roles y esquema auth: de la base mínima solo se usa la parte pública.
  const text = fs.readFileSync(file('tests/s35-db/01-base-local.sql'), 'utf8');
  psql(port, ['-f', '-'], 'postgres', text.slice(text.indexOf('alter default privileges')));
  const sql = fs.readdirSync(file('sql')).sort(), pick = prefix => sql.filter(f => f.startsWith(prefix)).map(f => 'sql/' + f);
  for (const f of [...pick('PRIVE-S8-'), 'tests/s35-db/02-portal-items.sql', ...pick('PRIVE-S9-'), ...pick('PRIVE-S14-PENDIENTES'), ...pick('PRIVE-S14-V1.1-'), ...pick('PRIVE-S14-V1.2-'),
    ...pick('PRIVE-S14-V1.3-'), ...pick('PRIVE-S16-V1-'), ...pick('PRIVE-S16-V1.1-'), ...pick('PRIVE-S19-'), ...pick('PRIVE-S23-'), 'sql/PRIVE-S25-V1.3-LABELING.sql', 'sql/PRIVE-S26-V1-PEDIDOS-ADMIN.sql', ...pick('PRIVE-S28-')]) psql(port, ['-f', file(f)]);
}
const migration = file('docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql'), rollback = file('docs/s35/PRIVE-S35-ROLLBACK.sql');

async function main() {
  execFileSync(deno, ['--version']); // falla pronto si falta Deno
  docker('network', 'create', run);
  const [sqlPort, dbPort] = ['sql', 'db'].map(n => container(n, PG, { POSTGRES_PASSWORD: 'local' }, 5432));
  for (const p of [sqlPort, dbPort]) await until('PostgreSQL', async () => { psql(p, ['-c', 'select 1']); await sleep(1500); return psql(p, ['-Atc', 'select 1']) === '1'; });
  console.log(psql(dbPort, ['-Atc', 'show server_version']) + ' (PostgreSQL de Supabase)');

  // 1. Migración, reversión y la batería SQL completa, como `postgres` (que en Supabase no es superusuario).
  base(sqlPort);
  const schema = () => execFileSync('docker', ['exec', '-e', 'PGPASSWORD=local', `${run}-sql`, 'pg_dump', '-h', '127.0.0.1', '-U', 'postgres', '-s', '-n', 'public', 'postgres'], { encoding: 'utf8', maxBuffer: 1 << 26 }).replace(/^\\(un)?restrict .*$/gm, '');
  const before = schema();
  psql(sqlPort, ['-f', migration]); assert.notEqual(schema(), before); psql(sqlPort, ['-f', rollback]);
  assert.equal(schema(), before); ok('migración y reversión dejan el esquema idéntico');
  psql(sqlPort, ['-f', migration]);
  const suite = execFileSync('sh', ['-c', `psql -X -q -h 127.0.0.1 -p ${sqlPort} -U postgres -d postgres -v ON_ERROR_STOP=1 -f '${file('tests/s35-db/03-pruebas.sql')}' 2>&1 >/dev/null || true`], { encoding: 'utf8', env: { ...process.env, PGPASSWORD: 'local' } });
  assert.doesNotMatch(suite, /FALLA|ERROR/, suite.split('\n').filter(l => /FALLA|ERROR/.test(l)).join('\n'));
  const n = suite.match(/NOTICE:\s+OK /g).length; checks += n; console.log(`OK batería SQL: ${n} comprobaciones`);
  assert.throws(() => psql(sqlPort, ['-f', rollback]), /tiene registros/); ok('la reversión se niega si hay registros');

  // 2. API completa.
  psql(dbPort, ['-c', "alter role authenticator password 'local'; alter role supabase_auth_admin password 'local'"], 'supabase_admin');
  const authPort = container('auth', AUTH, { GOTRUE_API_HOST: '0.0.0.0', GOTRUE_API_PORT: 9999, API_EXTERNAL_URL: 'http://localhost', GOTRUE_SITE_URL: 'http://localhost', GOTRUE_DB_DRIVER: 'postgres',
    GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:local@${run}-db:5432/postgres?search_path=auth`, GOTRUE_JWT_SECRET: secret, GOTRUE_JWT_EXP: 3600, GOTRUE_JWT_AUD: 'authenticated',
    GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_EXTERNAL_EMAIL_ENABLED: true, GOTRUE_MAILER_AUTOCONFIRM: true, GOTRUE_DISABLE_SIGNUP: false }, 9999);
  await until('GoTrue', async () => (await fetch(`http://127.0.0.1:${authPort}/health`)).ok);
  base(dbPort); psql(dbPort, ['-f', migration]);
  // El catálogo de administración (S10/S11) no es parte de esta prueba: solo lo mínimo para que el portal inicie sesión.
  psql(dbPort, ['-c', `create function public.admin_get_catalog_perfumes() returns table(id uuid,name text,designer text,category text,image_url text,active boolean,availability_status public.perfume_availability_status,code text)
    language sql stable security definer set search_path='' as 'select p.id,p.name,p.designer,p.category,p.image_url,p.active,p.availability_status,k.code from public.perfumes p left join public.perfume_keys k on k.perfume_id=p.id where public.current_user_role()=''admin'''`]);
  const restPort = container('rest', REST, { PGRST_DB_URI: `postgres://authenticator:local@${run}-db:5432/postgres`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: secret, PGRST_DB_POOL: 30 }, 3000);

  // Puerta de entrada: mismas rutas que Supabase. Una clave publicable no es un JWT: equivale a anon.
  const functions = {};
  const gateway = http.createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (req.method === 'OPTIONS') { res.writeHead(200, cors); return res.end(); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const [, kind, rest] = /^\/(auth|rest|functions)\/v1(\/.*)$/.exec(req.url) || [];
    const target = kind === 'auth' ? authPort : kind === 'rest' ? restPort : functions[rest?.slice(1)];
    if (!target) { res.writeHead(404, cors); return res.end('{}'); }
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !['host', 'connection', 'content-length', 'accept-encoding'].includes(k)));
    if (headers.authorization && headers.authorization.split('.').length !== 3) delete headers.authorization;
    const r = await fetch(`http://127.0.0.1:${target}${rest}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }).catch(() => null);
    if (!r) { res.writeHead(502, cors); return res.end('{}'); } // servicio aún arrancando
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => !/^(access-control|content-length|content-encoding|transfer-encoding|connection)/.test(k))), ...cors });
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(r => gateway.listen(0, '127.0.0.1', r)); children.push({ kill: () => { gateway.closeAllConnections(); gateway.close(); } });
  const url = `http://127.0.0.1:${gateway.address().port}`;
  await until('PostgREST', async () => (await fetch(url + '/rest/v1/perfumes', { headers: { apikey: 'x' } })).status < 500);

  const users = {}, password = 'Prueba-Local-2026';
  const call = async (who, method, route, body) => {
    const token = typeof who === 'string' ? users[who]?.token : who?.token;
    const r = await fetch(url + route, { method, headers: { apikey: 'sb_publishable_local', 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch {}
    return { status: r.status, data };
  };
  const rpc = (who, name, body = {}) => call(who, 'POST', '/rest/v1/rpc/' + name, body);
  const must = async (...args) => { const r = await rpc(...args); assert.ok(r.status < 300, `${args[0]}.${args[1]}: ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
  const admin = sql => psql(dbPort, ['-Atc', sql]);
  for (const [k, role, status] of [['admin', 'admin', 'active'], ['a', 'distributor', 'active'], ['b', 'distributor', 'active'], ['own', 'distributor', 'active'], ['sin', 'distributor', 'active'], ['baja', 'distributor', 'inactive']]) {
    const email = `${k}@local.test`;
    const made = await call(null, 'POST', '/auth/v1/signup', { email, password }); assert.equal(made.status, 200, JSON.stringify(made.data));
    const login = await call(null, 'POST', '/auth/v1/token?grant_type=password', { email, password }); assert.equal(login.status, 200);
    users[k] = { id: login.data.user.id, token: login.data.access_token, email };
    admin(`insert into public.profiles(id,full_name,alias,role,status) values('${users[k].id}','${k}','DIST ${k.toUpperCase()}','${role}','${status}')`);
  }
  const p = Object.fromEntries(['p1', 'p2', 'p3', 'p4'].map(k => [k, randomUUID()])), cycle = randomUUID();
  admin(`insert into public.perfumes(id,name,designer,category) values('${p.p1}','AROMA UNO','CASA','Caballero'),('${p.p2}','AROMA DOS','CASA','Dama'),('${p.p3}','AROMA TRES','CASA','Dama'),('${p.p4}','AROMA CUATRO','CASA','Caballero');
   insert into public.perfume_keys(perfume_id,code) values('${p.p1}','CP00001'),('${p.p2}','DP00002'),('${p.p3}','DP00003'),('${p.p4}','CP00004');
   insert into public.order_cycles(id,name,order_day,cutoff_at) values('${cycle}','CORTE LOCAL',current_date+5,now()+interval '4 days')`);

  // 3. Flujo real: alta, pedido mixto, entrega, venta, abono y devolución.
  const f = {};
  for (const [k, mode] of [['a', 'consignment'], ['b', 'consignment'], ['own', 'owned']]) f[k] = await must('admin', 's35_admin_save_fayuca', { p_distributor_id: users[k].id, p_display_name: 'Fayuca ' + k.toUpperCase(), p_ownership_mode: mode, p_enabled: true });
  const receive = (perfume, q) => must('admin', 's35_admin_record_central_stock', { p_perfume_id: p[perfume], p_mode: 'receipt', p_quantity: q, p_request_id: randomUUID() });
  for (const k of Object.keys(p)) await receive(k, 60);
  const orders = {}, items = {};
  const order = async (who, lines) => {
    const oid = (await must(who, 'get_or_create_editable_order'))[0].order_id; orders[who] = oid; items[who] = [];
    for (const [perfume, q, s, d] of lines) items[who].push(await must(who, 's35_add_order_item_with_destination', { p_order_id: oid, p_perfume_id: p[perfume], p_quantity: q, p_sample_quantity: s, p_customer_note: null, p_presentation: null, p_destination: d }));
    await must(who, 'confirm_order', { p_order_id: oid });
  };
  await order('a', [['p1', 20, 1, 'fayuca_restock'], ['p2', 5, 0, 'fayuca_extra'], ['p2', 2, 3, 'regular']]);
  await order('b', [['p1', 20, 0, 'fayuca_restock']]);
  await order('own', [['p3', 30, 0, 'fayuca_restock']]);
  await must('admin', 'admin_activate_delivery_cycle', { p_cycle_id: cycle });
  const deliver = (item, units, delivered = true, paid = null) => rpc('admin', 's35_admin_set_delivery_units', { p_delivery_keys: [item + ':perfume'], p_order_item_ids: [item], p_units: [units], p_delivered: delivered, p_paid_reference: paid });
  for (const [item, u, paid] of [[items.a[0], 20], [items.a[1], 5], [items.b[0], 20], [items.own[0], 30, 'PAGO-1']]) equal(`entrega de ${u} por la API`, (await deliver(item, u, true, paid)).data, u);
  await must('a', 's35_register_sale', { p_fayuca_id: f.a, p_perfume_id: p.p1, p_quantity: 4, p_request_id: randomUUID() });
  await must('b', 's35_register_sale', { p_fayuca_id: f.b, p_perfume_id: p.p1, p_quantity: 1, p_request_id: randomUUID() });
  await must('admin', 's35_register_payment', { p_fayuca_id: f.a, p_amount_mxn: 250.5, p_request_id: randomUUID(), p_reference: 'LOCAL' });
  await must('b', 's35_reserve_central', { p_fayuca_id: f.b, p_perfume_id: p.p2, p_quantity: 2, p_request_id: randomUUID() });
  await must('admin', 's35_admin_return_stock', { p_fayuca_id: f.a, p_perfume_id: p.p2, p_quantity: 1, p_request_id: randomUUID() });
  await must('admin', 's35_admin_transfer_stock', { p_fayuca_id: f.b, p_lines: [{ perfume_id: p.p4, quantity: 3 }], p_request_id: randomUUID() });
  const debt = async (who, id) => (await must(who, 's35_my_fayuca_summary', id ? { p_fayuca_id: id } : {})).debt;
  equal('adeudo de A: 4 × $250 − $250.50', await debt('a'), 749.5);

  // 4. Permisos con sesiones reales.
  const tables = admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 's35\\_%' order by 1").split('\n');
  assert.equal(tables.length, 14);
  const total = Object.fromEntries(tables.map(t => [t, Number(admin(`select count(*) from public.${t}`))]));
  const rows = async (who, t, q = '') => { const r = await call(who, 'GET', `/rest/v1/${t}?select=*${q}`); assert.equal(r.status, 200, `${who} ${t}: ${JSON.stringify(r.data)}`); return r.data; };
  for (const t of tables) {
    assert.ok((await call(null, 'GET', `/rest/v1/${t}?select=*`)).status >= 401, `anónimo lee ${t}`);
    assert.equal((await rows('baja', t)).length, 0, `cuenta inactiva lee ${t}`);
    assert.equal((await rows('admin', t)).length, total[t], `admin no ve todo ${t}`);
    for (const who of ['a', 'b', 'sin', 'own']) for (const row of await rows(who, t)) {
      const mine = t === 's35_fayucas' ? row.distributor_id === users[who].id : t === 's35_order_lines' ? items[who].includes(row.order_item_id) : t === 's35_inventory' && row.fayuca_id === null ? true : row.fayuca_id === f[who] && !!f[who];
      assert.ok(mine, `${who} ve un registro ajeno en ${t}`);
    }
    for (const who of [null, 'sin', 'a', 'admin']) {
      const col = t === 's35_order_lines' ? 'order_item_id' : 'id', id = admin(`select coalesce((select ${col}::text from public.${t} limit 1),gen_random_uuid()::text)`);
      const tries = [await call(who, 'POST', '/rest/v1/' + t, {}), await call(who, 'PATCH', `/rest/v1/${t}?${col}=eq.${id}`, { created_at: '2020-01-01' }), await call(who, 'DELETE', `/rest/v1/${t}?${col}=eq.${id}`)];
      if (t === 's35_inventory') tries[1] = await call(who, 'PATCH', `/rest/v1/${t}?id=eq.${id}`, { on_hand: 999 });
      assert.ok(tries.every(r => [401, 403].includes(r.status)), `${who} escribe directo en ${t}: ${tries.map(r => r.status + JSON.stringify(r.data))}`);
    }
  }
  equal('nadie escribe directo ni ve datos ajenos en las 14 tablas', tables.map(t => Number(admin(`select count(*) from public.${t}`))), Object.values(total));
  assert.ok((await rows('a', 's35_sales')).length === 1 && (await rows('b', 's35_sales')).length === 1); ok('A y B ven solo sus propias ventas');
  const fns = JSON.parse(admin("select json_agg(json_build_object('n',proname,'anon',has_function_privilege('anon',oid,'execute'),'auth',has_function_privilege('authenticated',oid,'execute'),'def',prosecdef,'path',proconfig)) from pg_proc where pronamespace='public'::regnamespace and proname like 's35\\_%'"));
  equal('ninguna función S35 es ejecutable sin sesión', fns.filter(x => x.anon).map(x => x.n), []);
  equal('funciones internas cerradas a cuentas', fns.filter(x => !x.auth).map(x => x.n).sort(), ['s35_admin_reverse_receipt', 's35_assert_sample_rule', 's35_check_delivery_received', 's35_guard_delivery_change', 's35_guard_tagged_order_item', 's35_receive_order_delivery']);
  equal('toda función con privilegios fija search_path', fns.filter(x => x.def && !(x.path || []).some(c => c.startsWith('search_path='))).map(x => x.n), []);
  const u = () => randomUUID(), adminOnly = [
    ['s35_admin_save_fayuca', { p_distributor_id: users.a.id, p_display_name: 'Otra', p_ownership_mode: 'owned', p_enabled: true }], ['s35_admin_record_central_stock', { p_perfume_id: p.p1, p_mode: 'receipt', p_quantity: 1, p_request_id: u() }],
    ['s35_register_payment', { p_fayuca_id: f.a, p_amount_mxn: 1, p_request_id: u() }], ['s35_admin_return_stock', { p_fayuca_id: f.a, p_perfume_id: p.p1, p_quantity: 1, p_request_id: u() }],
    ['s35_admin_transfer_stock', { p_fayuca_id: f.a, p_lines: [{ perfume_id: p.p1, quantity: 1 }], p_request_id: u() }], ['s35_admin_set_delivery_units', { p_delivery_keys: [items.a[2] + ':perfume'], p_order_item_ids: [items.a[2]], p_units: [2], p_delivered: true }],
    ['s35_admin_delivery_lines', { p_cycle_id: cycle }], ['s35_admin_archive_delivery_cycle', { p_cycle_id: cycle }],
    ['s35_admin_cancel_sale', { p_sale_id: admin(`select id from public.s35_sales where fayuca_id='${f.a}' limit 1`), p_reason: 'Prueba' }]];
  for (const [name, body] of adminOnly) for (const who of [null, 'a', 'b', 'baja']) { const r = await rpc(who, name, body); assert.ok(r.status >= 400, `${who} ejecutó ${name}`); }
  ok('las nueve acciones de administración rechazan a distribuidores, inactivos y anónimos');
  const foreign = [['s35_register_sale', { p_fayuca_id: f.a, p_perfume_id: p.p1, p_quantity: 1, p_request_id: u() }], ['s35_reserve_central', { p_fayuca_id: f.a, p_perfume_id: p.p1, p_quantity: 1, p_request_id: u() }],
    ['s35_my_fayuca_summary', { p_fayuca_id: f.a }], ['s35_my_order_destinations', { p_order_id: orders.a }], ['s35_set_order_destination', { p_order_item_id: items.a[0], p_destination: 'regular' }]];
  for (const [name, body] of foreign) for (const who of [null, 'b', 'sin', 'baja']) { const r = await rpc(who, name, body); assert.ok(r.status >= 400, `${who} ejecutó ${name} sobre A`); }
  const hold = admin(`select id from public.s35_reservations where fayuca_id='${f.b}'`); assert.ok((await rpc('a', 's35_release_central_reservation', { p_reservation_id: hold })).status >= 400);
  ok('un distribuidor no opera ni consulta la Fayuca de otro');
  const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64url'), sign = (claims, key) => { const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`; return { token: `${h}.${createHmac('sha256', key).update(h).digest('base64url')}` }; };
  const exp = Math.floor(Date.now() / 1000);
  assert.equal((await rpc(sign({ sub: users.admin.id, role: 'authenticated', aud: 'authenticated', exp: exp + 999 }, 'otra-clave-cualquiera-de-32-caracteres!!'), 's35_my_fayuca_summary')).status, 401);
  assert.equal((await rpc(sign({ sub: users.admin.id, role: 'authenticated', aud: 'authenticated', exp: exp - 999 }, secret), 's35_my_fayuca_summary')).status, 401);
  ok('sesión falsificada o vencida: rechazada');
  equal('el resumen y las lecturas no exponen claves privadas', /CP0000|DP0000/.test(JSON.stringify([await must('a', 's35_my_fayuca_summary'), await rows('a', 's35_inventory'), await rows('a', 's35_movements')])), false);

  // 5. Transacciones simultáneas por la API.
  const audit = label => {
    const bad = admin(`with inv as (select fayuca_id,perfume_id,sum(on_hand) q from public.s35_inventory group by 1,2),
      led as (select perfume_id,sum(q) q from (select perfume_id,new_on_hand-previous_on_hand q from public.s35_central_entries union all select perfume_id,-quantity from public.s35_sales union all select perfume_id,quantity from public.s35_sale_reversals) x group by 1),
      shop as (select fayuca_id,perfume_id,sum(q) q from (select fayuca_id,perfume_id,quantity q from public.s35_receipts union all select fayuca_id,perfume_id,quantity from public.s35_transfers
        union all select fayuca_id,perfume_id,-quantity from public.s35_receipt_reversals union all select fayuca_id,perfume_id,-quantity from public.s35_returns union all select fayuca_id,perfume_id,-quantity from public.s35_sales union all select fayuca_id,perfume_id,quantity from public.s35_sale_reversals) x group by 1,2),
      res as (select perfume_id,sum(quantity-fulfilled_quantity) q from public.s35_reservations where status='active' group by 1)
      select (select count(*) from led l where l.q<>(select sum(q) from inv i where i.perfume_id=l.perfume_id))
       +(select count(*) from shop s full join (select * from inv where fayuca_id is not null) i using(fayuca_id,perfume_id) where coalesce(s.q,0)<>coalesce(i.q,0))
       +(select count(*) from public.s35_inventory i left join res using(perfume_id) where i.fayuca_id is null and i.reserved<>coalesce(res.q,0))
       +(select count(*) from public.delivery_items d join public.s35_order_lines l using(order_item_id) where d.assignment_key=d.order_item_id||':perfume' and d.delivered_units<>
         (select coalesce(sum(r.quantity),0) from public.s35_receipts r where r.order_item_id=d.order_item_id and not exists(select 1 from public.s35_receipt_reversals x where x.receipt_id=r.id)))`);
    assert.equal(bad, '0', 'no concilia: ' + label);
  };
  const stock = (who, perfume) => Number(admin(`select coalesce(sum(on_hand),0) from public.s35_inventory where ${who ? `fayuca_id='${f[who]}'` : 'fayuca_id is null'} and perfume_id='${p[perfume]}'`));
  const burst = async (count, fn) => { const r = await Promise.all(Array.from({ length: count }, (_, i) => fn(i))); const locked = r.filter(x => ['40P01', '40001', '55P03'].includes(x.data?.code) || x.status >= 500); assert.equal(locked.length, 0, 'bloqueo mutuo o error de servidor: ' + JSON.stringify(locked[0]?.data)); return r.filter(x => x.status < 300).length; };
  audit('inicio'); ok('inventario, ventas, apartados y entregas concilian tras el flujo');
  equal('24 ventas simultáneas con 16 piezas: solo 16', [await burst(24, () => rpc('a', 's35_register_sale', { p_fayuca_id: f.a, p_perfume_id: p.p1, p_quantity: 1, p_request_id: randomUUID() })), stock('a', 'p1')], [16, 0]);
  const same = randomUUID(), sold = stock('b', 'p1');
  equal('la misma venta enviada 12 veces a la vez cuenta una', [await burst(12, () => rpc('b', 's35_register_sale', { p_fayuca_id: f.b, p_perfume_id: p.p1, p_quantity: 2, p_request_id: same })), sold - stock('b', 'p1')], [12, 2]);
  const owed = await debt('a');
  equal('10 abonos simultáneos de $1,000 no pasan del adeudo', [await burst(10, () => rpc('admin', 's35_register_payment', { p_fayuca_id: f.a, p_amount_mxn: 1000, p_request_id: randomUUID() })), owed - await debt('a')], [Math.floor(owed / 1000), Math.floor(owed / 1000) * 1000]);
  const paid = randomUUID(), left = await debt('a'); await burst(8, () => rpc('admin', 's35_register_payment', { p_fayuca_id: f.a, p_amount_mxn: 100, p_request_id: paid }));
  equal('el mismo abono enviado 8 veces se registra una vez', left - await debt('a'), 100);
  const free = Number(admin(`select on_hand-reserved from public.s35_inventory where fayuca_id is null and perfume_id='${p.p2}'`));
  equal('A y B apartan a la vez sin rebasar el stock', await burst(40, i => rpc(i % 2 ? 'a' : 'b', 's35_reserve_central', { p_fayuca_id: i % 2 ? f.a : f.b, p_perfume_id: p.p2, p_quantity: 3, p_request_id: randomUUID() })), Math.min(40, Math.floor(free / 3)));
  audit('apartados');
  const slip = await must('b', 's35_register_sale', { p_fayuca_id: f.b, p_perfume_id: p.p4, p_quantity: 1, p_request_id: randomUUID() }), owes = await debt('b'), had = stock('b', 'p4');
  equal('la misma anulación enviada 8 veces a la vez regresa una pieza y $250', [await burst(8, () => rpc('admin', 's35_admin_cancel_sale', { p_sale_id: slip, p_reason: 'Captura doble' })), stock('b', 'p4') - had, owes - await debt('b')], [8, 1, 250]);
  // Anular una venta mientras se cobra todo el adeudo: solo una de las dos operaciones puede ganar.
  const race = await must('b', 's35_register_sale', { p_fayuca_id: f.b, p_perfume_id: p.p4, p_quantity: 1, p_request_id: randomUUID() }), due = await debt('b');
  equal('anular y cobrar a la vez: gana una y el adeudo no queda negativo', [await burst(2, i => i ? rpc('admin', 's35_admin_cancel_sale', { p_sale_id: race, p_reason: 'Captura doble' }) : rpc('admin', 's35_register_payment', { p_fayuca_id: f.b, p_amount_mxn: due, p_request_id: randomUUID() })), await debt('b') >= 0], [1, true]);
  audit('anulaciones');
  const mix = stock('b', 'p4'); // vender y devolver las mismas piezas a la vez
  const won = await burst(12, i => i % 2 ? rpc('b', 's35_register_sale', { p_fayuca_id: f.b, p_perfume_id: p.p4, p_quantity: 1, p_request_id: randomUUID() }) : rpc('admin', 's35_admin_return_stock', { p_fayuca_id: f.b, p_perfume_id: p.p4, p_quantity: 1, p_request_id: randomUUID() }));
  equal('venta y devolución simultáneas no duplican piezas', [won, stock('b', 'p4')], [mix, 0]); audit('devoluciones');
  await must('admin', 's35_admin_save_fayuca', { p_distributor_id: users.sin.id, p_display_name: 'Fayuca SIN', p_ownership_mode: 'consignment', p_enabled: true });
  f.sin = admin(`select id from public.s35_fayucas where distributor_id='${users.sin.id}'`);
  await order('sin', [['p3', 6, 0, 'fayuca_restock']]);
  equal('la misma entrega marcada 8 veces a la vez cuenta una', [await burst(8, () => deliver(items.sin[0], 6)), stock('sin', 'p3')], [1, 6]); audit('entregas');
  await burst(16, i => i % 4 === 0 ? rpc('sin', 's35_register_sale', { p_fayuca_id: f.sin, p_perfume_id: p.p3, p_quantity: 1, p_request_id: randomUUID() }) : deliver(items.sin[0], 6, i % 2 === 0));
  audit('entrega y reversión simultáneas'); ok('entregar, regresar y vender a la vez: sin bloqueos y todo concilia');

  // 6. Reportes con las Edge Functions reales y sesiones reales.
  const names = ['generate-user-order-pdf', 'generate-user-order-excel', 'generate-order-pdf', 'generate-order-excel', 'generate-labeling-pdf', 'generate-labeling-excel'];
  // Descarga una sola vez las dependencias; en paralelo compiten por la misma caché.
  const quiet = { ...process.env, DENO_NO_UPDATE_CHECK: '1' };
  for (const name of names) execFileSync(deno, ['cache', '--no-lock', '--node-modules-dir=none', file(`supabase/functions/${name}/index.ts`)], { cwd: out, stdio: 'ignore', env: quiet });
  for (const [i, name] of names.entries()) {
    const port = 20000 + (process.pid % 10000) + i, log = fs.openSync(path.join(out, name + '.log'), 'w');
    children.push(spawn(deno, ['run', '-A', '--no-lock', '--node-modules-dir=none', file(`supabase/functions/${name}/index.ts`)], { cwd: out, stdio: ['ignore', log, log], env: { ...quiet, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}`, SUPABASE_URL: url, SUPABASE_ANON_KEY: 'sb_publishable_local' } }));
    functions[name] = port;
  }
  for (const name of names) await until(name, async () => (await fetch(`http://127.0.0.1:${functions[name]}`, { method: 'OPTIONS' })).ok);
  const report = async (who, name, body, save) => {
    const r = await fetch(`${url}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { authorization: 'Bearer ' + users[who].token } : {}) }, body: JSON.stringify(body) });
    const bytes = Buffer.from(await r.arrayBuffer()); if (r.status === 200 && save) fs.writeFileSync(path.join(out, save), bytes);
    return { status: r.status, bytes };
  };
  const XLSX = createRequire(path.join(path.resolve(process.env.S35_MODULES || root), 'package.json'))('xlsx-js-style');
  const sheet = b => { const w = XLSX.read(b); return w.SheetNames.map(s => XLSX.utils.sheet_to_csv(w.Sheets[s])).join('\n'); };
  const text = name => execFileSync('pdftotext', ['-layout', path.join(out, name), '-'], { encoding: 'utf8' });
  for (const [name, body, save] of [['generate-user-order-pdf', { order_id: orders.a }, 'pedido-a.pdf'], ['generate-user-order-excel', { order_id: orders.a }, 'pedido-a.xlsx']]) {
    const mine = await report('a', name, body, save); assert.equal(mine.status, 200, mine.bytes.toString().slice(0, 300));
    const content = save.endsWith('pdf') ? text(save) : sheet(mine.bytes);
    for (const s of [/Resurtido/i, /Stock extra/i, /habitual/i, /AROMA UNO/, /AROMA DOS/]) assert.match(content, s, `${save} sin ${s}`);
    for (const who of ['b', 'baja', null]) assert.notEqual((await report(who, name, body)).status, 200, `${who} descargó el pedido de A`);
    assert.equal((await report('admin', name, body)).status, 200); ok(`${save}: secciones por destino; solo el dueño y administración lo descargan`);
  }
  const ids = Object.values(orders);
  for (const [name, body, save] of [['generate-order-pdf', { cycle_id: cycle }, 'proveedor.pdf'], ['generate-order-excel', { cycle_id: cycle }, 'proveedor.xlsx'], ['generate-labeling-pdf', { cycle_id: cycle, order_ids: ids }, 'etiquetado.pdf'], ['generate-labeling-excel', { cycle_id: cycle, order_ids: ids }, 'etiquetado.xlsx']]) {
    const r = await report('admin', name, body, save); assert.equal(r.status, 200, `${name}: ${r.bytes.toString().slice(0, 300)}`);
    const content = save.endsWith('pdf') ? text(save) : sheet(r.bytes);
    assert.match(content, /AROMA|P0000/); assert.doesNotMatch(content, /Fayuca|Resurtido/i, 'el proveedor no debe ver destinos');
    assert.notEqual((await report('a', name, body)).status, 200, 'un distribuidor descargó ' + name); ok(`${save}: solo administración, sin destinos de Fayuca`);
  }
  equal('consolidado de proveedor: 83 piezas', (await must('admin', 'get_supplier_cycle_report', { p_cycle_id: cycle })).reduce((s, r) => s + Number(r.total_quantity), 0), 83);

  // 7. Pantallas con inicio de sesión real.
  const { chromium } = require('playwright'), browser = await chromium.launch();
  try {
    // Sin sesión, /admin/ redirige al portal: el inicio de sesión es el mismo para todos.
    const screen = async (who, page_) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), errors = [];
      await context.route('**/*', async route => {
        const at = new URL(route.request().url());
        if (at.hostname === 'local.test') { const name = path.join(root, at.pathname.endsWith('/') ? at.pathname + 'index.html' : at.pathname); return fs.existsSync(name) ? route.fulfill({ path: name }) : route.fulfill({ status: 404, body: '' }); }
        if (!at.hostname.endsWith('.supabase.co')) return route.abort();
        const req = route.request(), headers = { ...req.headers() }; for (const h of ['host', 'content-length', 'accept-encoding']) delete headers[h];
        const r = await fetch(url + at.pathname + at.search, { method: req.method(), headers, body: req.postData() ?? undefined });
        return route.fulfill({ status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => !/encoding|content-length/.test(k))), body: Buffer.from(await r.arrayBuffer()) });
      });
      const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
      await page.goto('https://local.test' + page_);
      await page.locator('#emailInput').fill(users[who].email); await page.locator('#passwordInput').fill(password); await page.locator('#loginBtn').click();
      await page.waitForFunction(() => { const v = document.querySelector('#appView'), e = document.querySelector('#loginError'); return (v && !v.hidden) || e?.textContent; });
      await page.waitForTimeout(2500); // deja terminar las cargas iniciales: si fallan, el portal cierra la sesión
      assert.equal(await page.locator('#loginError').textContent(), '', 'inicio de sesión de ' + who);
      return { page, errors, context };
    };
    const seen = (page, t) => page.getByText(t).first().waitFor({ timeout: 15000 }).catch(async () => { throw new Error(`No apareció "${t}": ${(await page.locator('#status, #toast, #loginError').allTextContents()).join(' / ')}`); });
    {
      const { page, errors, context } = await screen('b', '/portal/'), was = stock('b', 'p1');
      await page.locator('#s31AccountTab').click(); await page.locator('#s35AccountFayuca').click(); await page.locator('#app:visible').waitFor({ timeout: 15000 });
      await page.locator('.inventory-item', { hasText: 'AROMA UNO' }).getByRole('button', { name: 'Vender' }).click(); await page.click('#saveSale'); await seen(page, '1 pieza vendida registrada');
      equal('Mi Fayuca con sesión real: vende una pieza', was - stock('b', 'p1'), 1);
      await page.screenshot({ path: path.join(out, 'mi-fayuca.png'), fullPage: true }); assert.deepEqual(errors, []); await context.close();
    }
    {
      const { page, errors, context } = await screen('admin', '/portal/'), was = await debt('admin', f.b);
      const name = admin(`select display_name from public.s35_fayucas where id='${f.b}'`).trim(), pick = async what => { await page.locator('#accounts .account-open', { hasText: name }).click(); await page.locator('#detailDialog').getByRole('button', { name: what }).click(); };
      await page.goto('https://local.test/fayucas/'); await page.locator('#app:visible').waitFor({ timeout: 15000 });
      await pick('Abonar'); await page.fill('#paymentAmount', '100'); await page.click('#savePayment'); await seen(page, 'Abono de $100');
      await page.waitForTimeout(1500); await pick('Devolver'); await page.selectOption('#returnPerfume', p.p1); await page.click('#saveReturn'); await seen(page, 'de vuelta en el stock central');
      // Enviar stock con sesión, RLS y PostgREST reales.
      await page.waitForTimeout(1500); const had = stock('b', 'p1'); await pick('Enviar stock'); await page.locator('#sendResults .setup-photo', { hasText: 'AROMA UNO' }).locator('.qty-plus').click();
      await page.click('#sendNext'); await page.check('#sendConfirmed'); await page.click('#sendSave'); await seen(page, '1 pieza enviada a'); equal('Enviar stock con sesión real: una pieza llega a la Fayuca', stock('b', 'p1') - had, 1);
      equal('panel con sesión real: abono de $100 y devolución', was - await debt('admin', f.b), 100);
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); }
  audit('final'); ok('conciliación final completa');
  console.log(`PASS S35 en Supabase local: ${checks} comprobaciones`);
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => {
  for (const c of children) c.kill();
  if (process.exitCode && process.env.S35_KEEP) return;
  for (const c of containers) try { docker('rm', '-f', '-v', c); } catch {}
  try { docker('network', 'rm', run); } catch {}
});
