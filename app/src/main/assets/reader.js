"use strict";
/* R: documento abierto. P[i]: estado de cada página (i desde 1) */
let R=null,P=[],io=null,saveT=0;
const MODES=[["normal","Normal"],["sepia","Sepia"],["night","Noche"]];
let mode=store.get("mode",0);
const sc=$("#scroller"),box=$("#pages");
const MAXPX=12e6;

/* Android necesita los colores en hexadecimal */
function hex(hh,s,l){s/=100;l/=100;const a=s*Math.min(l,1-l),f=n=>{const k=(n+hh/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,"0")};return"#"+f(0)+f(8)+f(4)}
function bars(){
  if(!AN)return;const dark=document.documentElement.dataset.theme==="dark",st=document.documentElement.style,v=+(st.getPropertyValue("--h")||205),k=+(st.getPropertyValue("--k")||225);
  if(screen()==="home"){AN.bars(dark?hex(k,44,17):hex(v,78,80),!dark,dark?hex(k,30,9):hex(k,45,96),!dark);return}
  const c=screen()==="reader"&&!document.body.classList.contains("editing")?(dark?hex(k,28,9):hex(v,72,85)):dark?"#142a32":"#ffffff";AN.bars(c,!dark,c,!dark);
}
function applyMode(){document.body.classList.toggle("sepia",mode===1);document.body.classList.toggle("night",mode===2)}
applyMode();

