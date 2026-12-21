/* lipsumglobals · local photographic fragmentation; no global image filter. */
(() => {'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const arms=[
 [.733,.219,.552,.134,.626,.136,.150,.132],[.737,.205,.891,.133,.808,.120,.148,.126],
 [.641,.369,.352,.283,.475,.287,.209,.125],[.704,.413,.924,.350,.854,.355,.156,.109],
 [.518,.539,.188,.445,.325,.438,.203,.128],[.518,.685,.057,.666,.202,.624,.223,.138]
];
// Same ordered 4×4 pattern and four-point block sampling as the Hybrid intro.
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const gridSteps=[2,4,8,16];
const shades=Array.from({length:256},(_,i)=>'rgb('+i+','+i+','+i+')');
const seedSession=()=>{
 try{const b=new Uint32Array(1);return globalThis.crypto.getRandomValues(b)[0]}catch{return Math.floor(Math.random()*4294967296)>>>0}
};
const resolve=m=>/^(?:v?1|subtle)/i.test(String(m))?.61:/^(?:v?3|experimental)/i.test(String(m))?1.46:1;
window.createMonoGlitch=function(canvas,img,tree){
 if(!canvas||!img||!tree)return null;const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return null;
 const scratch=document.createElement('canvas'), q=scratch.getContext('2d',{willReadFrequently:true});
 const lo=document.createElement('canvas'), lr=lo.getContext('2d');
 let grids=new Map(), buckets=arms.map(()=>[]), W=0,H=0,dpr=1, raw=null,sourceId='', previous=-1, openingPulse=false,
 nextTouch=0, events=[],energy=[0,0,0,0,0,0], poses=new Float32Array(24),oldPose=new Float32Array(24), initialized=false,seed=seedSession(),
 holdId=null, holdXY=[.5,.4], holdStart=0,held=0,dirty=false, destroyed=false;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const rr=(a,b)=>a+(b-a)*rand();
 // Five independent renewal processes; each draws again only after firing.
 const spec=[
  ['micro','micro',1,4],['displacement','chips',3,8],['fragmentation','gust',7,16],
  ['signal','strip',10,25],['wave','dither',25,50]
 ];
 const deadlines=new Float64Array(5),scheduled={micro:0,displacement:0,fragmentation:0,signal:0,wave:0}, capacity=6;
 let highWater=0;
 function gap(i,wind){const r=spec[i];return mix(r[2],r[3],Math.pow(rand(),1+.72*clamp(wind,0,1)))}
 function read(){
  const id=img.currentSrc||img.src||'photo';if(raw&&id===sourceId)return true;if(!(img.naturalWidth&&img.complete))return false;
  sourceId=id;scratch.width=256;scratch.height=Math.max(1,Math.round(256*img.naturalHeight/img.naturalWidth));
  try{q.drawImage(img,0,0,scratch.width,scratch.height);raw=q.getImageData(0,0,scratch.width,scratch.height).data}catch{return false}
  grids.clear();buckets=arms.map(()=>[]);
  for(let y=1;y<scratch.height*.754;y++)for(let x=1;x<255;x++){
   const off=4*(y*256+x), l=Math.round(raw[off]*.2126+raw[off+1]*.7152+raw[off+2]*.0722);
   if(l<32||raw[off+3]<165)continue;const u=(x+.5)/256,v=(y+.5)/scratch.height;
   for(let j=0;j<arms.length;j++){
    const [rx,ry,tx,ty,cx,cy,sx,sy]=arms[j], ax=tx-rx,ay=ty-ry;
    const radial=((u-cx)/sx)**2+((v-cy)/(sy*.78))**2, along=((u-rx)*ax+(v-ry)*ay)/(ax*ax+ay*ay);
    if(radial>.91||along<.37||v>cy+sy*.27)continue;
    buckets[j].push({u,v,l,j,arm:ease((along-.11)/.77),weight:(1-radial)**2*(1+2*radial)});break;
   }
  }return true
 }
 function contact(e){const r=tree.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]}
 function hit(x,y){if(!raw||x<0||x>=1||y<0||y>=1)return false;const px=Math.floor(x*256),py=Math.floor(y*scratch.height);for(let yy=Math.max(0,py-3);yy<=Math.min(py+3,scratch.height-1);yy+=2)for(let xx=Math.max(0,px-3);xx<=Math.min(255,px+3);xx+=2){const n=4*(yy*256+xx);if(raw[n+3]>100&&raw[n]+raw[n+1]+raw[n+2]>90)return true}return false}
 function down(e){if(e.isPrimary===false){if(e.pointerType==='touch')holdId=null;return}if(e.button>0||holdId!==null)return;const p=contact(e);if(!hit(...p))return;holdId=e.pointerId;holdXY=p;holdStart=performance.now()}
 function mv(e){if(e.pointerId===holdId){const p=contact(e);if(Math.hypot((p[0]-holdXY[0])*W,(p[1]-holdXY[1])*H)>15)holdId=null}}
 function up(e){if(e.pointerId===holdId)holdId=null}
 const listeners=[];function listen(el,k,f){el.addEventListener(k,f,{passive:true});listeners.push([el,k,f])}
 listen(tree,'pointerdown',down);listen(tree,'pointermove',mv);listen(window,'pointerup',up);listen(window,'pointercancel',up);listen(tree,'pointerleave',up);listen(tree,'lostpointercapture',up);
 function clear(){if(dirty){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);dirty=false}}
 function reset(){clear();holdId=null;held=0;events=[];previous=-1;initialized=false;energy.fill(0)}
 listen(document,'visibilitychange',()=>{if(document.hidden)reset()});listen(window,'blur',reset);
 function pose(p){const a=arms[p.j],k=p.j*4,w=p.weight,lever=p.arm*p.arm;
  const tuft=.58*Math.sin(p.u*33+p.v*26+poses[k+3])+.42*Math.sin(p.u*61-p.v*37-poses[k+3]*.83);
  return [W*(p.u+(p.v-a[1])*w*lever*poses[k]-w*p.arm*poses[k+1]*tuft),H*(p.v-(p.u-a[0])*w*lever*poses[k]-w*p.arm*poses[k+2]*(.6+.4*tuft))]}
 function choose(){let total=0;for(let i=0;i<6;i++)if(buckets[i].length)total+=.025+energy[i];
  let slot=rand()*total;for(let i=0;i<6;i++)if(buckets[i].length&&(slot-=.025+energy[i])<=0)return i;return buckets.findIndex(a=>a.length)}
 function pickTip(b){
   let best=b[rand()*b.length|0],score=-1;
   for(let i=0;i<5;i++){const a=b[rand()*b.length|0],z=.44*a.arm+.31*a.l/255+rr(0,.40);if(z>score){best=a;score=z}}
   return best;
 }
 function cellsAt(j,p,reach){
  const h=scratch.height,a=arms[j], tile=[];
  const tex=(x,y)=>{const i=4*(clamp(y,0,h-1)*256+clamp(x,0,255));return (.2126*raw[i]+.7152*raw[i+1]+.0722*raw[i+2])*raw[i+3]/255};
  for(const n of gridSteps){
   let grid=grids.get(n);
   if(!grid){
    grid=[];
    for(let y=0;y+n<=h*.76;y+=n)for(let x=0;x+n<=256;x+=n){
     const d=Math.floor(n*.31),f=Math.floor(n*.69);
     const l=(tex(x+d,y+d)+tex(x+f,y+d)+tex(x+d,y+f)+tex(x+f,y+f))*.25;
     if(l<6)continue;
     grid.push({u:(x+n*.5)/256,v:(y+n*.5)/h,l,
       rank:(bayer[((y/n)&3)*4+((x/n)&3)]+.5)/16});
    }
    grids.set(n,grid);
   }
   const level=[],ax=a[2]-a[0],ay=a[3]-a[1],div=ax*ax+ay*ay;
   for(const g of grid){
    const radial=Math.hypot((g.u-p.u)/reach,(g.v-p.v)/(reach*.65));
    const arm=((g.u-a[0])*ax+(g.v-a[1])*ay)/div;
    if(radial>1||arm<.36||g.v>a[5]+a[7]*.29)continue;
    level.push({...g,j,arm:ease((arm-.11)/.77),weight:(1-radial)*.65,
      edge:1-ease((radial-.57)/.43),travel:clamp(.65-(arm-p.arm)*1.3,0,1)});
   }
   tile.push(level);
  }
  return tile;
 }
 function reconstruct(e,p){
  if(!e.tiles)return;
  // Brief loss of resolution, then the same nested coarse-to-fine recovery as at entry.
  const impact=ease(p/.16)*(1-ease((p-.22)/.78));
  const recovery=ease((p-.15)/.74);
  const maxLevel=e.kind==='gust'?3:2, phase=(1-recovery)*maxLevel;
  const fine=Math.floor(phase), coarse=Math.min(maxLevel,fine+1), blend=ease(phase-fine);
  for(const [level,layer] of [[fine,1-blend],[coarse,blend]]){
   if(layer<.008)continue;
   const n=gridSteps[level],sx=n*W/256,sy=n*H/scratch.height;
   for(const g of e.tiles[level]){
    const reveal=ease((recovery-g.travel*.32-g.rank*.25+.10)/.52);
    const density=ease((g.l-10)/125);
    const tone=Math.round(g.l*mix(g.rank<density?1.32:.04,1,reveal));
    const a=impact*layer*g.edge*(1-reveal*.27)*e.tileOpacity;
    if(a<.018)continue;
    const [x,y]=pose(g);ctx.globalAlpha=a;ctx.fillStyle=shades[clamp(tone,0,255)];
    ctx.fillRect(Math.floor((x-sx*.5)*dpr)/dpr,Math.floor((y-sy*.5)*dpr)/dpr,
      Math.ceil(sx*dpr)/dpr,Math.ceil(sy*dpr)/dpr);dirty=true;
   }
  }
 }
 function emit(t,j,power,kind,D,focus=null,dir=null){
  const fromInput=focus!==null;
  if(events.length>=capacity||(fromInput&&events.filter(e=>e.fromInput).length>=2)||!buckets[j]?.length)return false;
  const b=buckets[j],p=focus||pickTip(b), reach=(kind==='micro'?.039:kind==='gust'?.104:.075)*rr(.78,1.18),
    theta=kind==='strip'?0:rr(-.65,.65),ct=Math.cos(theta),st=Math.sin(theta),rx=reach,ry=reach*(kind==='strip'?.72:rr(.6,1.04));
  let neighborhood=b.filter(o=>{const x=o.u-p.u,y=o.v-p.v;return ((x*ct+y*st)/rx)**2+((y*ct-x*st)/ry)**2<1});
  if(!neighborhood.length)return false;
  // Signal errors use actual occupied rows from the photographic branch, not arbitrary canvas stripes.
  if(kind==='strip'){const rows=new Set([p.v]);for(let k=0;k<2;k++)rows.add(neighborhood[rand()*neighborhood.length|0].v);
   neighborhood=neighborhood.filter(o=>rows.has(o.v))}
  const num=kind==='micro'?rr(8,13):kind==='gust'?rr(30,46):kind==='strip'?rr(12,21):rr(19,31),
   n=Math.max(2,Math.round(num*D)),items=[],delta=power*rr(9,17)*D*(kind==='micro'?.57:1);
  for(let k=0;k<n;k++){const a=neighborhood[rand()*neighborhood.length|0];items.push({p:a,s:clamp(rr(kind==='micro'?1.5:2,kind==='gust'?4.9:4.15)*Math.sqrt(D),1,5),lag:rr(0,.22),tangent:rr(-.37,.37),range:rr(.35,1.16),gate:rand()})}
  const vx=poses[j*4]-oldPose[j*4],direction=(Math.abs(vx)>1e-5&&rand()<.78)?Math.sign(vx):(rand()<.5?-1:1);
  const tiles=['chips','gust','dither'].includes(kind)?cellsAt(j,p,kind==='gust'?Math.max(.127,reach):Math.max(.09,reach)):null;
  const life=kind==='micro'?rr(.18,.30):kind==='gust'?rr(.74,1.20):kind==='strip'?rr(.25,.42):kind==='dither'?rr(.53,.69):rr(.51,.68);
  events.push({t,life,kind,fromInput,items,delta,tiles,tileOpacity:clamp(.72*D+power*.22,.57,1),curve:rr(.72,1.27),fade:rr(.93,1.43),dx:dir?.[0]??direction,dy:dir?.[1]??rr(-.43,.16),alpha:clamp(.40+power*.35,.49,.93)});
  highWater=Math.max(highWater,events.length);return true;
 }
 function draw(state={},source,mode){
  if(destroyed)return;clear();if(state.reducedMotion||document.hidden||!read())return;
  const t=state.time||0,D=resolve(mode), r=canvas.getBoundingClientRect();W=r.width;H=r.height;if(W<=0||H<=0)return;
  dpr=Math.min(window.devicePixelRatio||1,3);const bw=Math.round(W*dpr),bh=Math.round(H*dpr);
  if(bw!==canvas.width||bh!==canvas.height){canvas.width=bw;canvas.height=bh}
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);ctx.imageSmoothingEnabled=false;
  const dt=previous<0?0:clamp(t-previous,0,.25);
  if(previous>=0&&(t<previous-.01||t-previous>1)){reset()}
  if(!initialized){const base=Math.max(2.8,t);for(let i=0;i<5;i++)deadlines[i]=base+gap(i,0);openingPulse=t<3.6;nextTouch=t;initialized=true}
  previous=t;oldPose.set(poses);window.bonsaiWind?.(t,state.gust||0,poses);
  for(let j=0;j<6;j++){const k=j*4,[rx,ry,tx,ty]=arms[j],lever=Math.hypot((tx-rx)*W,(ty-ry)*H)*.57;
   const v=dt>0?(Math.abs(poses[k]-oldPose[k])*lever+(Math.abs(poses[k+1]-oldPose[k+1])*W+Math.abs(poses[k+2]-oldPose[k+2])*H)*.51)/dt:0;
   energy[j]+=((1-Math.exp(-v/8.5))-energy[j])*(1-Math.exp(-dt*13))}
  if(t<2.78)return;
  if(events.length)events=events.filter(e=>t-e.t<e.life);
  if(openingPulse&&t>=2.89){openingPulse=false;const j=choose();if(j>=0)emit(t,j,.91+energy[j]*.18,'gust',D)}
  const wind=Math.max(...energy,clamp(Math.abs(state.gust||0),0,1));
  // Older deadlines take priority. Four occupied slots maximum for autonomous work; two remain for touch.
  for(let n=0;n<5;n++){
   let i=-1;for(let k=0;k<5;k++)if(deadlines[k]<=t&&(i<0||deadlines[k]<deadlines[i]))i=k;
   const quietSlots=capacity-2-events.filter(e=>!e.fromInput).length;
   if(i<0||quietSlots<1)break;
   const [label,kind]=spec[i],j=choose();if(j<0)break;
   if(label==='wave'){
    const reverse=rand()<.5?-1:1;
    const seq=[0,1,2,3,4,5].filter(k=>buckets[k].length).sort((a,b)=>reverse*(arms[a][4]-arms[b][4]));
    const count=Math.min(3,seq.length,quietSlots);
    // Keep a wave a wave: if there aren't two slots, defer it until another event ends.
    if(count<2&&seq.length>=2)break;
    const start=Math.floor(rand()*(seq.length-count+1)),step=rr(.13,.21);
    for(let k=0;k<count;k++){const branch=seq[start+k];emit(t+k*step,branch,rr(.52,.87)+.42*wind,'dither',D)}
   }else{
    const base=label==='micro'?.54:label==='fragmentation'?1.05:.86;
    emit(t,j,base*rr(.8,1.21)+energy[j]*(label==='micro'?.32:.65),kind,D);
   }
   scheduled[label]++;deadlines[i]=t+gap(i,wind);
  }
  const I=state.input||{}, vel=Math.hypot(I.dx||0,I.dy||0);
  if(vel>.35&&t>=nextTouch){nextTouch=t+mix(.15,.058,clamp(vel/6,0,1));let best=null,bestDist=Infinity;
   for(const b of buckets)for(let n=0;n<b.length;n+=4){const a=b[n],ds=((I.x-a.u)*W)**2+((I.y-a.v)*H)**2;if(ds<bestDist){bestDist=ds;best=a}}
   if(best&&bestDist<(.13*W)**2)emit(t,best.j,clamp(.2+vel*.27,.3,2.1),vel>3?'gust':'chips',D,best,[I.dx/vel,I.dy/vel])}
  for(const e of events){const elapsed=t-e.t;if(elapsed<0)continue;const age=(elapsed+Math.min(.048,e.life*.24))/e.life;
   reconstruct(e,age);
   for(const f of e.items){const p=clamp((age-f.lag)/(1-f.lag),0,1);if(p<=0||p>=1)continue;const bell=Math.sin(Math.PI*p**e.curve)**e.fade;
    const [x,y]=pose(f.p),l=f.p.l,s=f.s,amp=e.delta*bell*f.range,ox=(e.dx-f.tangent*e.dy)*amp,oy=(e.dy+f.tangent*e.dx)*amp;
    const slice=e.kind==='strip',width=slice?s*3.65:s,height=slice?Math.max(1,s*.63):s;
    const X=Math.round(x*dpr)/dpr,Y=Math.round(y*dpr)/dpr;
    ctx.globalAlpha=clamp(e.alpha*bell*(e.kind==='micro'?.62:.87),0,1);ctx.fillStyle='#000';ctx.fillRect(X,Y,width,height);
    const lx=slice?ox*1.35:ox,ly=slice?0:oy;
    if((e.kind==='gust'||e.kind==='chips')&&f.gate>.59){ctx.globalAlpha=e.alpha*bell*.32;ctx.fillStyle=shades[l];ctx.fillRect(X+lx*.44,Y+ly*.44,s*.83,s*.83)}
    ctx.globalAlpha=clamp(e.alpha*bell,0,1);ctx.fillStyle=shades[e.kind==='dither'?clamp(Math.round(l/42+(f.gate-.5)*.8)*42,0,255):l];
    ctx.fillRect(Math.round((X+lx)*dpr)/dpr,Math.round((Y+ly)*dpr)/dpr,width,height);dirty=true;
   }
  }
  const pressing=holdId!==null&&performance.now()-holdStart>430;
  held+=((pressing?1:0)-held)*(1-Math.exp(-dt*(pressing?2.45:5.15)));
  if(held>.018&&lr){const u=ease(held),block=2+Math.floor(u*8), lw=Math.max(1,Math.round(W/block)),lh=Math.max(1,Math.round(H/block));
   if(lo.width!==lw||lo.height!==lh){lo.width=lw;lo.height=lh}lr.imageSmoothingEnabled=true;
   const frame=source&&source!==canvas&&source.width>1&&source.height>1?source:img;
   try{lr.drawImage(frame,0,0,lw,lh);ctx.save();ctx.beginPath();ctx.arc(holdXY[0]*W,holdXY[1]*H,Math.hypot(W,H)*u,0,2*Math.PI);ctx.clip();ctx.globalAlpha=clamp(held*1.13,0,1);ctx.imageSmoothingEnabled=false;ctx.drawImage(lo,0,0,W,H);ctx.restore();dirty=true}catch{ctx.globalAlpha=1}
  }ctx.globalAlpha=1;
 }
 return {draw,reset,clear:reset,destroy(){reset();destroyed=true;for(const [el,k,f] of listeners)el.removeEventListener(k,f);lo.width=scratch.width=1;raw=null;grids.clear();buckets=[]},get diagnostics(){return {events:events.length,activeItems:events.reduce((a,e)=>a+e.items.length,0),capacity,highWater,scheduled:{...scheduled},hold:+held.toFixed(3),sites:buckets.map(b=>b.length),velocities:energy.map(x=>+x.toFixed(3))}}};
};
})();
