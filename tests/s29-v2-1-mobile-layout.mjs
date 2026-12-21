import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=read('admin/premium-pages.css');
const rule=selector=>{const text=css.split(selector+'{')[1]?.split('}')[0];assert.ok(text,selector);return text;};
for(const s of ['.p29-discovery','.p29-rail-section','.p29-rail']) {
 const r=rule(s);
 assert.match(r,/min-width:0/);assert.match(r,/max-width:100%/);
}
assert.match(rule('.p29-discovery'),/grid-template-columns:minmax\(0,1fr\)/);
assert.match(rule('.p29-rail'),/overflow-x:auto/);
assert.match(rule('.p29-rail'),/overscroll-behavior-x:contain/);
assert.match(rule('html:has(body.s29-admin-order),html:has(body.s29-admin)'),/overflow-x:clip/);
assert.match(rule('body.s29-admin-order,body.s29-admin'),/overflow-x:clip/);
for(const s of ['.p29-rail-stage img','.s29-admin-order .p29-product-stage .perfume-image']) {
 const r=rule(s);
 assert.match(r,/position:absolute/);assert.match(r,/object-fit:contain/);assert.match(r,/object-position:center/);
 assert.match(r,/width:calc\(100% - \d+px\)/);assert.match(r,/height:calc\(100% - \d+px\)/);
}
for(const tone of ['amber','rose','olive']) {
 assert.ok(!css.includes('.p29-tone-'+tone+' .p29-product-stage'));
 assert.match(rule('.p29-tone-'+tone+' .p29-product-category'),/background:#[a-f0-9]{6};color:#[a-f0-9]{6}/);
}
assert.match(rule('.s29-admin-order .s29-dock,.s29-admin .s29-dock'),/position:fixed;left:0;right:0;bottom:0/);
for (const p of ['portal/index.html','admin/index.html']) assert.match(read(p),/premium-pages\.css\?v=29\.4/);
console.log('PASS V2.1: bounded page and rails, full-image contain geometry, neutral stages, category labels, fixed dock, cache version');
