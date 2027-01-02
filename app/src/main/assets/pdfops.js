"use strict";
/* Operaciones sobre el PDF con pdf-lib: proteger, reorganizar sin dejar restos y unir. No toca la pantalla. */
const ALLOW={printing:"highResolution",modifying:true,copying:true,annotating:true,fillingForms:true,contentAccessibility:true,documentAssembly:true};
/* AES-256 en su revisión vigente (6): la clave va en UTF-8, así que sirven tildes, ñ y cualquier signo.
   La biblioteca solo escribe la revisión 5; aquí se rehacen los datos de la clave con el resumen de la norma ISO 32000-2 */
const pwBytes=pw=>new TextEncoder().encode(pw.normalize("NFKC")).slice(0,127);
async function aes(key,iv,data){const k=await crypto.subtle.importKey("raw",key,"AES-CBC",false,["encrypt"]);return new Uint8Array(await crypto.subtle.encrypt({name:"AES-CBC",iv},k,data)).slice(0,data.length)}
async function hash6(pw,salt,extra){
  const cat=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o},sha=async(n,d)=>new Uint8Array(await crypto.subtle.digest("SHA-"+n,d));
  let K=await sha(256,cat(pw,salt,extra));
  for(let i=0,last=0;i<64||last>i-32;i++){const one=cat(pw,K,extra),all=new Uint8Array(one.length*64);for(let k=0;k<64;k++)all.set(one,k*one.length);
    const E=await aes(K.slice(0,16),K.slice(16,32),all);let m=0;for(let k=0;k<16;k++)m+=E[k];K=await sha([256,384,512][m%3],E);last=E[E.length-1]}
  return K.slice(0,32);
}
/* Quien tiene la contraseña puede hacer todo, salvo que permissions traiga las restricciones del autor */
async function lockDoc(L,doc,pw,permissions=ALLOW){
  const ctx=doc.context,rnd=n=>crypto.getRandomValues(new Uint8Array(n)),own=pw&&permissions===ALLOW?pw:Array.from(rnd(16),b=>b.toString(16).padStart(2,"0")).join("");
  ctx.header=L.PDFHeader.forVersion(1,"7ext3");doc.encrypt({userPassword:pw||"",ownerPassword:own,permissions});
  const sec=ctx.security,e=sec.encryption,key=new Uint8Array(32),zero=new Uint8Array(16),none=new Uint8Array(0),join=(...a)=>Uint8Array.from(a.flatMap(x=>[...x]));
  for(let i=0;i<32;i++)key[i]=sec.encryptionKey.words[i>>2]>>>(24-i%4*8);
  const make=async(p,extra)=>{const v=rnd(8),k=rnd(8);return[join(await hash6(p,v,extra),v,k),await aes(await hash6(p,k,extra),zero,key)]};
  const[U,UE]=await make(pwBytes(pw||""),none),[O,OE]=await make(pwBytes(own),U),P=e.P|0;
  const perms=await aes(key,zero,join([P&255,P>>8&255,P>>16&255,P>>>24,255,255,255,255,84,97,100,98],rnd(4))),hex=u=>L.PDFHexString.of(Array.from(u,b=>b.toString(16).padStart(2,"0")).join(""));
  const d=ctx.lookup(ctx.trailerInfo.Encrypt),N=k=>L.PDFName.of(k);d.set(N("R"),L.PDFNumber.of(6));for(const[k,v]of Object.entries({U,UE,O,OE,Perms:perms}))d.set(N(k),hex(v));
  ctx.header=L.PDFHeader.forVersion(1,7);
}
const saveDoc=doc=>doc.save({useObjectStreams:true,updateFieldAppearances:false});

/* Archivos muy pesados: se escriben por partes, sin armar antes la copia entera en memoria */
const HEAVY=40e6;
async function savePieces(L,doc){
  await doc.prepareForSave({addDefaultPage:true,updateFieldAppearances:false});
  const pages=doc.getPageCount(),w=L.PDFStreamWriter.forContext(doc.context,50),{size,header,indirectObjects:list,trailer}=await w.computeBufferSize(false),text=t=>Uint8Array.from(t,c=>c.charCodeAt(0));
  async function*parts(){
    const head=new Uint8Array(header.sizeInBytes()+2);header.copyBytesInto(head,0);head.fill(10,-2);yield head;
    for(let i=0;i<list.length;){let j=i,n=0;while(j<list.length&&(j===i||n<1<<20))n+=w.computeIndirectObjectSize(list[j++]);
      const b=new Uint8Array(n);let k=0;for(;i<j;i++){const[r,o]=list[i],a=text(r.objectNumber+" "+r.generationNumber+" obj\n"),z=text("\nendobj\n\n");b.set(a,k);k+=a.length;k+=o.copyBytesInto(b,k);b.set(z,k);k+=z.length;list[i]=null}
      if(k!==n)throw new Error("tamaño inesperado");yield b}
    const end=new Uint8Array(trailer.sizeInBytes());trailer.copyBytesInto(end,0);yield end;
  }
  return{length:size,pages,parts};
}

/* ¿Trae firma digital? El diccionario de firma siempre va sin comprimir y contiene /ByteRange */
function isSigned(u){
  const k=[47,66,121,116,101,82,97,110,103,101];let i=-1;
  while((i=u.indexOf(47,i+1))>-1){let j=1;while(j<10&&u[i+j]===k[j])j++;if(j===10)return true}
  return false;
}

