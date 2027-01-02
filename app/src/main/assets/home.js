"use strict";
let shelf=store.get("shelf",{}),shelfTab="all";
/* Las portadas van aparte (idb): el estante solo guarda datos y nunca se llena */
function shelfSave(){
  if(!store.set("shelf",Object.fromEntries(Object.entries(shelf).map(([k,{thumb,...d}])=>[k,d]))))toast("No hay espacio para guardar los cambios del estante",4000);
}
function setThumb(id,url){const d=shelf[id];if(!d)return;if(d.lock)url="";d.thumb=url;d.big=1;url?idb.set("thumbs",id,url):idb.del("thumbs",id)}
async function loadThumbs(){
  for(const[id,d]of Object.entries(shelf))if(d.thumb){const u=d.thumb;if(await idb.set("thumbs",id,u)===undefined)break}
  for(const[id,u]of await idb.all("thumbs")){if(shelf[id]&&!shelf[id].lock)shelf[id].thumb=u;else idb.del("thumbs",id)}
  shelfSave();
}
function shelfPut(id,data){const{thumb,...x}=data;shelf[id]=Object.assign({page:1,marks:[],notes:{}},shelf[id],x,{t:Math.max(Date.now(),...Object.values(shelf).map(d=>(d.t||0)+1).filter(t=>t<Date.now()+6e4))});if(thumb!==undefined)setThumb(id,thumb);shelfSave()}
/* La última «Página como imagen» es una copia sin contraseña: no se queda guardada */
const loose=()=>[].concat(store.get("lastimg",[])||[]).filter(Boolean);
function dropShot(){loose().forEach(i=>host.forget(i));store.set("lastimg",[])}
function looseFile(id){store.set("lastimg",[...loose(),id]);store.set("lastimgt",Date.now())}
function wipeDoc(id){host.forget(id);idb.del("thumbs",id);PER.forEach(k=>dropDraft(k+":"+id))}
function shelfDrop(id){dropShot();wipeDoc(id);delete shelf[id];shelfSave()}
/* Quita del estante, con unos segundos para arrepentirse: el archivo se borra de verdad después */
let gone=null;
function shelfRemove(ids){
  flushGone();const old=ids.filter(i=>shelf[i]).map(i=>[i,shelf[i]]);if(!old.length)return;old.forEach(([i])=>delete shelf[i]);shelfSave();drawHome(true);
  gone={old,t:setTimeout(flushGone,7500)};toast(old.length===1?"Quitado del estante":old.length+" documentos quitados",7000,["Deshacer",()=>{if(!gone||gone.old!==old)return;clearTimeout(gone.t);gone=null;old.forEach(([i,d])=>shelf[i]=d);shelfSave();drawHome(true)}]);
}
function flushGone(){if(!gone)return;const g=gone;gone=null;clearTimeout(g.t);dropShot();g.old.forEach(([i])=>{if(!shelf[i])wipeDoc(i)})}
const noCover=d=>icon(d.lock?"lock":"file");
const paper=d=>h("span",{class:"paper"+(d.thumb?"":" none")},d.thumb?h("img",{src:d.thumb,alt:""}):noCover(d));
const kb=n=>n>1048576?(n/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round((n||0)/1024))+" KB";

/* La versión 2.0 guardaba la portada de los PDF con contraseña. Se revisa una vez cada documento que no se ha vuelto a abrir */
async function hideLocked(){
  const k=[47,69,110,99,114,121,112,116];
  for(const[id,d]of Object.entries(shelf)){if(d.lock!==undefined||!d.thumb)continue;let bad=true;
    try{const u=await host.bytes(id);bad=false;let i=-1;while(!bad&&(i=u.indexOf(47,i+1))>-1){let j=1;while(j<8&&u[i+j]===k[j])j++;bad=j===8}}catch(e){}
    if(shelf[id]!==d||d.lock!==undefined)continue;if(bad)setThumb(id,"");else d.lock=false;shelfSave();await tick()}
}
/* Dos colores de la portada: el dominante para el fondo y el segundo para tinta y botones.
   Si es blanco y negro se le asigna una pareja y la conserva */