window.openFromApp=(id,name,size)=>openDoc(id,name,size);
async function openDoc(id,name,size){
  if(typeof E!=="undefined"&&E&&!(await leaveEdit()))return;
  closeSheet();
  await guard("Abriendo…",async()=>{
    let bytes=await host.bytes(id),pdf;
    try{pdf=await loadPdf(bytes)}catch(e){if(/destroy|abort/i.test(e&&e.message||""))throw nice("No se abrió el PDF protegido");throw e&&e.nice?e:nice("Ese archivo no es un PDF válido o está dañado")}
    closeReader();
    const p1=await pdf.getPage(1),v=p1.getViewport({scale:1});
    let old=null;if(!shelf[id])old=store.get("pdf:pos:"+name+":"+size,null); // posición guardada por la versión 1
    const fresh=!shelf[id];
    shelfPut(id,{name,size:size>0?size:bytes.length,pages:pdf.numPages,read:true});
    if(fresh&&old&&old.page)shelf[id].page=old.page;
    R={id,name,pdf,scale:1,fit:true,cur:1,text:[],bw:v.width,bh:v.height,q:""};
    show("reader");document.body.classList.remove("calm");bars();
    $("#rname").replaceChildren(h("span",null,title(name)));paintDoc(shelf[id]);
    const d=shelf[id];R.fit=!d.scale;R.scale=d.scale||fitScale();
    build();const pg=Math.min(d.page||1,pdf.numPages);
    if(pg>1){goTo(pg,false);toast("Sigues en la página "+pg)}else{sc.scrollTop=0;setCur(1)}
    if(!d.thumb||!d.big)drawPage(pdf,1,480).then(c=>{d.big=1;d.thumb=c.toDataURL("image/jpeg",.7);shelfSave();if(R&&R.id===id)paintDoc(d)}).catch(()=>{});
  });
}
function closeReader(){
  if(!R)return;sayStop();clearTimeout(saveT);savePos();io&&io.disconnect();const r=R;R=null;P=[];box.replaceChildren();
  $("#find").classList.remove("open");$("#res").replaceChildren();$("#q").value="";r.pdf.destroy();
}
const fitScale=()=>Math.max(.2,(sc.clientWidth-16)/R.bw);
function build(){
  io&&io.disconnect();box.replaceChildren();P=[null];
  box.style.setProperty("--scale-factor",R.scale);
  io=new IntersectionObserver(es=>{for(const e of es){const p=P[+e.target.dataset.i];if(!p)continue;p.near=e.isIntersecting;if(p.near)render(p);else drop(p)}},{root:sc,rootMargin:"900px 300px"});
  const fr=document.createDocumentFragment();
  for(let i=1;i<=R.pdf.numPages;i++){const el=h("div",{class:"page"});el.dataset.i=i;const p={i,el,w:R.bw,h:R.bh};P.push(p);size(p);flags(p);fr.append(el)}
  box.append(fr);for(let i=1;i<P.length;i++)io.observe(P[i].el);
}
function size(p){p.el.style.width=p.w*R.scale+"px";p.el.style.height=p.h*R.scale+"px"}
function drop(p){if(p.task){p.task.cancel();p.task=null}if(p.cv){p.cv.width=p.cv.height=0;p.cv.remove();p.cv=null}p.done=0}
async function render(p){
  const r=R,s=r.scale;if(p.done===s||p.want===s)return;p.want=s;
  try{
    if(p.task){p.task.cancel();p.task=null}
    const page=await r.pdf.getPage(p.i);if(R!==r||r.scale!==s||!p.near)return;
    const v1=page.getViewport({scale:1});
    if(!p.vt){p.vt=v1.transform;if(Math.abs(p.w-v1.width)>.5||Math.abs(p.h-v1.height)>.5){p.w=v1.width;p.h=v1.height;size(p)}}
    let k=s*Math.min(devicePixelRatio||1,3);const px=p.w*p.h*k*k;if(px>MAXPX)k*=Math.sqrt(MAXPX/px);
    const vp=page.getViewport({scale:k}),c=h("canvas",{width:Math.round(vp.width),height:Math.round(vp.height)});
    const t=p.task=page.render({canvasContext:c.getContext("2d"),viewport:vp});await t.promise;
    if(R!==r||r.scale!==s||!p.near){c.width=0;return}
    p.task=null;if(p.cv){p.cv.width=0;p.cv.remove()}p.cv=c;p.el.prepend(c);p.done=s;
    if(E)overlay(p);
    if(!p.tl){p.tl=h("div",{class:"textLayer"});p.el.append(p.tl);textLayer(p,page,v1).catch(()=>{})}
  }catch(e){if(!e||e.name!=="RenderingCancelledException")console.error(e)}
  finally{if(p.want===s)p.want=0;if(R===r&&p.near&&p.done!==r.scale&&!p.want&&r.scale!==s)render(p)}
}
async function textLayer(p,page,vp){
  const tc=await page.getTextContent();
  await lib.renderTextLayer({textContentSource:tc,container:p.tl,viewport:page.getViewport({scale:R.scale})}).promise;markHits(p);
  for(const a of await page.getAnnotations()){
    if(a.subtype!=="Link"||!(a.url||a.dest))continue;
    const q=vp.convertToViewportRectangle(a.rect),x=Math.min(q[0],q[2])/p.w*100,y=Math.min(q[1],q[3])/p.h*100;
    const l=h("a",{class:"lk",style:`left:${x}%;top:${y}%;width:${Math.abs(q[2]-q[0])/p.w*100}%;height:${Math.abs(q[3]-q[1])/p.h*100}%`});
    if(a.url){l.href=a.url;l.target=AN?"":"_blank";l.setAttribute("aria-label","Abrir "+a.url)}
    else{l.href="#";l.setAttribute("aria-label","Ir a otra parte del documento");l.onclick=e=>{e.preventDefault();goDest(a.dest)}}
    p.el.append(l);
  }
}
async function goDest(d){try{if(typeof d==="string")d=await R.pdf.getDestination(d);if(d)goTo(typeof d[0]==="number"?d[0]+1:await R.pdf.getPageIndex(d[0])+1)}catch(e){toast("Ese enlace no lleva a ninguna página")}}

