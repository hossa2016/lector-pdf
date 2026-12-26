/* Se escribe a la antigua para que funcione incluso en el WebView que no puede con el resto */
if(!window.structuredClone||!Element.prototype.replaceChildren){
  document.body.innerHTML='<p style="padding:32px 24px;font:18px/1.5 sans-serif">Tu teléfono necesita una versión más nueva de «Android System WebView» para abrir Lector PDF. Actualízala en Play Store y vuelve a entrar.</p>';
  throw new Error("WebView antiguo");
}
