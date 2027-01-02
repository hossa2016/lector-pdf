"use strict";
/* Trabajo a medias. Todo lo que se puede perder si Android cierra la app pasa por aquí.
   Claves en la base «drafts»: edit:<id> (edición), org:<id> (orden de páginas), fill:<id> (formulario), creator (fotos), merge (unir);
   shot:<k> y mf:<k> guardan las fotos y los PDF que usan creator, org y merge */
const PER=["edit","org","fill"];
async function putDraft(k,d){
  if(await idb.set("drafts",k,{t:Date.now(),...d})!==undefined)return true;
  return noRoom();
}
function noRoom(){if(!noRoom.said){noRoom.said=true;toast("No hay espacio para guardar lo que llevas. Termina antes de cerrar la app.",6000)}return false}
async function dropDraft(k){const d=await idb.get("drafts",k);await idb.del("drafts",k);for(const b of d&&d.src||[])if(b)await idb.del("drafts","mf:"+b)}
/* El mismo documento llegó por otra vía: su trabajo a medias pasa al nuevo */
async function moveDrafts(a,b){for(const k of PER){const d=await idb.get("drafts",k+":"+a);if(!d)continue;if(!(await idb.get("drafts",k+":"+b)))await idb.set("drafts",k+":"+b,d);await idb.del("drafts",k+":"+a)}}
/* Guarda ya mismo lo que está en pantalla, para seguir otro día */
async function keepWork(){
  if(E){E.later=true;return saveEditDraft()}
  if(C){C.later=true;clearTimeout(draftShots.t);shotQ=shotQ.then(saveShots).catch(()=>false);return await shotQ!==false}
  if(O){O.later=true;return saveOrgDraft()}
  return true;
}
/* Documentos con algo a medias, para marcarlos en el estante */
let halves=new Map();
async function findHalves(){
  const m=new Map();for(const k of await idb.keys("drafts")||[]){const[a,id]=String(k).split(":");if(PER.includes(a)&&shelf[id])m.set(id,a);else if(k==="creator"||k==="merge")m.set(k,(await idb.get("drafts",k)||{}).list||[])}
  const same=m.size===halves.size&&[...m.keys()].every(k=>halves.has(k));halves=m;return!same;
}
