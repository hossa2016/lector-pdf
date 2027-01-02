"use strict";
const $=s=>document.querySelector(s);
const AN=window.Android;
const lib=window.pdfjsLib;
if(lib)lib.GlobalWorkerOptions.workerSrc="pdf.worker.min.js";

function h(tag,props,...kids){
  const e=document.createElement(tag);
  for(const k in props||{}){const v=props[k];
    if(k==="on")for(const n in v)e.addEventListener(n,v[n]);
    else if(k==="class")e.className=v;
    else if(k==="style")e.style.cssText=v;
    else if(k in e&&k!=="list")e[k]=v;else e.setAttribute(k,v);}
  for(const c of kids.flat())if(c!=null&&c!==false)e.append(c);
  return e;
}
const IC={file:"M6 3h8l4 4v14H6zM14 3v4h4",next:"M6 9l6 6 6-6",prev:"M6 15l6-6 6 6",info:"M12 4a8 8 0 100 16 8 8 0 000-16M12 11v5M12 8v.01",back:"M15 5l-7 7 7 7",x:"M6 6l12 12M18 6L6 18",search:"M11 5a6 6 0 100 12 6 6 0 000-12M20 20l-4.6-4.6",mark:"M7 4h10v16l-5-4-5 4z",more:"M12 5.5v.01M12 12v.01M12 18.5v.01",
open:"M4 19V6h6l2 2h8v11zM12 11v5M9.5 13.5h5",images:"M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9v.01",scan:"M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5",merge:"M5 4h8v10H5zM11 10h8v10h-8v-6",
undo:"M9 7L4 12l5 5M4 12h10a5 5 0 010 10",redo:"M15 7l5 5-5 5M20 12H10a5 5 0 000 10",
hl:"M9 14l7-9 4 3-7 9-4 1zM4 20h9",pen:"M5 19l1-4L16 5l3 3L9 18z",text:"M5 7V5h14v2M12 5v14M9 19h6",sign:"M4 17c3 0 4-11 7-11s-3 11 0 11 2-4 4-4 1 3 5 3M4 21h16",cover:"M5 6h14v9H5zM8 19h8",
share:"M12 15V4M8 8l4-4 4 4M5 13v7h14v-7",save:"M12 4v11M8 11l4 4 4-4M5 19h14",print:"M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z",trash:"M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",rotate:"M19 12a7 7 0 11-2-5M19 4v4h-4",
pages:"M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",list:"M5 6h14M5 12h14M5 18h9",sound:"M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11",eye:"M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 10a2 2 0 100 4 2 2 0 000-4",
play:"M8 5l11 7-11 7z",pause:"M8 5v14M16 5v14",note:"M5 4h14v11l-5 5H5zM14 20v-5h5",lock:"M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",water:"M12 4c4 5 5 7 5 9.500a5 5 0 01-10 0C7 11 8 9 12 4z",num:"M9 5L7 19M17 5l-2 14M5 9.500h15M4 14.500h15",
ocr:"M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8.500 16l3.500-8 3.500 8M9.700 13.500h4.600",shrink:"M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",full:"M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",star:"M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500L12 16.300 7 19l1.100-5.500L4 9.700 9.600 9z",
plus:"M12 5v14M5 12h14",grip:"M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01",cam:"M4 8h4l1.500-3h5L16 8h4v11H4zM12 10a3.500 3.500 0 100 7 3.500 3.500 0 000-7",crop:"M7 3v14h14M3 7h14v14",check:"M5 12l5 5 9-10",form:"M5 4h14v16H5zM8 8h3v3H8zM13.500 9.500H16M8 14h3v3H8zM13.500 15.500H16",sort:"M8 5v14M5 16l3 3 3-3M14 7h6M14 12h4.500M14 17h3",clock:"M12 4a8 8 0 100 16 8 8 0 000-16M12 8v4l3 2",lines:"M5 7h14M5 12h14M5 17h14",cut:"M4 12h16M8 6l-3-2M16 6l3-2M8 18l-3 2M16 18l3 2",};
function icon(n){
  const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("class","i");s.setAttribute("aria-hidden","true");
  const p=document.createElementNS(s.namespaceURI,"path");p.setAttribute("d",IC[n]);
  if(n==="more"||n==="grip")p.setAttribute("stroke-width","3");s.append(p);return s;
}
const setIcon=(el,n)=>{el.replaceChildren(icon(n))};
const ibtn=(ic,label,fn)=>h("button",{on:{click:fn}},icon(ic),h("span",null,label));

