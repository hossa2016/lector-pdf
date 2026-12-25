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
const IC={back:"M15 5l-7 7 7 7",x:"M6 6l12 12M18 6L6 18",search:"M11 5a6 6 0 100 12 6 6 0 000-12M20 20l-4.6-4.6",mark:"M7 4h10v16l-5-4-5 4z",more:"M12 5.5v.01M12 12v.01M12 18.5v.01",
open:"M4 19V6h6l2 2h8v11zM12 11v5M9.5 13.5h5",images:"M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9v.01",scan:"M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5",merge:"M5 4h8v10H5zM11 10h8v10h-8v-6",
undo:"M9 7L4 12l5 5M4 12h10a5 5 0 010 10",redo:"M15 7l5 5-5 5M20 12H10a5 5 0 000 10",hand:"M12 4v16M4 12h16M12 4l-2.5 2.5M12 4l2.5 2.5M12 20l-2.5-2.5M12 20l2.5-2.5M4 12l2.5-2.5M4 12l2.5 2.5M20 12l-2.5-2.5M20 12l-2.5 2.5",
hl:"M9 14l7-9 4 3-7 9-4 1zM4 20h9",pen:"M5 19l1-4L16 5l3 3L9 18z",text:"M5 7V5h14v2M12 5v14M9 19h6",sign:"M4 17c3 0 4-11 7-11s-3 11 0 11 2-4 4-4 1 3 5 3M4 21h16",cover:"M5 6h14v9H5zM8 19h8",
share:"M12 15V4M8 8l4-4 4 4M5 13v7h14v-7",save:"M12 4v11M8 11l4 4 4-4M5 19h14",print:"M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z",trash:"M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",rotate:"M19 12a7 7 0 11-2-5M19 4v4h-4",
pages:"M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",list:"M5 6h14M5 12h14M5 18h9",sound:"M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11",eye:"M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 10a2 2 0 100 4 2 2 0 000-4",
play:"M8 5l11 7-11 7z",pause:"M8 5v14M16 5v14",note:"M5 4h14v11l-5 5H5zM14 20v-5h5",lock:"M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",water:"M12 4c4 5 5 7 5 9.500a5 5 0 01-10 0C7 11 8 9 12 4z",num:"M9 5L7 19M17 5l-2 14M5 9.500h15M4 14.500h15",
ocr:"M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8.500 16l3.500-8 3.500 8M9.700 13.500h4.600",shrink:"M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",full:"M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",star:"M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500L12 16.300 7 19l1.100-5.500L4 9.700 9.600 9z",
plus:"M12 5v14M5 12h14",grip:"M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01",cam:"M4 8h4l1.500-3h5L16 8h4v11H4zM12 10a3.500 3.500 0 100 7 3.500 3.500 0 000-7",crop:"M7 3v14h14M3 7h14v14",cut:"M4 12h16M8 6l-3-2M16 6l3-2M8 18l-3 2M16 18l3 2",left:"M15 5l-7 7 7 7",right:"M9 5l7 7-7 7",copy:"M9 9h11v11H9zM5 15H4V4h11v1"};
function icon(n){
  const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("class","i");s.setAttribute("aria-hidden","true");
  const p=document.createElementNS(s.namespaceURI,"path");p.setAttribute("d",IC[n]);
  if(n==="more"||n==="grip")p.setAttribute("stroke-width","3");s.append(p);return s;
}
const setIcon=(el,n)=>{el.replaceChildren(icon(n))};
const ibtn=(ic,label,fn)=>h("button",{on:{click:fn}},icon(ic),h("span",null,label));

const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
const toast=(t,ms=2600)=>{const m=$("#msg");m.textContent=t;m.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>m.classList.remove("show"),ms)};
const tick=()=>new Promise(r=>setTimeout(r,0));
async function busy(text,fn){
  $("#busyt").textContent=text;$("#busy").classList.add("open");await tick();
  try{return await fn(t=>{$("#busyt").textContent=t;return tick()})}
  finally{$("#busy").classList.remove("open")}
}
/* Ejecuta una tarea y convierte cualquier fallo en un aviso claro */
async function guard(text,fn,fail){
  try{return await busy(text,fn)}catch(e){console.error(e);toast(e&&e.nice||fail||"No se pudo completar. Inténtalo de nuevo.",4000);return null}
}
const title=n=>baseName(n).replace(/_+/g," ").trim();
const nice=m=>Object.assign(new Error(m),{nice:m});
const show=s=>{document.body.dataset.screen=s};
const screen=()=>document.body.dataset.screen;

