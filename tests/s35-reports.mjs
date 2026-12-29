// S35: PDF y Excel individuales con partidas de Fayuca. Datos sintéticos; sin red ni Supabase.
// Ejecuta las Edge Functions reales con un cliente simulado y lee los archivos generados.
// Requiere pdf-lib@1.17.1, xlsx-js-style@1.2.0 y typescript instalados fuera del repo, y pdftotext:
//   S35_MODULES=/ruta/con/node_modules node tests/s35-reports.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const modules = process.env.S35_MODULES;
if (!modules) throw new Error('Define S35_MODULES con la carpeta que contiene node_modules.');
const require = createRequire(path.join(path.resolve(modules), 'package.json'));
const ts = require('typescript'), XLSX = require('xlsx-js-style'), pdfLib = require('pdf-lib');
const out = process.env.S35_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 's35-reports-'));
fs.mkdirSync(out, { recursive: true });
const source = name => fs.readFileSync(new URL(`../supabase/functions/${name}/index.ts`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const block = text => text.slice(text.indexOf('// ── S35 ·'), text.indexOf('// ── fin S35 ──'));
assert.ok(block(source('generate-user-order-pdf')).length > 500);
assert.equal(block(source('generate-user-order-pdf')), block(source('generate-user-order-excel')), 'el bloque S35 debe ser idéntico');

function load(name, db) {
  let handler;
  const js = ts.transpileModule(source(name), { compilerOptions: { module: 'commonjs', target: 'es2022', esModuleInterop: true } }).outputText;
  const createClient = () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) },
    rpc: async fn => fn === 'get_confirmed_order_report' ? { data: db.rows, error: null } : db.destinations,
    from: table => { assert.equal(table, 's35_order_lines'); return { select: () => ({ limit: async () => db.probe }) }; },
  });
  const deps = { 'npm:@supabase/supabase-js@2': { createClient }, 'npm:xlsx-js-style@1.2.0': XLSX, 'npm:pdf-lib@1.17.1': pdfLib };
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports,Deno,console){${js}\n})`)(id => deps[id], mod, mod.exports,
    { env: { get: () => 'x' }, serve: fn => { handler = fn; } }, { ...console, error() {} });
  return () => handler(new Request('http://local', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ order_id: 'o' }) }));
}
const base = { folio: 'PRV-PRUEBA-000001', user_alias: 'DISTRIBUIDOR PRUEBA', cycle_name: 'CORTE DE PRUEBA', confirmed_at: '2026-12-29T15:00:00Z' };
const row = (item_id, perfume_code, perfume_name, quantity, sample_quantity, extra = {}) =>
  ({ ...base, item_id, perfume_code, perfume_name, quantity, sample_quantity, customer_note: null, presentation: null, ...extra });
const mixed = [
  row('c', 'UP00300', 'AROMA C', 5, 0, { presentation: 'dama' }),
  row('b', 'DP00200', 'AROMA B', 3, 0),
  row('a', 'CP00100', 'AROMA A', 2, 1, { customer_note: 'María' }),
];
const tags = (...pairs) => ({ data: pairs.map(([order_item_id, destination]) => ({ order_item_id, destination })), error: null });
const mixedTags = tags(['a', 'fayuca_extra'], ['b', 'regular'], ['c', 'fayuca_restock']);
const noProbe = { get error() { throw new Error('no debía sondearse la tabla'); } };

async function excel(db, file) {
  const res = await load('generate-user-order-excel', db)();
  if (res.status !== 200) return { status: res.status, body: await res.json() };
  const bytes = Buffer.from(await res.arrayBuffer());
  if (file) fs.writeFileSync(path.join(out, file), bytes);
  const ws = XLSX.read(bytes).Sheets.Pedido;
  return { status: 200, ws, rows: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) };
}
async function pdf(db, file) {
  const res = await load('generate-user-order-pdf', db)();
  if (res.status !== 200) return { status: res.status, body: await res.json() };
  const target = path.join(out, file);
  fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
  return { status: 200, text: execFileSync('pdftotext', ['-layout', target, '-'], { encoding: 'utf8' }) };
}
const inOrder = (text, parts) => { let at = -1; for (const p of parts) { const next = text.indexOf(p, at + 1); assert.ok(next > at, `falta o desordenado: ${p}`); at = next; } };

// 1. Pedido mixto: un folio, tres secciones, mismas unidades.
{
  const db = { rows: mixed, destinations: mixedTags, probe: noProbe };
  const x = await excel(db, 'mixto.xlsx');
  assert.deepEqual(x.rows.slice(9).map(r => r[0]), [
    'Pedido habitual · Perfumes: 3 · Muestras: 0', 3,
    'Fayuca · Resurtido · Perfumes: 5 · Muestras: 0', 5,
    'Fayuca · Stock extra · Perfumes: 2 · Muestras: 1', 2,
    '', 'Total de perfumes: 10']);
  assert.equal(x.rows.at(-1)[3], 'Total de muestras: 1');
  assert.deepEqual(x.rows[14], [2, 'AROMA A', 'CP00100', '—', 1, 'María']);
  assert.equal(x.ws['!merges'].length, 9);
  const p = await pdf(db, 'mixto.pdf');
  inOrder(p.text, ['PRV-PRUEBA-000001', 'Pedido habitual · Perfumes: 3 · Muestras: 0', 'AROMA B', 'Fayuca · Resurtido · Perfumes: 5 · Muestras: 0',
    'AROMA C', 'Fayuca · Stock extra · Perfumes: 2 · Muestras: 1', 'AROMA A', 'Total de perfumes: 10', 'Caballero: 2']);
  assert.match(p.text, /Total de muestras: 1/); assert.match(p.text, /Dama: 8/);
  assert.equal(p.text.match(/AROMA [ABC]/g).length, 3);
}
// 2. Sin S35 instalado, o instalado sin partidas de Fayuca: formato de siempre.
{
  const absent = { rows: mixed, destinations: { data: null, error: { code: 'PGRST202' } }, probe: { error: { code: 'PGRST205' } } };
  const regular = { rows: mixed, destinations: tags(['a', 'regular'], ['b', 'regular'], ['c', 'regular']), probe: noProbe };
  const x1 = await excel(absent), x2 = await excel(regular);
  assert.deepEqual(x1.rows.slice(9).map(r => r[0]), [2, 3, 5, '', 'Total de perfumes: 10']);
  assert.deepEqual(x1.rows, x2.rows);
  const p1 = await pdf(absent, 'sin-s35.pdf'), p2 = await pdf(regular, 'habitual.pdf');
  assert.equal(p1.text, p2.text);
  assert.doesNotMatch(p1.text, /Fayuca|Pedido habitual/);
  inOrder(p1.text, ['AROMA A', 'AROMA B', 'AROMA C']);
}
// 3. Destino no comprobable: error explícito, nunca un documento final.
for (const [name, bad] of Object.entries({
  'error de consulta': { destinations: { data: null, error: { code: '500' } }, probe: noProbe },
  'tabla existe pero falta la RPC': { destinations: { data: null, error: { code: 'PGRST202' } }, probe: { data: [], error: null } },
  'tabla sin permiso': { destinations: { data: null, error: { code: '42883' } }, probe: { error: { code: '42501' } } },
  'partida sin destino': { destinations: tags(['a', 'fayuca_extra'], ['b', 'regular']), probe: noProbe },
  'destino desconocido': { destinations: tags(['a', 'otro'], ['b', 'regular'], ['c', 'regular']), probe: noProbe },
  'destino heredado de Object': { destinations: tags(['a', 'constructor'], ['b', 'regular'], ['c', 'regular']), probe: noProbe },
  'destino repetido': { destinations: tags(['a', 'regular'], ['a', 'fayuca_extra'], ['b', 'regular'], ['c', 'regular']), probe: noProbe },
})) for (const run of [excel, pdf]) {
  const r = await run({ rows: mixed, ...bad }, 'error.bin');
  assert.equal(r.status, 500, name); assert.match(r.body.detail, /^S35:/, name);
}
// 4. Muchas páginas: cada renglón una vez y la sección se repite al continuar.
{
  const rows = Array.from({ length: 90 }, (_, i) => row(`i${i}`, `CP${String(i).padStart(5, '0')}`, `LARGO${String(i).padStart(3, '0')}`, 1, 0));
  const p = await pdf({ rows, destinations: tags(...rows.map((r, i) => [r.item_id, i < 26 ? 'regular' : 'fayuca_restock'])), probe: noProbe }, 'largo.pdf');
  assert.equal(new Set(p.text.match(/LARGO\d{3}/g)).size, 90);
  assert.equal(p.text.match(/LARGO\d{3}/g).length, 90);
  assert.match(p.text, /Fayuca · Resurtido \(continuación\)/);
  assert.match(p.text, /Total de perfumes: 90/);
  for (const page of p.text.split('\f').filter(t => t.includes('LARGO'))) {
    const lines = page.split('\n').filter(t => /LARGO|· Perfumes:/.test(t));
    assert.match(lines[0], /· Perfumes:/, 'toda página empieza con su sección');
    assert.match(lines.at(-1), /LARGO/, 'ninguna franja queda sola al pie');
  }
}
console.log('PASS S35 reportes: pedido mixto, formato habitual intacto, fallos explícitos y varias páginas. Archivos en', out);