const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
/* Aviso breve; con acción (por ejemplo «Deshacer») se puede tocar */
const toast=(t,ms=2600,action)=>{const m=$("#msg");m.replaceChildren(t);
  if(action)m.append(h("button",{on:{click:()=>{m.classList.remove("show");action[1]()}}},action[0]));
  // Nunca encima de lo que se está usando: con una ventana abierta va arriba; al editar o recortar, bajo la barra superior
  const top=$("#veil").classList.contains("open");m.classList.toggle("up",top||["#say","#pick","#fill"].some(x=>$(x).classList.contains("open")));m.classList.toggle("mid",!top&&(document.body.classList.contains("editing")||screen()==="crop"));m.classList.toggle("act",!!action);
  m.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>m.classList.remove("show"),action?7000:ms)};
/* Registro local de fallos, para poder contarlos: sin nombres de documentos ni contenido */
function logErr(e){const m=String(e&&e.stack||e&&e.message||e).replace(/«[^»]*»/g,"«…»").replace(/[^\s\/()]+\.pdf/gi,"….pdf").slice(0,400),l=store.get("log",[]);l.push({t:Date.now(),m});store.set("log",l.slice(-30))}
addEventListener("error",e=>logErr(e.error||e.message));addEventListener("unhandledrejection",e=>logErr(e.reason));
const tick=()=>new Promise(r=>setTimeout(r,0));

/* Tareas largas: una capa de espera, con botón para cancelar cuando se puede.
   Mientras haya una en marcha, abrir otro PDF espera su turno */
const jobs=[];let pending=null;
const STOP=Object.assign(new Error("cancelado"),{nice:"Cancelado",stop:true});
function drawBusy(){
  const j=jobs.at(-1),on=!!j&&!j.hidden,was=drawBusy.on;drawBusy.on=on;$("#busy").classList.toggle("open",on);if(j){$("#busyt").textContent=j.stop?"Cancelando…":j.text;$("#bcancel").style.display=j.can&&!j.stop?"":"none"}
  if(on===!!was)return;
  // Mientras se espera, el teclado y TalkBack tampoco llegan a lo de atrás
  document.querySelectorAll(".screen").forEach(s=>s.inert=on||sheetOpen());
  if(on){drawBusy.back=document.activeElement;(j.can?$("#bcancel"):$("#busy")).focus({preventScroll:true})}else if(!sheetOpen()&&drawBusy.back&&drawBusy.back.isConnected)drawBusy.back.focus({preventScroll:true});
}
/* Al empezar a guardar ya no se puede cancelar: así «Cancelado» nunca deja una copia hecha */
function pastStop(){const j=jobs.at(-1);if(!j)return;if(j.stop)throw STOP;j.can=false;drawBusy()}
function cancelJob(){const j=jobs.at(-1);if(!j||!j.can||j.stop)return;j.stop=true;drawBusy();j.abort.forEach(f=>f())}
async function busy(text,fn,can){
  const j={text,can,abort:[]};jobs.push(j);drawBusy();await tick();
  const say=async t=>{if(j.stop)throw STOP;j.text=t;drawBusy();await tick();if(j.stop)throw STOP};
  say.onStop=f=>j.abort.push(f);say.check=()=>{if(j.stop)throw STOP};
  try{const r=await fn(say);if(j.stop&&can)throw STOP;return r}
  finally{jobs.splice(jobs.indexOf(j),1);drawBusy();later()}
}
/* Pregunta algo en mitad de una tarea: la capa de espera se aparta mientras tanto */
async function unbusy(fn){const j=jobs.at(-1);if(j){j.hidden=true;drawBusy()}try{return await fn()}finally{if(j){j.hidden=false;drawBusy()}}}
function later(){if(pending)setTimeout(()=>{if(!pending||jobs.length||sheetOpen()&&sheet.dirty)return;const p=pending;pending=null;openDoc(...p)},120)}
/* Ejecuta una tarea y convierte cualquier fallo en un aviso claro */
async function guard(text,fn,fail,can){
  try{return await busy(text,fn,can)}catch(e){if(!e||!e.stop)console.error(e);if(e&&!e.nice)logErr(e);toast(e&&e.nice||fail||"No se pudo completar. Inténtalo de nuevo.",4000);return null}
}
const title=n=>baseName(n).replace(/_+/g," ").trim();
const nice=m=>Object.assign(new Error(m),{nice:m});
const SNAME={home:"Inicio",reader:"Lector",creator:"PDF con imágenes",crop:"Ajustar imagen",organizer:"Organizar páginas",plain:"Solo texto"};
/* Al cambiar de pantalla el foco pasa a ella: así TalkBack dice dónde estás */
const show=s=>{const same=screen()===s;document.body.dataset.screen=s;if(same)return;const e=$("#"+s);e.tabIndex=-1;e.setAttribute("role","region");e.setAttribute("aria-label",SNAME[s]);if(!sheetOpen())e.focus({preventScroll:true})};
const screen=()=>document.body.dataset.screen;

