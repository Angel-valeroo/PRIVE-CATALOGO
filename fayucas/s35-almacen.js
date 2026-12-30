/* PRIVÉ S35 · movimientos del stock central (solo administración): entrada, conteo físico y envío a una Fayuca. */
'use strict';
(() => {
const S=window.S35,{$,el,btn,PRICE}=S,PAGE=24,PENDING='prive-s35-envio-pendiente';

// ===== Agregar stock / Ajustar stock =====
const moveBox=S.dialog('movement','',`<div data-body><div class="wizard-nav"><button type="button" class="secondary" id="moveBack">‹ Atrás</button><span id="moveProgress" class="muted"></span></div>
<section id="movePick"><h3 class="task-prompt">Elige un perfume</h3><label for="moveSearch" class="sr">Buscar perfume, marca o clave</label><input id="moveSearch" type="search" placeholder="Buscar perfume, marca o clave" autocomplete="off"><div id="moveResults" class="photo-grid"></div><button class="secondary full gap-top" type="button" id="moveMore">Ver más perfumes</button></section>
<section id="moveReview"><h3 class="task-prompt">¿Cuántas piezas?</h3><div id="moveSelected" class="chosen-tray"></div>${S.step('moveQty','Cantidad de piezas')}<div id="moveSummary" class="terms"></div><label for="moveNote" id="moveNoteLabel"></label><input id="moveNote" maxlength="240" autocomplete="off"></section></div>
<div class="task-footer" id="moveFooter"><p class="error" role="alert"></p><button class="primary full" type="submit" id="saveMovement">Confirmar</button></div>`);
let move={};
function chosen(p){const card=el('div','chosen-product'),i=S.info(p),v=S.stockOf(p.id);i.append(el('span','stock-chip'+(v.available?'':' sold-out'),v.available+' disponibles · '+v.physical+' físicas'));card.append(S.picture(p),i);return card}
function moveValid(){const n=S.quantity($('moveQty'));return n!==null&&(move.type==='receipt'||n>=S.stockOf(move.id).reserved&&$('moveNote').value.trim().length>=3)?n:null}
function moveSummary(){if(!move.id)return;const v=S.stockOf(move.id),n=S.quantity($('moveQty'));
 $('moveSummary').textContent=n===null?'Introduce una cantidad válida.':move.type==='receipt'?`Stock físico: ${v.physical} → ${v.physical+n}`:n<v.reserved?`Hay ${v.reserved} apartadas: libera apartados antes de registrar un conteo menor.`:`Stock físico: ${v.physical} → ${n}`;$('saveMovement').disabled=moveValid()===null}
function renderMove(){const count=move.type==='count',p=move.id&&S.perfume(move.id);
 $('movementTitle').textContent=count?'📋 Ajustar stock':'📥 Agregar stock';$('movePick').hidden=!!p;$('moveReview').hidden=$('moveFooter').hidden=!p;$('moveBack').hidden=!p||move.fixed;$('moveProgress').textContent=move.fixed?'':p?'Paso 2 de 2':'Paso 1 de 2';
 if(p){$('moveSelected').replaceChildren(chosen(p));$('moveReview').querySelector('.task-prompt').textContent=count?'¿Cuántas piezas contaste?':'¿Cuántas piezas llegaron?';document.querySelector('label[for=moveQty]').textContent=count?'Total físico contado (incluye apartadas)':'Cantidad de piezas';$('moveNoteLabel').textContent=count?'Motivo obligatorio del ajuste':'Nota o referencia (opcional)';$('saveMovement').textContent=count?'Confirmar ajuste':'Confirmar entrada';moveSummary();return}
 const list=S.data.perfumes.filter(x=>S.matches(x,$('moveSearch').value)&&(!count||S.data.central.has(x.id))),wrap=$('moveResults');wrap.replaceChildren();$('moveMore').hidden=list.length<=move.limit;
 if(!list.length)wrap.append(S.empty('No hay perfumes que coincidan.'));
 for(const x of list.slice(0,move.limit)){const v=S.stockOf(x.id),b=btn('',()=>pick(x.id),'photo-choice');b.append(S.picture(x),el('strong','name',x.name),el('span','muted',x.designer||''),x.code?el('span','muted','Clave: '+x.code):null,el('span','stock-chip'+(v.available?'':' sold-out'),v.available+' en stock'));wrap.append(b)}}
function pick(id){move.id=id;move.expected=S.stockOf(id).physical;$('moveQty').min=move.type==='count'?'0':'1';$('moveQty').max='9999';$('moveQty').value=move.type==='count'?String(move.expected):'1';$('moveNote').value='';renderMove();moveBox.scrollTop=0}
function openMovement(type,id=null){moveBox.querySelector('form').reset();move={type,id:null,fixed:!!id,limit:PAGE};moveBox.querySelector('[role=alert]').textContent='';if(id)pick(id);else renderMove();S.show(moveBox)}
$('moveBack').onclick=()=>{move.id=null;renderMove()};$('moveMore').onclick=()=>{move.limit+=PAGE;renderMove()};$('moveSearch').oninput=()=>{move.limit=PAGE;renderMove()};$('moveQty').oninput=$('moveNote').oninput=moveSummary;
moveBox.querySelector('form').onsubmit=e=>{e.preventDefault();const n=moveValid();if(!move.id||n===null)return;const {type,id,expected}=move,note=$('moveNote').value.trim()||null;
 S.submit(e.target,async()=>{await S.once('stock',[type,id,n,note],key=>S.rpc('s35_admin_record_central_stock',{p_perfume_id:id,p_mode:type,p_quantity:n,p_request_id:key,p_expected_on_hand:type==='count'?expected:null,p_note:note}));return type==='count'?'Conteo guardado en el stock central.':S.pieces(n)+(n===1?' agregada':' agregadas')+' al stock central.'})};

// ===== Enviar stock a una Fayuca (s35_admin_transfer_stock) =====
const sendBox=S.dialog('sendDialog','📦 Enviar stock a una Fayuca',`<p id="sendName" class="muted"></p><div data-body><div class="wizard-nav"><button type="button" class="secondary" id="sendBack">‹ Atrás</button><span id="sendProgress" class="muted"></span></div>
<label class="check direct-stock-toggle"><input type="checkbox" id="sendDirect"> <span>Stock directo: no descontar del stock central</span></label><p id="sendDirectHint" class="field-hint">Úsalo cuando las piezas llegan directamente a la Fayuca o aún no están en el almacén PRIVÉ.</p>
<section id="sendShop"><h3 class="task-prompt">¿A qué Fayuca?</h3><div id="sendShops" class="rows"></div></section>
<section id="sendPick"><h3 class="task-prompt">Elige perfumes y cantidades</h3><label for="sendSearch" class="sr">Buscar perfume, marca o clave</label><input id="sendSearch" type="search" placeholder="Buscar perfume, marca o clave" autocomplete="off"><div class="picker-tools" id="sendViews"><button type="button" data-view="stock">Con stock</button><button type="button" data-view="chosen">Elegidos</button><button type="button" data-view="all">Catálogo</button></div><div id="sendResults" class="photo-grid"></div><button class="secondary full gap-top" type="button" id="sendMore">Ver más perfumes</button></section>
<section id="sendReview"><h3 class="task-prompt">Revisa antes de enviar</h3><div id="sendReviewSummary" class="terms"></div><div id="sendReviewRows" class="rows"></div>
<div id="sendPaid"><label for="sendReference">Referencia del pago recibido (obligatoria)</label><input id="sendReference" maxlength="240" autocomplete="off" placeholder="Transferencia, folio o efectivo"><p class="field-hint">El inventario propio se entrega ya pagado a $${PRICE.owned} por pieza.</p></div>
<label class="check"><input type="checkbox" id="sendConfirmed"> <span id="sendConfirmText"></span></label></section></div>
<div class="task-footer"><div class="allocation" id="sendTotal"></div><p class="error" role="alert"></p><button class="primary full" type="button" id="sendNext">Continuar</button><button class="primary full" type="submit" id="sendSave">Enviar stock</button></div>`);
let send={step:0,shop:null,draft:new Map(),view:'stock',limit:PAGE,reservation:null,payload:null,direct:false};
const shop=()=>S.data.fayucas.find(f=>f.id===send.shop),total=()=>S.sum([...send.draft.values()],n=>n);
// El apartado de esta misma Fayuca que se va a surtir cuenta como disponible: se libera justo antes de enviar.
const canSend=id=>send.direct?999:Math.min(999,S.stockOf(id).available+(send.reservation?.perfume_id===id?send.reservation.pending:0));
function sendIssue(){const f=shop();if(!f)return 'Elige una Fayuca.';if(!f.enabled)return 'Esta Fayuca está suspendida: habilítala antes de enviarle stock.';
 const n=total();if(!n)return 'Elige al menos un perfume.';if(send.draft.size>150)return 'Máximo 150 perfumes distintos por envío.';
 if(!send.direct){for(const [id,q] of send.draft)if(q>canSend(id))return `Solo hay ${canSend(id)} disponibles de ${S.perfume(id).name}.`;
  if(f.owned&&f.firstBox&&n<PRICE.firstBox)return `La primera caja de inventario propio lleva al menos ${PRICE.firstBox} piezas: faltan ${PRICE.firstBox-n}.`;}return ''}
function setLine(id,value){const n=Math.max(0,Math.min(canSend(id),Math.trunc(Number(value)||0)));if(n)send.draft.set(id,n);else send.draft.delete(id);return n}
function sendTotals(){const f=shop(),n=total(),issue=sendIssue();
 $('sendTotal').parentNode.hidden=send.step===0;$('sendTotal').textContent=n?`${S.pieces(n)} · ${send.draft.size} ${send.draft.size===1?'perfume':'perfumes'}${f?.owned?' · '+S.money(n*PRICE.owned):''}`:'Sin perfumes elegidos';
 $('sendNext').hidden=send.step!==1;$('sendNext').textContent=n?(issue||'Revisar envío'):'Elige perfumes';$('sendNext').disabled=!!issue;
 $('sendSave').hidden=send.step!==2;if(send.step===2)$('sendSave').disabled=!!issue||!$('sendConfirmed').checked||f.owned&&!$('sendReference').value.trim();
 for(const b of $('sendViews').children){b.setAttribute('aria-pressed',String(b.dataset.view===send.view));if(b.dataset.view==='chosen')b.textContent=`Elegidos (${send.draft.size})`}}
function photo(p){const max=canSend(p.id),card=el('article','setup-photo'),chip=el('span','stock-chip'+(max?'':' sold-out'),send.direct?'Stock directo':max+(max===1?' disponible':' disponibles'));
 card.append(S.picture(p),el('strong','name',p.name),el('span','muted',p.designer||''),chip);
 if(!max){card.classList.add('is-out');card.append(btn('📥 Registrar piezas',()=>openMovement('receipt',p.id)));return card}
 const row=el('div','qty-step'),input=el('input');input.type='number';input.inputMode='numeric';input.min='0';input.max=String(max);input.setAttribute('aria-label','Cantidad de '+p.name);
 const paint=()=>{const n=send.draft.get(p.id)||0;input.value=String(n);card.classList.toggle('is-selected',n>0);less.disabled=n===0;more.disabled=n>=max;sendTotals()},set=v=>{setLine(p.id,v);paint()};
 const less=btn('−',()=>set((send.draft.get(p.id)||0)-1),''),more=btn('+',()=>set((send.draft.get(p.id)||0)+1),'qty-plus');less.setAttribute('aria-label','Quitar una pieza de '+p.name);more.setAttribute('aria-label','Agregar una pieza de '+p.name);
 input.onchange=()=>set(input.value);input.oninput=()=>{setLine(p.id,input.value);sendTotals()};input.onfocus=()=>input.select();row.append(less,input,more);card.append(row);paint();return card}
function renderResults(){const wrap=$('sendResults'),q=$('sendSearch').value;wrap.replaceChildren();
 const list=S.data.perfumes.filter(p=>S.matches(p,q)&&(send.view==='all'||(send.view==='chosen'?send.draft.has(p.id):canSend(p.id)>0)));$('sendMore').hidden=list.length<=send.limit;
 if(!list.length){const box=S.empty(send.view==='stock'&&!q&&!send.direct?'El stock central está en cero. Registra primero las piezas que tienes para poder enviarlas.':'No hay perfumes que coincidan.');if(send.view==='stock'&&!send.direct)box.append(document.createElement('br'),btn('Ver todo el catálogo',()=>{send.view='all';renderSend()},'secondary button'));wrap.append(box)}
 for(const p of list.slice(0,send.limit))wrap.append(photo(p))}
function renderSend(){const f=shop();$('sendName').textContent=f?f.name+(f.owner?' · '+f.owner:'')+' · '+(send.direct?'Stock directo':(f.owned?'Inventario propio':'Consignación')):'';$('sendDirect').checked=send.direct;$('sendDirectHint').hidden=send.step===0;
 [['sendShop',0],['sendPick',1],['sendReview',2]].forEach(([id,n])=>$(id).hidden=send.step!==n);$('sendBack').hidden=send.step===0;$('sendProgress').textContent=`Paso ${send.step+1} de 3`;
 if(send.step===0){const rows=$('sendShops'),list=S.data.fayucas.filter(x=>x.enabled);rows.replaceChildren();if(!list.length)rows.append(S.empty('No hay Fayucas activas. Crea o habilita una primero.'));
  for(const x of list){const card=el('article','account-card'),b=btn('',()=>{if(send.shop!==x.id){send.shop=x.id;send.reservation=null}send.step=1;renderSend()},'account-open'),i=el('div','info');i.append(el('span','name',x.name),el('span','muted',(x.owner?x.owner+' · ':'')+(x.owned?'Inventario propio':'Consignación')),el('span','muted',S.pieces(x.count)+(x.capacity?' de '+x.capacity:'')+' en stock'));b.setAttribute('aria-pressed',String(send.shop===x.id));b.append(el('span','account-avatar',x.name.trim()[0].toUpperCase()),i,el('span','chevron','›'));card.append(b);rows.append(card)}}
 if(send.step===1)renderResults();
 if(send.step===2){const n=total();$('sendReviewSummary').textContent=send.direct?`${S.pieces(n)} de stock directo. No se descuenta del stock central ni se registra como entrega de PRIVÉ.`:f.owned?`${S.pieces(n)} × ${S.money(PRICE.owned)} = ${S.money(n*PRICE.owned)}, ya pagadas. No generan deuda.`:`Consignación: no se cobra al enviar. La Fayuca pagará ${S.money(PRICE.debt)} por cada pieza que venda.`;
  $('sendReviewRows').replaceChildren(...[...send.draft].map(([id,q])=>{const p=S.perfume(id),row=el('div','row'),side=el('div','row-actions'),v=S.stockOf(id);const i=S.info(p);i.append(el('span','muted',send.direct?'No afecta stock central':`Central: ${v.physical} → ${v.physical-q}`));side.append(el('span','count',String(q)),el('span','count-label',q===1?'pieza':'piezas'));row.append(S.picture(p),i,side);return row}));
 $('sendPaid').hidden=!f.owned||send.direct;$('sendConfirmText').textContent=send.direct?`Confirmo que agrego ${S.pieces(n)} de stock directo a ${f.name}. No se descuenta del stock central.`:`Confirmo que entrego ${S.pieces(n)} a ${f.name}. Se descuentan del stock central.`;$('sendSave').textContent=send.direct?`Agregar ${S.pieces(n)}`:`Enviar ${S.pieces(n)}`}
 sendTotals()}
function openSend({fayuca=null,perfume=null,reservation=null,direct=false}={}){sendBox.querySelector('form').reset();sendBox.querySelector('[role=alert]').textContent='';
 const only=S.data.fayucas.filter(f=>f.enabled);send={step:0,shop:reservation?.fayuca_id||fayuca||(only.length===1?only[0].id:null),draft:new Map(),view:'stock',limit:PAGE,reservation,payload:null};
 send.direct=direct;
 if(send.shop)send.step=1;const id=reservation?.perfume_id||perfume;if(id)setLine(id,reservation?reservation.pending:1);if(id&&send.step===1)send.view='chosen';if(reservation&&!sendIssue())send.step=2;renderSend();S.show(sendBox)}
$('sendBack').onclick=()=>{send.step--;$('sendConfirmed').checked=false;renderSend();sendBox.scrollTop=0};
$('sendNext').onclick=()=>{if(sendIssue())return;send.step=2;$('sendConfirmed').checked=false;renderSend();sendBox.scrollTop=0};
$('sendSearch').oninput=()=>{send.limit=PAGE;renderResults()};$('sendMore').onclick=()=>{send.limit+=PAGE;renderResults()};$('sendReference').oninput=$('sendConfirmed').onchange=sendTotals;
$('sendDirect').onchange=()=>{send.direct=$('sendDirect').checked;send.view=send.direct?'all':'stock';send.draft.clear();renderSend()};
for(const b of $('sendViews').children)b.onclick=()=>{send.view=b.dataset.view;send.limit=PAGE;renderSend()};
const forget=()=>{send.payload=null;try{sessionStorage.removeItem(PENDING)}catch{}};
sendBox.addEventListener('abandonado',forget);
sendBox.querySelector('form').onsubmit=e=>{e.preventDefault();if(send.step!==2||!send.payload&&$('sendSave').disabled)return;const f=shop();
 S.submit(e.target,async()=>{
  // Mismo contenido, mismo orden y misma clave en cada reintento: el servidor devuelve el mismo envío.
  send.payload||={p_fayuca_id:f.id,p_lines:[...send.draft].sort(([a],[b])=>a<b?-1:1).map(([perfume_id,quantity])=>({perfume_id,quantity})),p_request_id:crypto.randomUUID(),p_paid_reference:f.owned?$('sendReference').value.trim():null};
  try{sessionStorage.setItem(PENDING,JSON.stringify(send.payload))}catch{}
  try{if(send.direct)await S.rpc('s35_admin_add_direct_fayuca_stock',{p_fayuca_id:f.id,p_lines:send.payload.p_lines,p_request_id:send.payload.p_request_id,p_note:'Stock directo agregado desde administración'});else{if(send.reservation)await S.rpc('s35_release_central_reservation',{p_reservation_id:send.reservation.id});await S.rpc('s35_admin_transfer_stock',send.payload)}}
  catch(error){if(!error.lost)forget();error.partial=!error.lost;throw error}
  const n=S.sum(send.payload.p_lines,l=>l.quantity);forget();return `${S.pieces(n)} ${n===1?'enviada':'enviadas'} a ${f.name}.`})};
// Si la página se cerró o recargó con un envío sin respuesta, primero se averigua si quedó guardado.
async function resume(){let old;try{old=JSON.parse(sessionStorage.getItem(PENDING)||'null')}catch{}if(!old)return;
 const found=await S.call('/rest/v1/s35_transfer_batches?select=id&request_id=eq.'+encodeURIComponent(old.p_request_id));
 if(found.length){forget();S.notify('El envío anterior sí quedó guardado.');return}
 if(!S.data.fayucas.some(f=>f.id===old.p_fayuca_id)){forget();return}
 openSend({fayuca:old.p_fayuca_id});send.draft=new Map(old.p_lines.map(l=>[l.perfume_id,l.quantity]));send.payload=old;send.step=2;$('sendReference').value=old.p_paid_reference||'';$('sendConfirmed').checked=true;renderSend();
 sendBox.querySelector('[data-body]').inert=true;const b=$('sendSave');b.dataset.label=b.textContent;b.textContent='Reintentar';b.disabled=false;sendBox.querySelector('[role=alert]').textContent='Este envío quedó sin respuesta y no aparece guardado. Pulsa Reintentar, o ciérralo para descartarlo.'}
S.stock={openMovement,openSend,openDirect:args=>openSend({...args,direct:true}),resume,refresh(){if(moveBox.open&&!move.id)renderMove();if(sendBox.open&&!sendBox.querySelector('[data-body]').inert){for(const [id,q] of send.draft)setLine(id,q);renderSend()}}};
})();
