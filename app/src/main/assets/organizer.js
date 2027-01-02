"use strict";
/* Organizar, unir y dividir. O.src: documentos; O.list: páginas {s,n,rot} o {blank} */
let O=null;
/* s.read() vuelve a leer el archivo cuando hace falta: así no se guarda otra copia completa en memoria */
async function addSource(read,name,file,k){
  const pdf=await loadPdf(await read());try{await mayEdit(pdf,lib.PermissionFlag.ASSEMBLE)}catch(e){pdf.destroy();throw e}
  const s={read,pdf,name,file,k:k||shotKey(),saved:!!k};O.src.push(s);if(!k)for(let n=1;n<=pdf.numPages;n++)O.list.push({s,n,rot:0});
}
async function startOrganize(draft){
  const r=R;
  if(!draft){const d=await idb.get("drafts","org:"+r.id);if(R!==r||O)return;if(d&&d.list){const v=await askDraft("páginas sin guardar de este PDF");if(!v||R!==r)return;if(v==="yes")draft=d;else dropDraft("org:"+r.id)}}
  O={src:[],list:[],sel:new Set(),name:r.name,from:"reader",dirty:false};
  const ok=await guard("Abriendo páginas…",async()=>{const pdf=r.pdf;await mayEdit(pdf,lib.PermissionFlag.ASSEMBLE);const s={read:()=>host.bytes(r.id),pdf,name:r.name,keep:true};O.src.push(s);
    if(draft){O.list=draftList(draft,await draftSources(draft,[s]));O.dirty=true}else for(let n=1;n<=pdf.numPages;n++)O.list.push({s,n,rot:0});return 1});
  if(!ok){O=null;return}sayStop();$("#otitle").textContent="Organizar páginas";show("organizer");$("#oscroll").scrollTop=0;drawOrg();
}
/* Borrador del orden. Los PDF añadidos desde el teléfono se guardan una sola vez (mf:clave), porque su permiso se pierde al cerrar la app */
const orgKey=()=>O.from==="reader"&&R?"org:"+R.id:"merge";
function draftOrg(){clearTimeout(draftOrg.t);const o=O;draftOrg.t=setTimeout(()=>{if(O===o&&O&&O.dirty)saveOrgDraft()},400)}
async function saveOrgDraft(){
  clearTimeout(draftOrg.t);const o=O,k=orgKey();if(!o.list.length)return true;
  for(const s of o.src)if(s.file&&!s.saved){if(await idb.set("drafts","mf:"+s.k,s.file)===undefined)return noRoom();s.saved=true}
  if(O!==o)return false;return putDraft(k,{name:o.name,later:o.later,src:o.src.map(s=>s.file?s.k:null),names:o.src.map(s=>s.name),ids:o.src.map(s=>s.id||null),list:o.list.map(x=>x.blank?{blank:true}:{s:o.src.indexOf(x.s),n:x.n,rot:x.rot})});
}
/* Vuelve a abrir los PDF añadidos de un borrador */
async function draftSources(d,at=[]){
  for(const[i,k]of(d.src||[]).entries()){const id=d.ids&&d.ids[i];if(!k&&!id)continue;
    try{const f=k&&await idb.get("drafts","mf:"+k);if(k&&!f)throw nice("no está");await addSource(k?async()=>new Uint8Array(await f.arrayBuffer()):()=>host.bytes(id),d.names[i],f,k||shotKey());at[i]=O.src.at(-1);if(id)at[i].id=id}catch(e){console.error(e);at[i]=null;toast("«"+title(d.names[i])+"» no se pudo recuperar",4000)}}
  return at;
}
const draftList=(d,at)=>d.list.filter(x=>x.blank||at[x.s||0]).map(x=>x.blank?{blank:true,rot:0}:{s:at[x.s||0],n:x.n,rot:x.rot});
async function resumeMerge(d){
  O={src:[],list:[],sel:new Set(),name:d.name,from:"home",dirty:true,merge:true};
  const ok=await guard("Recuperando los PDF…",async()=>{O.list=draftList(d,await draftSources(d));return 1});if(!O)return;
  if(!ok||!O.src.length){O=null;dropDraft("merge");toast("Los PDF que ibas a unir ya no están",4000);return}showMerge();
}
function showMerge(){$("#otitle").textContent="Unir PDF";show("organizer");$("#oscroll").scrollTop=0;bars();drawOrg()}
async function startMerge(){
  const d=await idb.get("drafts","merge");if(C||E||O||R||jobs.length||sheetOpen())return;
  if(d&&d.list&&d.list.length){const v=await askDraft("unos PDF sin terminar de unir");if(!v||O)return;if(v==="yes"){resumeMerge(d);return}await dropDraft("merge")}
  const files=await pickFiles("application/pdf,.pdf");if(files.length)mergeFiles(files);
}
/* files: archivos del teléfono, o {id,name} del estante */
async function mergeFiles(files){
  if(O||C||E||jobs.length)return;
  O={src:[],list:[],sel:new Set(),name:baseName(files[0].name)+" (unido).pdf",from:"home",dirty:true,merge:true};await addFiles(files);
  if(!O||!O.list.length){O=null;return}showMerge();draftOrg();
  if(O.src.length===1)toast("Añade otro PDF con el botón de abajo",3500);
}
async function addFiles(files){
  const src=[...O.src],list=[...O.list];
  const ok=await guard("Añadiendo PDF…",async say=>{for(const f of files){say.check();try{if(f.id){await addSource(()=>host.bytes(f.id),f.name);O.src.at(-1).id=f.id}else await addSource(async()=>new Uint8Array(await f.arrayBuffer()),f.name,f)}catch(e){console.error(e);toast(f.name+": "+(e.nice||"no se pudo abrir"),4000)}}return 1},"",true);
  // Al cancelar no entra ninguno, en vez de entrar solo una parte
  if(!ok&&O){O.src.filter(s=>!src.includes(s)).forEach(s=>s.pdf.destroy());O.src=src;O.list=list}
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
    ibtn("list","Mover a…",moveTo),ibtn("cut","Extraer",extract),ibtn("trash","Borrar",()=>{if(O.sel.size===O.list.length){toast("Debe quedar al menos una página");return}const o=O,old=O.list;O.list=O.list.filter(x=>!O.sel.has(x));O.sel.clear();chg();drawOrg();const n=old.length-O.list.length;toast(n===1?"1 página borrada de la copia":n+" páginas borradas de la copia",7000,["Deshacer",()=>{if(O!==o)return;O.list=putBack(O.list,old);chg();drawOrg()}])})];
  b.forEach(x=>x.disabled=!n);
  $("#oacts").replaceChildren(ibtn("pages",n===O.list.length?"Ninguna":"Todas",()=>{n===O.list.length?O.sel.clear():O.list.forEach(x=>O.sel.add(x));mark()}),...b,ibtn("plus","En blanco",()=>{const i=n?O.list.reduce((a,x,k)=>O.sel.has(x)?k:a,0):O.list.length-1;O.list.splice(i+1,0,{blank:true,rot:0});chg();drawOrg();toast("Página en blanco añadida en la posición "+(i+2))}));
}
/* Devuelve a su sitio lo que falta de old, sin tocar lo que se hizo después */
function putBack(now,old){const l=[...now];old.forEach((x,i)=>{if(!l.includes(x))l.splice(i?l.indexOf(old[i-1])+1:0,0,x)});return l}
const chg=()=>{O.dirty=true;$("#osave").disabled=false;draftOrg()};
async function moveTo(){
  const max=O.list.length-O.sel.size+1,v=await askText("Mover páginas",`¿En qué posición quieres ponerlas? (1 a ${max})`,"","Mover","number",x=>+x>=1&&+x<=max?"":`Escribe un número de 1 a ${max}`);const n=parseInt(v,10);if(!n||!O)return;
  const m=O.list.filter(x=>O.sel.has(x)),r=O.list.filter(x=>!O.sel.has(x));r.splice(n-1,0,...m);O.list=r;chg();drawOrg();
}
async function addMore(){const f=await pickFiles("application/pdf,.pdf");if(!f.length||!O)return;const n=O.list.length;await addFiles(f);if(!O)return;if(O.list.length>n)chg();drawOrg()}
sortable($("#ogrid"),$("#oscroll"),()=>{O.list=[...$("#ogrid").children].filter(c=>c._it).map(c=>c._it);chg();drawOrg()});
async function assemble(list,name,extract){
  return guard("Armando el PDF…",async say=>{
    const L=await pdfLib(),T=pdfTools(L),src=O.src.filter(s=>list.some(x=>x.s===s)),notes=[];let out;
    const docs=new Map();let total=0;
    for(const s of src){const b=await s.read();total+=b.length;say.check();if(isSigned(b)&&!notes.sign){if(!(await unbusy(()=>ask("Hay una firma digital","La copia perderá la validez de esa firma. El original no cambia.","Seguir"))))throw STOP;notes.sign=true}
      const d=await loadForEdit(b,s.pdf);docs.set(s,d);if(s.keep&&filled()){await T.fill(d,R.fill);notes.push("Incluye lo que llenaste en el formulario.")}T.unclaim(d);
      for(const x of list)if(x.s===s&&x.rot){const p=d.getPage(x.n-1);p.setRotation(L.degrees((p.getRotation().angle+x.rot)%360))}}
    // Una página en blanco toma el tamaño de la anterior tal como se ve
    const size=at=>{for(let i=at;i>=0;i--){const x=list[i];if(x.blank)continue;const p=docs.get(x.s).getPage(x.n-1),z=p.getSize();return p.getRotation().angle%180?[z.height,z.width]:[z.width,z.height]}return[612,792]};
    const blanks=list.map((x,i)=>x.blank&&size(i));
    if(src.length<=1){ // un solo documento: se reordena dentro de él y conserva índice, campos y adjuntos
      out=src.length?docs.get(src[0]):await L.PDFDocument.create();const tr=T.keepPages(out,list.filter(x=>!x.blank).map(x=>x.n-1),{extract});
      list.forEach((x,i)=>x.blank&&T.blank(out,tr,i,blanks[i]));T.relabel(out,tr);T.sweep(out,tr.dead);
      if(tr.lost.includes("adjuntos"))notes.push("No lleva los archivos adjuntos del original.");else if(tr.dead.size&&T.files(out).length)notes.push("Conserva los archivos adjuntos del original.");
      if(tr.lost.includes("etiquetas"))notes.push("No lleva las etiquetas de accesibilidad del original.");
      if(tr.lost.includes("resto"))notes.push("No se pudo revisar por completo: podría conservar imágenes de las páginas que quitaste.");
    }else{
      const parts=src.map(s=>({s,doc:docs.get(s),name:title(s.name),keep:list.filter(x=>x.s===s).map(x=>x.n-1)})),pos=new Map();
      out=await T.merge(parts,list.map((x,i)=>{if(x.blank)return{blank:true,z:blanks[i]};const part=parts.find(p=>p.s===x.s),i2=pos.get(part)||0;pos.set(part,i2+1);return{part,i:i2}}),o=>o.z);
      notes.push("Cada PDF quedó con su nombre en la tabla de contenido.");
    }
    const lock=src.find(s=>s.pdf._pw);
    // Si varios autores pusieron límites, valen los más estrictos
    let rules=null;for(const s of src){const r=!s.pdf._pw&&await authorRules(s.pdf);if(!r)continue;if(!rules){rules=r;continue}for(const k in r)rules[k]=k==="printing"?(!r[k]||!rules[k]?false:r[k]==="lowResolution"?r[k]:rules[k]):rules[k]&&r[k]}
    if(lock){await lockDoc(L,out,lock.pdf._pw,rules||undefined);notes.push("Quedó protegido con la contraseña de «"+title(lock.name)+"».")}else if(rules)await lockDoc(L,out,"",rules);
    await say("Guardando…");return deliver(await(total>HEAVY?savePieces(L,out):saveDoc(out)),name,notes.join(" "),lock&&lock.pdf._pw);
  },"No se pudo armar el PDF. Tus archivos originales no cambiaron.",true);
}
async function extract(){delivered(await assemble(O.list.filter(x=>O.sel.has(x)),copyName(O.name,"extracto"),true))}
async function saveOrg(){
  let name=O.merge?baseName(O.name):baseName(copyName(O.name,"organizado"));name=await askText("Guardar copia","Tus archivos originales no cambian.",name,"Guardar","text",v=>v.trim()?"":"Escribe un nombre");if(!name||!O)return;
  const r=await assemble(O.list,baseName(name.trim())+".pdf");if(r){endOrg();delivered(r)}
}
function closeOrg(keep){clearTimeout(draftOrg.t);if(!keep)dropDraft(orgKey());O.src.forEach(s=>!s.keep&&s.pdf.destroy());O=null;oio&&oio.disconnect();$("#ogrid").replaceChildren()}
function endOrg(keep){const f=O.from;closeOrg(keep);if(f==="reader"&&R){show("reader");bars()}else goHome()}
async function leaveOrg(){const v=await canLeave();if(v&&O)endOrg(v==="later")}
