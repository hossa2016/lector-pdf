"use strict";
/* Llenar formularios. R.fill={nombre del campo: valor}; el PDF original no cambia hasta crear la copia */
const viewBox=(vp,r)=>{const q=vp.convertToViewportRectangle(r);return{x:Math.min(q[0],q[2]),y:Math.min(q[1],q[3]),w:Math.abs(q[2]-q[0]),h:Math.abs(q[3]-q[1])}};
const canFill=a=>a.subtype==="Widget"&&!a.readOnly&&!a.hidden&&!a.pushButton&&!!a.fieldName&&["Tx","Btn","Ch"].includes(a.fieldType);
async function hasForm(r){try{const o=await r.pdf.getFieldObjects();return r.form=!!o&&Object.values(o).some(l=>l.some(f=>f.editable!==false&&["text","checkbox","radiobutton","combobox","listbox"].includes(f.type)))}catch(e){return r.form=false}}
const filled=()=>R?Object.keys(R.fill).length:0;
const valueOf=a=>a.fieldName in R.fill?R.fill[a.fieldName]:a.fieldValue;
const fieldName=a=>(a.alternativeText||a.fieldName.split(".").pop().replace(/\[\d+\]/g,"").replace(/_+/g," ")).trim()||"Campo";
const isOn=a=>{const v=valueOf(a);return a.checkBox?v===a.exportValue:v===a.buttonValue};
/* Cada campo es un botón sobre la hoja; los que se llenaron muestran su valor */
function drawFields(p){
  p.el.querySelectorAll(".fld").forEach(x=>x.remove());if(!p.fields||!R)return;
  for(const f of p.fields){const{a,box}=f,set=a.fieldName in R.fill,b=h("button",{class:"fld"+(set?" set":""),style:`left:${box.x/p.w*100}%;top:${box.y/p.h*100}%;width:${box.w/p.w*100}%;height:${box.h/p.h*100}%`,on:{click:()=>tapField(p.i,a)}});
    let v=set?valueOf(a):"",say=fieldName(a);
    if(a.checkBox||a.radioButton){const on=isOn(a);say+=on?", marcada":", sin marcar";if(set&&on)b.append(icon("check"))}
    else{const t=Array.isArray(v)?v.map(x=>show1(a,x)).join(", "):show1(a,v);say+=t||valueOf(a)?": "+(t||valueOf(a)):", vacío";
      if(set){const z=Math.max(5,a.multiLine?10:Math.min(12,box.h*.66));b.append(h("span",{class:a.multiLine?"ml":"",style:`font-size:calc(var(--scale-factor)*${z}px)`},t))}}
    b.setAttribute("aria-label",say);p.el.append(b)}
}
const show1=(a,v)=>{const o=(a.options||[]).find(o=>o.exportValue===v);return o?o.displayValue:String(v==null?"":v)};
function setField(name,v){
  R.fill={...R.fill,[name]:v};P.forEach(p=>p&&p.fields&&drawFields(p));drawFill();
  const r=R;clearTimeout(setField.t);setField.t=setTimeout(()=>{if(Object.keys(r.fill).length&&shelf[r.id])putDraft("fill:"+r.id,{name:r.name,vals:r.fill})},250);
}
function tapField(page,a){
  if(E)return;if(a.checkBox){setField(a.fieldName,isOn(a)?"Off":a.exportValue);return}
  if(a.radioButton){setField(a.fieldName,a.buttonValue);return}
  fieldSheet(page,a);
}
async function fieldSheet(page,a){
  const r=R,now=valueOf(a),err=h("p",{class:"err",role:"alert"}),max=a.maxLen>0?a.maxLen:0;let inp,read;
  if(a.fieldType==="Ch"&&!a.multiSelect){inp=h("select",{"aria-label":fieldName(a)},h("option",{value:""},"Sin elegir"),(a.options||[]).map(o=>h("option",{value:o.exportValue},o.displayValue)));inp.value=[].concat(now)[0]||"";read=()=>inp.value}
  else if(a.fieldType==="Ch"){const on=new Set([].concat(now||[]));inp=h("div",null,(a.options||[]).map(o=>check(o.displayValue,on.has(o.exportValue),v=>v?on.add(o.exportValue):on.delete(o.exportValue))));read=()=>[...on]}
  else{inp=a.multiLine?h("textarea",{rows:4}):h("input",{type:"text",autocomplete:"off",enterKeyHint:"next"});inp.value=now==null?"":String(now).replace(/\r\n?/g,"\n");if(max)inp.maxLength=max;inp.setAttribute("aria-label",fieldName(a));read=()=>inp.value}
  const go=next=>{const v=read();if(typeof v==="string"&&!latin(v.replace(/\n/g,""))){err.textContent="Los formularios solo aceptan letras latinas, números y signos comunes, sin emojis.";inp.focus();return}closeSheet({v,next})};
  if(inp.tagName==="INPUT")inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();go(true)}};
  const p=sheet(h("h3",null,fieldName(a)),h("p",null,"Página "+page+(max?`. Hasta ${max} caracteres`:"")+(a.required?". Obligatorio":"")+(a.actions&&a.actions.Calculate?". Este PDF lo calcula solo en otros programas; aquí escríbelo tú":"")+"."),inp,err,
    h("div",{class:"row"},act("Cancelar",null),h("button",{class:"b",on:{click:()=>go(true)}},"Siguiente campo"),h("button",{class:"b pri",on:{click:()=>go(false)}},"Listo")));
  if(inp.focus&&a.fieldType==="Tx")setTimeout(()=>inp.focus(),60);
  const o=await p;if(!o||R!==r)return;if(JSON.stringify(o.v)!==JSON.stringify(now==null?"":now))setField(a.fieldName,o.v);if(o.next)nextField(page,a);
}
/* Todos los campos en orden de lectura */
async function allFields(){
  const r=R;if(r.fields)return r.fields;const l=[];
  for(let i=1;i<=Math.min(r.pdf.numPages,400);i++){const pg=await r.pdf.getPage(i),vp=pg.getViewport({scale:1}),seen=new Set();
    l.push(...(await pg.getAnnotations()).filter(canFill).map(a=>({i,a,b:viewBox(vp,a.rect)})).sort((x,y)=>Math.abs(x.b.y-y.b.y)>6?x.b.y-y.b.y:x.b.x-y.b.x).filter(x=>!x.a.radioButton||!seen.has(x.a.fieldName)&&seen.add(x.a.fieldName)))}
  return r.fields=l;
}
async function nextField(page,a){
  const r=R,l=await allFields();if(R!==r||E)return;const k=a?l.findIndex(x=>x.a.id===a.id):-1,x=l.slice(k+1).find(x=>!x.a.checkBox&&!x.a.radioButton&&!String(valueOf(x.a)||"").trim());
  if(!x){toast(a?"Ese era el último campo vacío. Revisa las casillas y toca «Guardar copia».":"No hay campos vacíos. Toca cualquiera para cambiarlo.",4500);return}
  if(x.i!==R.cur)goTo(x.i,false);fieldSheet(x.i,x.a);
}
function drawFill(){
  const n=filled(),b=$("#fill");b.classList.toggle("open",n>0);if(!n)return;$("#msg").classList.contains("show")&&$("#msg").classList.add("up");
  b.replaceChildren(h("span",{class:"grow"},n===1?"1 campo lleno":n+" campos llenos"),h("button",{class:"b",on:{click:async()=>{const r=R;if(await ask("¿Borrar lo que llenaste?","El formulario vuelve a quedar como estaba.","Borrar","bad")&&R===r)clearFill(r)}}},"Borrar"),h("button",{class:"b pri",on:{click:saveForm}},"Guardar copia"));
}
function clearFill(r){clearTimeout(setField.t);r.fill={};dropDraft("fill:"+r.id);if(R===r){P.forEach(p=>p&&p.fields&&drawFields(p));drawFill()}}
async function saveForm(){
  const r=R,page=r.cur,v=await sheet(h("h3",null,"Guardar el formulario"),h("p",null,"«Ya no se puede cambiar» deja lo escrito como parte de la hoja: es lo mejor para enviarlo. «Se puede seguir llenando» conserva los campos."),h("div",{class:"row"},act("Se puede seguir llenando","open"),act("Ya no se puede cambiar","flat","pri")));if(!v||R!==r)return;
  const flat=v==="flat",o=await remake("lleno",async(doc,pdf)=>{if(!flat)return;const T=pdfTools(await pdfLib()),dead=new Set();for(let i=0;i<pdf.numPages;i++)T.settle(doc,i,(b,s)=>s==="/Widget",true).forEach(x=>dead.add(x));T.sweep(doc,dead)},{wipes:flat,flag:flat?undefined:lib.PermissionFlag.FILL_INTERACTIVE_FORMS,note:"El original sigue sin llenar."});
  if(o){clearFill(r);openCopy(o,page)}
}
