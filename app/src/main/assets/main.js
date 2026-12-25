"use strict";
try{document.documentElement.dataset.theme=(AN?AN.isNight():matchMedia("(prefers-color-scheme:dark)").matches)?"dark":"light"}catch(e){}
window.onTheme=n=>{document.documentElement.dataset.theme=n?"dark":"light";bars()};
for(const[id,ic]of[["rback","back"],["rsearch","search"],["rmark","mark"],["rmore","more"],["eclose","x"],["eundo","undo"],["eredo","redo"],["cback","back"],["kback","x"],["oback","back"],["splay","pause"],["sstop","x"]])setIcon($("#"+id),ic);
$("#rback").onclick=goHome;$("#rsearch").onclick=toggleFind;$("#rmark").onclick=toggleMark;$("#rmore").onclick=moreMenu;$("#rname").onclick=()=>panel("p");
$("#go").onclick=find;$("#q").onkeydown=e=>{if(e.key==="Enter")find()};
$("#rbot").append(h("button",{"aria-label":"Ver páginas",on:{click:()=>panel("p")}},h("span",{class:"pg"},"1"),h("span",null,"Páginas")),ibtn("pen","Editar",()=>startEdit("hl")),ibtn("sign","Firmar",async()=>{await startEdit("move");if(E)signSheet()}),ibtn("sound","Escuchar",()=>S?sayStop():sayStart()),
  ibtn("eye",MODES[mode][1],e=>{mode=(mode+1)%3;store.set("mode",mode);applyMode();e.currentTarget.lastChild.textContent=MODES[mode][1]}));
$("#eclose").onclick=()=>leaveEdit();$("#eundo").onclick=undo;$("#eredo").onclick=redo;$("#esave").onclick=saveEdit;
$("#cback").onclick=leaveCreator;$("#cmake").onclick=makeSheet;$("#kback").onclick=()=>{K=null;show("creator")};$("#kok").onclick=applyCrop;
$("#oback").onclick=leaveOrg;$("#osave").onclick=saveOrg;
addEventListener("resize",()=>{if(K&&screen()==="crop")drawCrop()});
/* Botón atrás de Android: true si la app ya hizo algo con él */
window.onBack=()=>{
  if($("#busy").classList.contains("open"))return true;
  if($("#veil").classList.contains("open")){closeSheet();return true}
  switch(screen()){
    case"crop":$("#kback").click();return true;case"creator":leaveCreator();return true;case"organizer":leaveOrg();return true;
    case"reader":if(E)leaveEdit();else if($("#find").classList.contains("open"))toggleFind();else goHome();return true;
  }
  return false;
};
document.addEventListener("dragover",e=>e.preventDefault());
document.addEventListener("drop",e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f&&!AN){const id="f"+f.name+f.size;mem.set(id,f);openDoc(id,f.name,f.size)}});
if(!lib)toast("No se pudo cargar el motor de PDF",6000);
drawHome();bars();window.appReady=true;