const PAIRS=[[205,225],[28,252],[160,190],[335,275],[262,250],[48,215]];
const spare=()=>{const n=PAIRS.map(p=>Object.values(shelf).filter(d=>d.h&&d.h[0]===p[0]).length);return PAIRS[n.indexOf(Math.min(...n))]};
async function hueOf(d){
  if(d.h)return d.h;
  if(!d.thumb)return PAIRS[0];
  const im=new Image();im.src=d.thumb;try{await im.decode()}catch(e){return PAIRS[0]}
  if(d.h)return d.h;
  const g=h("canvas",{width:40,height:40}).getContext("2d",{willReadFrequently:true});g.drawImage(im,0,0,40,40);
  const px=g.getImageData(0,0,40,40).data,W=new Array(24).fill(0),S=new Array(24).fill(0);let n=0,all=0;
  for(let i=0;i<px.length;i+=4){const r=px[i],gr=px[i+1],b=px[i+2],M=Math.max(r,gr,b),c=M-Math.min(r,gr,b);if(c<32)continue;
    const t=60*(M===r?((gr-b)/c+6)%6:M===gr?(b-r)/c+2:(r-gr)/c+4),k=Math.floor(t/15)%24;W[k]+=c;S[k]+=c*t;all+=c;n++}
  if(n<1600*.05)d.h=spare();
  else{
    const best=W.indexOf(Math.max(...W)),a=Math.round(S[best]/W[best]);let k2=-1;
    W.forEach((w,k)=>{const x=Math.abs(k-best);if(Math.min(x,24-x)>=3&&w>all*.08&&(k2<0||w>W[k2]))k2=k});
    let k=k2<0?a:Math.round(S[k2]/W[k2]);
    if(k>14&&k<75)k=a>14&&a<75?252:a; // naranja o amarillo oscuros se vuelven marrón: se usa otro tono
    d.h=[a,k];
  }
  shelfSave();return d.h;
}
function setHue([a,k]){const s=document.documentElement.style;s.setProperty("--h",a);s.setProperty("--k",k);bars()}
/* El fondo cambia con un fundido (solo opacidad) */
function wash(v){
  const w=$("#wash");setHue(v);if(w.dataset.h===String(v))return;w.dataset.h=v;
  const i=h("i",{style:`--h:${v[0]};--k:${v[1]}`});w.append(i);setTimeout(()=>{while(w.childElementCount>1&&w.lastChild!==w.firstChild&&w.firstChild!==i)w.firstChild.remove()},420);
}
/* El lector toma los colores del documento abierto */
async function paintDoc(d){const v=d.thumb?await hueOf(d):PAIRS[0];if(R&&shelf[R.id]===d)setHue(v)}
/* La portada crece hasta ocupar el lugar de la hoja mientras el documento se abre */
async function openFrom(el,id,d){
  const img=el.querySelector(".paper img");let f=null;
  if(img&&!reduced()){
    const a=img.getBoundingClientRect(),w=innerWidth-16,c=h("img",{src:d.thumb,alt:""}),k=a.width/w;c.style.cssText=`left:8px;top:70px;width:${w}px;transform:translate(${a.left-8}px,${a.top-70}px) scale(${k})`;
    f=h("div",{class:"fly","aria-hidden":"true"},c);document.body.append(f);c.getBoundingClientRect();f.classList.add("zoom");c.style.transform="none";
  }
  const t=new Promise(r=>setTimeout(r,f?300:0));
  try{await openDoc(id,d.name,d.size);await t}finally{if(f){f.classList.add("end");setTimeout(()=>f.remove(),240)}}
}
const howFar=d=>!d.pages?(d.lock?"Protegido con contraseña":""):!d.read?d.pages+(d.pages===1?" página":" páginas"):d.pages>1?(d.pages>d.page?`Vas en la página ${d.page} de ${d.pages}`:`Llegaste a la última de ${d.pages} páginas`):"Una página";
const thick=d=>" t"+(d.pages>40?4:d.pages>20?3:d.pages>5?2:d.pages>1?1:0);
let railPos=null;
function drawRail(items){
  const desk=$("#desk"),rail=h("div",{class:"rail"}),cap=h("div",{class:"capt"});let at=-1;
  const cov=items.map(([id,d],i)=>h("button",{class:"cov","aria-label":"Ver "+title(d.name),on:{click:e=>{if(i!==at){rail.scrollTo({left:pos(i),behavior:reduced()?"auto":"smooth"});return}openFrom(e.currentTarget,id,d)}}},h("span",{class:"paper"+thick(d)+(d.thumb?"":" none")},d.thumb?h("img",{src:d.thumb,alt:""}):noCover(d))));
  const pos=i=>cov[i].offsetLeft+cov[i].offsetWidth/2-rail.clientWidth/2;
  const pick=async i=>{at=i;const [id,d]=items[i];railPos=id;cov.forEach((c,k)=>c.setAttribute("aria-label",(k===i?"Abrir ":"Ver ")+title(items[k][1].name)));
    cap.replaceChildren(h("div",{class:"in"},h("h1",null,title(d.name)),h("p",null,howFar(d)),d.read&&d.pages>1&&h("span",{class:"far"},h("i",{style:`transform:scaleX(${d.page/d.pages})`})),
      h("div",{class:"row"},h("button",{class:"go",on:{click:()=>openFrom(cov[i],id,d)}},d.read?"Seguir leyendo":"Abrir"),h("button",{class:"ib","aria-label":"Opciones de "+title(d.name),on:{click:()=>bookMenu(id)}},icon("more")))));
    const v=await hueOf(d);if(at===i&&rail.isConnected&&screen()==="home")wash(v)};
  let tk=0;const step=()=>{tk=0;const mid=rail.scrollLeft+rail.clientWidth/2;let b=0,bd=1e9;
    cov.forEach((c,i)=>{const x=(c.offsetLeft+c.offsetWidth/2-mid)/c.offsetWidth,a=Math.min(1,Math.abs(x));c.firstChild.style.transform=`scale(${1-.2*a})`;if(Math.abs(x)<bd){bd=Math.abs(x);b=i}});
    if(b!==at)pick(b)};
  rail.addEventListener("scroll",()=>{if(!tk)tk=requestAnimationFrame(step)},{passive:true});
  rail.append(...cov);desk.replaceChildren(rail,cap);
  if(rail.clientWidth){const k=items.findIndex(x=>x[0]===railPos);if(k>0&&screen()==="home"&&drawRail.keep)rail.scrollLeft=pos(k);step()}else pick(0);
}
/* «Ayer», «Hace 3 días»… */
const dayOf=t=>{const a=new Date(t),b=new Date();a.setHours(0,0,0,0);b.setHours(0,0,0,0);return Math.round((b-a)/864e5)};
const when=t=>{const d=dayOf(t);return d<=0?"Hoy":d===1?"Ayer":d<7?`Hace ${d} días`:new Date(t).toLocaleDateString("es-CO",{day:"numeric",month:"short",...(d>300?{year:"numeric"}:{})})};
const groupOf=t=>{const d=dayOf(t);return d<=0?"Hoy":d===1?"Ayer":d<7?"Esta semana":d<31?"Este mes":"Antes"};
const tagOf=n=>{const m=baseName(n).match(/\(([^()]{3,24})\)$/);return m?m[1]:""};
const SORTS=[["t","Más reciente"],["n","Nombre"],["s","Tamaño"]];
const sortDocs=l=>{const k=store.get("sort","t");return k==="n"?[...l].sort((a,b)=>title(a[1].name).localeCompare(title(b[1].name),"es",{numeric:true})):k==="s"?[...l].sort((a,b)=>b[1].size-a[1].size):l};
/* Elegir varios documentos a la vez */
let many=null;
function setMany(id){many=new Set(id?[id]:[]);drawHome(true)}
function endMany(){many=null;drawHome(true)}
function manyBar(){
  const n=many.size,ids=()=>[...many].filter(i=>shelf[i]),b=[ibtn("share","Compartir",()=>{const l=ids();if(AN&&AN.shareMany&&l.length>1)AN.shareMany(JSON.stringify(l));else l.forEach(i=>host.share(i));endMany()}),ibtn("merge","Unir",()=>{const l=ids().map(id=>({id,name:shelf[id].name}));endMany();mergeFiles(l)}),
    ibtn("trash","Quitar",async()=>{const l=ids(),m=l.filter(i=>shelf[i].made).length;if(await ask(l.length===1?"Quitar del estante":`Quitar ${l.length} documentos`,(m?"Los que creaste en la app y no guardaste en el teléfono se perderán. ":"")+"Se borran también sus marcas y notas. Los archivos originales del teléfono no se tocan.","Quitar","bad")){endMany();shelfRemove(l)}})];
  b.forEach((x,i)=>x.disabled=i===1?n<2:!n);return[...b,ibtn("x","Cancelar",endMany)];
}
/* Fotos o PDF por unir que quedaron para otro día */
function halfRows(){
  const o=[],c=halves.get("creator"),m=halves.get("merge"),row=(ic,t,fn)=>h("button",{class:"half",on:{click:fn}},icon(ic),h("span",null,h("b",null,t),h("small",null,"Toca para seguir")));
  if(c&&c.length)o.push(row("images",c.length===1?"1 foto sin convertir en PDF":c.length+" fotos sin convertir en PDF",async()=>{const d=await idb.get("drafts","creator");if(d&&!C)resumeCreator(d)}));
  if(m&&m.length)o.push(row("merge","PDF sin terminar de unir",async()=>{const d=await idb.get("drafts","merge");if(d&&!O)resumeMerge(d)}));return o;
}
function drawHome(keep){
  findHalves().then(v=>{if(v&&screen()==="home")drawHome(true)});
  const all=Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t),desk=$("#desk");drawRail.keep=keep===true;
  const half=halfRows();document.querySelector(".wall").style.display=all.length>1||half.length||many?"":"none";if(many)for(const i of many)if(!shelf[i])many.delete(i);
  if(!(keep instanceof Event)||!desk.childElementCount){
    desk.className=all.length?"":"blank";
    if(all.length)drawRail(all.slice(0,8));
    else{desk.replaceChildren(h("div",{class:"empty"},h("div",{class:"paper t3"},h("h1",null,"Abre tu primer PDF"),h("p",null,"Quedará aquí con su portada, listo para seguir donde ibas.")),
      h("p",null,"También puedes abrirlos desde WhatsApp, Gmail o tus archivos con «Abrir con… Lector PDF». La app no tiene acceso a internet.")));wash(PAIRS[0])}
  }
  $("#home").classList.toggle("many",!!many);if(!!many!==!!drawHome.many||many){$("#quick").replaceChildren();if(many)$("#quick").append(...manyBar())}drawHome.many=!!many;
  if(!$("#quick").childElementCount)$("#quick").replaceChildren(ibtn("open","Abrir PDF",pickPdf),ibtn("images","Imágenes a PDF",()=>startCreator(false)),ibtn("scan","Escanear",()=>startCreator(true)),ibtn("merge","Unir PDF",startMerge));
  document.querySelectorAll(".shelfbar .tab").forEach(b=>{b.classList.toggle("on",b.dataset.tab===shelfTab);b.setAttribute("aria-pressed",b.dataset.tab===shelfTab)});
  const f=norm($("#filter").value.trim()),list=sortDocs(all.filter(([,d])=>(shelfTab==="all"||d.fav)&&(!f||norm(title(d.name)).includes(f)))),groups=!f&&store.get("sort","t")==="t"&&list.length>15;$("#sort").style.display=all.length>3?"":"none";let last="";
  $("#filter").style.visibility=all.length>3||f?"":"hidden";
  $("#shelf").replaceChildren(...half,...(list.length?list.flatMap(([id,d])=>{
    const on=many&&many.has(id),tag=tagOf(d.name),g=groups&&groupOf(d.t)!==last?h("h2",{class:"grp"},last=groupOf(d.t)):null;
    const info=[store.get("sort","t")==="s"?kb(d.size):when(d.t),d.read&&d.pages>1&&d.page>1?`pág. ${d.page} de ${d.pages}`:d.pages?d.pages+(d.pages===1?" página":" páginas"):kb(d.size)].join(" · ");
    const el=h("div",{class:"book"+(on?" on":"")},h("button",{class:"open",on:{click:()=>{if(many){on?many.delete(id):many.add(id);drawHome(true)}else openFrom(el,id,d)}}},paper(d),h("span",{class:"tx"},h("span",{class:"nm"},title(d.name)),h("span",{class:"ft"},d.fav&&icon("star"),h("span",null,info),tag&&h("em",null,tag),halves.has(id)&&h("em",{class:"wait"},"a medias")))),
      many?h("span",{class:"tick","aria-hidden":"true"},on&&icon("check")):h("button",{class:"ib","aria-label":"Opciones de "+title(d.name),on:{click:()=>bookMenu(id)}},icon("more")));if(many)el.firstChild.setAttribute("aria-pressed",!!on);return g?[g,el]:[el]}):
    [h("p",{class:"none-msg"},f?shelfTab==="fav"&&all.some(([,d])=>norm(title(d.name)).includes(f))?"Ese documento no está en favoritos. Búscalo en Recientes.":"Ningún documento con ese nombre.":"Marca un documento como favorito desde sus opciones y aparecerá aquí.")]));
}
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function bookMenu(id){
  const d=shelf[id];if(!d)return;
  menu(title(d.name),[["star",d.fav?"Quitar de favoritos":"Añadir a favoritos",()=>{d.fav=!d.fav;shelfSave();drawHome(true)}],
    ["pen","Cambiar nombre",async()=>{const n=await askText("Cambiar nombre","Cambia el nombre dentro de la app; el archivo original del teléfono queda igual.",baseName(d.name),"Guardar","text",v=>v.trim()?"":"Escribe un nombre");if(n&&n.trim()){d.name=cleanName(baseName(n.trim())+".pdf");if(AN)AN.rename(id,d.name);shelfSave();drawHome(true)}}],
    ["share","Compartir",()=>host.share(id)],["save","Guardar en el teléfono",()=>host.saveAs(id)],
    AN&&AN.keep&&id.startsWith("u")&&!d.kept&&["file","Conservar una copia en la app",()=>{toast("Copiando…",6000);AN.keep(id)},"Así abre aunque borres o muevas el original. Ocupa "+kb(d.size)],
    Object.keys(shelf).length>1&&["check","Elegir varios",()=>setMany(id),"Para compartir, unir o quitar"],
    ["trash","Quitar del estante",async()=>{if(await ask("Quitar del estante",d.made?"Este PDF lo creaste en la app. Si no lo guardaste en el teléfono, se perderá.":"Se borran también sus marcas y notas. El archivo original del teléfono no se toca.","Quitar","bad"))shelfRemove([id])},null,"bad"]]);
}
async function pickPdf(){
  if(AN){AN.pick();return}
  const [f]=await pickFiles("application/pdf,.pdf",{multiple:false});if(!f)return;
  const id="f"+f.name+f.size;mem.set(id,f);openDoc(id,f.name,f.size);
}
document.querySelectorAll(".shelfbar .tab").forEach(b=>b.onclick=()=>{shelfTab=b.dataset.tab;drawHome()});
$("#filter").oninput=drawHome;
$("#sort").onclick=()=>menu("Ordenar por",SORTS.map(([k,l])=>[store.get("sort","t")===k?"check":"sort",l,()=>{store.set("sort",k);drawHome(true)}]));
window.onKept=(id,ok)=>{if(ok&&shelf[id]){shelf[id].kept=1;shelfSave()}toast(ok?"La app guarda su propia copia":"No se pudo copiar. Revisa el espacio o la conexión.",3500)};
function goHome(){closeReader();$("#filter").value="";$("#msg").classList.remove("show");show("home");drawHome();bars()}
