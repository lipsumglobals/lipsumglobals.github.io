/* Native href, no navigation interception. A short physical tap can leave a
   102ms visual afterimage only; holding never creates a second click pulse. */
(() => {
 'use strict';
 const nav=document.querySelector('nav.links'); if(!nav)return;
 const media=window.matchMedia('(prefers-reduced-motion: reduce)');
 const CONTACT=102;
 let key=null,pid=null,began=0,timer=0;
 const options={passive:true};
 function anchor(e){return e.target?.closest?.('nav.links > a.social[href]')||null}
 function clear(){clearTimeout(timer);timer=0;key?.classList.remove('is-pressed');key=null;pid=null;}
 function start(a,p){
   if(!a||media.matches)return;
   clear();key=a;pid=p;began=performance.now();key.classList.add('is-pressed');
 }
 function end(){
   if(!key)return;
   pid=null; // touch browsers follow pointerup with pointerout; do not cancel the afterimage.
   const wait=Math.max(0,CONTACT-(performance.now()-began));
   if(wait>1){ clearTimeout(timer);timer=setTimeout(clear,wait); }else clear();
 }
 nav.addEventListener('pointerdown',e=>{if(e.button===0&&e.isPrimary!==false)start(anchor(e),e.pointerId)},options);
 window.addEventListener('pointerup',e=>{if(e.pointerId===pid)end()},options);
 window.addEventListener('pointercancel',e=>{if(e.pointerId===pid)clear()},options);
 nav.addEventListener('pointerout',e=>{if(key&&e.pointerId===pid&&!key.contains(e.relatedTarget))clear()},options);
 nav.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.repeat)start(anchor(e),'key')},options);
 window.addEventListener('keyup',e=>{if(e.key==='Enter'&&pid==='key')end()},options);
 /* Accessibility tools may invoke a link without pointer/key events. */
 nav.addEventListener('click',e=>{const a=anchor(e);if(a&&e.detail===0&&!key){start(a,'assist');end()}},options);
 window.addEventListener('blur',clear,options);
 window.addEventListener('pagehide',clear,options);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()},options);
 if(media.addEventListener)media.addEventListener('change',clear);else media.addListener?.(clear);
})();
