'use strict';
const doc=document.documentElement;
const opts=new URLSearchParams(location.search);
const reduce=matchMedia('(prefers-reduced-motion: reduce)'), fine=matchMedia('(hover:hover) and (pointer:fine)');
const photo=document.querySelector('#photo'), canvas=document.querySelector('#wind'), tree=document.querySelector('.tree');
const still=opts.has('still');
const fxLayer=document.querySelector('#mono-fx');
const variant=2;
doc.dataset.mono=String(variant);
const fx=window.createMonoGlitch?.(fxLayer,photo,tree);
const fallbackCanvas=document.querySelector('#wind-soft');
const input=still?null:window.installWindInput?.(tree);
let gpu=null, soft=null, raf=0, frameAt=null, drawAt=0, time=0;
function start(){if(raf||still||reduce.matches||document.hidden)return;raf=requestAnimationFrame(loop)}
function stop(){
 if(raf)cancelAnimationFrame(raf);
 raf=0;frameAt=null;drawAt=0;gpu?.resetTiming?.();input?.reset();fx?.reset();
}
window.bonsaiFrame=(time,now)=>({time,now,colorTime:0,input:reduce.matches?null:input?.sample(now),gust:0,reducedMotion:reduce.matches,variant});
function render(state){
 tree.dataset.colorPhase='mono';
 if(!opts.has('no-gl'))gpu??=window.mountBonsai?.(canvas,photo);
 if(gpu?.ready&&gpu.draw(state)){
   tree.dataset.live='true';tree.dataset.render='webgl';
 } else if(photo.complete&&photo.naturalWidth){
   soft??=window.mountBonsaiSoft?.(fallbackCanvas,photo);
   if(soft?.draw(state)){tree.dataset.live='true';tree.dataset.render='canvas2d';}
   else{delete tree.dataset.live;delete tree.dataset.render;}
 }
 if(tree.dataset.live&&!doc.dataset.entry){
   const source=tree.dataset.render==='webgl'?canvas:fallbackCanvas;
   fx?.draw({...state,tier:gpu?.quality?.tier||0},source,'v'+variant);
 }

}
window.bonsaiHandoff=(t,now)=>{
 if(still||reduce.matches||document.hidden)return;
 time=t;render(window.bonsaiFrame(t,now));
 // Start the silver act after the first real GPU/Canvas frame is submitted.
 // Cold shader compilation must not count towards the colour choreography.
 frameAt=performance.now();
};
function stillFrame(){stop();delete tree.dataset.live;delete tree.dataset.render;
 // No animation is the final composition, not the previous silver intro frame.
 tree.dataset.colorPhase='mono';
}
function loop(now){
 raf=0;
 if(reduce.matches){stillFrame();return;}if(still||document.hidden)return;
 if(doc.dataset.entry){raf=requestAnimationFrame(loop);return;}
 if(frameAt!==null){
   const elapsed=Math.max(0,(now-frameAt)/1000);
   time+=Math.min(.25,elapsed);
 }
 frameAt=now;
 gpu?.sampleFrame?.(now);
 const budget=1000/(gpu?.ready?(gpu?.quality?.fps||60):28);
 if(!drawAt||now+.65>=drawAt){
   drawAt=(!drawAt||now-drawAt>budget*2)?now+budget:drawAt+budget;
   render(window.bonsaiFrame(time,now));
 }
 raf=requestAnimationFrame(loop);
}
function visible(){if(reduce.matches)stillFrame();else if(document.hidden)stop();else start()}
function clearEntry(){delete doc.dataset.entry;}
window.bonsaiWarm=()=>{
 if(gpu||still||reduce.matches||document.hidden||opts.has('no-gl')||!doc.dataset.entry)return;
 gpu=window.mountBonsai?.(canvas,photo);
 if(gpu?.ready)gpu.draw({...window.bonsaiFrame(2,performance.now()),prewarm:true});
};
if(doc.dataset.entry)window.setTimeout(clearEntry,9500);
document.addEventListener('visibilitychange',visible);
reduce.addEventListener('change',()=>{if(reduce.matches)clearEntry();visible()});
photo.addEventListener('load',start,{once:true});canvas.addEventListener('webglcontextlost',()=>{delete tree.dataset.live});
window.addEventListener('pagehide',e=>{stop();if(!e.persisted){gpu?.destroy();soft?.destroy();input?.destroy();fx?.destroy();gpu=null;soft=null}});
window.addEventListener('pageshow',visible);
for(const a of document.querySelectorAll('.social')){
 let raf2=0,nx=.5,ny=.42,ax=.5,ay=.42,nlift=0,lift=0;
 function step(){raf2=0;ax+=(nx-ax)*.17;ay+=(ny-ay)*.17;lift+=(nlift-lift)*.17;
  a.style.setProperty('--control-x',(ax*100).toFixed(1)+'%');
  a.style.setProperty('--control-y',(ay*100).toFixed(1)+'%');
  a.style.setProperty('--control-shift-x',((ax-.5)*4.0*lift).toFixed(2)+'px');
  a.style.setProperty('--control-shift-y',((ay-.42)*2.6*lift).toFixed(2)+'px');
  if(Math.abs(nx-ax)+Math.abs(ny-ay)+Math.abs(nlift-lift)>.008)raf2=requestAnimationFrame(step);
 }
 function bump(){if(!raf2)raf2=requestAnimationFrame(step)}
 a.addEventListener('pointermove',e=>{if(!fine.matches||reduce.matches)return;const r=a.getBoundingClientRect();nx=(e.clientX-r.left)/r.width;ny=(e.clientY-r.top)/r.height;nlift=1;bump()},{passive:true});
 a.addEventListener('pointerleave',()=>{nx=.5;ny=.42;nlift=0;bump()});
}
visible();

