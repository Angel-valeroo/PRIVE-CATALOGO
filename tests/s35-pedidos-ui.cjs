// S35: alta y edición de perfumes, y agregar perfumes a pedidos, con clics reales sobre las páginas y la base LOCAL.
// S35_DB=<base> (por defecto pantallas_s35). Lo lanza tests/s35-migration-local.sh con S35_UI=1.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { sql, as, id, open, shot, toast } = require('./s35-ui-harness.cjs');
const { randomUUID } = require('node:crypto');
const db = process.env.S35_DB || 'pantallas_s35';
Object.assign(id, { p3: randomUUID(), sin: randomUUID() });
const lines = who => sql(db, `select coalesce(string_agg(p.name||':'||i.quantity||':'||i.sample_quantity||':'||coalesce(i.presentation::text,'-')||':'||coalesce(l.destination,'regular'),',' order by i.created_at),'')
 from public.order_items i join public.orders o on o.id=i.order_id join public.perfumes p on p.id=i.perfume_id left join public.s35_order_lines l on l.order_item_id=i.id where o.user_id='${id[who]}'`);
const stub = url => {
  if (url.pathname === '/functions/v1/admin-users') return [200, { data: JSON.parse(sql(db, "select json_agg(json_build_object('id',id,'full_name',full_name,'alias',alias,'role',role,'status',status)) from public.profiles")) }];
  if (url.pathname.startsWith('/storage/')) return [200, { Key: 'local' }];
};
async function add(page, name, { quantity = 1, samples = 0, presentation, destination } = {}) {
  await page.fill('#searchInput', name);
  await page.locator('#catalogGrid .perfume-card', { hasText: name }).locator('[data-perfume-id]').click();
  await page.locator('#editorModal').waitFor();
  await page.fill('#itemQuantity', String(quantity)); await page.fill('#itemSamples', String(samples));
  if (presentation) await page.locator(presentation === 'dama' ? '#presentationDama' : '#presentationCaballero').check({ force: true });
  if (destination) await page.selectOption('#s35EditorDestination', destination);
  await page.click('#saveItemBtn'); await toast(page, 'Perfume agregado al pedido.');
  await page.locator('#editorModal').waitFor({ state: 'hidden' });
}

