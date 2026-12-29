// S35 business rule simulator. No production DB access or test data import.
// Run: node docs/s35/business-rules-simulation.test.cjs
'use strict';
const assert=require('node:assert/strict');
function initial(mode='consignment') {
 return { mode, central:120, reserved:0, fayuca:0, sold:0, owed:0, paid:0, initialOwned:false, operations:new Set(), holds:new Map() };
}
function once(s,id,fn) { if(s.operations.has(id)) return false; fn();s.operations.add(id);return true; }
function reserve(s,id,n){return once(s,id,()=>{assert(n>0);assert(s.central-s.reserved>=n);s.reserved+=n;s.holds.set(id,{total:n,pending:n});});}
function deliver(s,id,n,reserveId){return once(s,id,()=>{
 assert(n>0);
 if(reserveId){const h=s.holds.get(reserveId);assert(h&&h.pending>=n);h.pending-=n;s.reserved-=n;}
 else assert(s.central-s.reserved>=n);
 assert(s.central>=n);s.central-=n;s.fayuca+=n;
});}
function sale(s,id,n){return once(s,id,()=>{assert(n>0&&s.fayuca>=n);s.fayuca-=n;s.sold+=n;if(s.mode==='consignment')s.owed+=250*n;});}
function pay(s,id,n){return once(s,id,()=>{assert(s.mode==='consignment'&&n>0&&s.owed-s.paid>=n);s.paid+=n;});}
function ownedTransfer(s,id,n,paid){return once(s,id,()=>{assert(s.mode==='owned');assert(n>0&&s.central-s.reserved>=n);assert(Boolean(paid));if(!s.initialOwned)assert(n>=30);s.initialOwned=true;s.central-=n;s.fayuca+=n;});}
function samples(quantity,sample){assert(Number.isInteger(quantity)&&quantity>0);assert(Number.isInteger(sample)&&sample>=0&&sample<=1);return sample;}
const cases=[
 ['una reserva no reduce el stock fisico',()=>{const s=initial();reserve(s,'r',12);assert.equal(s.central,120);assert.equal(s.reserved,12);}],
 ['entrega parcial consume solo lo reservado',()=>{const s=initial();reserve(s,'r',8);deliver(s,'d1',3,'r');assert.deepEqual([s.central,s.reserved,s.fayuca,s.holds.get('r').pending],[117,5,3,5]);}],
 ['entrega repetida no duplica unidades',()=>{const s=initial();deliver(s,'d',3);deliver(s,'d',3);assert.equal(s.fayuca,3);}],
 ['entrega no usa stock reservado ajeno',()=>{const s=initial();reserve(s,'r',115);assert.throws(()=>deliver(s,'d',6));assert.equal(s.central,120);}],
 ['ventas de consignacion suman 250 por pieza',()=>{const s=initial();deliver(s,'d',5);sale(s,'sale',2);assert.equal(s.owed,500);assert.equal(s.fayuca,3);}],
 ['venta repetida no duplica deuda',()=>{const s=initial();deliver(s,'d',5);sale(s,'sale',2);sale(s,'sale',2);assert.equal(s.owed,500);}],
 ['abonos repetidos no duplican pago',()=>{const s=initial();deliver(s,'d',2);sale(s,'sale',2);pay(s,'p',250);pay(s,'p',250);assert.equal(s.owed-s.paid,250);}],
 ['abonos no superan deuda',()=>{const s=initial();assert.throws(()=>pay(s,'p',10));}],
 ['primera caja propia exige 30 y pago',()=>{const s=initial('owned');assert.throws(()=>ownedTransfer(s,'small',29,'ok'));assert.throws(()=>ownedTransfer(s,'unpaid',30,null));ownedTransfer(s,'full',30,'ref');assert.equal(s.fayuca,30);}],
 ['resurtido propio admite menos de 30',()=>{const s=initial('owned');ownedTransfer(s,'first',30,'ref');ownedTransfer(s,'second',2,'ref2');assert.equal(s.fayuca,32);}],
 ['venta propia no aumenta adeudo',()=>{const s=initial('owned');ownedTransfer(s,'first',30,'ref');sale(s,'sale',5);assert.equal(s.owed,0);}],
 ['muestra ligada con maximo uno',()=>{assert.equal(samples(1,1),1);assert.throws(()=>samples(0,1));assert.throws(()=>samples(1,2));}]
];
let pass=0;for(const [label,fn] of cases){fn();pass++;console.log('PASS',label)}
console.log('SIMULACION:',pass,'/',cases.length,'casos aprobados (NO pruebas SQL)');
