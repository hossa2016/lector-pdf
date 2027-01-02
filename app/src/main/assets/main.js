"use strict";
try{document.documentElement.dataset.theme=(AN?AN.isNight():matchMedia("(prefers-color-scheme:dark)").matches)?"dark":"light"}catch(e){}
/* El tamaño de letra del teléfono, hasta un 30 % más */
window.onFont=f=>document.documentElement.style.setProperty("--fs",Math.min(1.3,Math.max(1,f||1)));if(AN&&AN.fontScale)onFont(AN.fontScale());
window.onTheme=n=>{document.documentElement.dataset.theme=n?"dark":"light";bars()};
for(const[id,ic]of[["rback","back"],["rsearch","search"],["rmark","mark"],["rmore","more"],["eclose","x"],["eundo","undo"],["eredo","redo"],["cback","back"],["kback","x"],["oback","back"],["pback","back"],["sort","sort"],["splay","pause"],["sstop","x"]])setIcon($("#"+id),ic);
$("#rback").onclick=goHome;$("#rsearch").onclick=toggleFind;$("#rmark").onclick=toggleMark;$("#rmore").onclick=moreMenu;$("#rname").onclick=()=>panel("p");
$("#go").onclick=find;$("#q").onkeydown=e=>{if(e.key==="Enter")find()};
$("#rbot").append(h("button",{"aria-label":"Ver páginas",on:{click:()=>panel("p")}},h("span",{class:"pg"},"1"),h("span",null,"Páginas")),ibtn("pen","Editar",()=>startEdit()),ibtn("sign","Firmar",async()=>{await startEdit();if(E)signSheet()}),ibtn("sound","Escuchar",()=>S?sayStop():sayStart()),
  ibtn("eye","Vista",()=>viewSheet()));
