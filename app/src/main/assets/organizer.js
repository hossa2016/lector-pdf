"use strict";
/* Organizar, unir y dividir. O.src: documentos; O.list: páginas {s,n,rot} o {blank} */
let O=null;
async function addSource(bytes,name){
  const pdf=await loadPdf(bytes);await mayEdit(pdf,lib.PermissionFlag.ASSEMBLE);const s={bytes,pdf,name};O.src.push(s);
  for(let n=1;n<=pdf.numPages;n++)O.list.push({s,n,rot:0});
}
async function startOrganize(){
  const r=R;O={src:[],list:[],sel:new Set(),name:r.name,from:"reader",dirty:false};
  const ok=await guard("Abriendo páginas…",async()=>{const pdf=r.pdf;await mayEdit(pdf,lib.PermissionFlag.ASSEMBLE);const s={bytes:await host.bytes(r.id),pdf,name:r.name,keep:true};O.src.push(s);for(let n=1;n<=pdf.numPages;n++)O.list.push({s,n,rot:0});return 1});
  if(!ok){O=null;return}sayStop();$("#otitle").textContent="Organizar páginas";show("organizer");drawOrg();
}
async function startMerge(){
  const files=await pickFiles("application/pdf,.pdf");if(!files.length)return;
  O={src:[],list:[],sel:new Set(),name:baseName(files[0].name)+" (unido).pdf",from:"home",dirty:true,merge:true};await addFiles(files);
  if(!O.list.length){O=null;return}$("#otitle").textContent="Unir PDF";show("organizer");bars();drawOrg();
  if(files.length===1)toast("Añade otro PDF con el botón de abajo",3500);
}
async function addFiles(files){
  await guard("Añadiendo PDF…",async()=>{for(const f of files){try{await addSource(new Uint8Array(await f.arrayBuffer()),f.name)}catch(e){console.error(e);toast(e.nice||"No se pudo abrir "+f.name,4000)}}});
}
let oio=null;
function drawOrg(){
  oio&&oio.disconnect();oio=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){oio.unobserve(e.target);face(e.target)}}),{root:$("#oscroll"),rootMargin:"300px"});
  $("#ogrid").replaceChildren(...O.list.map((it,i)=>{const f=h("button",{class:"face","aria-label":"Página "+(i+1),on:{click:()=>{O.sel.has(it)?O.sel.delete(it):O.sel.add(it);mark()}}});f._it=it;
    const c=h("div",{class:"cell"},f,h("div",{class:"cap"},h("span",{class:"n"},i+1),h("span",{class:"grip","aria-label":"Arrastrar para ordenar"},icon("grip"))));c._it=it;oio.observe(f);return c}),h("button",{class:"add",on:{click:addMore}},icon("plus"),"Añadir PDF"));mark();
}
async function face(f){
  const it=f._it;if(!it.cv)it.cv=it.blank?h("canvas",{width:120,height:170}):await drawPage(it.s.pdf,it.n,240).catch(()=>h("canvas",{width:120,height:170}));
  it.cv.style.transform=it.rot?`rotate(${it.rot}deg)${it.rot%180?" scale(.72)":""}`:"";f.replaceChildren(it.cv);
}
function mark(){
  const n=O.sel.size;[...$("#ogrid").children].forEach(c=>{if(c._it){c.classList.toggle("on",O.sel.has(c._it));c.firstChild.setAttribute("aria-pressed",O.sel.has(c._it))}});
  $("#osave").disabled=!O.dirty||!O.list.length;
  const b=[ibtn("rotate","Girar",()=>{O.sel.forEach(it=>it.rot=(it.rot+90)%360);chg();document.querySelectorAll("#ogrid .face").forEach(f=>O.sel.has(f._it)&&f.firstChild&&face(f))}),
    ibtn("list","Mover a…",moveTo),ibtn("cut","Extraer",extract),ibtn("trash","Borrar",()=>{if(O.sel.size===O.list.length){toast("Debe quedar al menos una página");return}const old=O.list;O.list=O.list.filter(x=>!O.sel.has(x));O.sel.clear();chg();drawOrg();toast((old.length-O.list.length)+" pág. fuera de la copia")})];
  b.forEach(x=>x.disabled=!n);
  $("#oacts").replaceChildren(ibtn("pages",n===O.list.length?"Ninguna":"Todas",()=>{n===O.list.length?O.sel.clear():O.list.forEach(x=>O.sel.add(x));mark()}),...b,ibtn("plus","En blanco",()=>{const i=n?O.list.reduce((a,x,k)=>O.sel.has(x)?k:a,0):O.list.length-1;O.list.splice(i+1,0,{blank:true,rot:0});chg();drawOrg();toast("Página en blanco añadida en la posición "+(i+2))}));
}
const chg=()=>{O.dirty=true;$("#osave").disabled=false};
async function moveTo(){
  const v=await askText("Mover páginas",`¿En qué posición quieres ponerlas? (1 a ${O.list.length-O.sel.size+1})`,"","Mover","number");const n=parseInt(v,10);if(!n||!O)return;
  const m=O.list.filter(x=>O.sel.has(x)),r=O.list.filter(x=>!O.sel.has(x));r.splice(Math.min(r.length,Math.max(0,n-1)),0,...m);O.list=r;chg();drawOrg();
}
async function addMore(){const f=await pickFiles("application/pdf,.pdf");if(!f.length||!O)return;const n=O.list.length;await addFiles(f);if(O.list.length>n)chg();drawOrg()}
sortable($("#ogrid"),$("#oscroll"),()=>{O.list=[...$("#ogrid").children].filter(c=>c._it).map(c=>c._it);chg();drawOrg()});
async function assemble(list,name,note){
  return guard("Armando el PDF…",async say=>{
    const L=await pdfLib(),out=await L.PDFDocument.create(),got=new Map();
    for(const s of O.src){const w=list.filter(x=>x.s===s);if(!w.length)continue;const d=await loadForEdit(s.bytes,s.pdf._pw);const c=await out.copyPages(d,w.map(x=>x.n-1));w.forEach((x,i)=>got.set(x,c[i]))}
    let last=[595.28,841.89];
    for(const it of list){if(it.blank){out.addPage(last);continue}const p=out.addPage(got.get(it));if(it.rot)p.setRotation(L.degrees((p.getRotation().angle+it.rot)%360));const z=p.getSize(),t=p.getRotation().angle%180;last=t?[z.height,z.width]:[z.width,z.height]}
    const pw=O.src.map(s=>s.pdf._pw).find(Boolean);if(pw)out.encrypt({userPassword:pw,ownerPassword:pw});
    await say("Guardando…");return deliver(await out.save(),name,pw?"Quedó protegido con la contraseña del PDF original.":note);
  },"No se pudo armar el PDF. Tus archivos originales no cambiaron.");
}
async function extract(){const r=await assemble(O.list.filter(x=>O.sel.has(x)),baseName(O.name)+" (extracto).pdf");delivered(r)}
async function saveOrg(){
  let name=baseName(O.name)+(O.merge?"":" (organizado)");name=await askText("Guardar copia","Tus archivos originales no cambian.",name,"Guardar");if(!name||!O)return;
  const r=await assemble(O.list,baseName(name)+".pdf");if(r){endOrg();delivered(r)}
}
function endOrg(){const f=O.from;O.src.forEach(s=>!s.keep&&s.pdf.destroy());O=null;oio&&oio.disconnect();$("#ogrid").replaceChildren();if(f==="reader"&&R)show("reader");else goHome()}
async function leaveOrg(){if(O.dirty&&!(await ask("¿Salir sin guardar?","Se perderá el orden y los cambios de páginas.","Salir sin guardar","bad")))return;endOrg()}