function pdfTools(L){
  const N=s=>L.PDFName.of(s),{PDFDict,PDFArray,PDFRef,PDFStream,PDFName,PDFString,PDFHexString,PDFNull,PDFNumber}=L;
  const isText=x=>x instanceof PDFString||x instanceof PDFHexString;
  const kids=o=>o instanceof PDFDict?o.entries():o instanceof PDFStream?o.dict.entries():o instanceof PDFArray?o.asArray().map((v,i)=>[i,v]):[];

  /* Recorre un árbol de nombres (Names) o de números (Nums) */
  function leaves(ctx,node,key,fn,seen=new Set()){
    if(node instanceof PDFRef){if(seen.has(node))return;seen.add(node)}node=ctx.lookup(node);if(!(node instanceof PDFDict))return;
    const a=ctx.lookup(node.get(N(key)));if(a instanceof PDFArray)for(let i=0;i+1<a.size();i+=2)fn(a.get(i),a.get(i+1));
    const c=ctx.lookup(node.get(N("Kids")));if(c instanceof PDFArray)c.asArray().forEach(x=>leaves(ctx,x,key,fn,seen));
  }
  /* Páginas del árbol, también cuando están agrupadas en ramas */
  function tree(ctx,node,out=[],seen=new Set()){
    const o=ctx.lookup(node);if(!(o instanceof PDFDict))return out;const k=ctx.lookup(o.get(N("Kids")));
    if(!(k instanceof PDFArray)){out.push([node,o]);return out}if(seen.has(o))return out;seen.add(o);k.asArray().forEach(x=>tree(ctx,x,out,seen));return out;
  }
  const treeOf=ctx=>tree(ctx,ctx.lookup(ctx.trailerInfo.Root).get(N("Pages")));
  /* Hay PDF que muestran dos veces la misma página: cada aparición pasa a ser una página propia */
  function unshare(doc){
    const ctx=doc.context,used=new Set(),walk=(node,seen)=>{const o=ctx.lookup(node),k=o instanceof PDFDict&&ctx.lookup(o.get(N("Kids")));if(!(k instanceof PDFArray)||seen.has(o))return;seen.add(o);
      k.asArray().forEach((r,i)=>{const x=ctx.lookup(r);if(x instanceof L.PDFPageLeaf){if(used.has(x))k.set(i,ctx.register(x.clone(ctx)));else used.add(x)}else walk(r,seen)})};
    walk(ctx.lookup(ctx.trailerInfo.Root).get(N("Pages")),new Set());
  }
  /* Destinos con nombre: {nombre: destino} */
  function named(ctx,cat){
    const out=new Map(),val=v=>{v=ctx.lookup(v);return v instanceof PDFDict?ctx.lookup(v.get(N("D"))):v};
    const old=ctx.lookup(cat.get(N("Dests")));if(old instanceof PDFDict)for(const[k,v]of old.entries())out.set(k.decodeText(),val(v));
    const names=ctx.lookup(cat.get(N("Names")));if(names instanceof PDFDict)leaves(ctx,names.get(N("Dests")),"Names",(k,v)=>{k=ctx.lookup(k);if(isText(k))out.set(k.decodeText(),val(v))});return out;
  }
  const explicit=(ctx,names,d)=>{d=ctx.lookup(d);if(d instanceof PDFName||isText(d))d=names.get(d.decodeText());return d instanceof PDFArray?d:null};
  const action=(ctx,o)=>{const a=ctx.lookup(o.get(N("A")));return a instanceof PDFDict&&String(ctx.lookup(a.get(N("S"))))==="/GoTo"?a:null};
  /* Destino de un enlace o de una entrada del índice */
  function destOf(ctx,names,o){const a=action(ctx,o);return explicit(ctx,names,a?a.get(N("D")):o.get(N("Dest")))}
  const targets=(ctx,names,o,dead)=>{const d=destOf(ctx,names,o),r=d&&d.get(0);return r instanceof PDFRef&&dead.has(r)};

  /* Imágenes, patrones y propiedades suelen estar en una lista común a todo el PDF: cada página se queda solo con lo que nombra.
     También se revisan los formularios y patrones anidados. Devuelve false si alguna parte no se pudo leer */
  const SHARED=["XObject","Pattern","Properties","Shading"];
  function slim(ctx,page){
    const done=new Set(),dict=o=>{o=ctx.lookup(o);return o instanceof PDFDict?o:null};
    const read=(s,set)=>{const b=s instanceof L.PDFRawStream?L.decodePDFRawStream(s).decode():s.getUnencodedContents?s.getUnencodedContents():null;if(!b)throw new Error("contenido ilegible");
      let t="";for(let i=0;i<b.length;i+=8192)t+=String.fromCharCode.apply(null,b.subarray(i,i+8192));for(const m of t.matchAll(/\/([^\s\/<>\[\](){}%]+)/g))set.add(PDFName.of(m[1]))};
    const form=o=>{o=ctx.lookup(o);return o instanceof PDFStream&&!done.has(o)?o:null};
    const cut=(holder,streams)=>{
      const res=dict(holder.get(N("Resources")));if(!res)return;const set=new Set(),inner=[];streams.forEach(s=>read(s,set));
      const xo=dict(res.get(N("XObject"))),pt=dict(res.get(N("Pattern"))),fo=dict(res.get(N("Font"))),gs=dict(res.get(N("ExtGState")));
      // El conjunto crece mientras se recorre: lo que no trae recursos propios usa los de quien lo llama
      for(const k of set){
        for(const list of[xo,pt]){const f=list&&form(list.get(k));if(!f)continue;const t=String(ctx.lookup(f.dict.get(N("Subtype"))));if(list===xo&&t!=="/Form")continue;done.add(f);if(dict(f.dict.get(N("Resources"))))inner.push(f);else read(f,set)}
        const g=gs&&dict(gs.get(k)),m=g&&dict(g.get(N("SMask"))),q=m&&form(m.get(N("G")));if(q){done.add(q);if(dict(q.dict.get(N("Resources"))))inner.push(q);else read(q,set)}
        const f=fo&&dict(fo.get(k));if(f&&String(ctx.lookup(f.get(N("Subtype"))))==="/Type3"&&!done.has(f)){done.add(f);const c=dict(f.get(N("CharProcs")));if(c&&!dict(f.get(N("Resources"))))for(const[,p]of c.entries()){const x=ctx.lookup(p);if(x instanceof PDFStream)read(x,set)}}
      }
      const nr=ctx.obj({});for(const[k,v]of res.entries()){const d=SHARED.includes(k.decodeText())&&dict(v);if(!d){nr.set(k,v);continue}const n=ctx.obj({});for(const[a,b]of d.entries())if(set.has(a))n.set(a,b);nr.set(k,n)}
      holder.set(N("Resources"),nr);inner.forEach(f=>cut(f.dict,[f]));
    };
    try{
      const cs=ctx.lookup(page.get(N("Contents")));cut(page,cs instanceof PDFArray?cs.asArray().map(r=>ctx.lookup(r)).filter(Boolean):cs?[cs]:[]);
      const an=ctx.lookup(page.get(N("Annots"))),looks=o=>{o=ctx.lookup(o);if(o instanceof PDFStream){if(!done.has(o)){done.add(o);cut(o.dict,[o])}}else if(o instanceof PDFDict)for(const[,v]of o.entries())looks(v)};
      if(an instanceof PDFArray)an.asArray().forEach(r=>{const a=dict(r);a&&looks(a.get(N("AP")))});return true;
    }catch(e){console.warn("recursos compartidos sin revisar",e);return false}
  }
  /* Los recursos que se heredan del árbol pasan a cada página */
  function own(doc,keys=L.PDFPageLeaf.InheritableEntries){
    const ctx=doc.context,pages=doc.getPages();
    pages.forEach(p=>{for(const k of keys){const v=p.node.getInheritableAttribute(N(k));if(v&&!p.node.get(N(k)))p.node.set(N(k),v)}});
    pages.forEach(p=>{let o=p.node,n=0;while((o=ctx.lookup(o.get(N("Parent"))))instanceof PDFDict&&n++<50)keys.forEach(k=>o.delete(N(k)))});
  }
  /* Deja en la lista de capas solo las que usan estas páginas: el nombre de una capa también puede contar algo */
  function layers(ctx,cat,nodes){
    const oc=ctx.lookup(cat.get(N("OCProperties")));if(!(oc instanceof PDFDict))return;
    const used=new Set(),seen=new Set(),st=[...nodes];
    while(st.length){const o=st.pop();if(seen.has(o))continue;seen.add(o);for(const[k,v]of kids(o)){if(k instanceof PDFName&&k===N("Parent"))continue;const x=ctx.lookup(v);if(!x||x instanceof L.PDFPageLeaf)continue;
      if(x instanceof PDFDict&&String(ctx.lookup(x.get(N("Type"))))==="/OCG"){used.add(x);continue}if(kids(x).length)st.push(x)}}
    const all=new Set((ctx.lookup(oc.get(N("OCGs")))||ctx.obj([])).asArray().map(r=>ctx.lookup(r)));
    const clean=(o,z=new Set())=>{o=ctx.lookup(o);if(z.has(o))return;z.add(o);
      if(o instanceof PDFArray)for(let i=o.size()-1;i>=0;i--){const x=ctx.lookup(o.get(i));if(all.has(x)){if(!used.has(x))o.remove(i)}else clean(x,z)}
      else if(o instanceof PDFDict&&!all.has(o))for(const[k,v]of o.entries()){const x=ctx.lookup(v);if(k===N("Order")&&x instanceof PDFArray&&all.size!==used.size){o.delete(k);continue}clean(x,z)}};
    clean(oc);if(!used.size)cat.delete(N("OCProperties"));
  }

  /* Deja en el documento solo las páginas keep (índices, en ese orden). Lo demás desaparece de verdad:
     enlaces, campos, índice y etiquetas que lo mencionen, y al final todo objeto que ya nadie usa */
  function keepPages(doc,keep,{inline=false,extract=false}={}){
    const ctx=doc.context,cat=doc.catalog,pages=doc.getPages(),names=named(ctx,cat),live=new Set(keep),dead=new Set(),cut=live.size<pages.length,lost=[];
    const labels=inline?null:pageLabels(ctx,cat,pages.length);own(doc);const notes=p=>{const a=ctx.lookup(p.node.get(N("Annots")));return a instanceof PDFArray?a.asArray().filter(r=>r instanceof PDFRef):[]};
    pages.forEach((p,i)=>{if(live.has(i))return;dead.add(p.ref);notes(p).forEach(r=>dead.add(r))});
    for(const i of live)notes(pages[i]).forEach(r=>dead.delete(r));
    for(const i of live){
      const node=pages[i].node,an=ctx.lookup(node.get(N("Annots")));
      if(cut){node.delete(N("B"));if(!slim(ctx,node)&&!lost.includes("resto"))lost.push("resto")}
      if(!(an instanceof PDFArray))continue;const ok=ctx.obj([]);
      for(const r of an.asArray()){const a=ctx.lookup(r);if(!(a instanceof PDFDict))continue;
        if(String(ctx.lookup(a.get(N("Subtype"))))==="/Link"){if(targets(ctx,names,a,dead))continue;if(inline){const d=destOf(ctx,names,a);if(d){a.delete(N("A"));a.set(N("Dest"),d)}}}
        ok.push(r)}
      node.set(N("Annots"),ok);
    }
    const ol=ctx.lookup(cat.get(N("Outlines")));
    if(ol instanceof PDFDict&&(cut||inline)){
      const seen=new Set(),walk=par=>{const list=[];let r=ctx.lookup(par[1]).get(N("First"));
        while(r instanceof PDFRef&&!seen.has(r)){seen.add(r);const o=ctx.lookup(r);if(!(o instanceof PDFDict))break;const next=o.get(N("Next")),c=o.get(N("First"))?walk([0,r]):0;
          if(targets(ctx,names,o,dead)){if(c){o.delete(N("A"));o.delete(N("Dest"));list.push([r,o])}}
          else{if(inline){const d=destOf(ctx,names,o);if(d){o.delete(N("A"));o.set(N("Dest"),d)}}list.push([r,o])}
          r=next}
        const p=ctx.lookup(par[1]);["First","Last","Count"].forEach(k=>p.delete(N(k)));
        list.forEach(([q,o],i)=>{o.set(N("Parent"),par[1]);i?o.set(N("Prev"),list[i-1][0]):o.delete(N("Prev"));i<list.length-1?o.set(N("Next"),list[i+1][0]):o.delete(N("Next"))});
        if(list.length){p.set(N("First"),list[0][0]);p.set(N("Last"),list.at(-1)[0]);p.set(N("Count"),PDFNumber.of(par[0]?list.length:-list.length))}
        return list.length};
      let ref=cat.get(N("Outlines"));if(!(ref instanceof PDFRef)){ref=ctx.register(ol);cat.set(N("Outlines"),ref)}
      if(!walk([1,ref]))cat.delete(N("Outlines"));
    }
    if(cut){
      const pl=o=>{o=ctx.lookup(o);return o instanceof PDFDict?o:null};
      if(cat.get(N("StructTreeRoot")))lost.push("etiquetas");
      ["StructTreeRoot","MarkInfo","Threads","OpenAction","PieceInfo","DPartRoot"].forEach(k=>cat.delete(N(k)));layers(ctx,cat,[...live].map(i=>pages[i].node));
      for(const i of live)pages[i].node.delete(N("StructParents"));
      const form=pl(cat.get(N("AcroForm")));
      if(form){form.delete(N("XFA"));form.delete(N("CO"));const prune=arr=>{const a=ctx.lookup(arr);if(!(a instanceof PDFArray))return null;const n=ctx.obj([]);
          for(const r of a.asArray()){if(r instanceof PDFRef&&dead.has(r))continue;const f=pl(r);if(!f)continue;if(f.get(N("Kids"))){const k=prune(f.get(N("Kids")));if(!k||!k.size()){if(r instanceof PDFRef)dead.add(r);continue}f.set(N("Kids"),k)}n.push(r)}return n};
        const f=prune(form.get(N("Fields")));f&&f.size()?form.set(N("Fields"),f):cat.delete(N("AcroForm"))}
      const nm=pl(cat.get(N("Names")));if(nm){["Dests","Templates","Pages"].forEach(k=>nm.delete(N(k)));
        // Quien extrae unas páginas espera enviar solo esas: ni adjuntos, ni programas, ni el título del documento completo
        if(extract){if(files(ctx,cat).length)lost.push("adjuntos");["EmbeddedFiles","JavaScript"].forEach(k=>nm.delete(N(k)))}}
      if(extract){["AF","AA","Metadata","Collection"].forEach(k=>cat.delete(N(k)));ctx.trailerInfo.Info=undefined}
      cat.delete(N("Dests"));
      const good=[...names].filter(([,d])=>d instanceof PDFArray&&!(d.get(0)instanceof PDFRef&&dead.has(d.get(0))));
      if(good.length&&!inline){const a=ctx.obj([]);good.sort((x,y)=>x[0]<y[0]?-1:1).forEach(([k,d])=>{a.push(PDFHexString.fromText(k));a.push(d)});
        // Los enlaces y el índice buscan por nombre: se pasan a destino directo para no depender de la lista
        for(const i of live){const an=ctx.lookup(pages[i].node.get(N("Annots")));if(an instanceof PDFArray)an.asArray().forEach(r=>{const x=pl(r);if(x&&String(x.get(N("Subtype")))==="/Link"){const d=destOf(ctx,names,x);if(d){x.delete(N("A"));x.set(N("Dest"),d)}}})}
        const fix=(r,s=new Set())=>{while(r instanceof PDFRef&&!s.has(r)){s.add(r);const o=pl(r);if(!o)break;const d=destOf(ctx,names,o);if(d){o.delete(N("A"));o.set(N("Dest"),d)}fix(o.get(N("First")),s);r=o.get(N("Next"))}};
        const root=pl(cat.get(N("Outlines")));root&&fix(root.get(N("First")))}
    }
    // Árbol de páginas nuevo y plano
    const root=L.PDFPageTree.withContext(ctx),ref=ctx.register(root),list=ctx.obj([]);root.set(N("Count"),PDFNumber.of(keep.length));
    for(const i of keep){pages[i].node.set(N("Parent"),ref);list.push(pages[i].ref)}root.set(N("Kids"),list);cat.set(N("Pages"),ref);
    cat.delete(N("PageLabels"));return {dead,list,root,ref,lost,labels:labels&&keep.map(i=>labels[i])};
  }
  /* Numeración propia de las páginas (i, ii, 1, 2…): una entrada por página, para poder reordenarlas */
  function pageLabels(ctx,cat,n){
    const map=new Map();leaves(ctx,cat.get(N("PageLabels")),"Nums",(k,v)=>{k=ctx.lookup(k);v=ctx.lookup(v);if(k instanceof PDFNumber&&v instanceof PDFDict)map.set(k.asNumber(),v)});if(!map.size)return null;
    const out=[];let d=null,from=0;for(let i=0;i<n;i++){if(map.has(i)){d=map.get(i);from=i}const st=d&&ctx.lookup(d.get(N("St")));out.push(d?{s:d.get(N("S")),p:d.get(N("P")),n:(st instanceof PDFNumber?st.asNumber():1)+i-from}:null)}return out;
  }
  function relabel(doc,tr){
    if(!tr.labels)return;const ctx=doc.context,a=ctx.obj([]);tr.labels.forEach((x,i)=>{const d=ctx.obj({});if(x){if(x.s)d.set(N("S"),x.s);if(x.p)d.set(N("P"),x.p);d.set(N("St"),PDFNumber.of(x.n))}a.push(PDFNumber.of(i));a.push(d)});
    const t=ctx.obj({});t.set(N("Nums"),a);doc.catalog.set(N("PageLabels"),t);
  }
  /* Archivos adjuntos: [[nombre, ficha]] */
  function files(ctx,cat){const nm=ctx.lookup(cat.get(N("Names"))),o=[];if(nm instanceof PDFDict)leaves(ctx,nm.get(N("EmbeddedFiles")),"Names",(k,v)=>{k=ctx.lookup(k);if(isText(k))o.push([k.decodeText(),v])});return o}
  /* Página en blanco dentro del árbol plano */
  function blank(doc,tree,at,[w,hh]){
    const ctx=doc.context,p=ctx.register(L.PDFPageLeaf.withContextAndParent(ctx,tree.ref,ctx.obj({})));const d=ctx.lookup(p);d.set(N("Parent"),tree.ref);d.set(N("MediaBox"),ctx.obj([0,0,w,hh]));tree.list.insert(at,p);tree.root.set(N("Count"),PDFNumber.of(tree.list.size()));if(tree.labels)tree.labels.splice(at,0,null);
  }
  /* Quita toda mención a lo eliminado y borra los objetos que quedaron sueltos */
  function sweep(doc,dead=new Set()){
    const ctx=doc.context,t=ctx.trailerInfo,shown=new Set(treeOf(ctx).map(x=>x[1]));
    const run=()=>{
      const seen=new Set(),st=[],push=v=>{if(v instanceof PDFRef){if(!seen.has(v)){seen.add(v);const o=ctx.lookup(v);o&&st.push(o)}}else if(v instanceof PDFDict||v instanceof PDFArray||v instanceof PDFStream)st.push(v)};
      [t.Root,t.Info].forEach(r=>r&&push(r));
      while(st.length){const o=st.pop();for(const[k,v]of kids(o)){
        if(v instanceof PDFRef&&dead.has(v)){if(o instanceof PDFArray)o.set(k,PDFNull);else(o.dict||o).delete(k);continue}push(v)}}
      return seen};
    let seen=run();
    // Si se quitó algo, tampoco puede quedar una página que no se ve (plantillas, versiones viejas)
    if(dead.size){let more=0;for(const r of seen){const o=ctx.lookup(r);if(o instanceof PDFDict&&String(o.get(N("Type")))==="/Page"&&!shown.has(o)){dead.add(r);more++}}if(more)seen=run()}
    for(const[r]of ctx.enumerateIndirectObjects())if(!seen.has(r))ctx.delete(r);
    for(const r of dead)if(ctx.lookup(r))throw new Error("Quedó algo de lo eliminado");
    if(treeOf(ctx).length!==shown.size)throw new Error("Se perdieron páginas");
  }
  /* Une varios: parts=[{doc,name,keep:[índices]}]; order=[{part,i}|{blank}] con i=posición dentro de keep */
  async function merge(parts,order,size){
    const out=await L.PDFDocument.create({updateMetadata:false}),ctx=out.context,cat=out.catalog;ctx.trailerInfo.Info=undefined;
    const root=L.PDFPageTree.withContext(ctx),ref=ctx.register(root),list=ctx.obj([]),marks=[],fields=[],add=[],lay={OCGs:[],ON:[],OFF:[],Order:[],Locked:[],RBGroups:[],AS:[]};let form=null,redraw=false;const used=new Set();
    for(const part of parts){
      const tr=keepPages(part.doc,part.keep,{inline:true});sweep(part.doc,tr.dead);const sc=part.doc.context,scat=part.doc.catalog,refs=tr.list.asArray();
      refs.forEach(r=>{const p=sc.lookup(r);p.delete(N("Parent"));p.delete(N("StructParents"))});
      const an=[];refs.forEach(r=>{const a=sc.lookup(sc.lookup(r).get(N("Annots")));a instanceof PDFArray&&a.asArray().forEach(x=>{const d=sc.lookup(x);d instanceof PDFDict&&d.delete(N("StructParent"))})});
      const cp=L.PDFObjectCopier.for(sc,ctx);part.refs=refs.map(r=>cp.copy(r));
      files(sc,scat).forEach(([k,v])=>add.push([k,cp.copy(v)]));
      // Capas: cada una sigue visible u oculta como en su documento
      const oc=sc.lookup(scat.get(N("OCProperties")));if(oc instanceof PDFDict){const D=sc.lookup(oc.get(N("D"))),take=(d,k)=>{const a=d instanceof PDFDict&&sc.lookup(d.get(N(k)));return a instanceof PDFArray?a.asArray():[]},all=take(oc,"OCGs");
        const on=take(D,"ON");lay.OCGs.push(...all.map(x=>cp.copy(x)));for(const k of["Order","Locked","RBGroups","AS"])lay[k].push(...take(D,k).map(x=>cp.copy(x)));
        lay.OFF.push(...(D instanceof PDFDict&&String(sc.lookup(D.get(N("BaseState"))))==="/OFF"?all.filter(x=>!on.includes(x)):take(D,"OFF")).map(x=>cp.copy(x)))}
      const ol=scat.get(N("Outlines"));if(ol&&sc.lookup(ol)instanceof PDFDict&&sc.lookup(ol).get(N("First"))){const o=ctx.lookup(cp.copy(ol));marks.push([part.name,o.get(N("First")),o.get(N("Last")),part])}else marks.push([part.name,null,null,part]);
      const fm=sc.lookup(scat.get(N("AcroForm")));
      if(fm instanceof PDFDict){fm.delete(N("XFA"));if(String(sc.lookup(fm.get(N("NeedAppearances"))))==="true")redraw=true;const f=cp.copy(fm),fs=ctx.lookup(f.get(N("Fields")));
        if(fs instanceof PDFArray)for(const r of fs.asArray()){const d=ctx.lookup(r);if(!(d instanceof PDFDict))continue;let t=ctx.lookup(d.get(N("T")));t=isText(t)?t.decodeText():"campo";let u=t,k=2;while(used.has(u))u=t+" ("+k+++")";used.add(u);if(u!==t)d.set(N("T"),PDFHexString.fromText(u));if(!d.get(N("DA"))&&f.get(N("DA")))d.set(N("DA"),f.get(N("DA")));fields.push(r)}
        if(!form)form=f;else{const a=ctx.lookup(form.get(N("DR"))),b=ctx.lookup(f.get(N("DR")));if(a instanceof PDFDict&&b instanceof PDFDict){const x=ctx.lookup(a.get(N("Font"))),y=ctx.lookup(b.get(N("Font")));if(y instanceof PDFDict){if(x instanceof PDFDict){for(const[k,v]of y.entries())if(!x.get(k))x.set(k,v)}else a.set(N("Font"),y)}}else if(b instanceof PDFDict)form.set(N("DR"),b)}}
    }
    for(const o of order){if(o.blank){const p=ctx.register(L.PDFPageLeaf.withContextAndParent(ctx,ref,ctx.obj({}))),d=ctx.lookup(p);d.set(N("MediaBox"),ctx.obj([0,0,...size(o)]));list.push(p);continue}
      const r=o.part.refs[o.i];ctx.lookup(r).set(N("Parent"),ref);list.push(r)}
    root.set(N("Kids"),list);root.set(N("Count"),PDFNumber.of(list.size()));cat.set(N("Pages"),ref);
    if(form){const a=ctx.obj([]);fields.forEach(f=>a.push(f));form.set(N("Fields"),a);if(redraw)form.set(N("NeedAppearances"),L.PDFBool.True);if(a.size())cat.set(N("AcroForm"),ctx.register(form))}
    if(lay.OCGs.length){const arr=l=>{const a=ctx.obj([]);l.forEach(x=>a.push(x));return a},D=ctx.obj({}),oc=ctx.obj({});for(const k of["OFF","Order","Locked","RBGroups","AS"])if(lay[k].length)D.set(N(k),arr(lay[k]));oc.set(N("OCGs"),arr(lay.OCGs));oc.set(N("D"),D);cat.set(N("OCProperties"),oc)}
    if(add.length){const seen=new Set(),l=add.map(([k,v])=>{let u=k,n=2;while(seen.has(u))u=k.replace(/(\.[^.]*)?$/," ("+n+++")$1");seen.add(u);return[u,v]}).sort((x,y)=>x[0]<y[0]?-1:1),a=ctx.obj([]),t=ctx.obj({}),nm=ctx.obj({});l.forEach(([k,v])=>{a.push(PDFHexString.fromText(k));a.push(v)});t.set(N("Names"),a);nm.set(N("EmbeddedFiles"),t);cat.set(N("Names"),nm)}
    // El índice de cada documento queda bajo su nombre
    const ol=ctx.obj({Type:"Outlines"}),olr=ctx.register(ol),tops=marks.filter(m=>m[3].refs.length).map(([name,f,l,part])=>{const d=ctx.obj({}),r=ctx.register(d);d.set(N("Title"),PDFHexString.fromText(name));d.set(N("Parent"),olr);const first=order.find(o=>o.part===part);if(first)d.set(N("Dest"),ctx.obj([part.refs[first.i],"Fit"]));
      if(f){d.set(N("First"),f);d.set(N("Last"),l);let n=0,x=f;while(x instanceof PDFRef){const o=ctx.lookup(x);o.set(N("Parent"),r);n++;x=o.get(N("Next"))}d.set(N("Count"),PDFNumber.of(-n))}return[r,d]});
    tops.forEach(([,d],i)=>{if(i)d.set(N("Prev"),tops[i-1][0]);if(i<tops.length-1)d.set(N("Next"),tops[i+1][0])});
    if(tops.length>1||marks.some(m=>m[1])){ol.set(N("First"),tops[0][0]);ol.set(N("Last"),tops.at(-1)[0]);ol.set(N("Count"),PDFNumber.of(tops.length));cat.set(N("Outlines"),olr)}
    sweep(out);return out;
  }
  /* Vacía las páginas dadas (contenido, campos y comentarios) para sustituirlas por una imagen */
  function wipe(doc,list){
    const ctx=doc.context,dead=new Set(),pages=doc.getPages();own(doc,["Resources"]);
    // Otra página puede tener anotada la misma imagen en su lista: se revisan todas las que quedan
    pages.forEach((p,i)=>{if(!list.includes(i+1)&&!slim(ctx,p.node))throw Object.assign(new Error("recursos ilegibles"),{nice:"No se puede asegurar que lo tapado desaparezca de este PDF, así que no se creó la copia. Prueba con «Reducir tamaño», que convierte todas las páginas en imagen."})});
    for(const n of list){const g=pages[n-1],p=g.node,a=ctx.lookup(p.get(N("Annots")));if(a instanceof PDFArray)a.asArray().forEach(r=>r instanceof PDFRef&&dead.add(r));p.set(N("Resources"),ctx.obj({}));["Annots","Contents","B","StructParents","Thumb","PieceInfo","Metadata"].forEach(k=>p.delete(N(k)));
      // La biblioteca recuerda el contenido anterior de la página: se le hace olvidar
      p.set(N("Contents"),ctx.obj([]));p.normalized=false;g.contentStream=g.contentStreamRef=g.font=g.fontKey=undefined}
    ["StructTreeRoot","MarkInfo","Threads"].forEach(k=>doc.catalog.delete(N(k)));
    dropFields(doc,dead);return dead;
  }
  /* Quita del formulario los campos cuyos recuadros ya no existen */
  function dropFields(doc,dead){
    const ctx=doc.context,form=ctx.lookup(doc.catalog.get(N("AcroForm")));if(!(form instanceof PDFDict))return;form.delete(N("XFA"));form.delete(N("CO"));
    const prune=arr=>{const a=ctx.lookup(arr),n=ctx.obj([]);if(!(a instanceof PDFArray))return n;for(const r of a.asArray()){if(r instanceof PDFRef&&dead.has(r))continue;const f=ctx.lookup(r);if(!(f instanceof PDFDict))continue;if(f.get(N("Kids"))){const k=prune(f.get(N("Kids")));if(!k.size()){if(r instanceof PDFRef)dead.add(r);continue}f.set(N("Kids"),k)}n.push(r)}return n};form.set(N("Fields"),prune(form.get(N("Fields"))));
  }
  const nums=(ctx,a)=>{a=ctx.lookup(a);return a instanceof PDFArray?a.asArray().map(x=>{x=ctx.lookup(x);return x instanceof PDFNumber?x.asNumber():0}):null};
  /* Dibujo de un campo o comentario: el que corresponde a su estado actual */
  function looksOf(ctx,a){
    const ap=ctx.lookup(a.get(N("AP")));if(!(ap instanceof PDFDict))return null;let r=ap.get(N("N")),s=ctx.lookup(r);
    if(s instanceof PDFDict&&!(s instanceof PDFStream)){const st=ctx.lookup(a.get(N("AS")));r=st instanceof PDFName?s.get(st):null;s=r&&ctx.lookup(r)}
    return r instanceof PDFRef&&s instanceof PDFStream?[r,s]:null;
  }
  /* Los campos de formulario y los cuadros de otras apps se dibujan siempre encima de la hoja. Para que lo que se añade
     quede de verdad por encima, los que toca hit(rect) pasan a formar parte del dibujo de la página.
     hard: ningún recuadro tocado sobrevive, tenga dibujo o no */
  function settle(doc,index,hit,hard){
    const ctx=doc.context,pg=doc.getPages()[index],an=ctx.lookup(pg.node.get(N("Annots"))),dead=new Set();if(!(an instanceof PDFArray))return dead;
    const keep=ctx.obj([]),ops=[],root=ctx.lookup(doc.catalog.get(N("AcroForm"))),need=root instanceof PDFDict&&String(ctx.lookup(root.get(N("NeedAppearances"))))==="true";let form=null,any=false;
    for(const r of an.asArray()){
      const a=ctx.lookup(r),sub=a instanceof PDFDict?String(ctx.lookup(a.get(N("Subtype")))):"",b=a instanceof PDFDict&&nums(ctx,a.get(N("Rect")));
      const box=b&&b.length===4&&[Math.min(b[0],b[2]),Math.min(b[1],b[3]),Math.max(b[0],b[2]),Math.max(b[1],b[3])];
      if(!box||sub==="/Link"||sub==="/Popup"||!hard&&(sub==="/Text"||sub==="/FileAttachment")||!hit(box,sub)){keep.push(r);continue}
      let look=looksOf(ctx,a);
      // Sin dibujo propio, o con uno que su programa no mantiene al día: se genera a partir del valor
      if(sub==="/Widget"&&(!look||need))try{form=form||doc.getForm();const f=form.getFields().find(f=>f.acroField.getWidgets().some(w=>w.dict===a));if(f&&f.defaultUpdateAppearances&&(f.getText?f.getText():f.getSelected?String(f.getSelected()):"")){f.defaultUpdateAppearances(form.getDefaultFont());look=looksOf(ctx,a)}}catch(e){console.warn("campo sin dibujo",e)}
      const fl=ctx.lookup(a.get(N("F"))),flag=fl instanceof PDFNumber?fl.asNumber():0;
      if(!look&&!hard&&!(flag&34)){keep.push(r);continue}
      any=true;if(r instanceof PDFRef)dead.add(r);if(!look||flag&34)continue;
      const bb=nums(ctx,look[1].dict.get(N("BBox")))||[0,0,box[2]-box[0],box[3]-box[1]],m=nums(ctx,look[1].dict.get(N("Matrix")))||[1,0,0,1,0,0];
      const xs=[],ys=[];for(const x of[bb[0],bb[2]])for(const y of[bb[1],bb[3]]){xs.push(m[0]*x+m[2]*y+m[4]);ys.push(m[1]*x+m[3]*y+m[5])}
      const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,hh=Math.max(...ys)-y0;if(!(w>0&&hh>0))continue;const sx=(box[2]-box[0])/w,sy=(box[3]-box[1])/hh;
      look[1].dict.set(N("Type"),N("XObject"));look[1].dict.set(N("Subtype"),N("Form"));
      ops.push(L.pushGraphicsState(),L.concatTransformationMatrix(sx,0,0,sy,box[0]-x0*sx,box[1]-y0*sy),L.drawObject(pg.node.newXObject("LpA",look[0])),L.popGraphicsState());
    }
    if(!any)return dead;pg.node.set(N("Annots"),keep);if(ops.length)pg.pushOperators(...close(doc,index),...ops);dropFields(doc,dead);return dead;
  }
  /* Hay PDF que dejan abierta una transformación al final de la página: sin cerrarla, lo que se añade sale movido */
  function close(doc,index){
    const ctx=doc.context,p=doc.getPages()[index].node;if(p._shut)return[];p._shut=true;const cs=ctx.lookup(p.get(N("Contents")));let d=0;
    try{for(const s of cs instanceof PDFArray?cs.asArray().map(r=>ctx.lookup(r)):cs?[cs]:[]){if(!(s instanceof L.PDFRawStream))continue;const b=L.decodePDFRawStream(s).decode();if(b.length>4e6)return[];let t="";for(let i=0;i<b.length;i+=8192)t+=String.fromCharCode.apply(null,b.subarray(i,i+8192));
      t=t.replace(/\bID[\s][\s\S]*?\sEI(?=\s|$)/g," ").replace(/\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\)/g," ").replace(/%[^\r\n]*/g," ");for(const m of t.matchAll(/(?:^|[\s\]>)])([qQ])(?=[\s\[<(\/]|$)/g))d=Math.max(0,d+(m[1]==="q"?1:-1))}}catch(e){return[]}
    return Array.from({length:Math.min(d,50)},()=>L.popGraphicsState());
  }
  /* Pone los valores en los campos del formulario. vals={nombre: texto | nombre de la casilla marcada | "Off" | [opciones]} */
  async function fill(doc,vals){
    const ctx=doc.context,form=doc.getForm(),font=form.getDefaultFont(),all=new Map(form.getFields().map(f=>[f.getName(),f]));let n=0;
    for(const[k,v]of Object.entries(vals)){const f=all.get(k);if(!f)continue;const a=f.acroField;n++;
      if(f instanceof L.PDFCheckBox||f instanceof L.PDFRadioGroup){const on=N(String(v));a.dict.set(N("V"),on);a.dict.delete(N("I"));for(const w of a.getWidgets()){const o=w.getOnValue();w.dict.set(N("AS"),o&&String(o)===String(on)?on:N("Off"))}continue}
      if(f instanceof L.PDFTextField){a.dict.delete(N("RV"));const max=f.getMaxLength();f.setText(max===undefined?String(v):String(v).slice(0,max));f.updateAppearances(font);continue}
      if(f instanceof L.PDFDropdown||f instanceof L.PDFOptionList){const list=[].concat(v).filter(x=>x!==""),opts=a.getOptions().map(o=>[(o.value||o.display).decodeText(),(o.display||o.value).decodeText()]);
        // Se dibuja lo que se lee y se guarda el valor interno
        const show=list.map(x=>(opts.find(o=>o[0]===x)||[x,x])[1]);if(show.length)f.select(show);else f.clear();f.updateAppearances(font);const val=list.map(x=>PDFHexString.fromText(x));if(!val.length)a.dict.delete(N("V"));else a.dict.set(N("V"),val.length>1?ctx.obj(val):val[0])}}
    const root=ctx.lookup(doc.catalog.get(N("AcroForm")));root.delete(N("NeedAppearances"));return n;
  }
  /* Resaltados estándar, que otros lectores reconocen y pueden quitar. list=[{p, rects:[[x0,y0,x1,y1] en el PDF], color:[r,g,b], text}] */
  function highlight(doc,list){
    const ctx=doc.context,pages=doc.getPages();
    for(const x of list){const pg=pages[x.p-1],q=[],f=v=>Math.round(v*100)/100,X=x.rects.flatMap(r=>[r[0],r[2]]),Y=x.rects.flatMap(r=>[r[1],r[3]]),box=[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)].map(f);
      let d="/G gs "+x.color.map(f).join(" ")+" rg ";for(const r of x.rects){q.push(r[0],r[3],r[2],r[3],r[0],r[1],r[2],r[1]);d+=[r[0],r[1],r[2]-r[0],r[3]-r[1]].map(f).join(" ")+" re "}
      const ap=ctx.register(ctx.stream(d+"f",{Type:"XObject",Subtype:"Form",BBox:box,Resources:{ExtGState:{G:{Type:"ExtGState",BM:"Multiply"}}},Group:{S:"Transparency"}}));
      const a=ctx.obj({Type:"Annot",Subtype:"Highlight",Rect:box,QuadPoints:q.map(f),C:x.color.map(f),F:4,AP:{N:ap}});a.set(N("P"),pg.ref);if(x.text)a.set(N("Contents"),PDFHexString.fromText(x.text));pg.node.addAnnot(ctx.register(a))}
  }
  /* Vuelve a comprimir solo las fotos; el texto y los dibujos no se tocan. code(bytes|{rgb,w,h,n}, w, h) devuelve {bytes,w,h} en JPG */
  async function photos(doc,code,say){
    const ctx=doc.context,name=(d,k)=>String(ctx.lookup(d.get(N(k)))),num=(d,k)=>{const x=ctx.lookup(d.get(N(k)));return x instanceof PDFNumber?x.asNumber():0},list=[];let saved=0,k=0;
    for(const[r,s]of ctx.enumerateIndirectObjects())if(s instanceof L.PDFRawStream&&name(s.dict,"Subtype")==="/Image"&&s.contents.length>2e4)list.push([r,s]);
    for(const[r,s]of list){k++;if(say)await say(`Foto ${k} de ${list.length}…`);const d=s.dict;if(d.get(N("Decode"))||ctx.lookup(d.get(N("Mask")))instanceof PDFArray||name(d,"ImageMask")==="true"||num(d,"BitsPerComponent")!==8)continue;
      let fl=ctx.lookup(d.get(N("Filter")));if(fl instanceof PDFArray)fl=fl.size()===1?ctx.lookup(fl.get(0)):null;
      let cs=ctx.lookup(d.get(N("ColorSpace"))),n=0;if(cs instanceof PDFArray&&String(ctx.lookup(cs.get(0)))==="/ICCBased"){const p=ctx.lookup(cs.get(1));n=p instanceof PDFStream?num(p.dict,"N"):0}else n={"/DeviceRGB":3,"/DeviceGray":1}[String(cs)]||0;
      if(n!==1&&n!==3)continue;const w=num(d,"Width"),hh=num(d,"Height");let out=null;
      try{if(String(fl)==="/DCTDecode")out=await code(s.contents,w,hh);
        else if(String(fl)==="/FlateDecode"&&!d.get(N("DecodeParms"))){const px=L.decodePDFRawStream(s).decode();if(px.length>=w*hh*n)out=await code({px,n},w,hh)}}catch(e){console.warn("foto sin cambios",e)}
      if(!out||out.bytes.length>s.contents.length*.9)continue;saved+=s.contents.length-out.bytes.length;
      const nd=d.clone(ctx);nd.set(N("Filter"),N("DCTDecode"));nd.delete(N("DecodeParms"));nd.set(N("Width"),PDFNumber.of(out.w));nd.set(N("Height"),PDFNumber.of(out.h));if(n===1)nd.set(N("ColorSpace"),N("DeviceRGB"));ctx.assign(r,L.PDFRawStream.of(nd,out.bytes))}
    return saved;
  }
  /* Un PDF/A modificado ya no cumple la norma: la copia no debe decir que sí */
  function unclaim(doc){
    const ctx=doc.context,r=doc.catalog.get(N("Metadata")),m=ctx.lookup(r);if(!(m instanceof L.PDFRawStream))return;
    try{const t=new TextDecoder().decode(L.decodePDFRawStream(m).decode());if(!/pdfaid:/.test(t))return;const u=t.replace(/<pdfaid:(\w+)>[\s\S]*?<\/pdfaid:\1>/g,"").replace(/\spdfaid:\w+=("[^"]*"|'[^']*')/g,"");
      doc.catalog.set(N("Metadata"),ctx.register(ctx.stream(new TextEncoder().encode(u),{Type:"Metadata",Subtype:"XML"})))}catch(e){}
  }
  /* Autor, programa, fechas y metadatos XMP; también quién escribió cada comentario, quién hizo las capas y los datos de las fotos JPG */
  function anonymize(doc){
    const ctx=doc.context,seen=new Set(),st=[ctx.lookup(ctx.trailerInfo.Root)],name=(d,k)=>String(ctx.lookup(d.get(N(k))));ctx.trailerInfo.Info=undefined;
    while(st.length){const o=st.pop();if(!o||seen.has(o))continue;seen.add(o);const d=o instanceof PDFStream?o.dict:o;
      if(d instanceof PDFDict){["Metadata","PieceInfo","LastModified"].forEach(k=>d.delete(N(k)));
        if(d.get(N("Subtype"))&&d.get(N("Rect"))&&name(d,"Subtype")!=="/Widget")["T","M","CreationDate"].forEach(k=>d.delete(N(k)));
        if(name(d,"Type")==="/OCG"){const u=ctx.lookup(d.get(N("Usage")));u instanceof PDFDict&&u.delete(N("CreatorInfo"))}if(d.get(N("BaseState"))||d.get(N("OFF"))||d.get(N("Order")))d.delete(N("Creator"))}
      for(const[k,v]of kids(o)){const x=ctx.lookup(v);if(x instanceof L.PDFRawStream&&v instanceof PDFRef&&name(x.dict,"Subtype")==="/Image"&&name(x.dict,"Filter")==="/DCTDecode"){const b=bare(x.contents);if(b!==x.contents){x.dict.delete(N("Metadata"));ctx.assign(v,L.PDFRawStream.of(x.dict,b))}}st.push(ctx.lookup(v))}}
    sweep(doc);
  }
  /* JPG sin Exif, XMP ni comentarios; el perfil de color se queda */
  function bare(u){
    if(u[0]!==255||u[1]!==216)return u;const keep=[u.subarray(0,2)];let i=2,cut=0;
    while(i+4<=u.length&&u[i]===255&&u[i+1]!==218){const m=u[i+1],n=2+(u[i+2]<<8|u[i+3]);if(i+n>u.length)return u;if(m===225||m===237||m===254)cut+=n;else keep.push(u.subarray(i,i+n));i+=n}
    if(!cut)return u;keep.push(u.subarray(i));const o=new Uint8Array(u.length-cut);let k=0;for(const x of keep){o.set(x,k);k+=x.length}return o;
  }
  return {keepPages,blank,relabel,sweep,merge,wipe,anonymize,unshare,settle,close,fill,highlight,photos,unclaim,files:doc=>files(doc.context,doc.catalog)};
}
