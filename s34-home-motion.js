/* S34 V2. Choreography only, no delays to navigation, no polling or data access. */
(() => {
  'use strict';
  const root=document.documentElement, body=document.body;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const allowed=()=>!reduce.matches&&!document.hidden&&!navigator.connection?.saveData;
  const active=new Map(), stages=new Set();
  let seen=new WeakSet(), io=null, campaignIO=null, campaignVisible=false, currentCampaign=null, view='', resume=()=>{};
  function cancel(el){const a=active.get(el);if(a){a.cancel();active.delete(el)}}
  function stop(){for(const a of active.values())a.cancel();active.clear();for(const s of stages)s.classList.remove('hm-stage');stages.clear();currentCampaign=null;campaignVisible=false;io?.disconnect();campaignIO?.disconnect();}
  function motion(el,frames,duration=420){
    if(!el||!allowed()||typeof el.animate!=='function'||!el.getClientRects().length)return;
    cancel(el);
    const a=el.animate(frames,{duration,easing:'cubic-bezier(.19,1,.22,1)'});
    active.set(el,a);
    const done=()=>{if(active.get(el)===a)active.delete(el)};
    a.addEventListener('finish',done,{once:true});a.addEventListener('cancel',done,{once:true});
  }
  function reveal(el,distance=19,duration=440){
    motion(el,[{opacity:.36,translate:'0 '+distance+'px'},{opacity:1,translate:'0 0'}],duration);
  }
  function stage(el){
    if(!el||!allowed()||el.classList.contains('hm-stage'))return;
    stages.add(el);el.classList.add('hm-stage');
  }
  function campaign(el){
    if(el===currentCampaign)return;
    if(currentCampaign){currentCampaign.classList.remove('hm-stage');stages.delete(currentCampaign)}
    currentCampaign=el;
    if(el)stage(el);
  }
  function watch(nodes){
    if(!('IntersectionObserver'in window)||!allowed())return;
    io??=new IntersectionObserver(entries=>{
      for(const e of entries){
        if(!e.isIntersecting||seen.has(e.target))continue;
        io.unobserve(e.target);seen.add(e.target);
        reveal(e.target);
      }
    },{threshold:.12,rootMargin:'0px 0px -28px 0px'});
    for(const el of nodes)if(!seen.has(el))io.observe(el);
  }
  function watchCampaign(el,refresh){
    if(!el||!('IntersectionObserver'in window)||!allowed())return;
    campaignIO??=new IntersectionObserver(entries=>{
      for(const e of entries){campaignVisible=e.isIntersecting;refresh()}
    },{threshold:.18});
    campaignIO.observe(el);
  }
  function setView(next){if(next===view)return false;stop();view=next;seen=new WeakSet();return true;}
  function markDisplay(){
    if(view!=='gate'&&view!=='login')return;
    const el=document.querySelector(view==='gate'?'.s33-entry-photos':'.s33-login-visual');
    if(el?.querySelector('img'))stage(el);
  }
  function trustSeen(){try{return sessionStorage.getItem('prive-trust-notice-seen-v1')==='1'}catch{return false}}
  let catalogEntered=false;
  if(body.classList.contains('s32-public')){
    const rail=document.querySelector('.prive-banner-carousel'),track=document.getElementById('priveBannerTrack');
    const refresh=()=>{
      if(view!=='client'||!campaignVisible||!allowed()){campaign(null);return;}
      campaign(track?.querySelector('.prive-banner-slide.is-active .s32-banner-variant:not([hidden]):not(.is-turning)')||null);
    };
    function update(){
      const locked=root.classList.contains('prive-access-locked'),trust=root.classList.contains('prive-trust-open');
      const next=locked?'gate':trust?'trust':body.dataset.s32View==='home'&&(catalogEntered||trustSeen())?'client':'';
      if(!setView(next)){markDisplay();return;}
      if(next==='gate')markDisplay();
      if(next==='client'){
        // No transforms on the header, dock, search or any full-screen dialog.
        motion(document.querySelector('.s32-brand'),[{opacity:.4,scale:.84,translate:'0 9px'},{opacity:1,scale:1,translate:'0 0'}],550);
        reveal(document.querySelector('.s32-categories'),12,380);
        watch(document.querySelectorAll('.s32-feature, #openAdvisor'));
        watchCampaign(rail,refresh);
      }
    }
    const changes=new MutationObserver(update);
    changes.observe(root,{attributes:true,attributeFilter:['class']});
    changes.observe(body,{attributes:true,attributeFilter:['data-s32-view']});
    if(track)new MutationObserver(refresh).observe(track,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']});
    window.addEventListener('prive:catalog-entered',()=>{catalogEntered=true;update()});
    new MutationObserver(markDisplay).observe(body,{childList:true,subtree:true});
    resume=update;update();
  }else if(body.classList.contains('prive-portal')){
    const login=document.getElementById('loginView'),app=document.getElementById('appView'),discovery=document.getElementById('adminHomeDiscovery');
    const rail=document.getElementById('s30CampaignRail'),dots=document.getElementById('s30CampaignDots');
    const refresh=()=>{
      if(view!=='distributor'||!campaignVisible||!allowed()){campaign(null);return;}
      const buttons=[...(dots?.children||[])];
      const index=buttons.findIndex(b=>b.getAttribute('aria-current')==='true');
      const slides=[...(rail?.children||[])].filter(el=>!el.hidden);
      campaign(slides[Math.max(index,0)]||null);
    };
    function update(){
      const next=login&&!login.hidden?'login':app&&!app.hidden&&body.classList.contains('s31-distributor')&&discovery&&!discovery.hidden?'distributor':'';
      if(!setView(next)){markDisplay();return;}
      if(next==='login'){
        markDisplay();reveal(login.querySelector('.auth-form'),18,440);
      }
      if(next==='distributor'){
        reveal(app.querySelector('.s30-categories'),17,430);
        watch(app.querySelectorAll('.order-overview,.p29-rail-section'));
        watchCampaign(rail,refresh);
      }
    }
    const changes=new MutationObserver(update);
    for(const el of [login,app,discovery])if(el)changes.observe(el,{attributes:true,attributeFilter:['hidden']});
    changes.observe(body,{attributes:true,attributeFilter:['class']});
    if(dots)new MutationObserver(refresh).observe(dots,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-current']});
    new MutationObserver(markDisplay).observe(body,{childList:true,subtree:true});
    resume=update;update();
  }
  function suspend(){stop();view='';}
  reduce.addEventListener?.('change',()=>{suspend();if(!reduce.matches)resume()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else resume()});
})();
