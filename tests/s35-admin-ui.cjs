// S35: pantallas reales de administración y del distribuidor contra la base LOCAL. Lo lanza tests/s35-migration-local.sh con S35_UI=1.
// Todo el tráfico se intercepta: las llamadas a Supabase se responden con psql y RLS; nada sale a la red.
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), pg = process.env.S35_PG, shots = process.env.S35_OUT;
if (!pg) throw new Error('Ejecuta S35_UI=1 bash tests/s35-migration-local.sh');
const quote = v => v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
const sql = (db, text) => execFileSync('psql', ['-X', '-q', '-A', '-t', '-h', pg, '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', text],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } }).trim();
const as = (db, user, text) => sql(db, `begin; set local role authenticated; set local "request.jwt.claim.sub"='${user}'; ${text}; commit;`);
const id = Object.fromEntries(['admin', 'a', 'own', 'p1', 'p2', 'corte'].map(k => [k, randomUUID()]));

function api(db, user, method, url, body) {
  try {
    if (url.pathname === '/auth/v1/user') return [200, { id: user, email: 'cuenta@local.test' }];
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (rpc) {
      const fn = JSON.parse(sql(db, `select coalesce((select json_build_object('set',proretset,'args',(select json_object_agg(n,format_type(t,null)) from unnest(proargnames[1:pronargs],proargtypes::oid[]) x(n,t))) from pg_proc where pronamespace='public'::regnamespace and proname='${rpc}' limit 1),'null')`));
      if (!fn) return [404, { code: 'PGRST202', message: `Could not find the function public.${rpc}` }];
      const args = Object.entries(body || {}).map(([k, v]) => {
        assert.ok(fn.args?.[k], `argumento desconocido ${rpc}.${k}`);
        return `${k} => ${quote(Array.isArray(v) ? `{${v.map(x => JSON.stringify(x)).join(',')}}` : v)}::${fn.args[k]}`;
      }).join(',');
      const out = as(db, user, fn.set ? `select coalesce(json_agg(t),'[]') from public.${rpc}(${args}) t` : `select coalesce(to_json(public.${rpc}(${args})),'null')`);
      return [200, out ? JSON.parse(out) : null];
    }
    const table = url.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1];
    if (table && method === 'GET') {
      if (sql(db, `select to_regclass('public.${table}') is null`) === 't') return [404, { code: 'PGRST205', message: `Could not find the table public.${table}` }];
      const where = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit'].includes(k)).map(([k, v]) => `${k}=${quote(v.replace(/^eq\./, ''))}`);
      return [200, JSON.parse(as(db, user, `select coalesce(json_agg(t),'[]') from (select ${url.searchParams.get('select') || '*'} from public.${table} ${where.length ? 'where ' + where.join(' and ') : ''}) t`))];
    }
    return [404, { message: 'no simulado' }];
  } catch (error) {
    const m = /ERROR:\s+(\w{5}): (.*)/.exec(error.stderr || '');
    if (!m) throw error;
    return [400, { code: m[1], message: m[2] }];
  }
}