/* Hojas inferiores */
let sheetDone=null,shutAt=-1e9;
const sheetOpen=()=>$("#veil").classList.contains("open");
const reduced=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
function closeSheet(v){
  if(!sheetOpen())return;$("#veil").classList.remove("open");$("#sheet").replaceChildren();$("#sheet").className="";sheet.dirty=sheet.warned=false;
  clearTimeout(dismiss.t);document.querySelectorAll(".screen").forEach(s=>s.inert=!!drawBusy.on);if(window.event&&window.event.type==="click")shutAt=performance.now();
  const d=sheetDone,b=sheet.back;sheetDone=null;sheet.back=null;if(b&&b.isConnected&&!sheet.swap)b.focus({preventScroll:true});d&&d(v);later();
}
function sheet(...kids){
  const from=sheetOpen()?sheet.back:document.activeElement;$("#msg").classList.remove("show");sheet.swap=true;closeSheet();sheet.swap=false;
  const s=$("#sheet"),v=$("#veil"),t=kids.flat().filter(Boolean);s.replaceChildren(...t);s.scrollTop=0;v.classList.add("open");sheet.at=performance.now();sheet.dirty=false;sheet.back=from;
  const hd=s.querySelector("h3");if(hd){hd.id="sheett";s.setAttribute("aria-labelledby","sheett");s.removeAttribute("aria-label")}else{s.removeAttribute("aria-labelledby");s.setAttribute("aria-label","Opciones")}
  document.querySelectorAll(".screen").forEach(x=>x.inert=true);s.focus({preventScroll:true});
  // El toque que abrió la hoja no debe contar también como toque dentro de ella
  s.style.pointerEvents="none";clearTimeout(sheet.t);sheet.t=setTimeout(()=>s.style.pointerEvents="",300);
  return new Promise(r=>sheetDone=r);
}
/* Salir tocando fuera o con Atrás. Si hay algo escrito, no se borra a la primera */
function dismiss(){
  if(performance.now()-sheet.at<320)return;
  if(sheet.dirty&&!sheet.warned){sheet.warned=true;toast("Tienes algo sin guardar. Repite para salir y descartarlo.",3500);clearTimeout(dismiss.t);dismiss.t=setTimeout(()=>sheet.warned=false,3500);return}
  closeSheet();
}
$("#veil").addEventListener("click",e=>{if(e.target===$("#veil"))dismiss()});
$("#sheet").addEventListener("input",e=>{const t=e.target;if((t.tagName==="TEXTAREA"||t.type==="text")&&!("free"in t.dataset)){clearTimeout(dismiss.t);sheet.warned=false;sheet.dirty=true}});
addEventListener("keydown",e=>{if(e.key==="Escape"&&sheetOpen()){e.preventDefault();dismiss()}});
// Con el teclado abierto queda poco alto: el campo donde se escribe siempre a la vista
addEventListener("resize",()=>{const e=document.activeElement;if(sheetOpen()&&/INPUT|TEXTAREA/.test(e.tagName))setTimeout(()=>e.scrollIntoView({block:"nearest"}),60)});
// Un doble toque sobre una opción no debe pulsar lo que queda detrás al cerrarse la hoja
document.addEventListener("click",e=>{if(performance.now()-shutAt<260&&e.isTrusted&&!e.target.closest("#sheet,#msg")){e.stopPropagation();e.preventDefault()}},true);
const act=(label,val,cls)=>h("button",{class:"b "+(cls||""),on:{click:()=>closeSheet(typeof val==="function"?val():val)}},label);
const ask=(title,text,yes,cls)=>sheet(h("h3",null,title),h("p",null,text),h("div",{class:"row"},act("Cancelar",false),act(yes,true,cls||"pri")));
/* check(valor) devuelve el motivo si no sirve; la hoja sigue abierta */
function askText(title,text,value,yes,type,check){
  const i=h("input",{type:type||"text",value:value||"",autocomplete:"off","aria-label":title}),err=h("p",{class:"err",role:"alert"});
  const go=()=>{const m=check&&check(i.value);if(m){err.textContent=m;i.focus();return}closeSheet(i.value)};
  i.addEventListener("keydown",e=>{if(e.key==="Enter")go()});
  const p=sheet(h("h3",null,title),text&&h("p",null,text),i,err,h("div",{class:"row"},act("Cancelar",null),h("button",{class:"b pri",on:{click:go}},yes||"Aceptar")));
  setTimeout(()=>i.focus(),60);return p;
}
function menu(title,items){
  // Un texto suelto es el título de un grupo; {row:[…]} es una fila de botones grandes
  return sheet(title&&h("h3",null,title),h("div",{class:"menu"},items.filter(Boolean).map(it=>typeof it==="string"?h("h4",null,it):it.row?h("div",{class:"big"},it.row.filter(Boolean).map(([ic,label,fn])=>h("button",{on:{click:()=>{closeSheet();fn()}}},icon(ic),h("span",null,label)))):(([ic,label,fn,small,cls])=>
    h("button",{class:cls||"",on:{click:()=>{closeSheet();fn()}}},icon(ic),h("span",null,label,small&&h("small",null,small))))(it))));
}
function chips(opts,val,fn){
  const box=h("div",{class:"chips"});
  const draw=()=>box.replaceChildren(...opts.map(([v,l])=>h("button",{class:"chip"+(v===val?" on":""),"aria-pressed":v===val,on:{click:()=>{val=v;draw();fn(v)}}},l)));
  draw();return box;
}

