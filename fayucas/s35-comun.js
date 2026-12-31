/* PRIVÉ S35 · base compartida por /fayucas/ e /inventario/: sesión, lecturas con RLS, operaciones sin duplicados y piezas visuales. */
'use strict';
(() => {
const BASE='https://uqjrotqqquorsagwiara.supabase.co', KEY='sb_publishable_KV6_5XskGXe8mCg-6vfkiA_vNMKDZNP';
const SESSION='prive-portal-session-v1', THEME='prive-s33-theme';
const PRICE={debt:250, owned:200, retail:350, firstBox:30};
const $=id=>document.getElementById(id);

// ---- Tema día/noche: la misma preferencia que el resto del sitio; se aplica antes de pintar.
const currentTheme=()=>{try{return localStorage.getItem(THEME)==='dark'?'dark':'light'}catch{return 'light'}};
function showTheme(value){document.documentElement.dataset.theme=value;const b=$('theme');if(b)b.textContent=value==='dark'?'☾ Noche':'☀ Día';document.querySelector('meta[name=theme-color]')?.setAttribute('content',value==='dark'?'#0b1420':'#f4f8fb')}
showTheme(currentTheme());
document.addEventListener('DOMContentLoaded',()=>{showTheme(currentTheme());$('theme').onclick=()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem(THEME,next)}catch{}showTheme(next)}});
window.addEventListener('storage',e=>{if(e.key===THEME)showTheme(currentTheme())});
window.addEventListener('pageshow',()=>showTheme(currentTheme()));

