import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const script=fs.readFileSync(new URL('../admin/admin.js',import.meta.url),'utf8');
const code=script.slice(script.indexOf('  function deliveryIsAdminRow('),script.indexOf('  function openDeliveryRecipient('));
const mock=()=>({hidden:false,innerHTML:'',textContent:'',disabled:false,querySelectorAll:()=>[]});
const els=new Proxy({}, {get(o,k){return o[k]??=(mock());}});
const row=(key,quantity,sample_quantity,delivered,extra={})=>({delivery_key:key,order_item_id:key,distributor_id:'soto',distributor_alias:'Soto',distributor_name:'Soto',perfume_id:'p',perfume_name:'Perfume',quantity,sample_quantity,delivered,delivery_kind:sample_quantity?'distributor_sample':'distributor_perfume',...extra});
const rows=[
 row('a',3,0,false),row('b',1,0,false),row('c',2,0,true),
 row('s1',0,1,false),row('s2',0,1,false),row('s3',0,1,true),
 row('stock',2,0,false,{distributor_id:'admin',delivery_kind:'admin_stock'}),
 row('client',3,0,true,{distributor_id:'admin',delivery_kind:'direct_client',delivery_recipient:'Ana'}),
 row('client:pending',2,0,false,{distributor_id:'admin',delivery_kind:'direct_client',delivery_recipient:'Ana'}),
 row('adminsample',0,1,false,{distributor_id:'admin',delivery_kind:'admin_sample'})
];
const state={deliveryItems:rows,deliveryCycles:[],selectedDeliveryRecipient:'soto',deliveryType:'perfumes',deliveryFilter:'pending',deliverySearch:'',deliverySelection:new Set(['a','b']),deliveryBatchBusy:false};
const ctx=vm.createContext({state,els,esc:x=>String(x??''),formatDateTime:()=>'',recentCycleFirst:()=>0});
vm.runInContext(code,ctx);
const run=source=>vm.runInContext(source,ctx);
run('renderDeliveries()');
assert.equal(els.deliveryCount.textContent,'4 perfumes');
assert.equal(els.deliverySelectionCount.textContent,'4 perfumes');
assert.equal(els.markSelectedDeliveredBtn.textContent,'Entregar 4 perfumes');
assert.equal(els.deliveryPerfumeTabCount.textContent,4);
assert.equal(els.deliverySampleTabCount.textContent,2);
assert.match(els.deliveryRecipientPicker.innerHTML,/<b>4<\/b> perfumes · <b>2<\/b> muestras pendientes/);
assert.match(els.deliveryRecipientPicker.innerHTML,/Entregados: 2 perfumes · 1 muestra/);
assert.match(els.deliverySummary.innerHTML,/Perfumes entregados/);
assert.doesNotMatch(els.deliveryRecipientPicker.innerHTML+els.deliverySummary.innerHTML+els.deliveryCount.textContent,/asignaci[oó]n/i);
state.selectedDeliveryRecipient='admin';state.deliverySelection.clear();run('renderDeliveries()');
assert.match(els.deliveryList.innerHTML,/>Stock<\/strong>/);
assert.match(els.deliveryList.innerHTML,/>Ana<\/strong><span>2 perfumes/);
assert.equal(els.deliveryCount.textContent,'4 perfumes');
assert.equal(els.deliverySampleTabCount.textContent,1);
assert.equal(run("deliveryPersonGroups().filter(g=>g.label==='Mi pedido').length"),1);
state.deliveryFilter='delivered';run('renderDeliveries()');
assert.equal(els.deliveryCount.textContent,'3 perfumes');
assert.equal(els.deliveryPerfumeTabCount.textContent,3);
state.deliveryFilter='all';run('renderDeliveries()');
assert.equal(els.deliveryCount.textContent,'7 perfumes');
assert.equal(els.deliveryPerfumeTabCount.textContent,7);
console.log('PASS actual delivery rendering: pending/delivered units, grouped distributors, stock, additional units, admin samples and selection totals');