function modeLabel(b){b.setAttribute("aria-label","Vista: color "+MODES[mode][1].toLowerCase()+", brillo y solo texto")}modeLabel($("#rbot").lastChild);$("#pback").onclick=closePlain;
setIcon($("#happ"),"more");$("#happ").onclick=appMenu;$("#bcancel").onclick=cancelJob;
$("#eclose").onclick=()=>leaveEdit();$("#eundo").onclick=undo;$("#eredo").onclick=redo;$("#esave").onclick=saveEdit;
$("#cback").onclick=leaveCreator;$("#cmake").onclick=makeSheet;$("#kback").onclick=leaveCrop;$("#kok").onclick=applyCrop;
$("#oback").onclick=()=>leaveOrg();$("#osave").onclick=saveOrg;
addEventListener("resize",()=>{if(K&&screen()==="crop")drawCrop()});
/* Botón atrás de Android: true si la app ya hizo algo con él */
window.onBack=()=>{
  if($("#busy").classList.contains("open")){cancelJob();return true}
  if(sheetOpen()){dismiss();return true}
  switch(screen()){
    case"crop":leaveCrop();return true;case"creator":leaveCreator();return true;case"organizer":leaveOrg();return true;case"plain":closePlain();return true;case"home":if(many){endMany();return true}return false;
    case"reader":if(E)leaveEdit();else if(pick)endPick();else if($("#find").classList.contains("open"))toggleFind();else{
      // Si el PDF vino de otra app, Atrás vuelve a ella; el documento queda en el estante
      const ext=R&&R.ext;goHome();if(ext&&AN&&AN.leave)AN.leave()}return true;
  }
  return false;
};
document.addEventListener("dragover",e=>e.preventDefault());
document.addEventListener("drop",e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f&&!AN){const id="f"+f.name+f.size;mem.set(id,f);openDoc(id,f.name,f.size)}});
let orphan=false;
/* La foto llegó cuando Android ya había cerrado la app: se suma al escaneo que estaba en curso */
window.onOrphan=async name=>{
  orphan=true;const d=await idb.get("drafts","creator");if(jobs.length||E||O||C)return;
  try{const r=await fetch("/shot/"+name);if(!r.ok)throw new Error("sin foto");const f=new File([await r.blob()],name,{type:"image/jpeg"});
    if(d)await resumeCreator(d);else newCreator(true);await takeImages([f],true)}catch(e){console.error(e);orphan=false;resume()}
};
/* Fotos o varios PDF que llegan con «Compartir» desde otra app. names: archivos temporales */
window.onShared=async(kind,names)=>{
  orphan=true;if(jobs.length||sheetOpen()&&sheet.dirty){toast("Termina lo que estás haciendo y vuelve a compartir",4000);return}
  const go=await canLeave();if(!go)return;closeSheet();dropWork(go);if(R)goHome();await shotQ;
  const files=await guard("Recibiendo…",async()=>{const l=[];for(const x of names){const r=await fetch("/shot/"+x.f);if(r.ok)l.push(new File([await r.blob()],x.n||x.f,{type:kind==="pdf"?"application/pdf":"image/jpeg"}))}if(!l.length)throw nice("No se pudieron recibir los archivos");return l});if(!files)return;
  if(kind==="pdf"){mergeFiles(files);return}
  const d=await idb.get("drafts","creator");if(d&&d.list&&d.list.length){const v=await askDraft("fotos sin convertir. Si sigues, las nuevas se suman");if(!v)return;if(v==="yes")await resumeCreator(d);else{await dropShotsDraft();newCreator(false)}}else newCreator(false);
  if(C)await takeImages(files,false);if(AN)AN.dropShots();
};
/* Accesos al mantener pulsado el icono */
const lastOpen=store.get("open","");store.set("open","");
window.onShortcut=async k=>{
  orphan=true;if(k==="read"){const e=Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t)[0];if(e&&!R)openDoc(e[0],e[1].name,e[1].size);return}
  if(k==="scan"&&screen()==="home"&&!jobs.length){await shotQ;const v=await sheet(h("h3",null,"Escanear"),h("p",null,"Pon la hoja sobre un fondo oscuro y con buena luz."),h("div",{class:"row"},act("Cancelar",null),act("Abrir la cámara",1,"pri")));if(v)startCreator(true)}
};
/* Al abrir la app: ¿quedó algo a medias? */
async function resume(){
  const all=(await idb.all("drafts")).filter(([k,d])=>/^(shot|mf|fill):/.test(k)||!d||d.later?false:k==="creator"||k==="merge"?d.list&&d.list.length:shelf[k.split(":")[1]]).sort((a,b)=>b[1].t-a[1].t);if(orphan||jobs.length||R||C||E||O||sheetOpen())return;
  // Android cerró la app mientras leías: se vuelve al mismo PDF
  if(!all.length){const d=shelf[lastOpen];if(d&&AN&&AN.restored&&AN.restored())openDoc(lastOpen,d.name,d.size);return}
  const[k,d]=all[0],id=k.split(":")[1];
  const what=k==="creator"?(d.list.length===1?"1 foto sin convertir en PDF":d.list.length+" fotos sin convertir en PDF"):k==="merge"?"unos PDF sin terminar de unir":k.startsWith("edit")?"cambios sin guardar en «"+title(d.name)+"»":"páginas sin guardar en «"+title(d.name)+"»";
  const v=await sheet(h("h3",null,"¿Seguir donde ibas?"),h("p",null,"La app se cerró con "+what+"."),h("div",{class:"row"},act("Descartar","no"),act("Seguir","yes","pri")));
  if(v==="no")k==="creator"?dropShotsDraft():dropDraft(k);
  if(v!=="yes")return;
  if(k==="creator")resumeCreator(d);else if(k==="merge")resumeMerge(d);else openDoc(id,shelf[id].name,shelf[id].size,()=>k.startsWith("edit")?startEdit("move",d.items):startOrganize(d));
}
if(!lib)toast("No se pudo cargar el motor de PDF",6000);
drawHome();bars();window.appReady=true;
loadThumbs().then(async()=>{if(screen()==="home")drawHome(true);if(AN&&Object.keys(shelf).length)AN.prune(JSON.stringify([...Object.keys(shelf),...loose()]));if(Date.now()-store.get("lastimgt",0)>864e5)dropShot();setTimeout(resume,250);setTimeout(hideLocked,1500)});
