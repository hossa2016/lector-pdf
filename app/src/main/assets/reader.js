"use strict";
/* R: documento abierto. P[i]: estado de cada página (i desde 1) */
let R=null,P=[],io=null,saveT=0;
const MODES=[["normal","Normal"],["sepia","Sepia"],["night","Noche"]];
const SMIN=.03,SMAX=6;
let mode=store.get("mode",0);
const sc=$("#scroller"),box=$("#pages");
const MAXPX=12e6;

/* Android necesita los colores en hexadecimal */
function hex(hh,s,l){s/=100;l/=100;const a=s*Math.min(l,1-l),f=n=>{const k=(n+hh/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,"0")};return"#"+f(0)+f(8)+f(4)}
function bars(){
  if(!AN)return;const dark=document.documentElement.dataset.theme==="dark",st=document.documentElement.style,v=+(st.getPropertyValue("--h")||205),k=+(st.getPropertyValue("--k")||225);
  if(screen()==="home"){AN.bars(dark?hex(k,44,17):hex(v,78,80),!dark,dark?hex(k,30,9):hex(k,45,96),!dark);return}
  const c=dark?hex(k,28,9):hex(v,72,85);AN.bars(c,!dark,c,!dark);
}
function applyMode(){document.body.classList.toggle("sepia",mode===1);document.body.classList.toggle("night",mode===2)}
applyMode();

/* Punto único de salida: pregunta si hay trabajo sin guardar y, solo cuando de verdad se sale, lo descarta */
/* Devuelve true (descartar), "later" (quedó guardado para otro día) o false (quedarse) */
async function canLeave(){
  const q=(t,p,no)=>sheet(h("h3",null,t),h("p",null,p),h("div",{class:"row"},act("Cancelar",false),act(no,true,"bad"),act("Guardar y seguir después","later","pri")));let v=true;
  if(E&&E.dirty)v=await q("¿Salir sin guardar?","Hiciste cambios en este PDF y todavía no creas la copia.","Descartar");
  else if(C&&C.list.length)v=await q("¿Descartar las imágenes?","Todavía no has creado el PDF con ellas.","Descartar");
  else if(O&&O.dirty&&O.list.length)v=await q("¿Salir sin guardar?","Cambiaste las páginas y todavía no guardas la copia.","Descartar");
  if(v==="later"&&!(await keepWork()))return false;return v||false;
}
function dropWork(keep){keep=keep==="later";if(E)endEdit(keep);if(C||K){C=K=null;if(!keep)dropShotsDraft()}if(O)closeOrg(keep)}
/* Había trabajo a medias de otro día: "yes" para seguir, "no" para descartarlo, nada si se cierra la ventana */
const askDraft=what=>sheet(h("h3",null,"Tienes algo a medias"),h("p",null,"Quedaron "+what+". ¿Quieres seguir con eso?"),h("div",{class:"row"},act("Descartar","no"),act("Seguir","yes","pri")));

/* Un PDF que llega de otra app puede estar en la nube y tardar: mientras tanto se puede cancelar */
let arrive=null;
const arrived=()=>{const f=arrive;arrive=null;f&&f()};
/* R.ext: vino de otra app, así que Atrás vuelve a ella */
let guest="";
window.openFromApp=(id,name,size,ext)=>{guest=ext?id:"";if(!arrive){openDoc(id,name,size);return}arrived();setTimeout(()=>openDoc(id,name,size),30)};
window.onIncoming=()=>{if(jobs.length||arrive)return;if(sheetOpen()||!AN.cancelIncoming){toast("Abriendo el PDF…",8000);return}
  // La espera queda lista antes de mostrarla: si el PDF llega en el mismo instante, no se queda colgada
  let no;const p=new Promise((a,b)=>{arrive=a;no=b});p.catch(()=>{});guard("Recibiendo el PDF…",say=>{say.onStop(()=>{arrive=null;AN.cancelIncoming();no(STOP)});return p},"",true)};