/* Hojas inferiores */
let sheetDone=null;
function closeSheet(v){if(!$("#veil").classList.contains("open"))return;$("#veil").classList.remove("open");$("#sheet").replaceChildren();const d=sheetDone;sheetDone=null;d&&d(v)}
function sheet(...kids){
  closeSheet();$("#sheet").replaceChildren(...kids.flat().filter(Boolean));$("#sheet").scrollTop=0;const v=$("#veil");v.classList.add("open");
  // El toque que abrió la hoja no debe contar también como toque dentro de ella
  v.style.pointerEvents="none";clearTimeout(sheet.t);sheet.t=setTimeout(()=>v.style.pointerEvents="",320);
  return new Promise(r=>sheetDone=r);
}
$("#veil").addEventListener("click",e=>{if(e.target===$("#veil"))closeSheet()});
const act=(label,val,cls)=>h("button",{class:"b "+(cls||""),on:{click:()=>closeSheet(typeof val==="function"?val():val)}},label);
const ask=(title,text,yes,cls)=>sheet(h("h3",null,title),h("p",null,text),h("div",{class:"row"},act("Cancelar",false),act(yes,true,cls||"pri")));
function askText(title,text,value,yes,type){
  const i=h("input",{type:type||"text",value:value||"",autocomplete:"off","aria-label":title});
  i.addEventListener("keydown",e=>{if(e.key==="Enter")closeSheet(i.value)});
  const p=sheet(h("h3",null,title),text&&h("p",null,text),i,h("div",{class:"row"},act("Cancelar",null),act(yes||"Aceptar",()=>i.value,"pri")));
  setTimeout(()=>i.focus(),60);return p;
}
function menu(title,items){
  return sheet(title&&h("h3",null,title),h("div",{class:"menu"},items.filter(Boolean).map(([ic,label,fn,small,cls])=>
    h("button",{class:cls||"",on:{click:()=>{closeSheet();fn()}}},icon(ic),h("span",null,label,small&&h("small",null,small))))));
}
function chips(opts,val,fn){
  const box=h("div",{class:"chips"});
  const draw=()=>box.replaceChildren(...opts.map(([v,l])=>h("button",{class:"chip"+(v===val?" on":""),on:{click:()=>{val=v;draw();fn(v)}}},l)));
  draw();return box;
}

