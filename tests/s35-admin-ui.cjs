// S35: pantallas reales de administración y del distribuidor contra la base LOCAL. Lo lanza tests/s35-migration-local.sh con S35_UI=1.
// Todo el tráfico se intercepta: las llamadas a Supabase se responden con psql y RLS; nada sale a la red.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { sql, as, id, open, shot, toast } = require('./s35-ui-harness.cjs');
const con = process.env.S35_CON || 'con_s35', sin = process.env.S35_SIN || 'sin_s35';
const central = p => sql(con, `select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id='${id[p]}'`);
const inShop = who => sql(con, `select coalesce(sum(i.on_hand),0) from public.s35_inventory i join public.s35_fayucas f on f.id=i.fayuca_id where f.distributor_id='${id[who]}'`);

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
// Páginas nuevas /fayucas/ e /inventario/: esperar datos, sin desborde y foto de día y de noche.
const ready = page => page.locator('#app:visible').waitFor({ timeout: 15000 });
const press = (page, name, scope = 'body') => page.locator(scope).getByRole('button', { name }).first().click();
async function view(page, name) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde horizontal en móvil: ' + name);
  if (!process.env.S35_OUT) return;
  for (const theme of ['noche', 'dia']) { await page.evaluate(v => { document.documentElement.dataset.theme = v; }, theme === 'noche' ? 'dark' : 'light'); await shot(page, `${name}-${theme}`); }
}
const move = async (page, title, perfume, qty, note) => { await press(page, title, '#mainActions'); await page.fill('#moveSearch', perfume); await page.locator('#moveResults .photo-choice').first().click(); await page.fill('#moveQty', String(qty)); if (note) await page.fill('#moveNote', note); await page.click('#saveMovement'); };
(async () => {
  const browser = await chromium.launch();
  try {
    // 1. Alta de Fayucas, entrada y conteo de stock.
    seed(con);
    {
      const { page, errors, failures, context } = await open(browser, con, '/admin/fayucas-s35.html');
      await page.waitForURL('**/fayucas/'); await ready(page); // la dirección anterior lleva a la página nueva
      for (const [who, name, mode] of [['a', 'Fayuca Centro', 'Consignación'], ['own', 'Fayuca Norte', 'Inventario propio']]) {
        await page.click('#newFayuca'); await page.selectOption('#shopOwner', id[who]); await page.fill('#shopName', name); await press(page, mode, '#shopModes');
        await page.click('#saveShop'); await toast(page, 'Fayuca creada.'); await page.locator('#accounts', { hasText: name }).waitFor();
      }
      assert.equal(sql(con, "select string_agg(display_name||':'||ownership_mode||':'||enabled,',' order by display_name) from public.s35_fayucas"), 'Fayuca Centro:consignment:true,Fayuca Norte:owned:true');
      await page.click('#sendAny'); await press(page, 'Fayuca Centro', '#sendShops'); await toast(page, 'Registra primero las piezas'); // stock central en cero
      await page.click('#sendDialog .close');
      await page.locator('#accounts .account-open', { hasText: 'Fayuca Centro' }).click(); await page.getByText('Configuración').click(); await press(page, 'Editar Fayuca');
      assert.equal(await page.inputValue('#shopName'), 'Fayuca Centro'); await page.fill('#shopCapacity', '48'); await page.click('#saveShop'); await toast(page, 'Fayuca actualizada.');
      assert.equal(sql(con, "select capacity from public.s35_fayucas where display_name='Fayuca Centro'"), '48');
      await view(page, 'fayucas-admin'); assert.deepEqual(errors, []);

      await page.goto('https://local.test/inventario/'); await ready(page);
      failures.drop = 's35_admin_record_central_stock';
      await move(page, 'Agregar stock', 'uno', 10); await toast(page, 'No llegó la respuesta');
      await page.click('#saveMovement'); await toast(page, '10 piezas agregadas');
      assert.equal(central('p1'), '10/0', 'reintentar tras perder la respuesta no suma dos veces');
      await page.waitForFunction(() => /10/.test(document.querySelector('#stats').textContent));
      // Conteo con la pantalla desactualizada: se rechaza y no pisa el saldo.
      as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p1}','receipt',1,gen_random_uuid())`);
      await move(page, 'Ajustar stock', 'uno', 6, 'Conteo físico'); await toast(page, 'cambió a 11');
      assert.equal(central('p1'), '11/0'); await page.click('#movement .close'); await page.reload(); await ready(page);
      await move(page, 'Ajustar stock', 'uno', 6, 'Conteo físico'); await toast(page, 'Conteo guardado'); assert.equal(central('p1'), '6/0');
      await view(page, 'stock-central'); assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: alta y edición de Fayucas, entrada y conteo de stock');
    }
    // 2. Entregas de consignación y archivado.
    order(con, 'a', [['p1', 5, 1, 'fayuca_restock'], ['p1', 2, 0, null]]);
    order(con, 'own', [['p2', 30, 0, 'fayuca_extra']]);
    as(con, id.admin, `select public.admin_activate_delivery_cycle('${id.corte}'); select public.s35_admin_record_central_stock('${id.p2}','receipt',30,gen_random_uuid())`);
    {
      const { page, errors, context } = await open(browser, con, '/admin/?apartado=deliveries');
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
      as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p1}','count',4,gen_random_uuid(),6)`);
      await page.click('[data-delivery-filter="pending"]');
      await tagged.locator('[data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn'); await toast(page, 'Stock central insuficiente de AROMA UNO');
      assert.equal(sql(con, 'select count(*) from public.delivery_items'), '0');
      as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p1}','receipt',2,gen_random_uuid())`);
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
      assert.equal(inShop('own'), '30'); assert.equal(sql(con, 'select payment_reference from public.s35_receipts where unit_cost_mxn=200'), 'PAGO-LOCAL');
      await page.click('#archiveDeliveryCycleBtn'); await toast(page, 'Ciclo de entregas archivado.');
      assert.equal(sql(con, 'select (archived_at is not null) from public.delivery_cycles'), 't');
      assert.deepEqual([inShop('a'), inShop('own')], ['5', '30']);
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: inventario propio con pago y archivado');
    }
    // 4. "Mi Fayuca" del distribuidor; abono, devolución y anulación en administración.
    as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p2}','receipt',6,gen_random_uuid())`);
    const money = () => sql(con, `select coalesce((select sum(quantity*unit_cost_mxn) from public.s35_sales s where not exists(select 1 from public.s35_sale_reversals r where r.sale_id=s.id)),0)-coalesce((select sum(amount_mxn) from public.s35_payments),0)`);
    {
      const { page, errors, failures, context } = await open(browser, con, '/portal/', {}, id.a);
      await page.locator('#s31AccountTab').click(); await page.locator('#s35AccountFayuca').click(); await page.waitForURL('**/fayucas/'); await ready(page);
      assert.equal(await page.textContent('#title'), 'Fayuca Centro'); assert.equal(await page.locator('#admin').isVisible(), false);
      assert.match(await page.locator('.inventory-item', { hasText: 'AROMA UNO' }).textContent(), /5piezas/);
      await press(page, 'Vender', '.inventory-item'); const row = page.locator('.pick-row', { hasText: 'AROMA UNO' });
      for (let i = 0; i < 4; i++) await row.locator('.qty-plus').click();
      assert.equal(await row.locator('.qty-plus').isDisabled(), true, 'no permite vender más de lo que hay');
      for (let i = 0; i < 3; i++) await row.getByLabel('Quitar').click();
      assert.match(await page.textContent('#saleSummary'), /\$500 al adeudo/); await shot(page, 'mi-fayuca-vender');
      failures.drop = 's35_register_sale'; await page.click('#saveSale'); await toast(page, 'No llegó la respuesta'); await page.click('#saveSale'); await toast(page, '2 piezas vendidas');
      assert.deepEqual([inShop('a'), money()], ['3', '500.00'], 'reintentar tras perder la respuesta no vende dos veces');
      await page.locator('.overview-strip', { hasText: '$500' }).waitFor(); await view(page, 'mi-fayuca');
      assert.equal(await page.evaluate(() => /CP1|DP2/.test(document.body.textContent)), false, 'sin claves privadas');
      await press(page, 'Stock PRIVÉ'); await page.waitForURL('**/inventario/'); await ready(page);
      assert.equal(await page.locator('#adminActions').isVisible(), false); await page.fill('#search', 'dos'); assert.equal(await page.locator('.photo-stock').count(), 1);
      await press(page, 'Apartar', '#stockList'); await page.fill('#reserveQty', '4'); await page.click('#reserveSave'); await toast(page, 'Apartado guardado'); assert.equal(central('p2'), '6/4');
      await page.locator('#myReservations', { hasText: 'AROMA DOS' }).waitFor(); await view(page, 'stock-prive');
      page.on('dialog', d => d.accept()); await press(page, 'Cancelar apartado'); await toast(page, 'Apartado liberado.'); assert.equal(central('p2'), '6/0');
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: Mi Fayuca vende, aparta y libera sin duplicar');
    }
    const mistake = as(con, id.a, `select public.s35_register_sale((select id from public.s35_fayucas where distributor_id='${id.a}'),'${id.p1}',1,gen_random_uuid())`);
    {
      const { page, errors, failures, context } = await open(browser, con, '/admin/?apartado=panel');
      await page.locator('#appMenuBtn').click(); await page.waitForTimeout(400); await shot(page, 'menu-fayucas');
      await page.locator('#appMenu a', { hasText: 'Fayucas' }).click(); await page.waitForURL('**/fayucas/'); await ready(page);
      const detail = async (name = 'Fayuca Centro') => { await page.locator('#accounts .account-open', { hasText: name }).click(); };
      await detail('Fayuca Norte'); assert.equal(await page.locator('#detailDialog').getByRole('button', { name: /Devolver|Abonar/ }).count(), 0, 'inventario propio no abona ni devuelve'); await page.click('#detailDialog .close');
      await detail(); await page.waitForTimeout(200); await shot(page, 'fayuca-detalle');
      await press(page, 'Abonar', '#detailDialog'); assert.match(await page.textContent('#paymentBalance'), /\$750/);
      await page.fill('#paymentAmount', '900'); await page.click('#savePayment'); await toast(page, 'El abono no puede superar');
      await page.fill('#paymentAmount', '200.50'); failures.drop = 's35_register_payment'; await page.click('#savePayment'); await toast(page, 'No llegó la respuesta'); await page.click('#savePayment'); await toast(page, 'Abono de $200.50');
      assert.equal(money(), '549.50'); await page.locator('.account-debt', { hasText: '$549.50' }).waitFor();
      const before = central('p1'); await detail(); await press(page, 'Devolver', '#detailDialog'); await page.selectOption('#returnPerfume', id.p1); await page.click('#saveReturn'); await toast(page, 'de vuelta en el stock central');
      assert.deepEqual([before, central('p1'), inShop('a'), money()], ['1/0', '2/0', '1', '549.50']);
      await page.waitForTimeout(300); await detail(); await page.getByText('Historial y ganancias').click(); await press(page, 'Ventas y abonos');
      assert.equal(await page.locator('#historyDialog').getByRole('button', { name: 'Anular venta' }).count(), 2);
      await press(page, 'Anular venta', '#historyDialog'); assert.match(await page.textContent('#voidDescription'), /1 × AROMA UNO.*\$250/);
      await page.click('#saveVoid'); await toast(page, 'Escribe el motivo'); assert.equal(inShop('a'), '1', 'sin motivo no anula');
      await page.fill('#voidReason', 'Captura doble'); failures.drop = 's35_admin_cancel_sale'; await page.click('#saveVoid'); await toast(page, 'No llegó la respuesta'); await page.click('#saveVoid'); await toast(page, 'Venta anulada');
      assert.equal(inShop('a'), '2', 'reintentar no regresa la pieza dos veces'); assert.equal(sql(con, `select count(*) from public.s35_sale_reversals where sale_id='${mistake}'`), '1');
      await page.locator('#historyDialog', { hasText: 'Anulada: Captura doble' }).waitFor(); await page.waitForTimeout(200); await shot(page, 'historial-venta-anulada');
      await press(page, 'Anular venta', '#historyDialog'); await page.fill('#voidReason', 'Prueba'); await page.click('#saveVoid'); await toast(page, 'Requiere conciliación'); assert.equal(inShop('a'), '2');
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: menú de Fayucas, abono, devolución, historial y anulación');
    }
    // 4b. Enviar stock a una Fayuca: consignación, propio, límites, reintento, recarga y apartado.
    {
      as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p2}','receipt',60,gen_random_uuid())`);
      sql(con, `insert into auth.users select '${id.nuevo}'; insert into public.profiles(id,full_name,alias,role,status) values('${id.nuevo}','Distribuidor N','DIST N','distributor','active')`);
      as(con, id.admin, `select public.s35_admin_save_fayuca('${id.nuevo}','Fayuca Nueva','owned',true)`);
      const { page, errors, failures, context } = await open(browser, con, '/inventario/'); await ready(page);
      const batches = () => sql(con, 'select count(*) from public.s35_transfer_batches'), card = name => page.locator('#sendResults .setup-photo', { hasText: name });
      await press(page, 'Enviar stock a una Fayuca'); assert.equal(await page.locator('#sendShops .account-open').count(), 3); await shot(page, 'enviar-1-fayuca');
      await press(page, 'Fayuca Centro', '#sendShops'); assert.equal(await page.locator('#sendNext').isDisabled(), true);
      await card('AROMA UNO').locator('.qty-plus').click(); await card('AROMA DOS').locator('input').fill('999'); await card('AROMA DOS').locator('input').blur();
      assert.equal(await card('AROMA DOS').locator('input').inputValue(), '66', 'no deja pasar del stock central'); await card('AROMA DOS').locator('input').fill('3'); await card('AROMA DOS').locator('input').blur();
      assert.match(await page.textContent('#sendTotal'), /4 piezas · 2 perfumes/); await page.waitForTimeout(150); await shot(page, 'enviar-2-perfumes');
      await page.click('#sendNext'); assert.equal(await page.locator('#sendPaid').isVisible(), false, 'consignación no pide pago'); assert.equal(await page.locator('#sendSave').isDisabled(), true, 'exige confirmar');
      await page.check('#sendConfirmed'); await page.waitForTimeout(150); await shot(page, 'enviar-3-revisar');
      failures.drop = 's35_admin_transfer_stock'; await page.click('#sendSave'); await toast(page, 'No llegó la respuesta'); await page.click('#sendSave'); await toast(page, '4 piezas enviadas a Fayuca Centro');
      assert.deepEqual([batches(), central('p1'), central('p2'), inShop('a'), money()], ['1', '1/0', '63/0', '6', '299.50'], 'reintentar no envía dos veces ni crea deuda');
      await page.waitForFunction(() => /64/.test(document.querySelector('#stats').textContent)); await page.click('[data-tab="history"]'); await page.locator('#history', { hasText: 'Enviado a Fayuca' }).waitFor(); await shot(page, 'historial-central');
      // Propio, primera caja: 30 piezas y referencia obligatoria.
      await press(page, 'Enviar stock a una Fayuca'); await press(page, 'Fayuca Nueva', '#sendShops'); const dos = card('AROMA DOS').locator('input');
      await dos.fill('29'); await dos.blur(); assert.match(await page.textContent('#sendNext'), /faltan 1/); assert.equal(await page.locator('#sendNext').isDisabled(), true);
      await dos.fill('30'); await dos.blur(); await page.click('#sendNext'); await page.check('#sendConfirmed'); assert.equal(await page.locator('#sendSave').isDisabled(), true, 'sin referencia no envía');
      assert.match(await page.textContent('#sendReviewSummary'), /\$6,000/); await page.fill('#sendReference', 'TRANSF-1'); await page.waitForTimeout(150); await shot(page, 'enviar-propio');
      // Respuesta perdida y página recargada: averigua que sí se guardó.
      failures.drop = 's35_admin_transfer_stock'; await page.click('#sendSave'); await toast(page, 'No llegó la respuesta'); await page.reload(); await toast(page, 'sí quedó guardado');
      assert.deepEqual([batches(), inShop('nuevo'), sql(con, "select paid_reference from public.s35_transfer_batches where paid_reference is not null")], ['2', '30', 'TRANSF-1']);
      // Resurtido propio: ya no exige 30. Error definitivo del servidor: no deja nada a medias.
      await press(page, 'Enviar stock a una Fayuca'); await press(page, 'Fayuca Nueva', '#sendShops'); await dos.fill('5'); await dos.blur(); await page.click('#sendNext'); await page.fill('#sendReference', 'TRANSF-2'); await page.check('#sendConfirmed');
      as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p2}','count',2,gen_random_uuid(),33)`);
      await page.click('#sendSave'); await toast(page, 'Stock central insuficiente'); assert.equal(batches(), '2'); await page.click('#sendDialog .close');
      as(con, id.admin, `select public.s35_admin_record_central_stock('${id.p2}','receipt',8,gen_random_uuid())`);
      // Entregar un apartado: se libera y se envía a su Fayuca.
      as(con, id.a, `select public.s35_reserve_central((select id from public.s35_fayucas where distributor_id='${id.a}'),'${id.p2}',10,gen_random_uuid())`);
      await page.reload(); await ready(page); await page.click('[data-tab="reservations"]'); await view(page, 'apartados'); await press(page, 'Entregar', '#reservations'); await page.check('#sendConfirmed'); await page.click('#sendSave'); await toast(page, '10 piezas enviadas');
      assert.deepEqual([central('p2'), inShop('a')], ['0/0', '16']); assert.equal(sql(con, 'select count(*) from public.s35_inventory where on_hand<0 or reserved<0 or reserved>on_hand'), '0');
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: Enviar stock a una Fayuca (consignación, propio, reintentos, recarga y apartado)');
    }
    as(con, id.admin, `select public.s35_admin_save_fayuca('${id.a}','Fayuca Centro','consignment',false)`);
    for (const [who, label] of [['a', 'suspendida'], ['own', 'inventario propio']]) {
      const { page, errors, context } = await open(browser, con, '/portal/', {}, id[who]);
      await page.locator('#s31AccountTab').click(); await page.locator('#s35AccountFayuca').click(); await page.waitForURL('**/fayucas/'); await ready(page);
      const text = await page.textContent('#sellerContent');
      if (who === 'a') { assert.match(text, /está suspendida/); assert.equal(await page.locator('#seller').getByRole('button', { name: /Vender|Resurtir/ }).count(), 0); }
      else { assert.match(text, /Inventario propio/); assert.doesNotMatch(text, /Deuda pendiente|Por pagar/); }
      await view(page, 'mi-fayuca-' + who); assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: Mi Fayuca ' + label);
    }
    // 5. Sin S35 instalado, como producción hoy: entregas y archivado funcionan igual.
    seed(sin); order(sin, 'a', [['p1', 2, 0, null]]);
    as(sin, id.admin, `select public.admin_activate_delivery_cycle('${id.corte}')`);
    {
      const { page, errors, context } = await open(browser, sin, '/admin/?apartado=deliveries');
      page.on('dialog', d => d.accept());
      await deliveries(page, 'DIST A');
      assert.equal(await page.getByText('🏪').count(), 0);
      await page.locator('.delivery-allocation [data-delivery-select]').click(); await page.click('#markSelectedDeliveredBtn'); await toast(page, 'Entrega registrada');
      assert.equal(sql(sin, 'select sum(delivered_units) from public.delivery_items'), '2');
      await page.click('#archiveDeliveryCycleBtn'); await toast(page, 'Ciclo de entregas archivado.');
      await page.goto('https://local.test/fayucas/'); await toast(page, 'Could not find');
      assert.equal(await page.locator('#app').isVisible(), false);
      assert.deepEqual(errors, []); await context.close();
      const portal = await open(browser, sin, '/portal/', {}, id.a);
      await portal.page.locator('#s31AccountTab').click(); await portal.page.locator('#s31AccountStats').waitFor();
      await portal.page.waitForTimeout(500);
      assert.equal(await portal.page.locator('#s35AccountFayuca').isVisible(), false, 'sin S35 no aparece Mi Fayuca');
      assert.deepEqual(portal.errors, []); await portal.context.close();
      console.log('OK pantalla: sin S35 instalado las entregas y el portal funcionan como siempre');
    }
    console.log('PASS pantallas S35');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
