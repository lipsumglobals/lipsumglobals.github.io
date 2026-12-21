/* Only suppress native actions induced by the decorative artwork. */
(() => {
  'use strict';
  const tree=document.querySelector('.tree');
  const word=document.querySelector('.word');
  const cancel=e=>{if(e.cancelable)e.preventDefault()};
  for(const node of [tree,word])node?.addEventListener('selectstart',cancel);
  tree?.addEventListener('dragstart',cancel);
  tree?.addEventListener('contextmenu',e=>{
    if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)cancel(e);
  });
})();
