/* Shared view motion. No timers, no fetch, no interception of navigation. */
(()=>{
  'use strict';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const body=document.body;
  const active=new Map();
  function cancelAll(){for(const animation of active.values())animation.cancel();active.clear()}
  function reveal(target){
    if(!target||reduced.matches||document.hidden||typeof target.animate!=='function')return;
    active.get(target)?.cancel();
    const animation=target.animate([{opacity:.78,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:220,easing:'cubic-bezier(.23,1,.32,1)'});
    active.set(target,animation);
    animation.addEventListener('finish',()=>{if(active.get(target)===animation)active.delete(target)});
  }
  let last=body.dataset.s32View;
  if(last){
    new MutationObserver(()=>{
      const next=body.dataset.s32View;
      if(next===last)return;
      last=next;cancelAll();
      // The header, navigation and search remain stationary and usable.
      if(next==='catalog')reveal(document.getElementById('catalogo'));
      if(next==='home')reveal(document.querySelector('.prive-banner-carousel'));
    }).observe(body,{attributes:true,attributeFilter:['data-s32-view']});
  }else{
    reveal(document.querySelector('main.new-page,main.top-page,main.dist-shell'));
  }
  reduced.addEventListener?.('change',cancelAll);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAll()});
})();