/* Posición y zoom */
function goTo(n,smooth=true){
  n=Math.min(R.pdf.numPages,Math.max(1,n|0));
  sc.scrollTo({top:P[n].el.offsetTop-8,behavior:smooth&&Math.abs(n-R.cur)<4?"smooth":"auto"});setCur(n);
}
function setCur(n){R.cur=n;const b=$("#rbot .pg");if(b)b.textContent=n+" / "+R.pdf.numPages;$("#rtop").style.setProperty("--p",n/R.pdf.numPages);$("#rmark").classList.toggle("on",shelf[R.id].marks.includes(n))}
function track(){
  if(!R)return;const y=sc.scrollTop+sc.clientHeight*.35;let a=1,b=P.length-1;
  while(a<b){const m=(a+b+1)>>1;P[m].el.offsetTop<=y?a=m:b=m-1}
  if(a!==R.cur)setCur(a);clearTimeout(saveT);saveT=setTimeout(savePos,400);
}
function savePos(){if(!R)return;const d=shelf[R.id];if(!d)return;d.page=R.cur;d.scale=R.fit?0:R.scale;d.t=Date.now();shelfSave()}
sc.addEventListener("scroll",track,{passive:true});
function anchorAt(x,y){ // punto de la hoja que está bajo (x,y) en el visor
  const cy=sc.scrollTop+y;let p=P[R.cur];for(let i=1;i<P.length;i++){if(P[i].el.offsetTop+P[i].el.offsetHeight+12>=cy){p=P[i];break}}
  return {p,fx:(sc.scrollLeft+x-p.el.offsetLeft)/p.el.offsetWidth,fy:(cy-p.el.offsetTop)/p.el.offsetHeight};
}
function setScale(s,x=sc.clientWidth/2,y=sc.clientHeight/2,fit=false,a){
  a=a||anchorAt(x,y);R.fit=fit;R.scale=Math.min(6,Math.max(.25,s));
  box.style.setProperty("--scale-factor",R.scale);for(let i=1;i<P.length;i++)size(P[i]);
  sc.scrollLeft=a.p.el.offsetLeft+a.fx*a.p.el.offsetWidth-x;sc.scrollTop=a.p.el.offsetTop+a.fy*a.p.el.offsetHeight-y;
  for(let i=1;i<P.length;i++)if(P[i].near)render(P[i]);
  clearTimeout(saveT);saveT=setTimeout(savePos,400);
}
let pinch=null;
const two=e=>{const r=sc.getBoundingClientRect(),[a,b]=e.touches;return{x:(a.clientX+b.clientX)/2-r.left,y:(a.clientY+b.clientY)/2-r.top,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1}};
sc.addEventListener("touchstart",e=>{if(E&&cur&&e.touches.length===1)e.preventDefault();if(!R||e.touches.length!==2)return;e.preventDefault();if(E)cancelStroke();const t=two(e);pinch={t0:t,t,a:anchorAt(t.x,t.y),ox:sc.scrollLeft+t.x,oy:sc.scrollTop+t.y,k:1}},{passive:false});
sc.addEventListener("touchmove",e=>{if(!pinch||e.touches.length!==2)return;e.preventDefault();const t=pinch.t=two(e);
  const k=pinch.k=Math.min(6/R.scale,Math.max(.25/R.scale,t.d/pinch.t0.d));
  box.style.transform=`translate(${t.x-pinch.t0.x+pinch.ox*(1-k)}px,${t.y-pinch.t0.y+pinch.oy*(1-k)}px) scale(${k})`},{passive:false});
const endPinch=()=>{if(!pinch)return;const q=pinch;pinch=null;box.style.transform="";let s=R.scale*q.k;const f=fitScale();const fit=Math.abs(s/f-1)<.06;if(fit)s=f;setScale(s,q.t.x,q.t.y,fit,q.a)};
sc.addEventListener("touchend",endPinch);sc.addEventListener("touchcancel",endPinch);
sc.addEventListener("wheel",e=>{if(!R||!e.ctrlKey)return;e.preventDefault();const r=sc.getBoundingClientRect();setScale(R.scale*Math.exp(-e.deltaY/300),e.clientX-r.left,e.clientY-r.top)},{passive:false});
let tapT=0;
sc.addEventListener("click",e=>{
  if(!R||E||e.target.closest("a,button")||String(getSelection()))return;
  const r=sc.getBoundingClientRect();
  if(tapT){clearTimeout(tapT);tapT=0;const f=fitScale();R.scale>f*1.15?setScale(f,e.clientX-r.left,e.clientY-r.top,true):setScale(f*2.2,e.clientX-r.left,e.clientY-r.top);return}
  tapT=setTimeout(()=>{tapT=0;document.body.classList.toggle("calm")},270);
});
new ResizeObserver(()=>{clearTimeout(sc._t);sc._t=setTimeout(()=>{if(R&&R.fit&&!pinch&&sc.clientWidth){const f=fitScale();if(Math.abs(f-R.scale)>.005)setScale(f,0,0,true)}},150)}).observe(sc);
addEventListener("keydown",e=>{if(!R||screen()!=="reader"||/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==="PageDown"||e.key==="ArrowRight")goTo(R.cur+1);if(e.key==="PageUp"||e.key==="ArrowLeft")goTo(R.cur-1)});