(async () => {
  sql(db, `insert into auth.users select unnest(array['${id.admin}','${id.a}','${id.sin}']::uuid[]);
   insert into public.profiles(id,full_name,alias,role,status) values('${id.admin}','Admin','Admin','admin','active'),('${id.a}','Distribuidor A','DIST A','distributor','active'),('${id.sin}','Distribuidor B','DIST B','distributor','active');
   insert into public.perfumes(id,name,designer,category,image_url) values('${id.p1}','AROMA UNO','CASA','Caballero','IMAGES/Caballero/CP00702.avif'),('${id.p2}','AROMA DOS','CASA','Dama','IMAGES/Caballero/CP00704.avif'),('${id.p3}','AROMA TRES','CASA','Unisex','IMAGES/Caballero/CP00707.avif');
   insert into public.perfume_keys(perfume_id,code) values('${id.p1}','CP1'),('${id.p2}','DP2'),('${id.p3}','UP3');
   insert into public.order_cycles(id,name,order_day,cutoff_at) values('${id.corte}','CORTE LOCAL',current_date+5,now()+interval '4 days');`);
  const browser = await chromium.launch();
  try {
    // Pedido normal: administración y un distribuidor sin Fayuca.
    for (const who of ['admin', 'sin']) {
      const { page, errors, context } = await open(browser, db, '/portal/', { stub }, id[who]);
      await page.locator('#searchInput').waitFor(); await page.waitForTimeout(400);
      if (who === 'sin') assert.equal(await page.locator('#s35MenuFayuca').getAttribute('hidden'), '');
      await add(page, 'AROMA UNO', { quantity: 2, samples: 3 });
      await add(page, 'AROMA TRES', { presentation: 'dama' });
      assert.equal(lines(who), 'AROMA UNO:2:3:-:regular,AROMA TRES:1:0:dama:regular');
      await page.locator('#adminOrderCart').click();
      await page.locator('[data-edit-item]').first().click(); await page.fill('#itemQuantity', '4'); await page.click('#saveItemBtn'); await toast(page, 'Cambios guardados.');
      assert.match(lines(who), /^AROMA UNO:4:3/);
      page.on('dialog', d => d.accept());
      await page.locator('[data-delete-item]').last().click();
      await page.waitForFunction(() => document.querySelectorAll('[data-delete-item]').length === 1);
      assert.equal(lines(who), 'AROMA UNO:4:3:-:regular'); assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: agregar, editar y quitar perfumes en un pedido normal · ' + (who === 'admin' ? 'administración' : 'distribuidor sin Fayuca'));
    }
    // Distribuidor con Fayuca: el mismo pedido admite renglones habituales y de Fayuca.
    as(db, id.admin, `select public.s35_admin_save_fayuca('${id.a}','Fayuca Centro','consignment',true)`);
    {
      const { page, errors, context } = await open(browser, db, '/portal/', { stub }, id.a);
      await page.locator('#searchInput').waitFor(); await page.waitForTimeout(400);
      await add(page, 'AROMA UNO', { quantity: 2, samples: 2 });
      await add(page, 'AROMA DOS', { quantity: 3, samples: 1, destination: 'fayuca_restock' });
      assert.equal(lines('a'), 'AROMA UNO:2:2:-:regular,AROMA DOS:3:1:-:fayuca_restock');
      await page.locator('#adminOrderCart').click(); await shot(page, 'pedido-mixto');
      page.on('dialog', d => d.accept());
      await page.locator('#confirmOrderBtn').scrollIntoViewIfNeeded(); await page.waitForTimeout(700); await page.click('#confirmOrderBtn'); await page.locator('#confirmModal').waitFor(); // el aviso anterior no debe tapar el botón
      await page.locator('#confirmModal input[type=checkbox]').check({ force: true }); await page.locator('#confirmModal .primary-btn').click();
      await page.waitForFunction(() => !document.querySelector('#successModal')?.hidden);
      assert.equal(sql(db, `select status from public.orders where user_id='${id.a}'`), 'confirmed');
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: pedido con renglones habituales y de Fayuca, confirmado');
    }
    // Catálogo: alta y edición.
    {
      const { page, errors, context } = await open(browser, db, '/admin/?apartado=catalog', { stub });
      await page.click('#newPerfumeBtn'); await page.locator('#perfumeAdminModal').waitFor();
      await page.fill('#perfumeDesignerInput', 'casa nueva'); await page.fill('#perfumeNameInput', 'aroma nuevo');
      await page.fill('#perfumeCodeInput', 'cp900'); await page.selectOption('#perfumeCategoryInput', { index: 1 });
      await page.click('#savePerfumeAdminBtn'); await toast(page, 'Perfume creado');
      assert.equal(sql(db, "select p.name||'|'||p.designer||'|'||k.code from public.perfumes p join public.perfume_keys k on k.perfume_id=p.id where k.code='CP900'"), 'AROMA NUEVO|CASA NUEVA|CP900');
      await page.locator('#perfumeAdminModal').waitFor({ state: 'hidden' });
      await shot(page, 'catalogo-admin');
      // Editar: cambia nombre y diseñador, conserva clave y no duplica.
      await page.fill('#catalogAdminSearchInput', 'CP900'); await page.getByRole('button', { name: 'Editar', exact: true }).first().click(); await page.locator('#perfumeAdminModal').waitFor();
      assert.equal(await page.inputValue('#perfumeNameInput'), 'AROMA NUEVO');
      await page.fill('#perfumeNameInput', 'aroma editado'); await page.click('#savePerfumeAdminBtn'); await toast(page, 'Perfume actualizado');
      assert.equal(sql(db, "select string_agg(p.name||'|'||k.code,',') from public.perfumes p join public.perfume_keys k on k.perfume_id=p.id where k.code='CP900'"), 'AROMA EDITADO|CP900');
      assert.deepEqual(errors, []); await context.close();
      console.log('OK pantalla: alta y edición de perfume en el catálogo');
    }
    console.log('PASS pedidos y catálogo');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