window.onIncomingEnd=()=>arrived();
async function openDoc(id,name,size,then){
  if(jobs.length||sheetOpen()&&sheet.dirty){pending=[id,name,size,then];toast(jobs.length?"El PDF se abrirá al terminar":"Termina lo que estás escribiendo y se abrirá el PDF",3500);return}
  $("#msg").classList.remove("show");
  const go=await canLeave(),first=id;if(!go)return;
  closeSheet();let lost=false;
  await guard("Abriendo…",async say=>{
    const bytes=await host.bytes(id,say).catch(e=>{say.check();lost=!!shelf[id];throw e}),len=bytes.length;say.check();
    // Huella del contenido, antes de que PDF.js se quede con los bytes
    const sha=shelf[id]&&shelf[id].size===len&&shelf[id].sha||await digest(bytes);
    const pdf=await loadPdf(bytes,keys.get(id));let p1;
    try{say.check();p1=await pdf.getPage(1)}catch(e){pdf.destroy();throw e.stop?e:nice("Este PDF no tiene páginas que se puedan leer")}
    let twin=shelf[id]?null:await findTwin(sha,(pdf.fingerprints||[])[0]||"",len,pdf.numPages);
    // El usuario buscó de nuevo un archivo que se había movido: hereda sus notas
    if(relink&&shelf[relink]&&relink!==id&&!shelf[id]&&(shelf[relink].pages===pdf.numPages||await unbusy(()=>ask("¿Es el mismo documento?","No tiene las mismas páginas que «"+title(shelf[relink].name)+"». Si lo es, pasará a tener sus notas y marcas.","Sí, es el mismo"))))twin=[relink,shelf[relink]];relink="";
    if(twin)await moveDrafts(twin[0],id);
    dropWork(go);closeReader();
    // Si la app ya tiene su propia copia, no se cambia por un enlace que puede dejar de abrir
    if(twin&&twin[0].startsWith("c")&&id.startsWith("u")&&!host.gone(twin[0])){await moveDrafts(id,twin[0]);host.forget(id);id=twin[0]}
    const v=p1.getViewport({scale:1}),fresh=!shelf[id],fp=(pdf.fingerprints||[])[0]||"";
    let old=null;
    if(fresh){old=store.get("pdf:pos:"+name+":"+size,null); // posición guardada por la versión 1
      // El mismo archivo llegó por otra vía: se conservan sus marcas, notas y nombre
      if(twin){const{marks,notes,hls,page,scale,fav,h:hue}=twin[1];shelf[id]={marks,notes,hls,page,scale,fav,h:hue,name:twin[1].name,big:twin[1].big,thumb:twin[1].thumb};if(twin[1].thumb)idb.set("thumbs",id,twin[1].thumb);shelfDrop(twin[0])}}
    const d0=shelf[id]||{};if(pdf._pw&&d0.thumb)setThumb(id,"");
    shelfPut(id,{name:d0.name||name,size:len,pages:pdf.numPages,read:true,fp,sha,lock:!!pdf._pw});if(AN&&shelf[id].name!==name)AN.rename(id,shelf[id].name);
    const d=shelf[id];pdf._made=!!d.made;if(old&&old.page)d.page=old.page;
    R={id,name:d.name,pdf,scale:1,fit:true,cur:1,text:[],bw:v.width,bh:v.height,q:"",hits:[],at:-1,fill:{},ext:guest===first};guest="";
    show("reader");calm(false);bars();
    $("#rname").replaceChildren(h("span",null,title(R.name)));paintDoc(d);
    R.fit=!d.scale;R.scale=d.scale||fitScale();
    build();const pg=Math.min(d.page||1,pdf.numPages);
    if(pg>1){goTo(pg,false);toast("Sigues en la página "+pg)}else{sc.scrollTop=0;setCur(1)}
    if(!d.lock&&(!d.thumb||!d.big))drawPage(pdf,1,480).then(c=>{setThumb(id,c.toDataURL("image/jpeg",.7));shelfSave();if(R&&R.id===id)paintDoc(d)}).catch(()=>{});
    if(d.lock)setThumb(id,"");
  },"No se pudo abrir ese archivo",true);
  if(lost&&!R){lostDoc(id);return}
  if(!R||R.id!==id)return;
  if(then)then();else hints();
}
let relink="";
/* El archivo se movió, se borró o su app ya no lo presta */
async function lostDoc(id){
  const d=shelf[id];if(!d||sheetOpen())return;$("#msg").classList.remove("show");
  const v=await sheet(h("h3",null,"No se encuentra «"+title(d.name)+"»"),h("p",null,"Puede que lo hayas movido o borrado, o que esté en la nube y no haya conexión. Si lo buscas de nuevo, conserva tus notas y marcas."),h("div",{class:"row"},act("Quitar del estante","drop"),act("Buscarlo de nuevo","find","pri")));
  if(v==="drop"){shelfRemove([id]);return}if(v==="find"){relink=id;pickPdf()}
}
/* Al abrir: algo a medias, un formulario o la lectura de noche, en ese orden y solo una cosa */
async function hints(){
  const r=R,d=shelf[r.id],f=await idb.get("drafts","fill:"+r.id);if(R!==r)return;
  if(f&&f.vals){r.fill=f.vals;drawFill();P.forEach(p=>p&&drawFields(p))}
  const k=await idb.get("drafts","edit:"+r.id)?"edit":await idb.get("drafts","org:"+r.id)?"org":"",form=await hasForm(r);if(R!==r||sheetOpen()||E||O)return;
  setTimeout(()=>{if(R===r&&screen()==="reader")store.set("open",r.id)},3000);
  if(k){toast(k==="edit"?"Tienes cambios a medias en este PDF.":"Tienes páginas a medias en este PDF.",7000,["Seguir",()=>k==="edit"?startEdit():startOrganize()]);return}
  if(form&&!f&&!d.formSaid){d.formSaid=1;shelfSave();toast("Este PDF es un formulario.",7000,["Llenar",()=>nextField()]);return}
  if(document.documentElement.dataset.theme==="dark"&&mode===0&&!store.get("nightSaid",0)){store.set("nightSaid",1);toast("Tu teléfono está en modo oscuro.",7000,["Leer en noche",()=>setMode(2)])}
}
const digest=async u=>{try{return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",u)),b=>b.toString(16).padStart(2,"0")).join("")}catch(e){return""}};
/* ¿Es un documento que ya estaba, llegado por otra vía? Solo si el contenido es idéntico: hay facturas distintas
   con el mismo identificador, tamaño y páginas. Si el anterior ya no se puede leer, se confía en esos tres datos */
async function findTwin(sha,fp,len,pages){
  for(const e of Object.entries(shelf)){const d=e[1];if(d.made||d.size!==len||d.pages!==pages||!fp||d.fp!==fp)continue;
    if(!d.sha){try{d.sha=await digest(await host.bytes(e[0]))}catch(x){return e}}
    if(!sha||!d.sha||d.sha===sha)return e}
  return null;
}
/* Muestra u oculta las barras sin que la hoja salte, tampoco al principio del documento */
function calm(on){
  const b=document.body.classList;if(b.contains("calm")===on)return;const y=sc.scrollTop,t=sc.getBoundingClientRect().top,had=parseFloat(box.style.paddingTop||10)-10;
  b.toggle("calm",on);const d=sc.getBoundingClientRect().top-t,lack=on?Math.max(0,had-y-d):0;
  if(!on||lack)box.style.paddingTop=lack?10+lack+"px":"";sc.scrollTop=y+d+(on?Math.max(0,lack-had):-had);
}
function closeReader(){
  if(!R)return;sayStop();clearTimeout(saveT);savePos();io&&io.disconnect();const r=R;R=null;P=[];store.set("open","");hidePick();box.replaceChildren();drawFill();box.style.paddingTop="";
  $("#find").classList.remove("open");$("#res").replaceChildren();$("#q").value="";r.pdf.destroy();
}
const fitScale=()=>Math.max(SMIN,(sc.clientWidth-16)/R.bw);
function build(){
  io&&io.disconnect();box.replaceChildren();P=[null];
  io=new IntersectionObserver(es=>{for(const e of es){const p=P[+e.target.dataset.i];if(!p)continue;p.near=e.isIntersecting;if(p.near)render(p);else drop(p)}},{root:sc,rootMargin:"900px 300px"});
  const fr=document.createDocumentFragment();
  for(let i=1;i<=R.pdf.numPages;i++){const el=h("div",{class:"page"});el.dataset.i=i;el.setAttribute("role","group");el.setAttribute("aria-label","Página "+i);const p={i,el,w:R.bw,h:R.bh,k:1};P.push(p);size(p);flags(p);fr.append(el)}
  box.append(fr);for(let i=1;i<P.length;i++)io.observe(P[i].el);
}
/* Cada hoja se ajusta al ancho de la primera (p.k): un A3 junto a un A5 no descoloca la lectura */
const zoom=p=>R.scale*p.k;
function size(p){const z=zoom(p);p.el.style.width=p.w*z+"px";p.el.style.height=p.h*z+"px";p.el.style.setProperty("--scale-factor",z)}
/* Al alejarse de una página se suelta todo lo suyo: lienzo, texto e imágenes que PDF.js dejó en memoria */
function drop(p){
  if(p.task){p.task.cancel();p.task=null}if(p.cv){p.cv.width=p.cv.height=0;p.cv.remove();p.cv=null}blunt(p);p.done=0;
  if(p.tl){p.tl.remove();p.tl=p.divs=p.lit=null;p.el.querySelectorAll(".lk,.fld,.cm").forEach(a=>a.remove());p.fields=null}
  if(p.vt&&R)R.pdf.getPage(p.i).then(x=>{if(!p.near)x.cleanup()}).catch(()=>{});
}
/* Páginas enormes o mucho zoom: la hoja entera no cabe nítida en memoria, así que se redibuja solo lo que se ve */
function blunt(p){if(p.ht){p.ht.cancel();p.ht=null}if(p.hi){p.hi.width=0;p.hi.remove();p.hi=null}}
async function sharpen(){
  const r=R;if(!r||pinch)return;const v=sc.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,3),s=r.scale;
  for(let i=Math.max(1,r.cur-2);i<=Math.min(P.length-1,r.cur+2);i++){
    const p=P[i];if(!p.near||!p.soft||p.done!==s){if(p.hi&&!p.soft)blunt(p);continue}
    const b=p.el.getBoundingClientRect(),x=Math.max(0,v.left-b.left-60),y=Math.max(0,v.top-b.top-60),w=Math.min(b.width,v.right-b.left+60)-x,hh=Math.min(b.height,v.bottom-b.top+60)-y;
    if(w<8||hh<8){blunt(p);continue}
    const page=await r.pdf.getPage(p.i);if(R!==r||r.scale!==s||!p.near)return;if(p.ht)p.ht.cancel();
    const c=h("canvas",{width:Math.round(w*dpr),height:Math.round(hh*dpr),class:"hi",style:`left:${x}px;top:${y}px;width:${w}px;height:${hh}px`});
    const t=p.ht=page.render({canvasContext:c.getContext("2d"),viewport:page.getViewport({scale:s*p.k*dpr,offsetX:-x*dpr,offsetY:-y*dpr})});
    try{await t.promise}catch(e){continue}
    if(R!==r||r.scale!==s||!p.near||p.ht!==t){c.width=0;return}
    p.ht=null;if(p.hi){p.hi.width=0;p.hi.remove()}p.hi=c;p.cv?p.cv.after(c):p.el.prepend(c);
  }
}
const sharpSoon=()=>{clearTimeout(sharpen.t);sharpen.t=setTimeout(sharpen,180)};
async function render(p){
  const r=R,s=r.scale;if(p.done===s||p.want===s)return;p.want=s;
  try{
    if(p.task){p.task.cancel();p.task=null}
    const page=await r.pdf.getPage(p.i);if(R!==r||r.scale!==s||!p.near)return;
    const v1=page.getViewport({scale:1});
    if(!p.vt){p.vt=v1.transform;if(Math.abs(p.w-v1.width)>.5||Math.abs(p.h-v1.height)>.5){p.w=v1.width;p.h=v1.height;p.k=r.bw/p.w;size(p);if(r.want)sc.scrollTop=wantTop()}}
    let k=s*p.k*Math.min(devicePixelRatio||1,3);const px=p.w*p.h*k*k;p.soft=px>MAXPX;if(p.soft)k*=Math.sqrt(MAXPX/px);
    const vp=page.getViewport({scale:k}),c=h("canvas",{width:Math.round(vp.width),height:Math.round(vp.height)});
    const t=p.task=page.render({canvasContext:c.getContext("2d"),viewport:vp});await t.promise;
    if(R!==r||r.scale!==s||!p.near){c.width=0;return}
    p.task=null;if(p.cv){p.cv.width=0;p.cv.remove()}p.cv=c;p.el.prepend(c);p.done=s;blunt(p);if(p.soft)sharpSoon();
    if(E)overlay(p);
    if(!p.tl){p.tl=h("div",{class:"textLayer"});p.el.append(p.tl);textLayer(p,page,v1).catch(()=>{})}
  }catch(e){if(!e||e.name!=="RenderingCancelledException")console.error(e)}
  finally{if(p.want===s)p.want=0;if(R===r&&p.near&&p.done!==r.scale&&!p.want&&r.scale!==s)render(p)}
}
async function textLayer(p,page,vp){
  const tl=p.tl,tc=await page.getTextContent(),divs=[],strs=[];
  await lib.renderTextLayer({textContentSource:tc,container:tl,viewport:page.getViewport({scale:zoom(p)}),textDivs:divs,textContentItemsStr:strs}).promise;if(p.tl!==tl)return;
  p.divs=divs;p.items=tc.items.filter(x=>x.str!==undefined).map(x=>[x.str,x.hasEOL]);markHits(p);
  const an=await page.getAnnotations();if(p.tl!==tl)return;p.fields=an.filter(canFill).map(a=>({a,box:viewBox(vp,a.rect)}));drawFields(p);drawComments(p,an,vp);
  for(const a of an){
    if(a.subtype!=="Link"||!(a.url||a.dest||a.action))continue;
    const q=vp.convertToViewportRectangle(a.rect),x=Math.min(q[0],q[2])/p.w*100,y=Math.min(q[1],q[3])/p.h*100;
    const l=h("a",{class:"lk",href:"#",style:`left:${x}%;top:${y}%;width:${Math.abs(q[2]-q[0])/p.w*100}%;height:${Math.abs(q[3]-q[1])/p.h*100}%`});
    l.setAttribute("aria-label",a.url?"Enlace a "+a.url:"Ir a otra parte del documento");
    l.onclick=e=>{e.preventDefault();a.url?openLink(a.url):a.dest?goDest(a.dest):goTo(R.cur+({NextPage:1,PrevPage:-1}[a.action]||0)+(a.action==="LastPage"?1e6:a.action==="FirstPage"?-1e6:0))};p.el.append(l);
  }
}
/* Se muestra a dónde lleva antes de salir de la app */
async function openLink(u){let w;try{const x=new URL(u);if(!/^(https?|mailto|tel):$/.test(x.protocol))return;w=x.host||x.pathname}catch(e){return}
  if(await sheet(h("h3",null,"¿Abrir este enlace?"),h("p",null,h("b",null,w),h("br"),u.length>220?u.slice(0,220)+"…":u),h("div",{class:"row"},act("Cancelar",false),act("Abrir",true,"pri"))))host.open(u)}
async function goDest(d){const r=R;try{if(typeof d==="string")d=await r.pdf.getDestination(d);if(!d)throw 0;const n=(typeof d[0]==="number"?d[0]:await r.pdf.getPageIndex(d[0]))+1,k=d[1]&&d[1].name;
  // Muchos enlaces llevan a un punto de la página, no solo a su comienzo
  const y=k==="XYZ"?d[3]:k==="FitH"||k==="FitBH"?d[2]:k==="FitR"?d[5]:null;let f=0;if(typeof y==="number"){const v=(await r.pdf.getPage(n)).getViewport({scale:1}),q=v.convertToViewportPoint(typeof d[2]==="number"&&k==="XYZ"?d[2]:0,y);f=(q[1]-14)/v.height}
  if(R===r)goTo(n,false,f>.03&&f<1?f:0)}catch(e){toast("Ese enlace no lleva a ninguna página")}}

/* Posición y zoom */
/* R.want: página pedida. Manda sobre la posición hasta que el usuario mueva la hoja */
const wantTop=()=>{const e=P[R.want].el;return e.offsetTop-8+(R.wy||0)*e.offsetHeight};
function goTo(n,smooth=true,y=0){
  n=Math.min(R.pdf.numPages,Math.max(1,n|0));const near=smooth&&!reduced()&&Math.abs(n-R.cur)<4;R.want=n;R.wy=y;R.wt=performance.now();
  sc.scrollTo({top:wantTop(),behavior:near?"smooth":"auto"});setCur(n);
}
const free=()=>{if(R)R.want=0};
for(const ev of["touchstart","wheel","pointerdown"])sc.addEventListener(ev,free,{passive:true});
function setCur(n){R.cur=n;const b=$("#rbot .pg");if(b)b.textContent=n+" / "+R.pdf.numPages;$("#rtop").style.setProperty("--p",R.pdf.numPages>1?(n-1)/(R.pdf.numPages-1):0);const m=shelf[R.id].marks.includes(n);$("#rmark").classList.toggle("on",m);$("#rmark").setAttribute("aria-label",(m?"Quitar la marca de la página ":"Marcar la página ")+n);$("#rmark").setAttribute("aria-pressed",m)}
const canScroll=()=>sc.scrollHeight>sc.clientHeight+6;
function track(){
  if(!R)return;const y=sc.scrollTop+sc.clientHeight*.35;let a=1,b=P.length-1;
  while(a<b){const m=(a+b+1)>>1;P[m].el.offsetTop<=y?a=m:b=m-1}
  // Con teclado o TalkBack la hoja se mueve sin tocarla: si ya está lejos de la página pedida, deja de mandar
  if(R.want&&performance.now()-R.wt>900&&Math.abs(sc.scrollTop-Math.min(wantTop(),sc.scrollHeight-sc.clientHeight))>sc.clientHeight*.5)R.want=0;
  if(R.want)a=R.want;else if(!canScroll())a=R.cur;else if(sc.scrollTop+sc.clientHeight>=sc.scrollHeight-6)a=P.length-1;
  if(a!==R.cur)setCur(a);clearTimeout(saveT);saveT=setTimeout(savePos,400);sharpSoon();drawKnob();
}
function savePos(){if(!R)return;const d=shelf[R.id];if(!d)return;d.page=R.cur;d.scale=R.fit?0:R.scale;d.t=Date.now();shelfSave()}
sc.addEventListener("scroll",track,{passive:true});
function anchorAt(x,y){ // punto de la hoja que está bajo (x,y) en el visor
  const cy=sc.scrollTop+y;let p=P[R.cur];for(let i=1;i<P.length;i++){if(P[i].el.offsetTop+P[i].el.offsetHeight+12>=cy){p=P[i];break}}
  return {p,fx:(sc.scrollLeft+x-p.el.offsetLeft)/p.el.offsetWidth,fy:(cy-p.el.offsetTop)/p.el.offsetHeight};
}
function setScale(s,x=sc.clientWidth/2,y=sc.clientHeight/2,fit=false,a){
  a=a||anchorAt(x,y);R.fit=fit;R.scale=Math.min(SMAX,Math.max(Math.min(SMIN*3,fitScale()),s));
  for(let i=1;i<P.length;i++){size(P[i]);if(P[i].hi)blunt(P[i])}
  sc.scrollLeft=a.p.el.offsetLeft+a.fx*a.p.el.offsetWidth-x;sc.scrollTop=a.p.el.offsetTop+a.fy*a.p.el.offsetHeight-y;
  for(let i=1;i<P.length;i++)if(P[i].near)render(P[i]);
  sharpSoon();clearTimeout(saveT);saveT=setTimeout(savePos,400);
}
let pinch=null;
const two=e=>{const r=sc.getBoundingClientRect(),[a,b]=e.touches;return{x:(a.clientX+b.clientX)/2-r.left,y:(a.clientY+b.clientY)/2-r.top,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1}};
sc.addEventListener("touchstart",e=>{if(E&&cur&&e.touches.length===1)e.preventDefault();if(!R||e.touches.length!==2)return;e.preventDefault();if(E)cancelStroke();const t=two(e);pinch={t0:t,t,a:anchorAt(t.x,t.y),ox:sc.scrollLeft+t.x,oy:sc.scrollTop+t.y,k:1}},{passive:false});
sc.addEventListener("touchmove",e=>{if(!pinch||e.touches.length!==2)return;e.preventDefault();const t=pinch.t=two(e);
  const k=pinch.k=Math.min(SMAX/R.scale,Math.max(Math.min(SMIN*3,fitScale())/R.scale,t.d/pinch.t0.d));
  box.style.transform=`translate(${t.x-pinch.t0.x+pinch.ox*(1-k)}px,${t.y-pinch.t0.y+pinch.oy*(1-k)}px) scale(${k})`},{passive:false});
const endPinch=()=>{if(!pinch)return;const q=pinch;pinch=null;box.style.transform="";let s=R.scale*q.k;const f=fitScale();const fit=Math.abs(s/f-1)<.06;if(fit)s=f;setScale(s,q.t.x,q.t.y,fit,q.a)};
sc.addEventListener("touchend",endPinch);sc.addEventListener("touchcancel",endPinch);
sc.addEventListener("wheel",e=>{if(!R||!e.ctrlKey)return;e.preventDefault();const r=sc.getBoundingClientRect();setScale(R.scale*Math.exp(-e.deltaY/300),e.clientX-r.left,e.clientY-r.top)},{passive:false});
let tapT=0;
sc.addEventListener("click",e=>{
  if(!R||E||e.target.closest("a,button")||String(getSelection()))return;
  const hl=hlAt(e.clientX,e.clientY);if(hl){editHl(...hl);return}
  const r=sc.getBoundingClientRect();
  if(tapT){clearTimeout(tapT);tapT=0;const f=fitScale();R.scale>f*1.15?setScale(f,e.clientX-r.left,e.clientY-r.top,true):setScale(f*2.2,e.clientX-r.left,e.clientY-r.top);return}
  const pg=e.target.closest(".page");
  tapT=setTimeout(()=>{tapT=0;if(!R)return;
    // Si todo el documento cabe en pantalla, tocar una hoja la vuelve la actual
    if(pg&&!canScroll()&&+pg.dataset.i!==R.cur){setCur(+pg.dataset.i);return}
    calm(!document.body.classList.contains("calm"))},270);
});
new ResizeObserver(()=>{clearTimeout(sc._t);sc._t=setTimeout(()=>{if(R&&R.fit&&!pinch&&sc.clientWidth){const f=fitScale();if(Math.abs(f-R.scale)>.005)setScale(f,0,0,true)}},150)}).observe(sc);
addEventListener("keydown",e=>{if(!R||sheetOpen()||screen()!=="reader"||/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==="PageDown"||e.key==="ArrowRight")goTo(R.cur+1);if(e.key==="PageUp"||e.key==="ArrowLeft")goTo(R.cur-1)});

/* Marcas y notas */
function flags(p){
  paintHl(p);  p.el.querySelectorAll(".flag,.noteb").forEach(x=>x.remove());const d=shelf[R.id];
  if(d.marks.includes(p.i))p.el.append(h("i",{class:"flag"}));
  if(d.notes[p.i])p.el.append(h("button",{class:"noteb","aria-label":"Ver nota",on:{click:()=>editNote(p.i)}},icon("note")));
}
function toggleMark(){const d=shelf[R.id],n=R.cur,k=d.marks.indexOf(n);k<0?d.marks.push(n):d.marks.splice(k,1);d.marks.sort((a,b)=>a-b);shelfSave();flags(P[n]);setCur(n);toast(k<0?"Página "+n+" marcada":"Marca quitada")}
async function editNote(n){
  const d=shelf[R.id],t=h("textarea",{rows:5,value:d.notes[n]||"","aria-label":"Nota"});let text=t.value;t.oninput=()=>text=t.value;
  const p=sheet(h("h3",null,"Nota en la página "+n),h("p",null,"Solo la ves tú en esta app; no se escribe en el PDF."),t,h("div",{class:"row"},act("Cancelar",null),act("Guardar nota",()=>t.value,"pri")));
  setTimeout(()=>t.focus(),60);const v=await p;if(v==null||!R)return;v.trim()?d.notes[n]=v.trim():delete d.notes[n];shelfSave();flags(P[n]);
}

/* Búsqueda. El texto de la página se une en una sola línea: así se encuentran y se marcan frases que cruzan renglones */
async function pageItems(i){
  const r=R;if(!r)return[];
  if(r.text[i]==null){let t=[];try{t=(await(await r.pdf.getPage(i)).getTextContent()).items.filter(x=>x.str!==undefined).map(x=>[x.str,x.hasEOL])}catch(e){console.warn("página ilegible",i)}r.text[i]=t}
  return r.text[i];
}
const pageText=async i=>(await pageItems(i)).map(x=>x[0]+(x[1]?"\n":"")).join("");
/* Texto listo para buscar, una sola vez por página */
async function pageFlat(i){const r=R;r.flat=r.flat||[];if(r.flat[i]==null){const s=flat(await pageItems(i));r.flat[i]=s}return r.flat[i]}
const plain=new Map(),fold=c=>{let v=plain.get(c);if(v===undefined)plain.set(c,v=/\s/.test(c)||c==="\u00a0"?" ":norm(c));return v};
function flat(items,map){
  let s="",sp=true;const put=(c,i,k)=>{if(c===" "){if(sp)return;sp=true}else sp=false;s+=c;map&&map.push([i,k])};
  items.forEach(([t,eol],i)=>{for(let k=0;k<t.length;k++){const c=fold(t[k]);if(c.length===1)put(c,i,k);else for(const z of c)put(z,i,k)}
    if(eol){if(/[a-zñ]-$/.test(s)){s=s.slice(0,-1);sp=false;map&&map.pop()}else put(" ",i,t.length)}});
  return s;
}
function places(s,q){const o=[];let k=s.indexOf(q);while(k>-1){o.push(k);k=s.indexOf(q,k+q.length)}return o}
function markHits(p){
  if(!p.tl||!p.divs||!R)return;
  if(p.lit){p.lit.forEach(i=>{p.divs[i].textContent=p.items[i][0]});p.lit=null}
  if(!R.q)return;const map=[],s=flat(p.items,map),by=new Map();
  places(s,R.q).forEach((a,n)=>{for(let k=a;k<a+R.q.length;k++){const[i,c]=map[k];if(c>=p.items[i][0].length)continue;if(!by.has(i))by.set(i,[]);by.get(i)[c]=n}});
  if(!by.size)return;p.lit=[...by.keys()];
  for(const[i,on]of by){const t=p.items[i][0],d=p.divs[i],out=[];let k=0;
    while(k<t.length){let j=k+1;while(j<t.length&&on[j]===on[k])j++;const x=t.slice(k,j);if(on[k]===undefined)out.push(x);else{const m=h("mark",{class:"hit"},x);m.dataset.n=on[k];out.push(m)}k=j}
    d.replaceChildren(...out)}
  showHit(p);
}
/* Lleva la coincidencia elegida a la zona libre de la pantalla */
function showHit(p){
  const x=R&&R.hits[R.at];if(!x||x[0]!==p.i)return;box.querySelectorAll(".hit.now").forEach(m=>m.classList.remove("now"));
  const m=p.el.querySelectorAll(`.hit[data-n="${x[1]}"]`);if(!m.length||!R.seek)return;m.forEach(e=>e.classList.add("now"));
  R.seek=false;R.want=0;const a=m[0].getBoundingClientRect(),v=sc.getBoundingClientRect();sc.scrollTop+=a.top-v.top-v.height*.3;
  if(a.left<v.left+10||a.right>v.right-10)sc.scrollLeft+=a.left-v.left-v.width*.3;
}
function goHit(k){
  const n=R.hits.length;if(!n)return;R.at=(k+n)%n;R.seek=true;const p=P[R.hits[R.at][0]];$("#hpos").textContent=(R.at+1)+" de "+n;
  if(p.lit&&p.near)showHit(p);else goTo(p.i,false);
}
async function find(){
  const r=R,q=norm($("#q").value).replace(/\s+/g," ").trim(),out=$("#res");r.q=q;r.hits=[];r.at=-1;P.forEach(p=>p&&markHits(p));$("#q").blur();
  if(!q){out.replaceChildren();return}
  out.textContent="Buscando…";let any=false,t0=performance.now();
  for(let i=1;i<=r.pdf.numPages;i++){const s=await pageFlat(i);if(R!==r||r.q!==q)return;any=any||s.length>1;places(s,q).forEach((_,n)=>r.hits.push([i,n]));
    if(performance.now()-t0>120){t0=performance.now();out.textContent=`Buscando… página ${i} de ${r.pdf.numPages}`;await tick()}}
  if(!r.hits.length){out.textContent=any?"Sin resultados.":"Este PDF es una imagen y no tiene texto. Usa «Reconocer texto» en Más opciones.";return}
  const by=new Map();r.hits.forEach(([i],k)=>{if(!by.has(i))by.set(i,[k,0]);by.get(i)[1]++});
  out.replaceChildren(h("button",{class:"ib","aria-label":"Resultado anterior",on:{click:()=>goHit(r.at-1)}},icon("prev")),h("span",{id:"hpos",role:"status",style:"flex:none"}),h("button",{class:"ib","aria-label":"Resultado siguiente",on:{click:()=>goHit(r.at+1)}},icon("next")),
    ...[...by].slice(0,200).map(([i,[k,c]])=>h("button",{class:"b",on:{click:()=>goHit(k)}},"Pág. "+i+(c>1?" ("+c+")":""))));
  const k=r.hits.findIndex(x=>x[0]>=r.cur);goHit(k<0?0:k);
}
function toggleFind(){const f=$("#find"),o=f.classList.toggle("open");if(o)$("#q").focus();else{R.q="";R.hits=[];R.at=-1;$("#res").replaceChildren();P.forEach(p=>p&&markHits(p))}}

/* Panel de páginas, contenido, marcas y notas */
function thumbs(count,draw){ // miniaturas que solo se dibujan al verse
  const g=h("div",{class:"thumbs"}),o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){o.unobserve(e.target);draw(e.target)}}),{root:$("#sheet"),rootMargin:"200px"});
  for(const n of count){const f=h("span",{class:"face"}),on=n===R.cur;f.dataset.n=n;g.append(h("button",{class:on?"on":"","aria-label":"Ir a la página "+n+(on?", la que estás leyendo":""),on:{click:()=>{closeSheet();goTo(n,false)}}},f,n));o.observe(f)}return g;
}
function panel(tab="p"){
  const body=h("div"),tabs=h("div",{class:"tabs"}),d=shelf[R.id],pdf=R.pdf;
  const face=f=>drawPage(pdf,+f.dataset.n,230).then(c=>f.append(c)).catch(()=>{});
  const draw=async()=>{
    tabs.replaceChildren(...[["p","Páginas"],["c","Contenido"],["m","Marcas"],["n","Notas"]].map(([k,l])=>h("button",{class:"tab"+(k===tab?" on":""),"aria-pressed":k===tab,on:{click:()=>{tab=k;draw()}}},l)));
    body.replaceChildren();
    if(tab==="p"){const i=h("input",{type:"number",min:1,max:pdf.numPages,inputMode:"numeric",placeholder:"Ir a la página…","aria-label":"Ir a la página",style:"margin-bottom:14px"});const go=()=>{const n=+i.value;if(!n||n<1||n>pdf.numPages){toast("Escribe un número de 1 a "+pdf.numPages);return}closeSheet();goTo(n,false)};i.onkeydown=e=>{if(e.key==="Enter")go()};
      const t=thumbs(Array.from({length:pdf.numPages},(_,k)=>k+1),face);body.append(h("div",{style:"display:flex;gap:8px"},i,h("button",{class:"b pri",on:{click:go}},"Ir")),t);
      // Se abre donde vas leyendo
      const c=t.querySelector(".on");if(c&&R.cur>6)$("#sheet").scrollTop+=c.getBoundingClientRect().top-$("#sheet").getBoundingClientRect().top-$("#sheet").clientHeight*.35}
    if(tab==="m")body.append(d.marks.length?thumbs(d.marks,face):h("p",null,"Toca la cinta de arriba para marcar la página que estás leyendo."));
    if(tab==="n")await notesTab(body,()=>tab==="n");
    if(tab==="c"){const o=await pdf.getOutline();if(tab!=="c")return;const m=h("div",{class:"menu"});
      const add=(l,z)=>l.forEach(x=>{m.append(h("button",{style:`padding-left:${10+z*18}px;font-weight:${z?400:600}`,on:{click:()=>{closeSheet();goDest(x.dest)}}},x.title));z<4&&add(x.items||[],z+1)});
      o&&o.length?(add(o,0),body.append(m)):body.append(h("p",null,"Este PDF no trae tabla de contenido."))}
  };
  sheet(tabs,body);draw();
}

