/* S32 public shell. Core catalog, search, recommendations and API remain unchanged. */
(() => {
  const body=document.body, drawer=document.getElementById('s32Drawer');
  const tabs=[...document.querySelectorAll('.s32-dock a')];
  const setTab=view=>tabs.forEach(tab=>tab.dataset.s32Nav===view?tab.setAttribute('aria-current','page'):tab.removeAttribute('aria-current'));
  function go(view,{keepFilters=false,keepFocus=false,preserveDetail=false}={}){
    if(drawer.open) drawer.close();
    if(elements.dialog.open && !preserveDetail) closePerfume();
    if(elements.advisorDialog.open && view!=='advisor') closeAdvisor();
    if(view==='new'){location.assign('/nuevos/');return;}
    if(view==='advisor'){setTab('advisor');openAdvisor();return;}
    if(!['home','catalog'].includes(view))return;
    body.dataset.s32View=view;
    if(!keepFilters){ state.category='';state.designer='';state.family='';state.tags.clear();elements.designerFilter.value='';elements.familyFilter.value='';if(state.query)applySearch('');else render(); }
    body.dataset.s32View=view;setTab(view);
    const url=new URL(location.href);url.searchParams.set('view',view);history.replaceState(history.state,'',url);
    if(!keepFocus){window.scrollTo({top:0,behavior:'auto'});requestAnimationFrame(()=>{queueNearbyCatalogImages();scheduleCatalogChunkSweep();});}
  }
  function cards(target,rows,isNew=false){
    target.replaceChildren();
    if(!rows.length){const p=document.createElement('p');p.textContent=isNew?'Aún no hay novedades de este mes.':'Explora nuestra colección.';target.append(p);return;}
    for(const item of rows){
      const card=document.createElement('button');card.type='button';card.className='s32-rail-card';
      const stage=document.createElement('span');stage.className='s32-rail-image';
      const image=document.createElement('img');image.alt=item.name;image.loading='lazy';image.decoding='async';stage.append(image);
      if(isNew){const badge=document.createElement('span');badge.className='s32-new-tag';badge.textContent='Nuevo';stage.append(badge);}
      if(item.availability_status==='out_of_stock'){const badge=document.createElement('span');badge.className='s32-stock';badge.textContent='Agotado';stage.append(badge);}
      const copy=document.createElement('span');copy.className='s32-rail-copy';
      for(const [name,value] of [['strong',item.name],['small',item.designer],['em',item.category]]){
        const el=document.createElement(name);el.textContent=value||'';if(name==='em'){el.className='s32-gender';el.dataset.gender=value||'';}copy.append(el);
      }
      card.append(stage,copy);card.addEventListener('click',()=>openPerfume(item));target.append(card);
      const url=item.image_url||item.imageUrl;if(url)window.PriveImages.bind(image,url);else image.hidden=true;
    }
  }
  const discovery=()=>{
    const arrivals=state.newArrivals.map(r=>perfumeById(r.perfume_id)).filter(Boolean);
    cards(document.getElementById('s32NewRail'),arrivals.slice(0,8),true);
    const pick=state.perfumes.filter(p=>p.availability_status!=='out_of_stock').slice(0,8);
    cards(document.getElementById('s32ExploreRail'),pick);
  };
  const hint=document.getElementById('s32ScrollHint');
  let hintTimer, hintDone=false;
  const hideHint=()=>{clearTimeout(hintTimer);if(hint)hint.hidden=true;};
  const armHint=()=>{hideHint();if(!hint||hintDone||body.dataset.s32View!=='home'||window.scrollY>80)return;
    hintTimer=setTimeout(()=>{if(!hintDone&&body.dataset.s32View==='home'&&!elements.advisorDialog.open&&!elements.dialog.open&&!drawer.open&&!document.hidden&&window.scrollY<80&&document.documentElement.scrollHeight>innerHeight+100)hint.hidden=false;},8000);
  };
  hint?.addEventListener('click',()=>{hintDone=true;hideHint();window.scrollBy({top:Math.max(240,innerHeight*.62),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
  window.addEventListener('scroll',()=>{if(window.scrollY>80){hintDone=true;hideHint();}},{passive:true});
  document.addEventListener('visibilitychange',()=>document.hidden?hideHint():armHint());
  const viewObserver=new MutationObserver(armHint);viewObserver.observe(body,{attributes:true,attributeFilter:['data-s32-view','class']});
  drawer.addEventListener('close',armHint);drawer.addEventListener('click',hideHint);
  armHint();
  window.PriveS32={go,discovery,setTab};
  document.addEventListener('click',ev=>{
    const a=ev.target.closest('[data-s32-nav]');if(a){ev.preventDefault();go(a.dataset.s32Nav);return;}
    const cat=ev.target.closest('[data-s32-category]');if(cat){state.category=cat.dataset.s32Category;render();go('catalog',{keepFilters:true});}
  });
  document.getElementById('s32Menu').onclick=()=>{drawer.showModal();document.getElementById('s32Menu').setAttribute('aria-expanded','true');};
  document.getElementById('s32CloseMenu').onclick=()=>drawer.close();
  drawer.addEventListener('close',()=>document.getElementById('s32Menu').setAttribute('aria-expanded','false'));
  drawer.addEventListener('click',ev=>{if(ev.target===drawer)drawer.close();});
  elements.advisorDialog.addEventListener('close',()=>setTab(elements.dialog.open && state.advisor.resultReturnActive ? 'advisor' : body.dataset.s32View||'home'));
  elements.dialog.addEventListener('close',()=>setTab(elements.advisorDialog.open ? 'advisor' : body.dataset.s32View||'home'));
  elements.openAdvisor.addEventListener('click',()=>setTab('advisor'));
  const params=new URLSearchParams(location.search), view=params.get('view');
  if(view==='advisor')go('advisor',{keepFilters:true});
  else if(view==='catalog'||params.has('q')||params.has('perfume')||location.hash.startsWith('#perfume='))go('catalog',{keepFilters:true,preserveDetail:true});
  else setTab('home');
  if(state.perfumes.length)discovery();
})();
