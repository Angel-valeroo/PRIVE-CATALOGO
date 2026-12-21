import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('portal/index.html'), js=read('portal/portal.js'), css=read('admin/light-app.css');
for(const label of ['Caballero','Dama','Unisex']){
  const tile=html.match(new RegExp('data-s30-category="'+label+'"[^>]*>(.*?)</button>','s'))?.[1];
  assert.ok(tile);assert.match(tile,/<svg/);assert.doesNotMatch(tile,/<img/);
}
assert.match(js,/\.toggleAttribute\('hidden', !enabled\)/);
assert.match(css,/\.s29-admin-order \.catalog-toolbar \.search-field input\{border:1px solid #c9d1d8!important/);
assert.match(css,/\.s29-admin \.search-box input\{border-color:#c9d1d8!important;background:#f4f6f8!important/);
assert.match(js,/\$\('#s30TopSection'\)\.after\(orderOverview\)/);
assert.match(css,/\.p29-editorial img\{grid-row:1;grid-column:1;[^}]*object-fit:contain/);
for(const name of ['ice','floral','leaves']){
  const path='assets/s30-campaign-'+name+'.webp';
  const data=fs.readFileSync(new URL('../'+path,import.meta.url));
  assert.equal(data.subarray(0,4).toString(),'RIFF');assert.equal(data.subarray(8,12).toString(),'WEBP');
  assert.ok(data.length<100000);
  assert.ok(css.includes('../'+path));
}
assert.match(js,/p29-product-name"><h2>[\s\S]*?<span class="p29-product-category">/);
console.log('PASS S30.1: icons, contrast overrides, Safari search, real bottle layout, optimized campaign backgrounds');
