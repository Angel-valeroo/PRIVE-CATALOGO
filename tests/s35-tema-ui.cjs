// S35: modo día/noche global y navegación. Corre después de s35-pedidos-ui.cjs, sobre la misma base local. Nada sale a la red.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { sql, as, open, shot } = require('./s35-ui-harness.cjs');
const db = process.env.S35_DB || 'pantallas_s35';
const user = where => sql(db, `select id from public.profiles p where status='active' and ${where} limit 1`);
const dark = page => page.evaluate(() => ({ root: document.documentElement.dataset.theme, saved: localStorage.getItem('prive-s33-theme'), over: document.documentElement.scrollWidth - innerWidth,
  light: [document.body, document.documentElement].map(n => getComputedStyle(n).backgroundColor.match(/[\d.]+/g).map(Number)).find(c => c.length < 4 || c[3] > 0)?.slice(0, 3).reduce((a, b) => a + b, 0),
  demo: /prueba privada|datos de demostraci|S35 V5|demo@prive|sin conexión a supabase/i.test(document.body.innerText) || !!document.querySelector('[src*="demo-images"],[href*="s33-demo"],[src*="s33-preview"]') }));
(async () => {
  const browser = await chromium.launch();
  try {
    const admin = user("role='admin'"), shop = user("role='distributor' and exists(select 1 from public.s35_fayucas f where f.distributor_id=p.id)"), plain = user("role='distributor' and not exists(select 1 from public.s35_fayucas f where f.distributor_id=p.id)");
    const visit = async (who, label, pages) => {
      const { page, errors, context } = await open(browser, db, '/top/', {}, who);
      await page.locator('.s33-theme-switch').click(); // se elige una sola vez, en una página pública
      for (const url of pages) {
        await page.goto('https://local.test' + url); await page.waitForTimeout(1100);
        const s = await dark(page); assert.deepEqual([s.root, s.saved, s.demo], ['dark', 'dark', false], `noche en ${url} (${label})`);
        assert.ok(s.light < 180, `fondo oscuro en ${url}: ${s.light}`); assert.ok(s.over <= 0, 'desborde en ' + url);
        await shot(page, `tema-${label}-${url.replace(/\W+/g, '-')}`);
      }
      const last = page.locator('.s33-theme-switch:visible, #theme:visible').first(); await last.click(); assert.equal((await dark(page)).saved, 'light', 'vuelve a día');
      assert.deepEqual(errors, [], label); await context.close(); console.log(`OK tema: día/noche en ${pages.length} páginas · ${label}`);
    };
    await Promise.all([
      visit(admin, 'cliente', ['/', '/nuevos/', '/distribuidores.html', '/top/']),
      visit(admin, 'administracion', ['/portal/', '/inventario/', '/fayucas/', ...['deliveries', 'catalog', 'cycles', 'history', 'users', 'analytics', 'account', 'panel'].map(v => '/admin/?apartado=' + v)]),
      visit(shop, 'distribuidor', ['/portal/?entrada=pedido&vista=historial', '/portal/?entrada=pedido&vista=cuenta', '/portal/?entrada=pedido&vista=carrito', '/inventario/', '/fayucas/', '/portal/']),
    ]);
    // Accesos: administración ve Fayucas y Stock central; con Fayuca, Mi Fayuca y Stock PRIVÉ; sin Fayuca, ninguno.
    for (const [who, links] of [[admin, ['Fayucas', 'Stock central']], [shop, ['Mi Fayuca', 'Stock PRIVÉ · entrega inmediata']], [plain, []]]) {
      const { page, errors, context } = await open(browser, db, '/portal/', {}, who); await page.waitForTimeout(1200);
      await page.locator('#adminOrderHeader button').first().click(); await page.waitForTimeout(300);
      assert.deepEqual((await page.locator('#adminOrderMenu :is(a[href="/fayucas/"],a[href="/inventario/"]):visible').allTextContents()).map(x => x.trim()), links);
      assert.deepEqual(errors, []); await context.close();
    }
    console.log('OK navegación: accesos según la cuenta');
    // Desde Mi Fayuca, "Resurtir" deja elegido ese destino para el perfume nuevo.
    {
      as(db, admin, `select public.s35_admin_save_fayuca('${plain}','Fayuca Prueba','consignment',true)`); // su pedido sigue abierto
      const { page, errors, context } = await open(browser, db, '/fayucas/', {}, plain);
      await page.getByRole('button', { name: /^📦\s*Resurtir/ }).click(); await page.waitForURL('**/portal/**'); await page.getByText('Elige los perfumes para resurtir').waitFor({ timeout: 10000 });
      await page.locator('#catalogGrid [data-perfume-id]').first().click(); await page.locator('#editorModal').waitFor();
      assert.equal(await page.locator('#editorModal select').evaluateAll(l => l.map(s => s.value).find(v => /fayuca|regular/.test(v))), 'fayuca_restock');
      assert.deepEqual(errors, []); await context.close(); console.log('OK navegación: Mi Fayuca → Resurtir elige el destino');
    }
    console.log('PASS tema y navegación');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
