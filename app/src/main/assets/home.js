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
function shelfPut(id,data){const{thumb,...x}=data;shelf[id]=Object.assign({page:1,marks:[],notes:{}},shelf[id],x,{t:Date.now()});if(thumb!==undefined)setThumb(id,thumb);shelfSave()}
/* La última «Página como imagen» es una copia sin contraseña: no se queda guardada */
function dropShot(){const i=store.get("lastimg","");if(i)host.forget(i);store.set("lastimg","")}
function shelfDrop(id){host.forget(id);dropShot();idb.del("thumbs",id);idb.del("drafts","edit:"+id);idb.del("drafts","org:"+id);delete shelf[id];shelfSave()}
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
function drawHome(keep){
  const all=Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t),desk=$("#desk");drawRail.keep=keep===true;
  document.querySelector(".wall").style.display=all.length?"":"none";
  if(!(keep instanceof Event)||!desk.childElementCount){
    desk.className=all.length?"":"blank";
    if(all.length)drawRail(all.slice(0,8));
    else{desk.replaceChildren(h("div",{class:"empty"},h("div",{class:"paper t3"},h("h1",null,"Abre tu primer PDF"),h("p",null,"Quedará aquí con su portada, listo para seguir donde ibas.")),
      h("p",null,"También puedes abrirlos desde WhatsApp, Gmail o tus archivos con «Abrir con… Lector PDF». La app no tiene acceso a internet.")));wash(PAIRS[0])}
  }
  if(!$("#quick").childElementCount)$("#quick").replaceChildren(ibtn("open","Abrir PDF",pickPdf),ibtn("images","Imágenes a PDF",()=>startCreator(false)),ibtn("scan","Escanear",()=>startCreator(true)),ibtn("merge","Unir PDF",startMerge));
  document.querySelectorAll(".shelfbar .tab").forEach(b=>{b.classList.toggle("on",b.dataset.tab===shelfTab);b.setAttribute("aria-pressed",b.dataset.tab===shelfTab)});
  const f=norm($("#filter").value.trim()),list=all.filter(([,d])=>(shelfTab==="all"||d.fav)&&(!f||norm(title(d.name)).includes(f)));
  $("#filter").style.visibility=all.length>3||f?"":"hidden";
  $("#shelf").replaceChildren(...(list.length?list.map(([id,d])=>{const el=h("div",{class:"book"},h("button",{class:"open",on:{click:()=>openFrom(el,id,d)}},paper(d),h("span",{class:"tx"},h("span",{class:"nm"},title(d.name)),h("span",{class:"ft"},d.fav&&icon("star"),(d.pages?d.pages+(d.pages===1?" página":" páginas"):kb(d.size))))),
    h("button",{class:"ib","aria-label":"Opciones de "+title(d.name),on:{click:()=>bookMenu(id)}},icon("more")));return el}):
    [h("p",{class:"none-msg"},f?"Ningún documento con ese nombre.":"Marca un documento como favorito desde sus opciones y aparecerá aquí.")]));
}
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function bookMenu(id){
  const d=shelf[id];if(!d)return;
  menu(title(d.name),[["star",d.fav?"Quitar de favoritos":"Añadir a favoritos",()=>{d.fav=!d.fav;shelfSave();drawHome(true)}],
    ["pen","Cambiar nombre",async()=>{const n=await askText("Cambiar nombre","Cambia el nombre dentro de la app; el archivo original del teléfono queda igual.",baseName(d.name),"Guardar","text",v=>v.trim()?"":"Escribe un nombre");if(n&&n.trim()){d.name=cleanName(baseName(n.trim())+".pdf");if(AN)AN.rename(id,d.name);shelfSave();drawHome(true)}}],
    ["share","Compartir",()=>host.share(id)],["save","Guardar en el teléfono",()=>host.saveAs(id)],
    ["trash","Quitar del estante",async()=>{if(await ask("Quitar del estante",d.made?"Este PDF lo creaste en la app. Si no lo guardaste en el teléfono, se perderá.":"Se borran también sus marcas y notas. El archivo original del teléfono no se toca.","Quitar","bad")){shelfDrop(id);drawHome(true)}},null,"bad"]]);
}
async function pickPdf(){
  if(AN){AN.pick();return}
  const [f]=await pickFiles("application/pdf,.pdf",{multiple:false});if(!f)return;
  const id="f"+f.name+f.size;mem.set(id,f);openDoc(id,f.name,f.size);
}
document.querySelectorAll(".shelfbar .tab").forEach(b=>b.onclick=()=>{shelfTab=b.dataset.tab;drawHome()});
$("#filter").oninput=drawHome;
function goHome(){closeReader();$("#msg").classList.remove("show");show("home");drawHome();bars()}