const check=(label,on,fn)=>{const i=h("input",{type:"checkbox",checked:!!on,on:{change:()=>fn(i.checked)}});return h("label",{class:"chk"},i,label)};

/* Archivos: en Android los guarda la app; en un navegador quedan en memoria */
const mem=new Map();
function b64(u8){let s="";for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)}
const cleanName=n=>{n=(n||"documento").replace(/[\\/:*?"<>|\u0000-\u001f]+/g," ").trim()||"documento";const x=(n.match(/\.(pdf|jpg)$/i)||[""])[0];return n.slice(0,n.length-x.length).slice(0,110).trim()+x};
const baseName=n=>(n||"documento").replace(/\.pdf$/i,"");
/* «Contrato (editado)» y, la siguiente vez, «Contrato (editado 2)» */
function copyName(name,tag){const b=baseName(name),m=b.match(new RegExp("^(.*) \\("+tag+"(?: (\\d+))?\\)$"));return cleanName((m?m[1]:b.slice(0,85))+" ("+tag+(m?" "+((+m[2]||1)+1):"")+").pdf")}

/* Base de datos local para lo pesado: portadas y borradores */
const idb={
  open(){return this.p||(this.p=new Promise((ok,no)=>{const r=indexedDB.open("lector",1);r.onupgradeneeded=()=>{r.result.createObjectStore("thumbs");r.result.createObjectStore("drafts")};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}))},
  async run(s,m,f){try{const d=await this.open();return await new Promise((ok,no)=>{const t=d.transaction(s,m),q=f(t.objectStore(s));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})}catch(e){console.warn("base local",e);return undefined}},
  get(s,k){return this.run(s,"readonly",o=>o.get(k))},set(s,k,v){return this.run(s,"readwrite",o=>o.put(v,k))},del(s,k){return this.run(s,"readwrite",o=>o.delete(k))},
  async all(s){let k;const v=await this.run(s,"readonly",o=>{k=o.getAllKeys();return o.getAll()});return v?k.result.map((x,i)=>[x,v[i]]):[]},
  keys(s){return this.run(s,"readonly",o=>o.getAllKeys())}
};
const host={
  /* u8: los bytes, o un archivo pesado que se entrega por partes */
  async save(name,u8){
    const parts=u8.parts?u8.parts():[u8];
    name=cleanName(name);
    if(!AN){const id="m"+Date.now()+Math.random().toString(36).slice(2,6);const l=[];for await(const p of parts)l.push(p);mem.set(id,new File(l,name));return id}
    const t=AN.saveBegin(name);if(!t)throw nice("No hay espacio para guardar el archivo");
    const step=3*262144;
    for await(const p of parts)for(let i=0;i<p.length;i+=step){if(!AN.saveChunk(t,b64(p.subarray(i,i+step))))throw nice("No hay espacio para guardar el archivo");if(i%(step*4)===0)await tick()}
    const id=AN.saveEnd(t);if(!id)throw nice("No se pudo guardar el archivo");return id;
  },
  async bytes(id,say){
    if(!AN){const f=mem.get(id);if(!f)throw nice("Ese archivo ya no está disponible");return new Uint8Array(await f.arrayBuffer())}
    const ac=new AbortController();say&&say.onStop(()=>ac.abort());
    const r=await fetch("/doc/"+id+"?t="+Date.now(),{signal:ac.signal});if(!r.ok)throw nice("Ese archivo ya no está disponible. Ábrelo de nuevo desde tu teléfono.");
    return new Uint8Array(await r.arrayBuffer());
  },
  share(id){if(AN)AN.share(id);else host.saveAs(id)},
  saveAs(id){if(AN){AN.saveAs(id);return}const f=mem.get(id);if(!f)return;const a=h("a",{href:URL.createObjectURL(f),download:f.name});a.click()},
  open(u){if(AN)AN.openUrl(u);else window.open(u,"_blank","noopener")},
  gone(id){return!!(AN&&AN.readable&&!AN.readable(id))},
  forget(id){keys.delete(id);if(AN)AN.forget(id);else mem.delete(id)},
  copy(t){if(AN){AN.copy(t);return}navigator.clipboard&&navigator.clipboard.writeText(t).catch(()=>{})}
};
function pickFiles(accept,{multiple=true,camera=false}={}){
  return new Promise(res=>{
    const i=h("input",{type:"file",accept,multiple});if(camera)i.setAttribute("capture","environment");
    i.style.display="none";document.body.append(i);
    i.addEventListener("change",()=>{res([...i.files]);i.remove()});i.addEventListener("cancel",()=>{res([]);i.remove()});
    i.click();
  });
}

/* PDF.js y pdf-lib */
/* Contraseñas de las copias recién creadas: se abren sin volver a pedirla. Solo en memoria */
const keys=new Map();
async function loadPdf(bytes,password){
  // isEvalSupported:false evita CVE-2024-4367 (PDF maliciosos que ejecutan código). PDF.js se queda con los bytes
  const task=lib.getDocument({data:bytes,password,isEvalSupported:false,cMapUrl:new URL("cmaps/",location.href).href,cMapPacked:true});
  let pw=password||"",no=false;
  let alt="";
  task.onPassword=async(set,why)=>{
    // La norma convierte signos como º en letra normal al cifrar: si la clave falla, se prueba así antes de volver a pedirla
    const n=pw.normalize("NFKC");if(why===2&&pw&&n!==pw&&alt!==n){alt=pw=n;set(n);return}
    const v=await unbusy(()=>askText("PDF protegido",why===2?"Esa contraseña no es correcta. Prueba otra vez.":"Escribe la contraseña para abrirlo.","","Abrir","password"));
    if(v==null){no=true;task.destroy();return}
    pw=v;set(v);
  };
  try{const pdf=await task.promise;pdf._pw=pw;return pdf}
  catch(e){task.destroy();if(no)throw nice("No se abrió: falta la contraseña");throw nice("Ese archivo no es un PDF válido o está dañado")}
}
let plib=null;
function pdfLib(){
  return plib||(plib=new Promise((ok,no)=>{const s=h("script",{src:"pdf-lib.min.js"});s.onload=()=>ok(window.PDFLib);s.onerror=()=>{plib=null;no(nice("No se pudo cargar el editor de PDF"))};document.head.append(s)}));
}
/* Respeta los permisos que puso el autor. Si se abrió con contraseña, quien la tiene puede confirmar que cuenta con permiso;
   los PDF protegidos por esta misma app siempre se pueden cambiar */
async function mayEdit(pdf,flag){
  const p=await pdf.getPermissions();
  if(!p||pdf._ok||p.includes(flag||lib.PermissionFlag.MODIFY_CONTENTS))return;
  if(pdf._made&&pdf._pw){pdf._ok=true;return}
  if(pdf._pw&&await unbusy(()=>ask("Este PDF tiene restricciones","Su autor limitó los cambios. Sigue solo si es tuyo o si tienes su permiso. La copia quedará sin esos límites.","Tengo permiso"))){pdf._ok=true;return}
  throw nice(pdf._pw?"No se hicieron cambios":"El autor de este PDF no permite modificarlo");
}
/* Permisos del autor en el formato de pdf-lib, para que la copia los conserve */
async function authorRules(pdf){
  const p=await pdf.getPermissions();if(!p)return null;const F=lib.PermissionFlag,has=x=>p.includes(x);
  return{printing:has(F.PRINT_HIGH_QUALITY)?"highResolution":has(F.PRINT)?"lowResolution":false,modifying:has(F.MODIFY_CONTENTS),copying:has(F.COPY),annotating:has(F.MODIFY_ANNOTATIONS),fillingForms:has(F.FILL_INTERACTIVE_FORMS),contentAccessibility:has(F.COPY_FOR_ACCESSIBILITY),documentAssembly:has(F.ASSEMBLE)};
}
/* Vuelve a cifrar la copia como estaba el original */
async function relock(L,doc,pdf){if(pdf._pw)await lockDoc(L,doc,pdf._pw);else{const r=await authorRules(pdf);if(r)await lockDoc(L,doc,"",r)}}
async function loadForEdit(bytes,pdf,opt){
  const L=await pdfLib(),pw=pdf&&pdf._pw||"";
  try{const d=await L.PDFDocument.load(bytes,{password:pw,updateMetadata:false,...opt});pdfTools(L).unshare(d);
    if(pdf&&d.getPageCount()<pdf.numPages)throw new Error("no se leen todas las páginas");
    // Al abrir un PDF cifrado la biblioteca puede perder el título y el autor
    if(pdf&&await pdf.getPermissions()){const i=(await pdf.getMetadata().catch(()=>({}))).info||{};if(i.Title)d.setTitle(i.Title);if(i.Author)d.setAuthor(i.Author)}
    return d}
  catch(e){console.error(e);throw nice("Este PDF tiene un formato que no se puede editar")}
}
async function drawPage(pdf,n,max,rot=0){
  const page=await pdf.getPage(n);const v0=page.getViewport({scale:1});
  const vp=page.getViewport({scale:max/Math.max(v0.width,v0.height),rotation:(page.rotate+rot)%360});
  const c=h("canvas",{width:Math.max(1,Math.round(vp.width)),height:Math.max(1,Math.round(vp.height))});
  await page.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;page.cleanup();return c;
}
/* Se usa toDataURL porque toBlob puede esperar varios segundos a que el navegador esté desocupado */
const toBlob=async(c,type="image/jpeg",q=.86)=>{const u=c.toDataURL(type,q);if(!u.startsWith("data:"+type))throw nice("No se pudo procesar la imagen");return(await fetch(u)).blob()};
const blobBytes=async b=>new Uint8Array(await b.arrayBuffer());

/* Guarda un PDF nuevo, lo pone en el estante y ofrece qué hacer con él */
async function deliver(bytes,name,note,secret){
  pastStop();  const size=bytes.length;name=cleanName(name);const id=await host.save(name,bytes);
  let thumb="",pages=bytes.pages||0;
  // Un PDF con contraseña no deja su portada a la vista. Ya guardado, PDF.js puede quedarse con los bytes
  // La portada de un archivo pesado se dibuja al abrirlo, para no cargarlo otra vez ahora
  if(!secret&&!bytes.parts){const t=lib.getDocument({data:bytes,isEvalSupported:false});try{const d=await t.promise;pages=d.numPages;thumb=(await drawPage(d,1,480)).toDataURL("image/jpeg",.7)}catch(e){}t.destroy()}
  shelfPut(id,{name,size,pages,thumb,big:1,made:true,lock:!!secret});
  if(secret&&typeof secret==="string")keys.set(id,secret);return {id,name,size,pages,note};
}
/* here: la copia ya quedó abierta detrás de la ventana */
function delivered(r,here){
  if(!r)return;
  sheet(h("h3",null,title(r.name)),h("p",null,(r.note?r.note+" ":"")+(here?"Esta copia quedó abierta y está en tu estante.":"Está en tu estante.")+" Guárdala en el teléfono para tenerla también fuera de la app."),
    h("div",{class:"row"},here?act("Seguir leyendo",null,"pri"):act("Abrir",()=>{setTimeout(()=>openDoc(r.id,r.name,r.size),0)},"pri"),
      h("button",{class:"b",on:{click:()=>host.saveAs(r.id)}},icon("save"),"Guardar en el teléfono"),h("button",{class:"b",on:{click:()=>host.share(r.id)}},icon("share"),"Compartir")));
}

/* Abre la copia en la misma página y luego ofrece qué hacer con ella */
async function openCopy(r,page){if(!r)return;if(shelf[r.id])shelf[r.id].page=Math.min(page||1,r.pages||1);await openDoc(r.id,r.name,r.size);if(R&&R.id===r.id){$("#msg").classList.remove("show");delivered(r,true)}else delivered(r)}

/* Reordenar arrastrando desde el agarre de cada tarjeta */
function sortable(grid,scroller,done){
  grid.addEventListener("pointerdown",e=>{
    const g=e.target.closest(".grip");if(!g)return;e.preventDefault();
    const card=g.closest(".cell");card.classList.add("drag");let x=e.clientX,y=e.clientY,live=true;
    const place=()=>{const o=document.elementsFromPoint(x,y).map(n=>n.closest(".cell")).find(c=>c&&c!==card&&c.parentNode===grid);if(!o)return;
      const all=[...grid.children];all.indexOf(o)<all.indexOf(card)?o.before(card):o.after(card)};
    const mv=ev=>{x=ev.clientX;y=ev.clientY;place()};
    const loop=()=>{if(!live)return;const r=scroller.getBoundingClientRect();if(y<r.top+50)scroller.scrollTop-=9;else if(y>r.bottom-50)scroller.scrollTop+=9;requestAnimationFrame(loop)};
    const up=()=>{live=false;card.classList.remove("drag");removeEventListener("pointermove",mv);removeEventListener("pointerup",up);removeEventListener("pointercancel",up);done()};
    addEventListener("pointermove",mv);addEventListener("pointerup",up);addEventListener("pointercancel",up);loop();
  });
}
