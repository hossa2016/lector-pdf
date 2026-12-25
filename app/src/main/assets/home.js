"use strict";
let shelf=store.get("shelf",{}),shelfTab="all";
function shelfSave(){
  if(store.set("shelf",shelf))return;
  // Sin espacio: se sueltan primero las miniaturas más viejas, nunca los datos
  for(const [,d] of Object.entries(shelf).sort((a,b)=>a[1].t-b[1].t)){if(d.thumb){d.thumb="";if(store.set("shelf",shelf))return}}
}
function shelfPut(id,data){shelf[id]=Object.assign({page:1,marks:[],notes:{}},shelf[id],data,{t:Date.now()});shelfSave()}
const paper=d=>h("span",{class:"paper"+(d.thumb?"":" none")},d.thumb?h("img",{src:d.thumb,alt:""}):icon("lock"));
const kb=n=>n>1048576?(n/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round((n||0)/1024))+" KB";

function drawHome(){
  const all=Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t);
  const last=all.find(([,d])=>d.read),desk=$("#desk");desk.className=last?"":"blank";
  if(last){const [id,d]=last;const left=d.pages-d.page;
    desk.replaceChildren(h("div",{class:"now"},paper(d),h("div",null,h("h1",null,baseName(d.name)),
      h("p",null,d.pages>1?(left?`Vas en la página ${d.page} de ${d.pages}`:`Llegaste a la última de ${d.pages} páginas`):"Una página"),
      h("button",{class:"go",on:{click:()=>openDoc(id,d.name,d.size)}},"Seguir leyendo"))));
  }else desk.replaceChildren(h("div",{class:"now"},h("div",null,h("h1",null,"Abre, edita, firma y crea tus PDF"),h("p",null,"Todo se hace en tu teléfono. Ningún archivo se sube a internet."))));
  $("#quick").replaceChildren(ibtn("open","Abrir PDF",pickPdf),ibtn("images","Imágenes a PDF",()=>startCreator(false)),ibtn("scan","Escanear",()=>startCreator(true)),ibtn("merge","Unir PDF",startMerge));
  document.querySelectorAll(".shelfbar .tab").forEach(b=>b.classList.toggle("on",b.dataset.tab===shelfTab));
  const f=norm($("#filter").value.trim());
  const list=all.filter(([,d])=>(shelfTab==="all"||d.fav)&&(!f||norm(d.name).includes(f)));
  $("#filter").style.visibility=all.length>3||f?"":"hidden";
  $("#shelf").replaceChildren(...(list.length?list.map(([id,d])=>h("div",{class:"book"},d.fav&&h("i",{class:"fv"}),
    h("button",{class:"open",on:{click:()=>openDoc(id,d.name,d.size)}},paper(d),h("div",{class:"nm"},baseName(d.name))),
    h("div",{class:"ft"},h("span",null,d.pages?d.pages+" pág.":kb(d.size)),h("button",{class:"ib","aria-label":"Opciones de "+d.name,on:{click:()=>bookMenu(id)}},icon("more"))))):
    [h("p",{class:"none-msg"},f?"Ningún documento con ese nombre.":shelfTab==="fav"?"Marca un documento como favorito desde sus opciones y aparecerá aquí.":"Los PDF que abras quedarán aquí. También puedes abrirlos desde WhatsApp, Gmail o tus archivos con «Abrir con… Lector PDF».")]));
}
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function bookMenu(id){
  const d=shelf[id];
  menu(baseName(d.name),[["star",d.fav?"Quitar de favoritos":"Añadir a favoritos",()=>{d.fav=!d.fav;shelfSave();drawHome()}],
    ["pen","Cambiar nombre",async()=>{const n=await askText("Cambiar nombre","Cambia el nombre dentro de la app; el archivo original del teléfono queda igual.",baseName(d.name),"Guardar");if(n&&n.trim()){d.name=cleanName(n)+".pdf";if(AN)AN.rename(id,d.name);shelfSave();drawHome()}}],
    ["share","Compartir",()=>host.share(id)],["save","Guardar en el teléfono",()=>host.saveAs(id)],
    ["trash","Quitar del estante",async()=>{if(await ask("Quitar del estante",d.made?"Este PDF lo creaste en la app. Si no lo guardaste en el teléfono, se perderá.":"Se borran también sus marcas y notas. El archivo original del teléfono no se toca.","Quitar","bad")){host.forget(id);delete shelf[id];shelfSave();drawHome()}},null,"bad"]]);
}
async function pickPdf(){
  if(AN){AN.pick();return}
  const [f]=await pickFiles("application/pdf,.pdf",{multiple:false});if(!f)return;
  const id="f"+f.name+f.size;mem.set(id,f);openDoc(id,f.name,f.size);
}
document.querySelectorAll(".shelfbar .tab").forEach(b=>b.onclick=()=>{shelfTab=b.dataset.tab;drawHome()});
$("#filter").oninput=drawHome;
function goHome(){closeReader();show("home");drawHome();bars()}
