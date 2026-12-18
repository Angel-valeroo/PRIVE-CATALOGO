const SUPABASE_URL="https://uqjrotqqquorsagwiara.supabase.co";
const SUPABASE_KEY="sb_publishable_KV6_5XskGXe8mCg-6vfkiA_vNMKDZNP";
const state={rows:[],scope:"Todos"};
const $=s=>document.querySelector(s);
const grid=$("#newGrid"),tabs=$("#newTabs"),month=$("#newMonth"),count=$("#newCount");

function resolveImageUrl(value){
  const raw=String(value||"").trim();
  if(!raw)return "";
  if(/^https?:\/\//i.test(raw))return raw;
  return new URL(`../${raw.replace(/^\/+/,"")}`,window.location.href).href;
}
function esc(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
function monthLabel(value){
  const date=value?new Date(`${value}T12:00:00`):new Date();
  const text=new Intl.DateTimeFormat("es-MX",{month:"long",year:"numeric"}).format(date);
  return text.charAt(0).toUpperCase()+text.slice(1);
}
function filteredRows(){
  return state.rows.filter(row=>state.scope==="Todos"||row.category===state.scope);
}
function render(){
  const list=filteredRows();
  grid.replaceChildren();
  count.textContent=`${list.length} ${list.length===1?"fragancia":"fragancias"}`;
  if(!list.length){
    const p=document.createElement("p");
    p.className="new-empty";
    p.textContent=state.scope==="Todos"?"Todavía no se han agregado fragancias este mes.":`Todavía no hay nuevas incorporaciones de ${state.scope} este mes.`;
    grid.appendChild(p);
    return;
  }
  list.forEach(row=>{
    const card=document.createElement("a");
    card.className="new-card";
    card.href=`/?entry=catalog#perfume=${encodeURIComponent(row.perfume_id)}`;
    const img=resolveImageUrl(row.image_url);
    card.innerHTML=`
      <span class="new-card-mark">NUEVO</span>
      <span class="new-image">${img?`<img alt="" loading="lazy" decoding="async">`:"<i>PRIVÉ</i>"}</span>
      <span class="new-copy"><small>${esc(row.designer||"PRIVÉ")}</small><strong>${esc(row.perfume_name||"")}</strong><em>${esc(row.category||"")}</em></span>
      <span class="new-arrow" aria-hidden="true">→</span>`;
    if (row.image_url) window.PriveImages.bind(card.querySelector(".new-image img"), row.image_url);
    grid.appendChild(card);
  });
}
async function load(){
  try{
    const response=await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_public_monthly_arrivals`,{
      method:"POST",
      headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`,"Content-Type":"application/json"},
      body:JSON.stringify({p_month:new Date().toISOString().slice(0,10)})
    });
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    state.rows=await response.json();
    month.textContent=`${monthLabel(state.rows[0]?.month_start)} · ${state.rows.length} ${state.rows.length===1?"nueva fragancia":"nuevas fragancias"}`;
    render();
  }catch(error){
    console.error(error);
    grid.innerHTML='<p class="new-error">No pudimos cargar las nuevas incorporaciones. Intenta actualizar la página.</p>';
    month.textContent=monthLabel();
    count.textContent="";
  }
}
tabs.addEventListener("click",event=>{
  const button=event.target.closest("[data-scope]");
  if(!button)return;
  state.scope=button.dataset.scope||"Todos";
  [...tabs.querySelectorAll("[data-scope]")].forEach(item=>{
    const active=item===button;
    item.classList.toggle("is-active",active);
    item.setAttribute("aria-selected",String(active));
  });
  render();
});
history.scrollRestoration="manual";
window.scrollTo({top:0,left:0,behavior:"auto"});
load();
