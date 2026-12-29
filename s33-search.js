/* Local clear affordance, uses existing input handlers; no backend calls here. */
(() => {
  for (const input of document.querySelectorAll('input[type="search"]')) {
    if (!input.id || !input.placeholder || input.classList.contains('s33-search-ready')) continue;
    const label=input.parentElement;
    if (!label || label.querySelector('button.s33-clear')) continue;
    input.classList.add('s33-search-ready');
    const clear=document.createElement('button');
    clear.type='button';clear.className='s33-clear';clear.textContent='×';
    clear.setAttribute('aria-label','Borrar búsqueda');
    clear.setAttribute('aria-controls',input.id);
    label.classList.add('s33-search-host');
    input.after(clear);
    clear.addEventListener('pointerdown',event=>event.preventDefault());
    clear.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      input.value='';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.focus({preventScroll:true});
    });
  }
})();
