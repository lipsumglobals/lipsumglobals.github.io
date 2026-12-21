/* One-shot, origin-safe photographic reveal. No new runtime or external assets. */
(() => {
 'use strict';
 const root=document.documentElement, tree=document.querySelector('.tree'), image=document.querySelector('#photo'), motion=matchMedia('(prefers-reduced-motion: reduce)'), opt=new URLSearchParams(location.search);
 if(!root.dataset.entry||!tree||motion.matches)return;
 const modes={reconstruction:0,dither:1,hybrid:2}, requested=opt.get('intro'), mode=Object.hasOwn(modes,requested)?modes[requested]:2;
 const length=2.8, study=opt.has('intro-study');
 const field=window.bonsaiFieldGLSL||'vec2 windAt(vec2 uv){return vec2(0.);}';
 // A single anatomical field feeds both pixel reconstruction and the sustained photograph.
 const vert=`precision highp float;attribute vec2 p;varying vec2 uv,flowAtVertex;${field}
  void main(){gl_Position=vec4(p,0.,1.);uv=vec2(p.x*.5+.5,.5-p.y*.5);flowAtVertex=windAt(uv);}`;
 const frag=`
 precision highp float; varying vec2 uv,flowAtVertex;uniform sampler2D photo;uniform float t,m,windGain;uniform vec2 size;

 float h(vec2 p){return fract(sin(dot(p,vec2(128.7,313.3)))*43758.5453);}
 float b2(vec2 i){return mod(i.x+i.y,2.)*2.+mod(i.y,2.);}
 float b4(vec2 i){return (b2(mod(i,2.))*4.+b2(mod(floor(i*.5),2.))+.5)/16.;}
 float tone(vec2 a){return dot(texture2D(photo,clamp(a,vec2(.001),vec2(.999))).rgb,vec3(.2126,.7152,.0722));}
 float lim(float n){return clamp(n,0.,1.);}
 float block(vec2 px,float s){
   vec2 q=(floor(px/s)*s+.5*s)/size;vec2 d=s*.23/size;
   return (tone(q+vec2(-d.x,-d.y))+tone(q+vec2(d.x,-d.y))+tone(q+vec2(-d.x,d.y))+tone(q+d))*.25;
 }
 void main(){
   vec2 flow=flowAtVertex*windGain;
   vec2 treeUV=clamp(uv+flow,vec2(0.),vec2(1.));
   vec2 px=treeUV*size;
   float original=tone(treeUV), early=1.-smoothstep(.85,2.48,t);
   // Binary cells are nested; levels blend only while resolving a finer layer.
   float phase=mix(4.0,0.,smoothstep(.44,2.43,t)); float level=floor(phase);
   float minCell=max(1.,size.x/430.);
   float small=exp2(level)*minCell,big=small*2.;
   float deep=block(px,small),wide=block(px,big);
   float pixels=mix(deep,wide,smoothstep(.15,.83,fract(phase)));
   vec2 cell=floor(px/(m<.5?small:(m<1.5?max(1.35,minCell*1.35):max(2.,small*.5))));
   vec2 lock=floor(px/(max(minCell*3.,small)));
   float noise=h(lock), pattern=b4(cell);
   float stem=.55+.108*sin(treeUV.y*7.75);
   float order=(1.-treeUV.y)*.86 + .15*abs(treeUV.x-stem) + .064*noise;
   float feed=.139+.875*smoothstep(.09,1.61,t);
   float jitter=(m<.5?noise*.105:(m<1.5?pattern*.132:(.62*pattern+.38*noise)*.111));
   float arrive=smoothstep(order+jitter-.045,order+jitter+.045,feed);
   float threshold=mix(.043,.008,smoothstep(.28,1.82,t));
   float src=m<.5?pixels:(m<1.5?original:mix(pixels,original,smoothstep(.73,2.30,t)));
   float mask=smoothstep(threshold,threshold+.045,mix(max(pixels,original*.55),original,smoothstep(1.8,2.5,t)));
   float speck=step(.73,h(cell+vec2(13.,6.)));
   float glint=1.+.22*speck*(1.-smoothstep(.26,1.26,t));
   if(m>.5){
     float density=smoothstep(.042,.49,src)+.2*smoothstep(.55,1.5,t);
     float dotted=smoothstep(pattern-.079,pattern+.079,density);
     float strength=(m<1.5?.96:.63)*early;
     glint*=mix(1.,.55+.70*dotted,strength);
   }
   float photographed=src*arrive*mask*glint;
   float settle=smoothstep(1.72,2.70,t);
   float silver=mix(photographed,original,settle);
   // Sparse residual cells follow actual top-needle boundaries, never the rectangle.
   if(m>1.5 && treeUV.y<.64 && t>.86 && t<2.68){
     // An advected mask: each moving speck is born at a genuine dim needle
     // boundary. No globally scattered squares or frame-random flicker.
     float localBirth=1.61-.82*treeUV.y+.055*sin(treeUV.x*10.);
     float age=t-localBirth;
     vec2 travel=vec2(.008,-.0028)*max(age,0.)+vec2(0.,.0018)*max(age,0.)*max(age,0.);
     vec2 seedUV=treeUV-travel;
     float seedL=tone(seedUV);
     float ridge=max(tone(seedUV+vec2(.0038,.0018)),tone(seedUV-vec2(.0037,-.0026)));
     float edge=smoothstep(.06,.27,ridge)*(1.-smoothstep(.027,.11,seedL));
     float s=max(1.15,minCell*1.4);
     vec2 id=floor(seedUV*size/s), f=fract(seedUV*size/s);
     float spark=step(.963,h(id+vec2(23.,71.)))*smoothstep(.02,.23,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
     float last=smoothstep(-.13,.14,age)*(1.-smoothstep(.28,.92,age));
     silver+=.32*edge*spark*last;
   }
   if(t<.055)silver=0.;
   gl_FragColor=vec4(vec3(clamp(silver,0.,1.)),1.);
 }`;
 const canvas=document.createElement('canvas');
 canvas.className='pixel-intro';canvas.setAttribute('aria-hidden','true');
 tree.append(canvas);
 let engine=null,raf=0,ended=false,started=null,elapsed=0,painted=false,warmScheduled=false;
 function handoff(t,now){try{window.bonsaiHandoff?.(t,now);}catch{/* photograph remains the last-resort underlay */}}
 const cues=[1.11,1.42,1.64,1.64,1.64];
 function caption(t){
   let count=0;while(count<cues.length&&t>=cues[count])count++;
   if(root.dataset.bioCue!==String(count))root.dataset.bioCue=String(count);
 }
 const finish=(reason='complete',now=performance.now())=>{
   if(ended)return;ended=true;cancelAnimationFrame(raf);
   if(reason==='complete'&&painted&&!motion.matches&&!document.hidden)handoff(length,now);
   clearTimeout(deadman);engine?.dispose();canvas.remove();
   delete root.dataset.entry;delete root.dataset.bioCue;delete root.dataset.pixel;delete root.dataset.windWarm;
   root.dataset.introState=reason;
   document.removeEventListener('visibilitychange',hidden);
   motion.removeEventListener?.('change',change);
 };
 function hidden(){if(document.hidden)finish('hidden')}
 function change(){if(motion.matches)finish('reduced')}
 const deadman=study?0:setTimeout(()=>finish('safe'),9000);
 document.addEventListener('visibilitychange',hidden);
 motion.addEventListener?.('change',change);
 function gpu(){
  if(opt.has('intro-cpu')||opt.has('no-gl'))return null;
  let gl;
  try {gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:'low-power'});}catch{return null;}
  if(!gl)return null;
  const renderer=gl.getExtension('WEBGL_debug_renderer_info');
  const software=!!renderer&&/SwiftShader|llvmpipe|Software Rasterizer/i.test(gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL));
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null}return s};
  const vs=shader(gl.VERTEX_SHADER,vert),fs=shader(gl.FRAGMENT_SHADER,frag);
  if(!vs||!fs){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext();return null}
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();return null}
  gl.useProgram(program);
  const mesh=window.bonsaiMesh(80,60);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.points,gl.STATIC_DRAW);
  const triangles=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  const p=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const dispose=()=>{gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteBuffer(triangles);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()};
  try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,window.autumnPhoto?.complete&&window.autumnPhoto.naturalWidth?window.autumnPhoto:image);}catch{dispose();return null}
  if(gl.getError()!==gl.NO_ERROR){dispose();return null}
  const keys=['t','m','size','windGain'].map(n=>gl.getUniformLocation(program,n));gl.uniform1f(keys[1],mode);
  const winds=Object.fromEntries(['uPose[0]','uInput','uWake','uPulse'].map(k=>[k,gl.getUniformLocation(program,k)]));
  return {draw(time,now=performance.now()){
   const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return false;
   // Coarse phase is intentionally sparse. Restore native definition for the final 0.8s.
   const resolution=software?(time<1.98?1:1.15):(time<1.98?1.48:Math.min(image.naturalWidth/w,image.naturalHeight/h)), limit=time<1.98?420000:image.naturalWidth*image.naturalHeight;
   const d=Math.min(devicePixelRatio||1,resolution,Math.sqrt(limit/(w*h)),image.naturalWidth/w);
   const a=Math.round(w*d),b=Math.round(h*d);
   if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b;gl.viewport(0,0,a,b);}
   const state=window.bonsaiFrame?.(time,now);
   if(state)window.fillBonsaiWind?.(gl,winds,state,w,h);
   const r=Math.min(1,Math.max(0,(time-.66)/1.07));
   gl.uniform1f(keys[3],(state?.windGain??1)*r*r*(3-2*r));
   gl.uniform1f(keys[0],time);gl.uniform2f(keys[2],a,b);gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
   return !gl.isContextLost();
  },dispose,type:'webgl'};
 }
 function cpu(){
  const target=document.createElement('canvas');target.className=canvas.className;target.setAttribute('aria-hidden','true');canvas.replaceWith(target);
  const ctx=target.getContext('2d',{alpha:false});if(!ctx)return null;
  const src=document.createElement('canvas');src.width=320;src.height=Math.round(320*image.naturalHeight/image.naturalWidth);
  const area=src.getContext('2d',{willReadFrequently:true});if(!area)return null;
  area.drawImage(window.autumnPhoto?.complete&&window.autumnPhoto.naturalWidth?window.autumnPhoto:image,0,0,src.width,src.height);let pixels;
  try{pixels=area.getImageData(0,0,src.width,src.height).data}catch{return null}
  const W=src.width,H=src.height;target.width=W;target.height=H;
  const colors=Array.from({length:256},(_,i)=>'rgb('+i+' '+i+' '+i+')');
  const hash=(x,y)=>{const f=Math.sin(x*128.7+y*313.3)*43758.5453;return f-Math.floor(f)};
  const b=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const gridCache=new Map();
  function grid(n){if(gridCache.has(n))return gridCache.get(n);const items=[];
   for(let y=0;y<H;y+=n)for(let x=0;x<W;x+=n){
    const sample=(a,b)=>{const i=(Math.min(H-1,b)*W+Math.min(W-1,a))*4;return .2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];};const q=Math.floor(n*.31),r=Math.floor(n*.69);
    const v=(sample(x+q,y+q)+sample(x+r,y+q)+sample(x+q,y+r)+sample(x+r,y+r))*.25;if(v<4)continue;
    const nx=(x+n*.5)/W,ny=(y+n*.5)/H;const order=(1-ny)*.86+.15*Math.abs(nx-(.55+.108*Math.sin(ny*7.75)));
    const rnd=hash(x/n,y/n),rank=(b[(y/n%4)*4+x/n%4]+.5)/16;
    items.push([x,y,v,order+.064*rnd+.11*(mode===0?rnd:(mode===1?rank:.62*rank+.38*rnd)),rank,rnd]);
   }gridCache.set(n,items);return items
  }
  const ramp=(a,b,t)=>{const v=Math.min(1,Math.max(0,(t-a)/(b-a)));return v*v*(3-2*v)};
  return {draw(t){ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);if(t<.055)return true;
   const n=mode===1?(t<1.16?2:1):t<.62?14:t<1?10:t<1.36?7:t<1.71?4:t<1.99?3:t<2.32?2:1;
   const edge=.139+.875*ramp(.09,1.61,t), fade=ramp(1.94,2.70,t);
   for(const [x,y,v,order,rank,rnd] of grid(n)){
    if(order>edge+.04)continue;
    const show=ramp(order-.045,order+.045,edge)*(1-fade);if(show<.012)continue;
    const texture=mode===0?1:1-(.45*(1-ramp(.7,2.3,t)))*Number(rank>v/140+.12);
    ctx.fillStyle=colors[Math.min(255,Math.round(v*show*texture*(rnd>.78?1+.16*(1-ramp(.22,1.2,t)):1)))];
    ctx.fillRect(x,y,n,n);
   }
   if(fade>.001){ctx.globalAlpha=fade;ctx.drawImage(src,0,0);ctx.globalAlpha=1}
   return true
  },element:target,dispose(){target.remove();src.width=1;src.height=1;gridCache.clear()},type:'canvas2d'};
 }
 function paint(now){
   if(ended)return;
   // Preserve the opening pixels and root-to-crown order even when shader
   // creation or a slow software frame stalls the browser.
   if(started!==null&&elapsed<1.8)elapsed+=Math.min(.155,Math.max(0,(now-started)/1000));
   else if(started!==null)elapsed+=Math.min(.30,Math.max(0,(now-started)/1000));
   started=now;
   const t=Math.min(length,elapsed);
   if(!engine.draw(t,now)){finish('fallback-safety');return;}
   if(t>.12)painted=true;
   if(!warmScheduled&&engine.type==='webgl'&&t>=1.68&&!study){
     warmScheduled=true;
     if(window.requestIdleCallback)requestIdleCallback(()=>{if(!ended)window.bonsaiWarm?.();});
     else setTimeout(()=>{if(!ended)window.bonsaiWarm?.();},0);
   }
   if(engine.type==='canvas2d'&&t>=2.51&&window.bonsaiHandoff){
     // Same time domain: no static-photo flash between the two renderers.
     handoff(t,now);const p=Math.min(1,Math.max(0,(t-2.51)/.28));
     engine.element.style.opacity=String(1-p*p*(3-2*p));
   }
   caption(t);root.dataset.introTime=t.toFixed(3);
   if(t>=length){finish('complete',now);return;}raf=requestAnimationFrame(paint);
 }
 function boot(){if(ended)return; try {engine=gpu()||cpu();}catch{}if(!engine){finish('photo');return;}
   root.dataset.introRenderer=engine.type;root.dataset.introVariant=['reconstruction','dither','hybrid'][mode];root.dataset.pixel='on';
   if(study){window.drawIntroStudy=(t)=>{
     if(t>=length){finish();return}
     engine.draw(t,performance.now());if(t>.12)painted=true;caption(t);root.dataset.introTime=t.toFixed(3);
     for(const a of document.getAnimations()){a.pause();a.currentTime=t*1000;}
   };window.drawIntroStudy(0)}else raf=requestAnimationFrame(paint)
 }
 if(image.complete&&image.naturalWidth)boot();else {image.addEventListener('load',boot,{once:true});image.addEventListener('error',()=>finish('photo'),{once:true})}
})();