/* Lectura en voz alta */
function rateLabel(v){const t=String(v).replace(".",",")+"×";$("#srate").textContent=t;$("#srate").setAttribute("aria-label","Velocidad "+t)}
let S=null;
window.onSpeech=(id,ok)=>{if(!S||id!==S.id)return;if(ok!==true){toast(ok==="voz"?"Tu teléfono no tiene una voz instalada para este idioma":"La voz del teléfono falló. Toca «Escuchar» para intentarlo de nuevo.",4500);sayStop();return}S.k++;sayNext()};
// Otra app pidió el sonido (una llamada, música): se pausa
window.onAudioLost=brief=>{if(!S||!S.on)return;if(brief){S.on=false;S.wait=true;S.run++;S.id="";sayState()}else sayPause()};
// La interrupción fue breve (un mensaje, una llamada): sigue sola
window.onAudioBack=()=>{if(S&&S.wait&&!S.on)sayPause()};
const guessLang=t=>{const c=r=>(t.match(r)||[]).length;return c(/\b(the|and|of|is|to|with|for)\b/gi)>c(/\b(el|la|los|de|que|y|en|para|con|por)\b/gi)?"en-US":"es-CO"};
/* from: {page, text} para empezar en la frase elegida */
async function sayStart(from){
  sayStop();S={page:from?from.page:R.cur,from:from?from.text:"",k:0,parts:null,rate:store.get("rate",1),id:"",on:true,run:0};$("#say").classList.add("open");sayNext();
}
async function sayNext(){
  const s=S,r=R;if(!s||!s.on||!r)return;
  if(!s.parts||s.k>=s.parts.length){
    // run: si se pausa y se sigue mientras se busca el texto, solo vale la última petición
    const run=++s.run;let pg=s.page+(s.parts?1:0),t="";
    while(pg<=r.pdf.numPages){t=(await pageText(pg)).replace(/-\n/g,"").replace(/\s+/g," ").trim();if(S!==s||R!==r||!s.on||s.run!==run)return;if(t)break;pg++}
    s.page=pg;if(s.from&&t){const f=s.from.replace(/\s+/g," ").trim().slice(0,30),i=t.indexOf(f);if(i>0)t=t.slice(i);s.from=""}
    if(!t){toast(s.parts?"Fin del documento":"No hay texto para leer. Si es un escaneo, usa «Reconocer texto».",4000);sayStop();return}
    s.parts=(t.match(/[^.!?;:]+[.!?;:]*\s*|[.!?;:]+/g)||[t]).flatMap(x=>x.match(/.{1,380}(\s|$)|.{1,380}/g)||[]).filter(x=>/[\p{L}\p{N}]/u.test(x));s.k=0;s.lang=guessLang(t);
    if(!s.parts.length)return sayNext();
    if(r.cur!==s.page)goTo(s.page);
  }
  setIcon($("#splay"),"pause");$("#splay").setAttribute("aria-label","Pausar");rateLabel(s.rate);$("#sinfo").textContent="Leyendo página "+s.page;
  s.id="u"+Math.random();const x=s.parts[s.k];
  if(AN)AN.speak(s.id,x,s.lang,s.rate);
  else if(window.speechSynthesis){const u=new SpeechSynthesisUtterance(x),id=s.id;u.lang=s.lang;u.rate=s.rate;u.onend=()=>onSpeech(id,true);speechSynthesis.speak(u)}
}
const hush=()=>{if(AN)AN.hush();else window.speechSynthesis&&speechSynthesis.cancel()};
function sayState(){setIcon($("#splay"),"play");$("#splay").setAttribute("aria-label","Seguir");$("#sinfo").textContent="En pausa, página "+S.page}
function sayPause(){if(!S)return;S.on=!S.on;S.wait=false;if(S.on)sayNext();else{S.id="";S.run++;hush();sayState()}}
function sayStop(){if(!S)return;S=null;hush();$("#say").classList.remove("open")}
$("#srate").onclick=()=>{const l=[.8,1,1.25,1.5,2];S.rate=l[(l.indexOf(S.rate)+1)%l.length];store.set("rate",S.rate);rateLabel(S.rate);if(S.on){S.id="";hush();sayNext()}};
$("#splay").onclick=sayPause;$("#sstop").onclick=sayStop;