/* Archivos: en Android los guarda la app; en un navegador quedan en memoria */
const mem=new Map();
function b64(u8){let s="";for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)}
const cleanName=n=>(n||"documento").replace(/[\\/:*?"<>|\u0000-\u001f]+/g," ").trim().slice(0,120)||"documento";
const baseName=n=>(n||"documento").replace(/\.pdf$/i,"");
const host={
  async save(name,u8){
    name=cleanName(name);
    if(!AN){const id="m"+Date.now()+Math.random().toString(36).slice(2,6);mem.set(id,new File([u8],name));return id}
    const t=AN.saveBegin(name);if(!t)throw nice("No hay espacio para guardar el archivo");
    const step=3*262144;
    for(let i=0;i<u8.length;i+=step){if(!AN.saveChunk(t,b64(u8.subarray(i,i+step))))throw nice("No hay espacio para guardar el archivo");if(i%(step*4)===0)await tick()}
    const id=AN.saveEnd(t);if(!id)throw nice("No se pudo guardar el archivo");return id;
  },
  async bytes(id){
    if(!AN){const f=mem.get(id);if(!f)throw nice("Ese archivo ya no está disponible");return new Uint8Array(await f.arrayBuffer())}
    const r=await fetch("/doc/"+id+"?t="+Date.now());if(!r.ok)throw nice("Ese archivo ya no está disponible. Ábrelo de nuevo desde tu teléfono.");
    return new Uint8Array(await r.arrayBuffer());
  },
  share(id){if(AN)AN.share(id);else host.saveAs(id)},
  saveAs(id){if(AN){AN.saveAs(id);return}const f=mem.get(id);if(!f)return;const a=h("a",{href:URL.createObjectURL(f),download:f.name});a.click()},
  forget(id){if(AN)AN.forget(id);else mem.delete(id)},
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
async function loadPdf(bytes,password){
  // isEvalSupported:false evita CVE-2024-4367 (PDF maliciosos que ejecutan código)
  const task=lib.getDocument({data:bytes.slice(),password,isEvalSupported:false});
  let pw=password||"";
  task.onPassword=async(set,why)=>{
    const bw=$("#busy").classList.contains("open");$("#busy").classList.remove("open");
    const v=await askText("PDF protegido",why===2?"Esa contraseña no es correcta. Prueba otra vez.":"Escribe la contraseña para abrirlo.","","Abrir","password");
    if(v==null){task.destroy();return}
    if(bw)$("#busy").classList.add("open");pw=v;set(v);
  };
  const pdf=await task.promise;pdf._pw=pw;return pdf;
}
let plib=null;
function pdfLib(){
  return plib||(plib=new Promise((ok,no)=>{const s=h("script",{src:"pdf-lib.min.js"});s.onload=()=>ok(window.PDFLib);s.onerror=()=>{plib=null;no(nice("No se pudo cargar el editor de PDF"))};document.head.append(s)}));
}
/* Respeta los permisos que puso el autor de un PDF protegido */
async function mayEdit(pdf,flag){
  const p=await pdf.getPermissions();
  if(p&&!p.includes(flag||lib.PermissionFlag.MODIFY_CONTENTS))throw nice("El autor de este PDF no permite modificarlo");
}
async function loadForEdit(bytes,pw){
  const {PDFDocument}=await pdfLib();
  try{return await PDFDocument.load(bytes,{password:pw||"",updateMetadata:false})}
  catch(e){console.error(e);throw nice("Este PDF tiene un formato que no se puede editar")}
}
async function drawPage(pdf,n,max,rot=0){
  const page=await pdf.getPage(n);const v0=page.getViewport({scale:1});
  const vp=page.getViewport({scale:max/Math.max(v0.width,v0.height),rotation:(page.rotate+rot)%360});
  const c=h("canvas",{width:Math.max(1,Math.round(vp.width)),height:Math.max(1,Math.round(vp.height))});
  await page.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;return c;
}
/* Se usa toDataURL porque toBlob puede esperar varios segundos a que el navegador esté desocupado */
const toBlob=async(c,type="image/jpeg",q=.86)=>{const u=c.toDataURL(type,q);if(!u.startsWith("data:"+type))throw nice("No se pudo procesar la imagen");return(await fetch(u)).blob()};
const blobBytes=async b=>new Uint8Array(await b.arrayBuffer());

/* Guarda un PDF nuevo, lo pone en el estante y ofrece qué hacer con él */
async function deliver(bytes,name,note){
  const id=await host.save(name,bytes);
  let thumb="",pages=0;
  try{const d=await lib.getDocument({data:bytes.slice(),isEvalSupported:false}).promise;pages=d.numPages;thumb=(await drawPage(d,1,480)).toDataURL("image/jpeg",.7);d.destroy()}catch(e){}
  shelfPut(id,{name:cleanName(name),size:bytes.length,pages,thumb,big:1,made:true});
  return {id,name:cleanName(name),size:bytes.length,note};
}
function delivered(r){
  if(!r)return;
  sheet(h("h3",null,title(r.name)),h("p",null,(r.note?r.note+" ":"")+"Está en tu estante. Guárdalo en el teléfono para tener una copia fuera de la app."),
    h("div",{class:"row"},act("Abrir",()=>{setTimeout(()=>openDoc(r.id,r.name,r.size),0)},"pri"),
      h("button",{class:"b",on:{click:()=>host.saveAs(r.id)}},icon("save"),"Guardar en el teléfono"),h("button",{class:"b",on:{click:()=>host.share(r.id)}},icon("share"),"Compartir")));
}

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