/* Marcas y notas */
function flags(p){
  p.el.querySelectorAll(".flag,.noteb").forEach(x=>x.remove());const d=shelf[R.id];
  if(d.marks.includes(p.i))p.el.append(h("i",{class:"flag"}));
  if(d.notes[p.i])p.el.append(h("button",{class:"noteb","aria-label":"Ver nota",on:{click:()=>editNote(p.i)}},icon("note")));
}
function toggleMark(){const d=shelf[R.id],n=R.cur,k=d.marks.indexOf(n);k<0?d.marks.push(n):d.marks.splice(k,1);d.marks.sort((a,b)=>a-b);shelfSave();flags(P[n]);setCur(n);toast(k<0?"Página "+n+" marcada":"Marca quitada")}
async function editNote(n){
  const d=shelf[R.id],t=h("textarea",{rows:5,value:d.notes[n]||"","aria-label":"Nota"});
  const p=sheet(h("h3",null,"Nota en la página "+n),h("p",null,"Solo la ves tú en esta app; no se escribe en el PDF."),t,h("div",{class:"row"},act("Cancelar",null),act("Guardar nota",()=>t.value,"pri")));
  setTimeout(()=>t.focus(),60);const v=await p;if(v==null||!R)return;v.trim()?d.notes[n]=v.trim():delete d.notes[n];shelfSave();flags(P[n]);
}

/* Búsqueda */
async function pageText(i){if(R.text[i]==null){const r=R,t=await (await r.pdf.getPage(i)).getTextContent();r.text[i]=t.items.map(x=>x.str+(x.hasEOL?"\n":"")).join("")}return R?R.text[i]:""}
function markHits(p){if(p.tl&&R)for(const s of p.tl.querySelectorAll("span"))s.classList.toggle("hit",!!R.q&&norm(s.textContent).includes(R.q))}
async function find(){
  const r=R,q=norm($("#q").value.trim()),out=$("#res");R.q=q;P.forEach(p=>p&&markHits(p));$("#q").blur();
  if(!q){out.replaceChildren();return}
  out.textContent="Buscando…";const hits=[];
  for(let i=1;i<=r.pdf.numPages;i++){const t=norm(await pageText(i)).replace(/\s+/g," ");if(R!==r||r.q!==q)return;let c=0,k=t.indexOf(q);while(k>-1){c++;k=t.indexOf(q,k+q.length)}if(c)hits.push([i,c])}
  if(!hits.length){const any=r.text.some(t=>t&&t.trim());out.textContent=any?"Sin resultados.":"Este PDF es una imagen y no tiene texto. Usa «Reconocer texto» en Más opciones.";return}
  const n=hits.reduce((a,x)=>a+x[1],0);
  out.replaceChildren(h("span",{style:"flex:none"},n===1?"1 resultado":n+" resultados"),...hits.map(([i,c])=>h("button",{class:"b",on:{click:()=>goTo(i)}},"Pág. "+i+(c>1?" ("+c+")":""))));
  goTo((hits.find(x=>x[0]>=r.cur)||hits[0])[0]);
}
function toggleFind(){const f=$("#find"),o=f.classList.toggle("open");if(o)$("#q").focus();else{R.q="";P.forEach(p=>p&&markHits(p))}}

/* Panel de páginas, contenido, marcas y notas */
function thumbs(count,draw){ // miniaturas que solo se dibujan al verse
  const g=h("div",{class:"thumbs"}),o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){o.unobserve(e.target);draw(e.target)}}),{root:$("#sheet"),rootMargin:"200px"});
  for(const n of count){const f=h("span",{class:"face"});f.dataset.n=n;g.append(h("button",{on:{click:()=>{closeSheet();goTo(n,false)}}},f,n));o.observe(f)}return g;
}
function panel(tab="p"){
  const body=h("div"),tabs=h("div",{class:"tabs"}),d=shelf[R.id],pdf=R.pdf;
  const face=f=>drawPage(pdf,+f.dataset.n,230).then(c=>f.append(c)).catch(()=>{});
  const draw=async()=>{
    tabs.replaceChildren(...[["p","Páginas"],["c","Contenido"],["m","Marcas"],["n","Notas"]].map(([k,l])=>h("button",{class:"tab"+(k===tab?" on":""),on:{click:()=>{tab=k;draw()}}},l)));
    body.replaceChildren();
    if(tab==="p"){const i=h("input",{type:"number",min:1,max:pdf.numPages,inputMode:"numeric",placeholder:"Ir a la página…","aria-label":"Ir a la página",style:"margin-bottom:14px"});i.onchange=()=>{const n=+i.value;closeSheet();if(n)goTo(n,false)};
      body.append(i,thumbs(Array.from({length:pdf.numPages},(_,k)=>k+1),face))}
    if(tab==="m")body.append(d.marks.length?thumbs(d.marks,face):h("p",null,"Toca la cinta de arriba para marcar la página que estás leyendo."));
    if(tab==="n"){const k=Object.keys(d.notes);body.append(k.length?h("div",{class:"menu"},k.map(n=>h("button",{on:{click:()=>{closeSheet();goTo(+n,false);editNote(+n)}}},icon("note"),h("span",null,"Página "+n,h("small",null,d.notes[n].slice(0,140)))))):h("p",null,"Aún no hay notas en este documento."),h("button",{class:"b",on:{click:()=>{closeSheet();editNote(R.cur)}}},"Escribir nota en la página "+R.cur))}
    if(tab==="c"){const o=await pdf.getOutline();if(tab!=="c")return;const m=h("div",{class:"menu"});
      const add=(l,z)=>l.forEach(x=>{m.append(h("button",{style:`padding-left:${10+z*18}px;font-weight:${z?400:600}`,on:{click:()=>{closeSheet();goDest(x.dest)}}},x.title));z<4&&add(x.items||[],z+1)});
      o&&o.length?(add(o,0),body.append(m)):body.append(h("p",null,"Este PDF no trae tabla de contenido."))}
  };
  sheet(tabs,body);draw();
}

