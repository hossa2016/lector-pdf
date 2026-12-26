"use strict";
try{document.documentElement.dataset.theme=(AN?AN.isNight():matchMedia("(prefers-color-scheme:dark)").matches)?"dark":"light"}catch(e){}
/* El tamaño de letra del teléfono, hasta un 30 % más */
window.onFont=f=>document.documentElement.style.setProperty("--fs",Math.min(1.3,Math.max(1,f||1)));if(AN&&AN.fontScale)onFont(AN.fontScale());
window.onTheme=n=>{document.documentElement.dataset.theme=n?"dark":"light";bars()};
for(const[id,ic]of[["rback","back"],["rsearch","search"],["rmark","mark"],["rmore","more"],["eclose","x"],["eundo","undo"],["eredo","redo"],["cback","back"],["kback","x"],["oback","back"],["splay","pause"],["sstop","x"]])setIcon($("#"+id),ic);
$("#rback").onclick=goHome;$("#rsearch").onclick=toggleFind;$("#rmark").onclick=toggleMark;$("#rmore").onclick=moreMenu;$("#rname").onclick=()=>panel("p");
$("#go").onclick=find;$("#q").onkeydown=e=>{if(e.key==="Enter")find()};
$("#rbot").append(h("button",{"aria-label":"Ver páginas",on:{click:()=>panel("p")}},h("span",{class:"pg"},"1"),h("span",null,"Páginas")),ibtn("pen","Editar",()=>startEdit()),ibtn("sign","Firmar",async()=>{await startEdit();if(E)signSheet()}),ibtn("sound","Escuchar",()=>S?sayStop():sayStart()),
  ibtn("eye",MODES[mode][1],e=>{mode=(mode+1)%3;store.set("mode",mode);applyMode();modeLabel(e.currentTarget);toast("Color de lectura: "+MODES[mode][1].toLowerCase(),1500)}));
function modeLabel(b){b.lastChild.textContent=MODES[mode][1];b.setAttribute("aria-label","Color de lectura: "+MODES[mode][1])}modeLabel($("#rbot").lastChild);
setIcon($("#happ"),"more");$("#happ").onclick=appMenu;$("#bcancel").onclick=cancelJob;
$("#eclose").onclick=()=>leaveEdit();$("#eundo").onclick=undo;$("#eredo").onclick=redo;$("#esave").onclick=saveEdit;
$("#cback").onclick=leaveCreator;$("#cmake").onclick=makeSheet;$("#kback").onclick=leaveCrop;$("#kok").onclick=applyCrop;
$("#oback").onclick=leaveOrg;$("#osave").onclick=saveOrg;
addEventListener("resize",()=>{if(K&&screen()==="crop")drawCrop()});
/* Botón atrás de Android: true si la app ya hizo algo con él */
window.onBack=()=>{
  if($("#busy").classList.contains("open")){cancelJob();return true}
  if(sheetOpen()){dismiss();return true}
  switch(screen()){
    case"crop":leaveCrop();return true;case"creator":leaveCreator();return true;case"organizer":leaveOrg();return true;
    case"reader":if(E)leaveEdit();else if($("#find").classList.contains("open"))toggleFind();else goHome();return true;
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
    if(d)await resumeCreator(d);else{C={list:[],scan:true,name:"",size:"letter",margin:0};show("creator");bars();drawCreator()}await takeImages([f],true)}catch(e){console.error(e);orphan=false;resume()}
};
/* Al abrir la app: ¿quedó algo a medias? */
async function resume(){
  const all=(await idb.all("drafts")).filter(([k,d])=>k.startsWith("shot:")?false:k==="creator"?d.list&&d.list.length:shelf[k.split(":")[1]]).sort((a,b)=>b[1].t-a[1].t);if(!all.length)return;
  if(orphan||jobs.length||R||C||E||O||sheetOpen())return;const[k,d]=all[0],id=k.split(":")[1];
  const what=k==="creator"?(d.list.length===1?"1 foto sin convertir en PDF":d.list.length+" fotos sin convertir en PDF"):k.startsWith("edit")?"cambios sin guardar en «"+title(d.name)+"»":"páginas sin guardar en «"+title(d.name)+"»";
  const v=await sheet(h("h3",null,"¿Seguir donde ibas?"),h("p",null,"La app se cerró con "+what+"."),h("div",{class:"row"},act("Descartar","no"),act("Seguir","yes","pri")));
  if(v==="no")k==="creator"?dropShotsDraft():idb.del("drafts",k);
  if(v!=="yes")return;
  if(k==="creator")resumeCreator(d);else openDoc(id,shelf[id].name,shelf[id].size,()=>k.startsWith("edit")?startEdit("move",d.items):startOrganize(d));
}
if(!lib)toast("No se pudo cargar el motor de PDF",6000);
drawHome();bars();window.appReady=true;
loadThumbs().then(async()=>{if(screen()==="home")drawHome(true);if(AN&&Object.keys(shelf).length)AN.prune(JSON.stringify([...Object.keys(shelf),store.get("lastimg","")]));if(Date.now()-store.get("lastimgt",0)>864e5)dropShot();setTimeout(resume,250);setTimeout(hideLocked,1500)});
