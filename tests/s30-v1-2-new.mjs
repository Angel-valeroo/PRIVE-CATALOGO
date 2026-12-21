import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('portal/portal.js'),css=read('admin/light-app.css'),html=read('portal/index.html');
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.classes=new Set();this.classList={toggle:(c,v)=>v?this.classes.add(c):this.classes.delete(c)};}
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  setAttribute(){}
  addEventListener(t,fn){this[t]=fn}
  querySelector(s){for(const c of this.children){if(c.className===s.slice(1))return c;const n=c.querySelector(s);if(n)return n;}return null}
}
const nodes={},rail=new Element('div'),item={id:1,name:'212 HEROES',designer:'CAROLINA HERRERA',category:'Dama',image_url:'real.webp'};
let editable=true,opened,fail,used;
const ctx=vm.createContext({document:{createElement:t=>new Element(t)},state:{perfumes:[item,{...item,id:2,availability_status:'out_of_stock'}]},$:id=>nodes[id]??=new Element('div'),window:{PriveImages:{bind:(img,url,cb)=>{used=url;if(cb)fail=cb;}}},orderIsEditable:()=>editable,updateS30CampaignDots:()=>{},openEditorForPerfume:i=>opened=i,rail});
vm.runInContext(js.slice(js.indexOf('  function renderS30NewCard('),js.indexOf('  async function loadAdminDiscovery()')),ctx);
vm.runInContext("renderAdminDiscovery(rail,[{perfume_id:1}],'new')",ctx);
assert.ok(rail.classes.has('s30-new-single'));assert.equal(rail.children.length,1);
const card=rail.children[0];assert.equal(used,'real.webp');assert.equal(card.querySelector('.s30-new-name').textContent,item.name);assert.equal(card.querySelector('.s30-new-action').textContent,'Agregar al pedido  +');card.click();assert.equal(opened,item);fail();assert.equal(card.querySelector('.s30-new-bottle').hidden,true);
editable=false;ctx.card=card;vm.runInContext('updateS30NewAction(card)',ctx);assert.equal(card.querySelector('.s30-new-action').textContent,'Pedido cerrado');
vm.runInContext("renderAdminDiscovery(rail,[{perfume_id:1},{perfume_id:2}],'new')",ctx);
assert.ok(!rail.classes.has('s30-new-single'));assert.equal(rail.children.length,2);assert.equal(rail.children[1].disabled,true);assert.equal(rail.children[1].querySelector('.s30-new-action').textContent,'Agotado');
vm.runInContext("renderAdminDiscovery(rail,[],'new')",ctx);assert.match(rail.children[0].textContent,/Aún no hay novedades/);
assert.match(html,/id="adminNewRail" class="p29-rail s30-new-rail"/);
assert.match(css,/\.s29-admin-order \.s30-new-single \.s30-new-card\{flex-basis:100%/);
assert.match(css,/\.s30-new-bottle\{[^}]*object-fit:contain/);
assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.s29-admin-order \.s30-new-glint\{animation:none/);
console.log('PASS S30.2: single/multiple/empty arrivals, genuine product image, order and stock states, accessible motion');
