/* Local, shared signature motion: no image downloads, polling, or data APIs. */
(()=>{
 'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const svgs={
  home:'<path class="sig-fill" d="M3.5 10.6 12 3l8.5 7.6v9.1a1.4 1.4 0 0 1-1.4 1.4h-4.5v-7.3H9.4v7.3H4.9a1.4 1.4 0 0 1-1.4-1.4z"/><path d="M8.8 6.3h6.4"/>',
  catalog:'<rect class="sig-fill" x="3.2" y="7.5" width="7.3" height="13.3" rx="2"/><path d="M5.6 7.5V4h2.5v3.5M4.6 13h4.5"/><rect class="sig-fill" x="13.3" y="10.1" width="7.5" height="10.7" rx="2"/><path d="M15.5 10.1V6.6h3v3.5M15 15h4.1"/>',
  advisor:'<path class="sig-fill" d="M11.1 2.2c1.4 6.2 2.7 7.7 8.9 9-6.2 1.3-7.5 2.8-8.9 9-1.3-6.2-2.7-7.7-8.9-9 6.2-1.3 7.6-2.8 8.9-9Z"/><path d="M20 3v4M18 5h4"/>',
  new:'<path class="sig-fill" d="M12.6 2.2c1 4.6-2 5.9-.7 8.5 1.5-.2 2.8-1.4 3.4-3.1 2.8 3.1 4 5.6 4 8.1a7.3 7.3 0 0 1-14.6 0c0-4 3.3-7.2 4.8-9.7-.4 2.8.7 4 1.2 4.1 1.5-2.1 2.1-5.5 1.9-7.9Z"/><path d="M9.6 19c-1.2-1.5.4-4 2.5-5.9 1.9 2.2 3.3 4.6 2.1 6"/>',
  account:'<circle class="sig-fill" cx="12" cy="7.1" r="3.7"/><path d="M4 21v-2.1a8 8 0 0 1 16 0V21"/>',
  order:'<path class="sig-fill" d="M5.5 8h13l2 12.5h-17z"/><path d="M8.3 9V6.5a3.7 3.7 0 1 1 7.4 0V9M9.7 15.2l1.7 1.7 3-3"/>',
  history:'<path class="sig-fill" d="m3.5 7 8.5-4 8.5 4v10L12 21l-8.5-4z"/><path d="m3.5 7 8.5 4 8.5-4M12 11v10M8 5l8.5 4"/>',
  deliveries:'<path class="sig-fill" d="M3 5h11v12H3zM14 9h4l3 4v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  top:'<path class="sig-fill" d="m4 9 4.5 3L12 5l3.5 7L20 9l-2 10H6z"/><path d="M6 22h12"/>',
  shield:'<path class="sig-fill" d="M12 3 20 6v6c0 5-5.2 8.2-8 9-2.8-.8-8-4-8-9V6z"/><path d="m8 12 2.6 2.6L16 9"/>',
  menu:'<path d="M4 7h16M4 12h11M4 17h16"/><circle cx="19.3" cy="12" r=".8" fill="currentColor" stroke="none"/>',
  men:'<circle cx="9.6" cy="14.3" r="6.1"/><path d="m14 10 6.6-6.6M15 3.4h5.6V9"/>',
  women:'<circle cx="12" cy="8.5" r="6"/><path d="M12 14.5V22M8.5 18.4h7"/>',
  unisex:'<circle cx="9" cy="13.5" r="6"/><circle cx="15" cy="9.5" r="6"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
  moon:'<path d="M20.6 15.8A9.2 9.2 0 0 1 8.2 3.4 9.3 9.3 0 1 0 20.6 15.8Z"/><path d="M17.5 3.5v4M15.5 5.5h4"/>'
 };
 const svg=(key)=>'<svg class="sig-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+svgs[key]+'</svg>';
 function installIcon(el,key){if(!svgs[key])return;const original=el.querySelector('svg');if(original)original.outerHTML=svg(key);else el.insertAdjacentHTML('afterbegin',svg(key))}
 function feedback(el,keyframes,options){if(reduced.matches||document.hidden||!el?.animate)return;el.getAnimations().filter(a=>a.id==='prive-signature').forEach(a=>a.cancel());const a=el.animate(keyframes,options);a.id='prive-signature';}
 function setupDock(nav){
  if(nav.querySelector('.sig-indicator'))return;
  const tabs=[...nav.querySelectorAll(':scope > a,:scope > button')];
  for(const tab of tabs){
   const text=tab.textContent.toLowerCase().trim();
   const key=tab.dataset.s32Nav||(/inicio/.test(text)?'home':/catálogo/.test(text)?'catalog':/mi pedido/.test(text)?'order':/mis pedidos/.test(text)?'history':/entregas/.test(text)?'deliveries':/cuenta/.test(text)?'account':null);
   installIcon(tab,key);
  }
  const bar=document.createElement('span');bar.className='sig-indicator';bar.setAttribute('aria-hidden','true');nav.append(bar);
  let previous=null,pending=false;
  const update=()=>{pending=false;const target=tabs.find(t=>t.matches('[aria-current="page"],.is-active')&&t.getClientRects().length>0&&getComputedStyle(t).display!=='none');const outer=nav.getBoundingClientRect();
   if(!target||!outer.width){bar.style.setProperty('--sig-show','0');return}
   const rect=target.getBoundingClientRect();
   bar.style.setProperty('--sig-x',rect.left-outer.left+'px');bar.style.setProperty('--sig-y',rect.top-outer.top+'px');bar.style.setProperty('--sig-w',rect.width+'px');bar.style.setProperty('--sig-h',rect.height+'px');bar.style.setProperty('--sig-show','1');
   if(previous&&previous!==target){feedback(target.querySelector('svg'),[{transform:'translateY(3px) scale(.75)',opacity:.65},{transform:'translateY(-3px) scale(1.12)',opacity:1,offset:.65},{transform:'translateY(0) scale(1)',opacity:1}],{duration:390,easing:'cubic-bezier(.2,.8,.2,1)'})}
   previous=target;if(!bar.classList.contains('sig-ready'))requestAnimationFrame(()=>bar.classList.add('sig-ready'));
  };
  const queue=()=>{if(!pending){pending=true;requestAnimationFrame(update)}};
  new MutationObserver(queue).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current','class','hidden']});
  if('ResizeObserver'in window){const resize=new ResizeObserver(queue);resize.observe(nav);tabs.forEach(t=>resize.observe(t))}
  queue();
 }
 function init(){
  document.querySelectorAll('.s32-dock,.s29-dock').forEach(setupDock);
  document.querySelectorAll('.s32-categories,.s30-categories').forEach(group=>group.querySelectorAll('button').forEach((b,i)=>installIcon(b,['men','women','unisex'][i])));
  const menu=document.getElementById('s32Menu');if(menu)installIcon(menu,'menu');
  document.querySelectorAll('#s32Drawer>a').forEach((el,i)=>{installIcon(el,['home','catalog','advisor','top','new','shield','account','home'][i]);el.style.setProperty('--sig-order',i)});
  document.querySelectorAll('.s33-theme-switch').forEach(b=>{if(!b.querySelector('.s33-sun svg'))b.querySelector('.s33-sun')?.insertAdjacentHTML('beforeend',svg('sun'));if(!b.querySelector('.s33-moon svg'))b.querySelector('.s33-moon')?.insertAdjacentHTML('beforeend',svg('moon'));for(const s of b.querySelectorAll('span'))if(s.querySelector('svg'))for(const n of [...s.childNodes])if(n.nodeType===3)n.remove()});
  const advisor=document.getElementById('advisorDialog');
  if(advisor){let step=0;new MutationObserver(()=>{const next=Number(advisor.querySelector('.advisor-step.is-active')?.dataset.step);if(Number.isFinite(next)&&next!==step){advisor.style.setProperty('--sig-direction',next>step?'24px':'-24px');step=next}}).observe(advisor.querySelector('#advisorSteps'),{subtree:true,attributes:true,attributeFilter:['class']})}
  const hero=document.querySelector('.s32-public .s32-header');
  if(hero)feedback(hero.querySelector('.s32-brand'),[{opacity:.55,translate:'0 6px',letterSpacing:'.18em'},{opacity:1,translate:'0 0',letterSpacing:'.115em'}],{duration:700,easing:'cubic-bezier(.19,1,.22,1)'});
  const selector='.s32-rail,.s32-advisor-cta,.s32-categories';
  if('IntersectionObserver'in window&&!reduced.matches&&!navigator.connection?.saveData&&!document.querySelector('script[src*="s34-home-motion.js"]')){
   const io=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;io.unobserve(entry.target);feedback(entry.target,[{opacity:.62,translate:'0 15px'},{opacity:1,translate:'0 0'}],{duration:450,easing:'cubic-bezier(.19,1,.22,1)'})}},{threshold:.12});
   document.querySelectorAll(selector).forEach(t=>io.observe(t));
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
