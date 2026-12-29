/* Purely presentation-side: never calls Supabase or other endpoints. */
(()=>{
 'use strict';
 const paths={
  day:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  night:'<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.6 8.6 0 1 0 20 15.5Z"/><path d="M18 3v4m-2-2h4"/>',
  daily:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5"/>',
  work:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c6 4 12 4 18 0m-9 2v3"/>',
  heart:'<path d="M12 20 4.9 13a5 5 0 0 1 7.1-7 5 5 0 0 1 7.1 7z"/>',
  party:'<path d="m4 20 4-13 9 9-13 4Zm9-11 4-4m0 8 4-1M11 6l1-4m7 6h2"/>',
  sparkle:'<path d="M11 3c1.2 5.2 3 7 8 8-5 1-6.8 2.8-8 8-1.2-5.2-3-7-8-8 5-1 6.8-2.8 8-8Zm8 0v5m-2.5-2.5h5"/>',
  glass:'<path d="M6 3h5l1 7a4 4 0 0 1-8 0l2-7Zm8 0h5l1 7a4 4 0 0 1-8 0l2-7ZM8 14v7m8-7v7M5 21h6m2 0h6"/>',
  heat:'<path d="M12 2c2 5-3 7 0 10 1.5-1 2.4-2.8 2.8-4 2.8 3.5 4.2 5.6 4.2 8a7 7 0 1 1-14 0c0-4 4-7 7-14Z"/>',
  cloud:'<path d="M6 18a4 4 0 0 1-.4-8A6.5 6.5 0 0 1 18 9a4.5 4.5 0 0 1 0 9Z"/>',
  snow:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4m13 7-4 1 1 4M4 13l4 1-1 4m13-7-4-1 1-4"/>',
  leaf:'<path d="M20 3c-9 0-15 3-15 10 0 4 3 6 7 6 7 0 9-7 8-16ZM3 21 15 9"/>',
  water:'<path d="M2 8c3-4 6 4 10 0s7 4 10 0M2 14c3-4 6 4 10 0s7 4 10 0M2 20c3-4 6 4 10 0s7 4 10 0"/>',
  wood:'<path d="M12 3 5 12h4l-5 6h16l-5-6h4l-7-9Zm0 15v4"/>',
  flower:'<path d="M12 8C7-1 2 7 8 11c-8-1-7 9 0 5 0 8 9 8 8 0 7 4 8-6 0-5 6-4 1-12-4-3Z"/><circle cx="12" cy="12" r="2.5"/>',
  citrus:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8m0-12.8L5.6 18.4"/>',
  fruit:'<path d="M12 8c-3-5-10-2-9 5 1 7 6 10 9 6 3 4 8 1 9-6 1-7-6-10-9-5Zm0 0c0-4 2-6 5-6"/>',
  spice:'<path d="M18 5c-3 0-3 4-7 6-3 2-5 5-7 10 9-1 16-6 16-12 0-1-1-3-2-4Zm0 0 1-3"/>',
  candy:'<rect x="7" y="8" width="10" height="8" rx="3"/><path d="m7 9-5-3v12l5-3m10-6 5-3v12l-5-3"/>',
  travel:'<path d="m3 13 8-2L17 3l3 1-3 8 4 4v3l-7-3-5 5-3-1 3-5-6-2Z"/>',
  beach:'<path d="M12 21V9M3 10a9 9 0 0 1 18 0H3Zm4 0c0-4 2-7 5-9 3 2 5 5 5 9M5 21h14"/>',
  gym:'<path d="M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12"/>',
  book:'<path d="M12 6c-3-3-6-3-10-2v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 2Zm0 0v14"/>',
  shirt:'<path d="m8 4-6 4 3 5 3-2v10h8V11l3 2 3-5-6-4c-1 4-7 4-8 0Z"/>',
  formal:'<path d="m8 3 4 4 4-4 1 3-5 5-5-5 1-3Zm4 8-3 8 3 3 3-3-3-8"/>',
  scent:'<path d="M5 19c0-5 7-4 7-9 0-2-1-4-3-5m7 14c0-3 4-4 4-8 0-2-1-4-3-5M4 7c-1-2 0-4 2-5"/>'
 };
 const map={día:'day',noche:'night',diario:'daily',oficina:'work',profesional:'work',cita:'heart',romántico:'heart',fiesta:'party',evento:'sparkle',especial:'sparkle',social:'glass',calor:'heat',templado:'cloud',frío:'snow',primavera:'flower',verano:'day',otoño:'leaf',invierno:'snow',fresco:'leaf',acuático:'water',dulce:'candy',amaderado:'wood',aromático:'leaf',cítrico:'citrus',afrutado:'fruit',floral:'flower',especiado:'spice',viaje:'travel',playa:'beach',vacaciones:'beach',gimnasio:'gym',deportivo:'gym',escuela:'book',casual:'shirt',formal:'formal',avainillado:'flower'};
 function decorate(root){
   root.querySelectorAll('.profile-chip:not([data-sig-tag])').forEach(btn=>{
     btn.dataset.sigTag='1';
     const label=Array.from(btn.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
     const icon=btn.querySelector('span[aria-hidden]');
     if(!icon)return;
     icon.className='sig-tag-icon';
     icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+paths[map[label.toLowerCase()]||'scent']+'</svg>';
   });
 }
 function init(){
  const dialog=document.getElementById('perfumeDialog');if(!dialog)return;
  const chips=document.getElementById('profileChips');
  const bar=document.createElement('div');bar.className='sig-reading-progress';bar.setAttribute('aria-hidden','true');bar.append(document.createElement('span'));dialog.append(bar);
  const inner=bar.firstElementChild;let frame=0;let observer=null;
  const groups=[...dialog.querySelectorAll('#familySection,#topNotesGroup,#heartNotesGroup,#baseNotesGroup,#relatedSection')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Shared-element flight. Only a local clone of an already decoded product
  // image flies; the real dialog, scroll state and navigation never transform.
  const image=document.getElementById('detailImage');
  let origin=null,flight=null,flightNode=null;
  const cancelFlight=()=>{
    flight?.cancel();flight=null;flightNode?.remove();flightNode=null;
    dialog.classList.remove('sig-flight');
  };
  document.addEventListener('click',e=>{
    if(reduced.matches||dialog.open)return;
    const card=e.target.closest('.perfume-card,.top-sales-card,.s32-rail-card,.advisor-result-card,.related-card,.prive-banner-slide,.new-card,.top-card, [data-perfume-id]');
    if(!card)return;
    const photo=[...card.querySelectorAll('img')].find(i=>i.complete&&i.naturalWidth&&i.getBoundingClientRect().width>35);
    if(!photo)return;
    const r=photo.getBoundingClientRect();
    origin={src:photo.currentSrc||photo.src,rect:{left:r.left,top:r.top,width:r.width,height:r.height},time:performance.now()};
  },true);
  const tryFlight=()=>{
    if(!dialog.open||reduced.matches||!origin||performance.now()-origin.time>1300||!image.complete||!image.naturalWidth||image.hidden||image.classList.contains('is-loading'))return;
    if((image.currentSrc||image.src)!==origin.src)return;
    const a=origin.rect;origin=null;dialog.classList.add('sig-shared-arrival');
    const b=image.getBoundingClientRect();
    if(!a.width||!b.width||!b.height||Math.abs(a.width-b.width)<10)return;
    cancelFlight();
    const clone=image.cloneNode(false);clone.removeAttribute('id');clone.removeAttribute('class');clone.removeAttribute('style');clone.alt='';clone.setAttribute('aria-hidden','true');clone.className='sig-bottle-flight';
    Object.assign(clone.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',transformOrigin:'0 0'});
    dialog.append(clone);flightNode=clone;dialog.classList.add('sig-flight');
    const anim=clone.animate([
      {transform:'translate('+(a.left-b.left)+'px,'+(a.top-b.top)+'px) scale('+a.width/b.width+','+a.height/b.height+')'},
      {transform:'translate(0,0) scale(1,1)'}
    ],{duration:540,easing:'cubic-bezier(.2,.8,.15,1)',fill:'both'});
    flight=anim;anim.onfinish=()=>{if(flight===anim)cancelFlight()};
  };
  new MutationObserver(()=>{if(dialog.open)requestAnimationFrame(tryFlight);else cancelFlight()}).observe(dialog,{attributes:true,attributeFilter:['open']});
  new MutationObserver(()=>{if(dialog.open)requestAnimationFrame(tryFlight)}).observe(image,{attributes:true,attributeFilter:['class','src','hidden']});
  image.addEventListener('load',tryFlight);
  dialog.addEventListener('scroll',()=>{if(flight)cancelFlight()},{passive:true});
  dialog.addEventListener('close',()=>{origin=null;cancelFlight();dialog.classList.remove('sig-shared-arrival')});
  reduced.addEventListener?.('change',cancelFlight);
  window.addEventListener('resize',cancelFlight,{passive:true});

  const paint=()=>{frame=0;if(!dialog.open)return;const max=dialog.scrollHeight-dialog.clientHeight;inner.style.scale=(max>0?Math.min(1,Math.max(0,dialog.scrollTop/max)):1)+' 1'};
  const queue=()=>{if(dialog.open&&!frame)frame=requestAnimationFrame(paint)};
  const mount=()=>{
   observer?.disconnect();groups.forEach(g=>g.classList.remove('sig-note-appear'));
   if(dialog.open&&!reduced.matches&&'IntersectionObserver'in window){
    observer=new IntersectionObserver(entries=>{entries.forEach(e=>{if(!e.isIntersecting)return;observer.unobserve(e.target);e.target.classList.add('sig-note-appear')})},{root:dialog,threshold:.20});
    groups.filter(g=>!g.hidden).forEach(g=>observer.observe(g));
   }
   queue();
  };
  new MutationObserver(()=>{decorate(chips);mount()}).observe(chips,{childList:true});
  new MutationObserver(mount).observe(dialog,{attributes:true,attributeFilter:['open']});
  dialog.addEventListener('scroll',queue,{passive:true});
  window.addEventListener('resize',queue,{passive:true});window.visualViewport?.addEventListener('resize',queue,{passive:true});
  dialog.addEventListener('close',()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);frame=0;inner.style.scale='0 1'});
  decorate(chips);mount();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