// ---- Piezas visuales
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const btn=(text,fn,cls='secondary')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b};
const link=(text,href,cls='button secondary')=>{const a=el('a',cls,text);a.href=href;return a};
const tile=(icon,title,desc,fn,kind='')=>{const b=btn('',fn,'action-tile '+kind);b.append(el('span','tile-icon',icon),el('strong','',title),el('span','tile-desc',desc));return b};
const stat=(value,label,cls='')=>{const n=el('div','stat '+cls);n.append(el('span','',label),el('b','',String(value)));return n};
const empty=text=>el('div','empty',text);
const group=(title,children)=>{const d=el('details','more-panel'),body=el('div','more-body');body.append(...children);d.append(el('summary','',title),body);return d};
const picture=p=>{const img=el('img'),blank=()=>{img.src='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='};img.alt='';img.loading='lazy';if(p?.image_url)window.PriveImages.bind(img,p.image_url,blank);else blank();return img};
const info=p=>{const n=el('div','info');n.append(el('div','name',p.name),el('div','muted',[p.designer,p.category].filter(Boolean).join(' · ')));return n};
const money=n=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:Number.isInteger(Number(n))?0:2,maximumFractionDigits:2}).format(Number(n));
const pieces=n=>n+(n===1?' pieza':' piezas');
const date=v=>new Date(v).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'});
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// La clave solo se carga para administración; no se expone al distribuidor.
const matches=(p,q)=>norm(q).split(/\s+/).filter(Boolean).every(t=>norm([p.name,p.designer,p.category,p.code].join(' ')).includes(t));
const sum=(rows,fn)=>rows.reduce((total,row)=>total+Number(fn(row)),0);
let toastTimer;
function notify(text){$('toast').textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',5000)}

// ---- Sesión y llamadas
const readSession=()=>{try{return JSON.parse(localStorage.getItem(SESSION)||'null')}catch{return null}};
let refreshing=null;
const requestTimeout=(ms=20000)=>{const c=new AbortController(),timer=setTimeout(()=>c.abort(),ms);return {signal:c.signal,done:()=>clearTimeout(timer)}};
async function refreshToken(){return refreshing||=(async()=>{const s=readSession();if(!s?.refresh_token)return false;const t=requestTimeout();try{const r=await fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token}),signal:t.signal});if(!r.ok)return false;localStorage.setItem(SESSION,JSON.stringify(await r.json()));return true}catch{return false}finally{t.done()}})().finally(()=>refreshing=null)}
async function call(path,options={},retry=true){
 const token=readSession()?.access_token;if(!token)throw Object.assign(Error('Inicia sesión para continuar.'),{auth:true});
 const t=requestTimeout();let r;try{r=await fetch(BASE+path,{...options,signal:t.signal,headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'}})}catch(e){throw Object.assign(Error(e?.name==='AbortError'?'La consulta tardó demasiado. Revisa tu conexión y pulsa Reintentar.':'Sin conexión con PRIVÉ.'),{lost:true})}finally{t.done()}
 if(r.status===401){if(retry&&await refreshToken().catch(()=>false))return call(path,options,false);throw Object.assign(Error('Tu sesión terminó. Vuelve a iniciar sesión.'),{auth:true})}
 let body=null;try{const text=await r.text();body=text?JSON.parse(text):null}catch{throw Object.assign(Error('La respuesta de PRIVÉ llegó incompleta.'),{lost:true})}
 // Un 5xx no aclara si se guardó: se trata igual que una respuesta perdida.
 if(!r.ok)throw Object.assign(Error(body?.message||'Error '+r.status),{lost:r.status>=500});
 return body;
}
const rpc=(name,args)=>call('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args)});
async function all(table,query,order){for(let rows=[],page=1000;;){const part=await call(`/rest/v1/${table}?select=${query}&order=${order}&limit=${page}&offset=${rows.length}`);rows=rows.concat(part);if(part.length<page)return rows}}

// Cada captura conserva su clave hasta conocer el resultado: reintentar nunca registra dos veces.
const requests={};
async function once(slot,values,work){const same=JSON.stringify(values);if(requests[slot]?.same!==same)requests[slot]={same,key:crypto.randomUUID()};
 try{const out=await work(requests[slot].key);delete requests[slot];return out}catch(e){if(!e.lost)delete requests[slot];throw e}}

// Envío de formularios: un solo envío a la vez; si se pierde la respuesta, congela la captura y ofrece reintentar.
let busy=false;
async function submit(form,work){
 if(busy)return;busy=true;const error=form.querySelector('[role=alert]'),button=form.querySelector('[type=submit]'),body=form.querySelector('[data-body]');
 error.textContent='';button.disabled=true;const label=button.dataset.label||button.textContent;button.dataset.label=label;button.textContent='Guardando…';
 try{const done=await work();body.inert=false;delete button.dataset.label;button.textContent=label;form.closest('dialog').close();notify(done);await reload()}
 catch(e){body.inert=!!e.lost;button.textContent=e.lost?'Reintentar':label;if(!e.lost)delete button.dataset.label;
  error.textContent=e.lost?'No llegó la respuesta de PRIVÉ. Puede que sí se haya guardado: pulsa Reintentar y no se duplicará.':e.message;button.disabled=false;if(e.partial)await reload()}
 finally{busy=false;button.disabled=false}
}
function dialog(id,title,body,cls='task-dialog'){
 const d=el('dialog',cls);d.id=id;d.innerHTML=`<form novalidate><div class="dialog-head"><h2></h2><button type="button" class="close" aria-label="Cerrar">×</button></div>${body}</form>`;
 d.querySelector('h2').textContent=title;d.querySelector('h2').id=id+'Title';d.setAttribute('aria-labelledby',id+'Title');
 const form=d.querySelector('form'),tryClose=()=>{if(!busy)d.close()};d.querySelector('.close').onclick=tryClose;d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 // Al cerrar tras una respuesta perdida se vuelve a leer todo: lo que se ve ya incluye lo que sí se guardó.
 d.addEventListener('close',()=>{const body=form.querySelector('[data-body]'),button=form.querySelector('[type=submit]');if(body?.inert){body.inert=false;if(button.dataset.label){button.textContent=button.dataset.label;delete button.dataset.label}for(const slot in requests)delete requests[slot];d.dispatchEvent(new Event('abandonado'));reload()}});
 document.body.append(d);return d;
}
function show(d){if(!d.open)d.showModal();d.scrollTop=0}
// Selector de cantidad con − y +, igual en todas las ventanas.
const step=(id,label)=>`<label for="${id}">${label}</label><div class="large-step"><button type="button" data-less="${id}" aria-label="Disminuir cantidad">−</button><input id="${id}" type="number" inputmode="numeric" min="1" step="1" value="1" required><button type="button" data-more="${id}" aria-label="Aumentar cantidad">+</button></div>`;
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-less],[data-more]');if(!b)return;const input=$(b.dataset.less||b.dataset.more),next=(Number(input.value)||0)+(b.dataset.more?1:-1);input.value=String(Math.max(Number(input.min||0),Math.min(Number(input.max||9999),next)));input.dispatchEvent(new Event('input',{bubbles:true}))});
const quantity=input=>{const n=Number(input.value);return input.value.trim()!==''&&Number.isSafeInteger(n)&&n>=Number(input.min||0)&&n<=Number(input.max||9999)?n:null};

// ---- Datos reales. Las reglas RLS deciden qué filas ve cada cuenta.
const data={role:null,user:null,perfumes:[],byId:new Map(),central:new Map(),fayucas:[],reservations:[],distributors:[],entries:[]};
let loading=null,onRender=()=>{},loadedAt=0;
const perfume=id=>data.byId.get(id)||{id,name:'Perfume fuera de catálogo',designer:'',category:''};
const stockOf=id=>{const r=data.central.get(id);return {physical:r?.on_hand||0,reserved:r?.reserved||0,available:(r?.on_hand||0)-(r?.reserved||0)}};
async function load(){
 const user=await call('/auth/v1/user');
 const role=await rpc('current_user_role',{});
 const profile={id:user.id,role,status:'active'};
 if(!['admin','distributor'].includes(role))throw Object.assign(Error('Tu cuenta no tiene acceso a esta sección.'),{auth:true});
 const admin=profile.role==='admin';
 const [perfumes,shops,inventory,sales,payments,cancelled,batches,transfers,receipts,undone,returns,reservations,profiles,entries,summary,keys]=await Promise.all([
  all('perfumes','id,name,designer,category,image_url','name.asc,id.asc'),
  all('s35_fayucas','id,distributor_id,display_name,ownership_mode,enabled,capacity','display_name.asc,id.asc'),
  all('s35_inventory','fayuca_id,perfume_id,on_hand,reserved','id.asc'),
  all('s35_sales','id,fayuca_id,perfume_id,quantity,unit_cost_mxn,actor_id,created_at','created_at.desc,id.asc'),
  all('s35_payments','id,fayuca_id,amount_mxn,reference,created_at','created_at.desc,id.asc'),
  all('s35_sale_reversals','sale_id,reason,created_at','created_at.desc,id.asc'),
  all('s35_transfer_batches','id,fayuca_id,paid_reference,created_at','created_at.desc,id.asc'),
  all('s35_transfers','id,batch_id,fayuca_id,perfume_id,quantity,unit_cost_mxn,created_at','created_at.desc,id.asc'),
  all('s35_receipts','id,fayuca_id,perfume_id,quantity,unit_cost_mxn,payment_reference,created_at','created_at.desc,id.asc'),
  all('s35_receipt_reversals','id,receipt_id,fayuca_id,perfume_id,quantity,reason,created_at','created_at.desc,id.asc'),
  all('s35_returns','id,fayuca_id,perfume_id,quantity,note,created_at','created_at.desc,id.asc'),
  all('s35_reservations','id,fayuca_id,perfume_id,quantity,fulfilled_quantity,created_at,status','created_at.asc,id.asc'),
  // Los nombres operativos no deben bloquear la carga del stock; se consultan de forma secundaria en las vistas que los necesitan.
  admin?[]:[],
  admin?all('s35_central_entries','id,perfume_id,mode,quantity,previous_on_hand,new_on_hand,note,created_at','created_at.desc,id.asc'):[],
  admin?null:rpc('s35_my_fayuca_summary',{}),
  admin?all('perfume_keys','perfume_id,code','code.asc'):[]
 ]);
 const keyById=new Map(keys.map(k=>[k.perfume_id,k.code]));
 const catalog=perfumes.map(p=>({...p,code:keyById.get(p.id)||''}));
 const byId=new Map(catalog.map(p=>[p.id,p]));
 for(const p of [...(summary?.stock||[]),...(summary?.central||[])])if(!byId.has(p.perfume_id))byId.set(p.perfume_id,{id:p.perfume_id,name:p.name,designer:p.designer||'',category:''});
 const names=new Map(profiles.map(p=>[p.id,p.alias||p.full_name||'Distribuidor'])),voids=new Map(cancelled.map(v=>[v.sale_id,v])),reversed=new Map(undone.map(v=>[v.receipt_id,v]));
 const active=reservations.filter(r=>r.status==='active').map(r=>({...r,pending:r.quantity-r.fulfilled_quantity}));
 const fayucas=shops.map(f=>{const of=rows=>rows.filter(r=>r.fayuca_id===f.id);
  const history=of(sales).map(s=>({...s,void:voids.get(s.id)})),valid=history.filter(s=>!s.void),paid=sum(of(payments),p=>p.amount_mxn),charged=sum(valid,s=>s.quantity*s.unit_cost_mxn);
  const stock=of(inventory).filter(r=>r.on_hand>0),entry=of(receipts).map(r=>({...r,void:reversed.get(r.id)})),sent=of(transfers);
  return {...f,name:f.display_name,owner:names.get(f.distributor_id)||'',owned:f.ownership_mode==='owned',stock,count:sum(stock,r=>r.on_hand),sales:history,payments:of(payments),sold:sum(valid,s=>s.quantity),charged,paid,debt:Math.round((charged-paid)*100)/100,
   batches:of(batches).map(b=>({...b,lines:sent.filter(t=>t.batch_id===b.id)})),receipts:entry,returns:of(returns),reservations:of(active),firstBox:!of(batches).length&&!entry.length,
   invested:sum(sent,t=>t.quantity*t.unit_cost_mxn)+sum(entry.filter(r=>!r.void),r=>r.quantity*r.unit_cost_mxn)}});
 const shopName=new Map(fayucas.map(f=>[f.id,f.name]));
 const moves=[...entries.map(e=>({...e,icon:e.mode==='receipt'?'📥':'📋',title:e.mode==='receipt'?'Entrada de stock':'Conteo físico',delta:e.new_on_hand-e.previous_on_hand,detail:`Físicas: ${e.previous_on_hand} → ${e.new_on_hand}`})),
  ...transfers.map(t=>({...t,icon:'📦',title:'Enviado a Fayuca',delta:-t.quantity,detail:shopName.get(t.fayuca_id)})),
  ...receipts.map(t=>({...t,icon:'🚚',title:'Entregado por pedido',delta:-t.quantity,detail:shopName.get(t.fayuca_id)})),
  ...undone.map(t=>({...t,icon:'↩️',title:'Entrega revertida',delta:t.quantity,detail:shopName.get(t.fayuca_id),note:t.reason})),
  ...returns.map(t=>({...t,icon:'↩️',title:'Devolución recibida',delta:t.quantity,detail:shopName.get(t.fayuca_id)}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 Object.assign(data,{role:profile.role,user:user.id,perfumes:catalog,byId,fayucas,reservations:active,moves:admin?moves:[],central:new Map(inventory.filter(r=>r.fayuca_id===null).map(r=>[r.perfume_id,r])),
  distributors:profiles.filter(p=>p.role==='distributor'&&(p.status==='active'||shops.some(f=>f.distributor_id===p.id))).map(p=>({id:p.id,name:names.get(p.id)})).sort((a,b)=>a.name.localeCompare(b.name,'es'))});
}
function problem(e){const box=$('status');box.hidden=false;box.replaceChildren(empty(e.message));box.firstChild.append(document.createElement('br'),e.auth?link('Iniciar sesión','/portal/','button primary'):btn('Reintentar',()=>reload(),'primary'))}
function reload(){return loading||=load().then(()=>{loadedAt=Date.now();$('status').hidden=true;$('app').hidden=false;onRender()}).catch(e=>{if(!loadedAt||e.auth){$('app').hidden=true;problem(e)}else notify('No se pudo actualizar: '+e.message)}).finally(()=>loading=null)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&loadedAt&&Date.now()-loadedAt>15000&&!document.querySelector('dialog[open]')&&!busy)reload()});
window.S35={PRICE,$,el,btn,link,tile,stat,empty,group,picture,info,money,pieces,date,norm,matches,sum,notify,call,rpc,once,submit,dialog,show,step,quantity,data,perfume,stockOf,reload,start(render){onRender=render;return reload()}};
})();
