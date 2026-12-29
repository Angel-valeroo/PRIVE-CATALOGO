/* Fotos reales del catálogo. Sin llamadas a la API. */
(()=>{
  'use strict';
  const pool=Object.freeze(["/IMAGES/Caballero/CP02446.webp","/IMAGES/Dama/DP02522.webp","/IMAGES/Caballero/CP00725.webp","/IMAGES/Caballero/CP02365.webp","/IMAGES/Dama/DP02572.webp","/IMAGES/Dama/DP02693.webp","/IMAGES/Dama/DP02789.webp","/IMAGES/Unisex/UP01018.webp","/IMAGES/Dama/DP02754.webp","/IMAGES/Dama/DP02598.webp","/IMAGES/Caballero/CP01059.webp","/IMAGES/Dama/DP02622.webp","/IMAGES/Caballero/CP02269.webp","/IMAGES/Dama/DP01163.webp","/IMAGES/Caballero/CP02158.webp","/IMAGES/Caballero/CP02319.webp","/IMAGES/Dama/DP02261.webp","/IMAGES/Unisex/UP01000.webp","/IMAGES/Caballero/CP01021.webp","/IMAGES/Unisex/UP01081.webp","/IMAGES/Dama/DP02802.webp","/IMAGES/Unisex/UP01007.webp","/IMAGES/Unisex/UP01046.webp","/IMAGES/Caballero/CP02515.webp","/IMAGES/Unisex/UP01129.webp","/IMAGES/Dama/DP02515.webp"]);
  const selector='.s33-entry-photos,.s33-login-visual';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const saveData=()=>navigator.connection?.saveData===true;
  const states=new Set(), mounted=new WeakSet();
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const photos=new Map();
  function loadPhoto(url){
    if(!photos.has(url)){
      const img=new Image();img.alt='';img.decoding='async';img.draggable=false;
      const done=new Promise(resolve=>{
        img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=url;
        if(img.complete)resolve(img.naturalWidth?img:null);
      });
      photos.set(url,done);
    }
    return photos.get(url);
  }
  function imageCopy(img){const copy=img.cloneNode(false);copy.alt='';return copy}
  // The arrival belongs exclusively to the first installed photo. Never
  // infer it from the absence of a rotation class: that restarts it on every swap.
  function installInitial(slot,img){
    if(!reduced.matches&&!saveData()) {
      slot.classList.add('s34-slot-arrival');
      const done=e=>{
        if(e.target!==slot||e.animationName!=='hmPhotoArrival')return;
        slot.removeEventListener('animationend',done);
        slot.removeEventListener('animationcancel',done);
        slot.classList.remove('s34-slot-arrival');
      };
      slot.addEventListener('animationend',done);
      slot.addEventListener('animationcancel',done);
    }
    slot.replaceChildren(imageCopy(img));
  }
  function turn(slot,cls,name){
    return new Promise(resolve=>{
      let fallback;
      const done=()=>{
        clearTimeout(fallback);
        slot.removeEventListener('animationend',onEnd);
        slot.removeEventListener('animationcancel',onEnd);
        resolve();
      };
      const onEnd=e=>{if(e.target===slot&&e.animationName===name)done()};
      slot.addEventListener('animationend',onEnd);
      slot.addEventListener('animationcancel',onEnd);
      slot.classList.add(cls);
      // Covers hidden/removed elements and reduced-motion changes.
      fallback=setTimeout(done,550);
    });
  }
  function next(state){
    const visible=new Set(state.slots.map(s=>s.dataset.photo));
    if(!state.bag.some(u=>!visible.has(u)))state.bag=shuffle(pool);
    const i=state.bag.findIndex(u=>!visible.has(u));
    return i<0?null:state.bag.splice(i,1)[0];
  }
  const active=s=>s.stage.isConnected&&s.visible&&!document.hidden&&!reduced.matches&&!saveData();
  function plan(s,delay=4800){
    clearTimeout(s.timer);
    s.stage.toggleAttribute('data-s34-paused',!active(s));
    if(active(s)&&!s.busy)s.timer=setTimeout(()=>rotate(s),delay);
  }
  async function rotate(s){
    if(!active(s)||s.busy)return;
    s.busy=true;
    const slot=s.slots[s.cursor++%s.slots.length];
    const url=slot.querySelector('img')?next(s):null;
    try{
      if(!url)return;
      const img=await loadPhoto(url);
      if(!img||!active(s))return;
      // A flat photo cannot show a genuine reverse side; use a short turn
      // to edge-on, swap while hidden, then reveal the next original bottle.
      slot.classList.remove('s34-slot-arrival');
      await turn(slot,'s33-turn-out','s33BottleTurnOut');
      if(!active(s)){slot.classList.remove('s33-turn-out');return}
      slot.replaceChildren(imageCopy(img));slot.dataset.photo=url;
      slot.classList.remove('s33-turn-out');
      await turn(slot,'s33-turn-in','s33BottleTurnIn');
      slot.classList.remove('s33-turn-in');
    }finally{s.busy=false;plan(s)}
  }
  function mount(stage){
    if(mounted.has(stage))return;
    mounted.add(stage);
    const state={stage,slots:[],bag:shuffle(pool),cursor:Math.floor(Math.random()*4),visible:false,busy:false};
    states.add(state);
    if(observer)observer.observe(stage);
    else{state.visible=true;populate(state);plan(state)}
  }
  function populate(state){
    if(state.slots.length)return;
    const stage=state.stage;
    let previous=[];
    try{previous=JSON.parse(sessionStorage.getItem('prive-s33-welcome-last')||'[]')}catch{}
    // Prefer a different group of four on each new entrance.
    state.bag=state.bag.filter(u=>!previous.includes(u)).concat(state.bag.filter(u=>previous.includes(u)));
    const first=state.bag.splice(0,4);
    try{sessionStorage.setItem('prive-s33-welcome-last',JSON.stringify(first))}catch{}
    stage.replaceChildren();
    first.forEach(url=>{
      const slot=document.createElement('span');slot.className='s33-bottle-slot';slot.dataset.photo=url;
      state.slots.push(slot);stage.append(slot);
      loadPhoto(url).then(async img=>{
        if(img){installInitial(slot,img);return}
        const fallback=next(state);
        if(fallback){const other=await loadPhoto(fallback);if(other){slot.dataset.photo=fallback;installInitial(slot,other)}}
      });
    });
  }
  const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
    for(const e of entries){
      const state=[...states].find(s=>s.stage===e.target);
      if(state){state.visible=e.isIntersecting&&e.intersectionRatio>0;if(state.visible)populate(state);plan(state)}
    }
  },{threshold:0.05}):null;
  function scan(){
    for(const s of states)if(!s.stage.isConnected){clearTimeout(s.timer);observer?.unobserve(s.stage);states.delete(s)}
    document.querySelectorAll(selector).forEach(mount);
  }
  function resume(){for(const s of states)plan(s)}
  function init(){
    scan();
    new MutationObserver(records=>{
      if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.(selector)||n.querySelector?.(selector)))))scan();
    }).observe(document.body,{childList:true,subtree:true});
    document.addEventListener('visibilitychange',resume);
    reduced.addEventListener?.('change',resume);
    navigator.connection?.addEventListener?.('change',resume);
    window.addEventListener('pageshow',resume);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
