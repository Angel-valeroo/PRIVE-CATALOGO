/* Public-only entrance effects. No data requests, polling or changes to image fallback. */
(() => {
  if (!document.body.classList.contains('s32-public')) return;
  const selector = '.prive-banner-product img,.top-sales-image img,.s32-rail-image img,.image-stage img,.new-image img,.top-image img,.journey-photo img,.journey-prompt-art img,.advisor-result-card img,.related-grid img,.s32-note-list img';
  const pending = new WeakSet();
  function prepare(img) {
    if (pending.has(img)) return;
    if (img.complete && img.naturalWidth > 0) return;
    pending.add(img);
    img.classList.add('s32-image-wait');
  }
  function reveal(img) {
    if (!img.matches(selector) || !img.naturalWidth) return;
    // Keep the loading state for one paint, even if a cached image resolves immediately.
    if (!pending.has(img)) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      img.classList.remove('s32-image-wait');
      pending.delete(img);
    }));
  }
  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(selector)) prepare(node);
    node.querySelectorAll(selector).forEach(prepare);
  }
  document.addEventListener('load', e => {
    if (e.target instanceof HTMLImageElement) reveal(e.target);
  }, true);
  // Do not suppress the browser's or PRIVÉ's existing error handling.
  document.addEventListener('error', e => {
    const img=e.target;
    if (!(img instanceof HTMLImageElement) || !img.matches(selector)) return;
    requestAnimationFrame(() => {
      if (img.complete && !img.naturalWidth) {
        img.classList.remove('s32-image-wait');
        pending.delete(img);
      }
    });
  }, true);
  const advisor=document.getElementById('advisorDialog');
  function advisorArt() {
    if (!advisor?.open) return;
    const step=advisor.querySelector('.advisor-step.is-active');
    const art=step?.querySelector('.journey-prompt-art');
    if (!art || art.firstElementChild) return;
    const index=Number(step.dataset.step);
    if (!Number.isInteger(index) || index<0 || index>5) return;
    const img=document.createElement('img');
    img.alt='';img.decoding='async';
    art.append(img);
    prepare(img);
    art.classList.add('s32-art-image');
    img.dataset.s33Art='banner-'+(index+1);
    img.src=window.priveThemeArt?.(img.dataset.s33Art)||'/assets/advisor-v14/'+img.dataset.s33Art+'.webp';
    if(img.complete && img.naturalWidth) reveal(img);
  }
  const observer=new MutationObserver(records => {
    for (const r of records) {
      if(r.type==='childList') r.addedNodes.forEach(scan);
      else if(r.target===advisor) advisorArt();
      else if(r.target instanceof HTMLImageElement && r.target.matches(selector)) {
        prepare(r.target);
        if(r.target.complete && r.target.naturalWidth) reveal(r.target);
      }
    }
  });
  scan(document.body);
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','srcset']});
  if(advisor) {
    observer.observe(advisor,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-step','src','srcset']});
    advisorArt();
  }
})();