/* Lectura en voz alta */
let S=null;
window.onSpeech=(id,ok)=>{if(!S||id!==S.id)return;if(!ok){toast("Tu teléfono no tiene una voz instalada para leer",4000);sayStop();return}S.k++;sayNext()};
const guessLang=t=>{const c=r=>(t.match(r)||[]).length;return c(/\b(the|and|of|is|to|with|for)\b/gi)>c(/\b(el|la|los|de|que|y|en|para|con|por)\b/gi)?"en-US":"es-CO"};
async function sayStart(){
  S={page:R.cur,k:0,parts:null,rate:store.get("rate",1),id:"",on:true};$("#say").classList.add("open");sayNext();
}
async function sayNext(){
  const s=S,r=R;if(!s||!s.on||!r)return;
  if(!s.parts||s.k>=s.parts.length){
    if(s.parts)s.page++;let t="";
    while(s.page<=r.pdf.numPages){t=(await pageText(s.page)).replace(/-\n/g,"").replace(/\s+/g," ").trim();if(S!==s||R!==r)return;if(t)break;s.page++}
    if(!t){toast(s.parts?"Fin del documento":"No hay texto para leer. Si es un escaneo, usa «Reconocer texto».",4000);sayStop();return}
    s.parts=(t.match(/[^.!?;:]+[.!?;:]*\s*|[.!?;:]+/g)||[t]).flatMap(x=>x.match(/.{1,380}(\s|$)|.{1,380}/g)||[]).filter(x=>/[\p{L}\p{N}]/u.test(x));s.k=0;s.lang=guessLang(t);
    if(!s.parts.length)return sayNext();
    if(r.cur!==s.page)goTo(s.page);
  }
  setIcon($("#splay"),"pause");$("#splay").setAttribute("aria-label","Pausar");$("#srate").textContent=String(s.rate).replace(".",",")+"×";$("#sinfo").textContent="Leyendo página "+s.page;
  s.id="u"+Math.random();const x=s.parts[s.k];
  if(AN)AN.speak(s.id,x,s.lang,s.rate);
  else if(window.speechSynthesis){const u=new SpeechSynthesisUtterance(x),id=s.id;u.lang=s.lang;u.rate=s.rate;u.onend=()=>onSpeech(id,true);speechSynthesis.speak(u)}
}
const hush=()=>{if(AN)AN.hush();else window.speechSynthesis&&speechSynthesis.cancel()};
function sayPause(){if(!S)return;S.on=!S.on;if(S.on)sayNext();else{S.id="";hush();setIcon($("#splay"),"play");$("#splay").setAttribute("aria-label","Seguir");$("#sinfo").textContent="En pausa, página "+S.page}}
function sayStop(){if(!S)return;S=null;hush();$("#say").classList.remove("open")}
$("#srate").onclick=()=>{const l=[.8,1,1.25,1.5,2];S.rate=l[(l.indexOf(S.rate)+1)%l.length];store.set("rate",S.rate);$("#srate").textContent=String(S.rate).replace(".",",")+"×";if(S.on){S.id="";hush();sayNext()}};
$("#splay").onclick=sayPause;$("#sstop").onclick=sayStop;