async function open(browser, db, page_, options = {}, user = id.admin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Mexico_City', deviceScaleFactor: shots ? 2 : 1, ...options });
  const failures = { drop: null };
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'local.test') {
      const file = path.join(root, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
    }
    if (url.hostname.endsWith('.supabase.co')) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      const [status, body] = api(db, user, route.request().method(), url, route.request().postDataJSON());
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
const central = p => sql('con_s35', `select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id='${id[p]}'`);
const inShop = who => sql('con_s35', `select coalesce(sum(i.on_hand),0) from public.s35_inventory i join public.s35_fayucas f on f.id=i.fayuca_id where f.distributor_id='${id[who]}'`);

function seed(db) {
  sql(db, `insert into auth.users select unnest(array['${id.admin}','${id.a}','${id.own}']::uuid[]);
   insert into public.profiles(id,full_name,alias,role,status) values('${id.admin}','Admin','Admin','admin','active'),('${id.a}','Distribuidor A','DIST A','distributor','active'),('${id.own}','Distribuidor O','DIST O','distributor','active');
   insert into public.perfumes(id,name,designer,category) values('${id.p1}','AROMA UNO','CASA','Caballero'),('${id.p2}','AROMA DOS','CASA','Dama');
   insert into public.perfume_keys(perfume_id,code) values('${id.p1}','CP1'),('${id.p2}','DP2');
   insert into public.order_cycles(id,name,order_day,cutoff_at) values('${id.corte}','CORTE LOCAL',current_date+5,now()+interval '4 days');`);
}
function order(db, who, lines) {
  const oid = as(db, id[who], 'select order_id from public.get_or_create_editable_order()');
  for (const [p, qty, samples, destination] of lines) as(db, id[who], destination
    ? `select public.s35_add_order_item_with_destination('${oid}','${id[p]}',${qty},${samples},null,null,'${destination}')`
    : `select public.portal_add_order_item('${oid}','${id[p]}',${qty},${samples},null,null)`);
  as(db, id[who], `select count(*) from public.confirm_order('${oid}')`);
}
async function deliveries(page, recipient) {
  await page.locator('[data-panel-view="deliveries"]:visible').first().click();
  await page.locator('[data-delivery-action="open"]').first().click();
  await page.locator(`[data-delivery-recipient]`, { hasText: recipient }).click();
}
const toast = (page, text) => page.getByText(text).first().waitFor({ timeout: 10000 }).catch(async error => {
  throw new Error(`No apareció "${text}". Aviso actual: ${await page.locator('#status, #toast').allTextContents()}`, { cause: error });
});

(async () => {
  const browser = await chromium.launch();
  try {
    // 1. Panel: alta, entrada y conteo de stock.
    seed('con_s35');
    {
      const { page, errors, failures, context } = await open(browser, 'con_s35', '/admin/fayucas-s35.html');
      await toast(page, 'Datos reales actualizados');
      for (const [who, name, mode] of [['a', 'Fayuca Centro', 'consignment'], ['own', 'Fayuca Norte', 'owned']]) {
        await page.selectOption('#shopOwner', id[who]); await page.fill('#shopName', name); await page.selectOption('#shopMode', mode);
        await page.click('#shopForm [type=submit]'); await toast(page, 'Fayuca guardada.');
      }
      assert.equal(sql('con_s35', "select string_agg(display_name||':'||ownership_mode||':'||enabled,',' order by display_name) from public.s35_fayucas"), 'Fayuca Centro:consignment:true,Fayuca Norte:owned:true');
      await page.locator('.shop', { hasText: 'Fayuca Centro' }).locator('[data-edit]').click();
      assert.equal(await page.inputValue('#shopName'), 'Fayuca Centro');
      await page.fill('#stockSearch', 'uno'); assert.equal(await page.inputValue('#stockPerfume'), id.p1);
      await page.fill('#stockQuantity', '10');
      failures.drop = 's35_admin_record_central_stock';
      await page.click('#stockForm [type=submit]'); await toast(page, 'No se guardó');
      await page.click('#stockForm [type=submit]'); await toast(page, 'Stock central guardado.');
      assert.equal(central('p1'), '10/0', 'reintentar tras perder la respuesta no suma dos veces');
      // Conteo con la pantalla desactualizada: se rechaza y no pisa el saldo.
      as('con_s35', id.admin, `select public.s35_admin_record_central_stock('${id.p1}','receipt',1,gen_random_uuid())`);
      await page.selectOption('#stockMode', 'count'); await page.fill('#stockQuantity', '6');
      await page.click('#stockForm [type=submit]'); await toast(page, 'cambió a 11');
      assert.equal(central('p1'), '11/0');
      await page.click('#reload'); await toast(page, 'Datos reales actualizados');
      await page.fill('#stockQuantity', '6'); await page.click('#stockForm [type=submit]'); await toast(page, 'Stock central guardado.');
      assert.equal(central('p1'), '6/0');
      assert.match(await page.textContent('#stockNow'), /Físico: 6 · Apartado: 0 · Disponible: 6/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde horizontal en móvil');
      await shot(page, 'panel-fayucas'); assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: alta de Fayucas, entrada y conteo de stock');
    }
    // 2. Entregas de consignación y archivado.
    order('con_s35', 'a', [['p1', 5, 1, 'fayuca_restock'], ['p1', 2, 0, null]]);
    order('con_s35', 'own', [['p2', 30, 0, 'fayuca_extra']]);
    as('con_s35', id.admin, `select public.admin_activate_delivery_cycle('${id.corte}'); select public.s35_admin_record_central_stock('${id.p2}','receipt',30,gen_random_uuid())`);
    {
      const { page, errors, context } = await open(browser, 'con_s35', '/admin/?apartado=deliveries');
      let prompt = null; const prompts = [];
      page.on('dialog', d => { prompts.push(d.message()); return d.type() === 'prompt' ? (prompt === null ? d.dismiss() : d.accept(prompt)) : d.accept(); });
      await deliveries(page, 'DIST A');
      const tagged = page.locator('.delivery-allocation', { hasText: 'Fayuca Centro' });
      assert.equal(await tagged.count(), 1); assert.match(await tagged.textContent(), /Resurtido · consignación/);
      await shot(page, 'entregas-fayuca');
      await tagged.locator('[data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn'); await toast(page, 'Entrega registrada');
      assert.deepEqual([central('p1'), inShop('a')], ['1/0', '5']);
      await page.click('[data-delivery-filter="delivered"]');
      await page.locator('[data-delivery-toggle="pending"]').first().click(); await toast(page, 'Volvió a pendientes.');
      assert.deepEqual([central('p1'), inShop('a')], ['6/0', '0']);
      // Sin existencias suficientes: aviso claro y nada marcado.
      as('con_s35', id.admin, `select public.s35_admin_record_central_stock('${id.p1}','count',4,gen_random_uuid(),6)`);
      await page.click('[data-delivery-filter="pending"]');
      await tagged.locator('[data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn'); await toast(page, 'Stock central insuficiente de AROMA UNO');
      assert.equal(sql('con_s35', 'select count(*) from public.delivery_items'), '0');
      as('con_s35', id.admin, `select public.s35_admin_record_central_stock('${id.p1}','receipt',2,gen_random_uuid())`);
      await page.click('#markSelectedDeliveredBtn'); await toast(page, 'Entrega registrada');
      await page.locator('.delivery-allocation [data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn');
      await page.click('[data-delivery-type="samples"]'); await page.locator('.delivery-allocation [data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn');
      await page.waitForFunction(() => !document.querySelector('.delivery-allocation [data-delivery-select]'));
      assert.deepEqual([central('p1'), inShop('a')], ['1/0', '5'], 'habitual y muestra no mueven inventario');
      console.log('OK pantalla: entregar, regresar a pendientes y falta de stock');

      // 3. Inventario propio: pide la referencia; cancelar no entrega.
      await deliveries(page, 'DIST O');
      await page.locator('.delivery-allocation [data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn');
      await page.waitForTimeout(500);
      assert.match(prompts.at(-1), /30 perfumes a \$200 = \$6,000/); assert.equal(inShop('own'), '0');
      prompt = 'PAGO-LOCAL'; await page.click('#markSelectedDeliveredBtn');
      await page.waitForFunction(() => !document.querySelector('.delivery-allocation [data-delivery-select]'));
      assert.equal(inShop('own'), '30'); assert.equal(sql('con_s35', 'select payment_reference from public.s35_receipts where unit_cost_mxn=200'), 'PAGO-LOCAL');
      await page.click('#archiveDeliveryCycleBtn'); await toast(page, 'Ciclo de entregas archivado.');
      assert.equal(sql('con_s35', 'select (archived_at is not null) from public.delivery_cycles'), 't');
      assert.deepEqual([inShop('a'), inShop('own')], ['5', '30']);
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: inventario propio con pago y archivado');
    }
    // 4. "Mi Fayuca" del distribuidor, y abono y devolución en administración.
    as('con_s35', id.admin, `select public.s35_admin_record_central_stock('${id.p2}','receipt',6,gen_random_uuid())`);
    const money = () => sql('con_s35', `select coalesce((select sum(quantity*unit_cost_mxn) from public.s35_sales),0)-coalesce((select sum(amount_mxn) from public.s35_payments),0)`);
    {
      const { page, errors, failures, context } = await open(browser, 'con_s35', '/portal/', {}, id.a);
      const dialogs = []; let accept = true;
      page.on('dialog', d => { dialogs.push(d.message()); return accept ? d.accept() : d.dismiss(); });
      await page.locator('#s31AccountTab').click(); await page.locator('#s35AccountFayuca').click();
      await toast(page, 'Datos actualizados.');
      assert.equal(await page.textContent('#s35FayucaName'), 'Fayuca Centro');
      const stock = page.locator('[data-s35-action="sale"]', { hasText: 'AROMA UNO' });
      assert.match(await stock.textContent(), /5 piezas/);
      await stock.locator('input').fill('9'); await stock.locator('button').click();
      assert.equal(dialogs.length, 0, 'no permite vender más de lo que hay');
      await stock.locator('input').fill('2'); accept = false; await stock.locator('button').click();
      assert.match(dialogs.at(-1), /2 piezas de AROMA UNO.*\$500 a tu adeudo/); assert.equal(inShop('a'), '5');
      accept = true; failures.drop = 's35_register_sale'; await stock.locator('button').click(); await toast(page, 'Sin respuesta del servidor');
      await stock.locator('button').click(); await toast(page, 'Venta registrada.');
      assert.deepEqual([inShop('a'), money()], ['3', '500.00'], 'reintentar tras perder la respuesta no vende dos veces');
      await page.waitForFunction(() => document.querySelector('.s35-money')?.textContent === '$500');
      const p2 = page.locator('[data-s35-action="reserve"]', { hasText: 'AROMA DOS' });
      await page.fill('#s35CentralSearch', 'dos'); assert.equal(await page.locator('[data-s35-action="reserve"]').count(), 1);
      await p2.locator('input').fill('4'); await p2.locator('button').click(); await toast(page, 'Piezas apartadas.');
      assert.equal(central('p2'), '6/4'); await page.locator('[data-s35-release]').waitFor();
      assert.equal(await page.evaluate(() => /CP1|DP2/.test(document.querySelector('#s35FayucaPage').textContent)), false, 'sin claves privadas');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde horizontal en móvil');
      await page.waitForTimeout(400); await shot(page, 'mi-fayuca');
      await page.locator('[data-s35-release]').click(); await toast(page, 'Apartado liberado.');
      assert.equal(central('p2'), '6/0');
      await page.click('#s35FayucaBack'); assert.ok(await page.locator('#s31AccountPage').isVisible());
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: Mi Fayuca vende, aparta y libera sin duplicar');
    }
    {
      const { page, errors, failures, context } = await open(browser, 'con_s35', '/admin/fayucas-s35.html');
      page.on('dialog', d => d.accept()); await toast(page, 'Datos reales actualizados');
      assert.equal(await page.locator('#returnShop option', { hasText: 'Fayuca Norte' }).count(), 0, 'inventario propio no se ofrece');
      await page.locator('.shop', { hasText: 'Fayuca Centro' }).locator('[data-pay]').click();
      assert.match(await page.textContent('#payNow'), /\$500/);
      await page.fill('#payAmount', '600'); await page.click('#payForm [type=submit]'); await toast(page, 'El abono excede');
      await page.fill('#payAmount', '200.50'); failures.drop = 's35_register_payment';
      await page.click('#payForm [type=submit]'); await toast(page, 'No se guardó'); await page.click('#payForm [type=submit]'); await toast(page, 'Abono guardado.');
      assert.equal(money(), '299.50'); assert.match(await page.textContent('#payNow'), /\$299\.50/);
      const before = central('p1');
      await page.selectOption('#returnShop', { index: 1 }); await page.selectOption('#returnPerfume', id.p1);
      await page.fill('#returnQuantity', '1'); await page.click('#returnForm [type=submit]'); await toast(page, 'Devolución guardada');
      assert.deepEqual([before, central('p1'), inShop('a'), money()], ['1/0', '2/0', '2', '299.50']);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await shot(page, 'panel-abonos-devoluciones'); assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: abono y devolución de piezas');
    }
    // Menú de administración → panel, y anular una venta capturada por error.
    {
      const mistake = as('con_s35', id.a, `select public.s35_register_sale((select id from public.s35_fayucas where distributor_id='${id.a}'),'${id.p1}',1,gen_random_uuid())`);
      const portal = await open(browser, 'con_s35', '/portal/', {}, id.a); // el enlace no se muestra a distribuidores
      await portal.page.locator('#s31AccountTab').click(); await portal.page.waitForTimeout(400);
      assert.equal(await portal.page.locator('a[href$="fayucas-s35.html"]:visible').count(), 0); await portal.context.close();
      const { page, errors, failures, context } = await open(browser, 'con_s35', '/admin/?apartado=panel');
      let accept = false; const dialogs = [];
      page.on('dialog', d => { dialogs.push(d.message()); return accept ? d.accept() : d.dismiss(); });
      await page.locator('#appMenuBtn').click(); await page.waitForTimeout(400); await shot(page, 'menu-fayucas');
      await page.locator('#appMenu a', { hasText: 'Fayucas' }).click();
      await page.waitForURL('**/admin/fayucas-s35.html'); await toast(page, 'Datos reales actualizados');
      assert.deepEqual([inShop('a'), money()], ['1', '549.50']);
      await page.selectOption('#cancelShop', { label: 'Fayuca Centro · DIST A' });
      assert.equal(await page.locator('#cancelSale option').count(), 3);
      assert.match(await page.locator('#cancelSale option').nth(1).textContent(), /1 pza\. · AROMA UNO · CASA · \$250/);
      await page.selectOption('#cancelSale', mistake); await page.fill('#cancelReason', 'Captura doble');
      await page.click('#cancelForm [type=submit]'); assert.match(dialogs.at(-1), /¿Anular esta venta/); assert.equal(inShop('a'), '1', 'cancelar el aviso no anula');
      accept = true; failures.drop = 's35_admin_cancel_sale';
      await page.click('#cancelForm [type=submit]'); await toast(page, 'No se guardó'); await page.click('#cancelForm [type=submit]'); await toast(page, 'Venta anulada');
      assert.equal(inShop('a'), '2', 'reintentar no regresa la pieza dos veces');
      assert.match(await page.locator('.shop', { hasText: 'Fayuca Centro' }).textContent(), /\$299\.50/);
      assert.equal(await page.locator('#cancelSale option').count(), 2, 'la venta anulada ya no se ofrece');
      await page.selectOption('#cancelSale', { index: 1 }); await page.fill('#cancelReason', 'Prueba');
      await page.click('#cancelForm [type=submit]'); await toast(page, 'Requiere conciliación'); assert.equal(inShop('a'), '2');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.locator('#cancelTitle').scrollIntoViewIfNeeded(); await shot(page, 'panel-anular-venta');
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: menú de Fayucas y anulación de una venta');
    }
    as('con_s35', id.admin, `select public.s35_admin_save_fayuca('${id.a}','Fayuca Centro','consignment',false)`);
    for (const [who, label] of [['a', 'suspendida'], ['own', 'inventario propio']]) {
      const { page, errors, context } = await open(browser, 'con_s35', '/portal/', {}, id[who]);
      await page.locator('#s31AccountTab').click(); await page.locator('#s35AccountFayuca').click();
      await toast(page, who === 'a' ? 'está suspendida' : 'Datos actualizados.');
      if (who === 'a') { assert.equal(await page.locator('[data-s35-action]').count(), 0); assert.match(await page.textContent('#s35FayucaBody'), /Venta anulada · AROMA UNO/); }
      else { assert.match(await page.textContent('#s35FayucaBody'), /Inventario propio/); assert.doesNotMatch(await page.textContent('#s35FayucaBody'), /adeudo\.|Adeudo/i); }
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: Mi Fayuca ' + label);
    }
    // 5. Sin S35 instalado, como producción hoy: entregas y archivado funcionan igual.
    seed('sin_s35'); order('sin_s35', 'a', [['p1', 2, 0, null]]);
    as('sin_s35', id.admin, `select public.admin_activate_delivery_cycle('${id.corte}')`);
    {
      const { page, errors, context } = await open(browser, 'sin_s35', '/admin/?apartado=deliveries');
      page.on('dialog', d => d.accept());
      await deliveries(page, 'DIST A');
      assert.equal(await page.getByText('🏪').count(), 0);
      await page.locator('.delivery-allocation [data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn'); await toast(page, 'Entrega registrada');
      assert.equal(sql('sin_s35', 'select sum(delivered_units) from public.delivery_items'), '2');
      await page.click('#archiveDeliveryCycleBtn'); await toast(page, 'Ciclo de entregas archivado.');
      await page.goto('https://local.test/admin/fayucas-s35.html'); await toast(page, 'Panel no disponible');
      assert.equal(await page.locator('#shopForm').isVisible(), false);
      assert.deepEqual(errors, []); await context.close();
      const portal = await open(browser, 'sin_s35', '/portal/', {}, id.a);
      await portal.page.locator('#s31AccountTab').click(); await portal.page.locator('#s31AccountStats').waitFor();
      await portal.page.waitForTimeout(500);
      assert.equal(await portal.page.locator('#s35AccountFayuca').isVisible(), false, 'sin S35 no aparece Mi Fayuca');
      assert.deepEqual(portal.errors, []); await portal.context.close();
      console.log('OK pantalla: sin S35 instalado las entregas y el portal funcionan como siempre');
    }
    console.log('PASS pantallas S35');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
