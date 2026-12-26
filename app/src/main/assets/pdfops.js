"use strict";
/* Operaciones sobre el PDF con pdf-lib: proteger, reorganizar sin dejar restos y unir. No toca la pantalla. */
const ALLOW={printing:"highResolution",modifying:true,copying:true,annotating:true,fillingForms:true,contentAccessibility:true,documentAssembly:true};
/* AES-256. La biblioteca elige el cifrado por la versión del PDF, así que se fija antes.
   Quien tiene la contraseña puede hacer todo; sin contraseña de apertura se conservan las restricciones del autor */
function lockDoc(L,doc,pw,permissions=ALLOW){
  doc.context.header=L.PDFHeader.forVersion(1,"7ext3");
  let own=pw;if(!own)own=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
  doc.encrypt({userPassword:pw,ownerPassword:own,permissions});
}
const saveDoc=doc=>doc.save({useObjectStreams:true,updateFieldAppearances:false});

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

  /* Destinos con nombre: {nombre: destino} */
  function named(ctx,cat){
    const out=new Map(),val=v=>{v=ctx.lookup(v);return v instanceof PDFDict?ctx.lookup(v.get(N("D"))):v};
    const old=ctx.lookup(cat.get(N("Dests")));if(old instanceof PDFDict)for(const[k,v]of old.entries())out.set(k.decodeText(),val(v));
    const names=ctx.lookup(cat.get(N("Names"))),tree=names instanceof PDFDict&&names.get(N("Dests")),seen=new Set();
    const walk=n=>{if(n instanceof PDFRef){if(seen.has(n))return;seen.add(n)}n=ctx.lookup(n);if(!(n instanceof PDFDict))return;
      const a=ctx.lookup(n.get(N("Names")));if(a instanceof PDFArray)for(let i=0;i+1<a.size();i+=2){const k=ctx.lookup(a.get(i));if(isText(k))out.set(k.decodeText(),val(a.get(i+1)))}
      const c=ctx.lookup(n.get(N("Kids")));if(c instanceof PDFArray)c.asArray().forEach(walk)};
    if(tree)walk(tree);return out;
  }
  const explicit=(ctx,names,d)=>{d=ctx.lookup(d);if(d instanceof PDFName||isText(d))d=names.get(d.decodeText());return d instanceof PDFArray?d:null};
  const action=(ctx,o)=>{const a=ctx.lookup(o.get(N("A")));return a instanceof PDFDict&&String(ctx.lookup(a.get(N("S"))))==="/GoTo"?a:null};
  /* Destino de un enlace o de una entrada del índice */
  function destOf(ctx,names,o){const a=action(ctx,o);return explicit(ctx,names,a?a.get(N("D")):o.get(N("Dest")))}
  const targets=(ctx,names,o,dead)=>{const d=destOf(ctx,names,o),r=d&&d.get(0);return r instanceof PDFRef&&dead.has(r)};

  /* Las imágenes suelen estar en una lista común a todo el PDF: cada página se queda solo con las que usa */
  function pruneImages(ctx,page){
    try{
      let res=ctx.lookup(page.get(N("Resources")));if(!(res instanceof PDFDict))return;
      const xo=ctx.lookup(res.get(N("XObject")));if(!(xo instanceof PDFDict)||!xo.keys().length)return;
      const cs=ctx.lookup(page.get(N("Contents"))),list=cs instanceof PDFArray?cs.asArray().map(r=>ctx.lookup(r)):cs?[cs]:[];let text="";
      for(const s of list){const b=s instanceof L.PDFRawStream?L.decodePDFRawStream(s).decode():s.getUnencodedContents?s.getUnencodedContents():null;if(!b)return;for(let i=0;i<b.length;i+=8192)text+=String.fromCharCode.apply(null,b.subarray(i,i+8192));text+="\n"}
      const used=new Set();for(const m of text.matchAll(/\/([^\s\/<>\[\](){}%]+)\s+Do(?![A-Za-z])/g))used.add(PDFName.of(m[1]));
      // Un formulario sin recursos propios usa los de la página: entonces no se toca nada
      for(const k of used){const f=ctx.lookup(xo.get(k));if(f instanceof PDFStream&&String(f.dict.get(N("Subtype")))==="/Form"&&!f.dict.get(N("Resources")))return}
      const nx=ctx.obj({});for(const[k,v]of xo.entries())if(used.has(k))nx.set(k,v);
      const nr=ctx.obj({});for(const[k,v]of res.entries())nr.set(k,v);nr.set(N("XObject"),nx);page.set(N("Resources"),nr);
    }catch(e){console.warn("imágenes compartidas sin revisar",e)}
  }

  /* Deja en el documento solo las páginas keep (índices, en ese orden). Lo demás desaparece de verdad:
     enlaces, campos, índice y etiquetas que lo mencionen, y al final todo objeto que ya nadie usa */
  function keepPages(doc,keep,{inline=false}={}){
    const ctx=doc.context,cat=doc.catalog,pages=doc.getPages(),names=named(ctx,cat),live=new Set(keep),dead=new Set(),cut=live.size<pages.length;
    pages.forEach(p=>{for(const k of L.PDFPageLeaf.InheritableEntries){const v=p.node.getInheritableAttribute(N(k));if(v&&!p.node.get(N(k)))p.node.set(N(k),v)}});
    pages.forEach((p,i)=>{if(live.has(i))return;dead.add(p.ref);const a=ctx.lookup(p.node.get(N("Annots")));if(a instanceof PDFArray)a.asArray().forEach(r=>r instanceof PDFRef&&dead.add(r))});
    for(const i of live){
      const node=pages[i].node,an=ctx.lookup(node.get(N("Annots")));
      if(cut){node.delete(N("B"));pruneImages(ctx,node)}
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
      ["StructTreeRoot","MarkInfo","Threads","OpenAction","PageLabels","PieceInfo"].forEach(k=>cat.delete(N(k)));
      for(const i of live)pages[i].node.delete(N("StructParents"));
      const form=pl(cat.get(N("AcroForm")));
      if(form){form.delete(N("XFA"));form.delete(N("CO"));const prune=arr=>{const a=ctx.lookup(arr);if(!(a instanceof PDFArray))return null;const n=ctx.obj([]);
          for(const r of a.asArray()){if(r instanceof PDFRef&&dead.has(r))continue;const f=pl(r);if(!f)continue;if(f.get(N("Kids"))){const k=prune(f.get(N("Kids")));if(!k||!k.size()){if(r instanceof PDFRef)dead.add(r);continue}f.set(N("Kids"),k)}n.push(r)}return n};
        const f=prune(form.get(N("Fields")));f&&f.size()?form.set(N("Fields"),f):cat.delete(N("AcroForm"))}
      const nm=pl(cat.get(N("Names")));if(nm)nm.delete(N("Dests"));cat.delete(N("Dests"));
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
    return {dead,list,root,ref};
  }
  /* Página en blanco dentro del árbol plano */
  function blank(doc,tree,at,[w,hh]){
    const ctx=doc.context,p=ctx.register(L.PDFPageLeaf.withContextAndParent(ctx,tree.ref,ctx.obj({})));const d=ctx.lookup(p);d.set(N("Parent"),tree.ref);d.set(N("MediaBox"),ctx.obj([0,0,w,hh]));tree.list.insert(at,p);tree.root.set(N("Count"),PDFNumber.of(tree.list.size()));
  }
  /* Quita toda mención a lo eliminado y borra los objetos que quedaron sueltos */
  function sweep(doc,dead=new Set()){
    const ctx=doc.context,seen=new Set(),st=[];
    const push=v=>{if(v instanceof PDFRef){if(!seen.has(v)){seen.add(v);const o=ctx.lookup(v);o&&st.push(o)}}else if(v instanceof PDFDict||v instanceof PDFArray||v instanceof PDFStream)st.push(v)};
    const t=ctx.trailerInfo;[t.Root,t.Info].forEach(r=>r&&push(r));
    while(st.length){const o=st.pop();for(const[k,v]of kids(o)){
      if(v instanceof PDFRef&&dead.has(v)){if(o instanceof PDFArray)o.set(k,PDFNull);else(o.dict||o).delete(k);continue}push(v)}}
    for(const[r]of ctx.enumerateIndirectObjects())if(!seen.has(r))ctx.delete(r);
    // Comprobación final: no puede haber más páginas dentro que las que se ven
    let n=0;for(const[,o]of ctx.enumerateIndirectObjects())if(o instanceof PDFDict&&String(o.get(N("Type")))==="/Page")n++;
    const want=ctx.lookup(ctx.lookup(ctx.lookup(t.Root).get(N("Pages"))).get(N("Kids"))).size();
    if(n!==want)throw new Error("Quedaron páginas ocultas: "+n+" en vez de "+want);
  }
  /* Une varios: parts=[{doc,name,keep:[índices]}]; order=[{part,i}|{blank}] con i=posición dentro de keep */
  async function merge(parts,order,size){
    const out=await L.PDFDocument.create({updateMetadata:false}),ctx=out.context,cat=out.catalog;ctx.trailerInfo.Info=undefined;
    const root=L.PDFPageTree.withContext(ctx),ref=ctx.register(root),list=ctx.obj([]),marks=[],fields=[];let form=null;const used=new Set();
    for(const part of parts){
      const tr=keepPages(part.doc,part.keep,{inline:true});sweep(part.doc,tr.dead);const sc=part.doc.context,scat=part.doc.catalog,refs=tr.list.asArray();
      refs.forEach(r=>{const p=sc.lookup(r);p.delete(N("Parent"));p.delete(N("StructParents"))});
      const an=[];refs.forEach(r=>{const a=sc.lookup(sc.lookup(r).get(N("Annots")));a instanceof PDFArray&&a.asArray().forEach(x=>{const d=sc.lookup(x);d instanceof PDFDict&&d.delete(N("StructParent"))})});
      const cp=L.PDFObjectCopier.for(sc,ctx);part.refs=refs.map(r=>cp.copy(r));
      const ol=scat.get(N("Outlines"));if(ol&&sc.lookup(ol)instanceof PDFDict&&sc.lookup(ol).get(N("First"))){const o=ctx.lookup(cp.copy(ol));marks.push([part.name,o.get(N("First")),o.get(N("Last")),part])}else marks.push([part.name,null,null,part]);
      const fm=sc.lookup(scat.get(N("AcroForm")));
      if(fm instanceof PDFDict){fm.delete(N("XFA"));const f=cp.copy(fm),fs=ctx.lookup(f.get(N("Fields")));
        if(fs instanceof PDFArray)for(const r of fs.asArray()){const d=ctx.lookup(r);if(!(d instanceof PDFDict))continue;let t=ctx.lookup(d.get(N("T")));t=isText(t)?t.decodeText():"campo";let u=t,k=2;while(used.has(u))u=t+" ("+k+++")";used.add(u);if(u!==t)d.set(N("T"),PDFHexString.fromText(u));if(!d.get(N("DA"))&&f.get(N("DA")))d.set(N("DA"),f.get(N("DA")));fields.push(r)}
        if(!form)form=f;else{const a=ctx.lookup(form.get(N("DR"))),b=ctx.lookup(f.get(N("DR")));if(a instanceof PDFDict&&b instanceof PDFDict){const x=ctx.lookup(a.get(N("Font"))),y=ctx.lookup(b.get(N("Font")));if(y instanceof PDFDict){if(x instanceof PDFDict){for(const[k,v]of y.entries())if(!x.get(k))x.set(k,v)}else a.set(N("Font"),y)}}else if(b instanceof PDFDict)form.set(N("DR"),b)}}
    }
    for(const o of order){if(o.blank){const p=ctx.register(L.PDFPageLeaf.withContextAndParent(ctx,ref,ctx.obj({}))),d=ctx.lookup(p);d.set(N("MediaBox"),ctx.obj([0,0,...size(o)]));list.push(p);continue}
      const r=o.part.refs[o.i];ctx.lookup(r).set(N("Parent"),ref);list.push(r)}
    root.set(N("Kids"),list);root.set(N("Count"),PDFNumber.of(list.size()));cat.set(N("Pages"),ref);
    if(form){const a=ctx.obj([]);fields.forEach(f=>a.push(f));form.set(N("Fields"),a);if(a.size())cat.set(N("AcroForm"),ctx.register(form))}
    // El índice de cada documento queda bajo su nombre
    const ol=ctx.obj({Type:"Outlines"}),olr=ctx.register(ol),tops=marks.filter(m=>m[3].refs.length).map(([name,f,l,part])=>{const d=ctx.obj({}),r=ctx.register(d);d.set(N("Title"),PDFHexString.fromText(name));d.set(N("Parent"),olr);const first=order.find(o=>o.part===part);if(first)d.set(N("Dest"),ctx.obj([part.refs[first.i],"Fit"]));
      if(f){d.set(N("First"),f);d.set(N("Last"),l);let n=0,x=f;while(x instanceof PDFRef){const o=ctx.lookup(x);o.set(N("Parent"),r);n++;x=o.get(N("Next"))}d.set(N("Count"),PDFNumber.of(-n))}return[r,d]});
    tops.forEach(([,d],i)=>{if(i)d.set(N("Prev"),tops[i-1][0]);if(i<tops.length-1)d.set(N("Next"),tops[i+1][0])});
    if(tops.length>1||marks.some(m=>m[1])){ol.set(N("First"),tops[0][0]);ol.set(N("Last"),tops.at(-1)[0]);ol.set(N("Count"),PDFNumber.of(tops.length));cat.set(N("Outlines"),olr)}
    sweep(out);return out;
  }
  /* Vacía las páginas dadas (contenido, campos y comentarios) para sustituirlas por una imagen */
  function wipe(doc,list){
    const ctx=doc.context,dead=new Set(),pages=doc.getPages();
    for(const n of list){const g=pages[n-1],p=g.node,a=ctx.lookup(p.get(N("Annots")));if(a instanceof PDFArray)a.asArray().forEach(r=>r instanceof PDFRef&&dead.add(r));p.set(N("Resources"),ctx.obj({}));["Annots","Contents","B","StructParents","Thumb","PieceInfo","Metadata"].forEach(k=>p.delete(N(k)));
      // La biblioteca recuerda el contenido anterior de la página: se le hace olvidar
      p.set(N("Contents"),ctx.obj([]));p.normalized=false;g.contentStream=g.contentStreamRef=g.font=g.fontKey=undefined}
    ["StructTreeRoot","MarkInfo","Threads"].forEach(k=>doc.catalog.delete(N(k)));
    const form=ctx.lookup(doc.catalog.get(N("AcroForm")));
    if(form instanceof PDFDict){form.delete(N("XFA"));form.delete(N("CO"));const prune=arr=>{const a=ctx.lookup(arr),n=ctx.obj([]);if(!(a instanceof PDFArray))return n;for(const r of a.asArray()){if(r instanceof PDFRef&&dead.has(r))continue;const f=ctx.lookup(r);if(!(f instanceof PDFDict))continue;if(f.get(N("Kids"))){const k=prune(f.get(N("Kids")));if(!k.size()){dead.add(r);continue}f.set(N("Kids"),k)}n.push(r)}return n};form.set(N("Fields"),prune(form.get(N("Fields"))))}
    return dead;
  }
  /* Autor, programa, fechas y metadatos XMP */
  function anonymize(doc){doc.context.trailerInfo.Info=undefined;doc.catalog.delete(N("Metadata"));doc.getPages().forEach(p=>{p.node.delete(N("Metadata"));p.node.delete(N("PieceInfo"))});doc.catalog.delete(N("PieceInfo"));sweep(doc)}
  return {keepPages,blank,sweep,merge,wipe,anonymize};
}
