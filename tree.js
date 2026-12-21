/* Bend photograph: fitted hierarchical bough/twig/needle wind, sampled once per fragment.
   No DOM transforms, third-party scripts, offscreen animation, or scheduled work. */
(() => {
  'use strict';
  const empty = (reason='webgl-unavailable') => ({ready:false,available:false,reason,draw(){return false},sampleFrame(){},resetTiming(){},destroy(){}});
  const clamp = (v, min, max) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : 0));
  const FIELD = `
    uniform vec4 uPose[6], uInput, uWake;
    uniform vec4 uPulse;
    float disk(vec2 uv,vec2 origin,vec2 radius) {
      vec2 q=(uv-origin)/radius;
      float f=max(0.,1.-dot(q,q));
      return f*f*(3.-2.*f);
    }
    // A fitted S path around Bend's photographed trunk, not a generic centre line.
    // The full-width fixed rock region is excluded separately below.
    float stemX(float y){
      if(y<.245) return mix(.714,.741,smoothstep(.175,.245,y));
      if(y<.349) return mix(.741,.652,smoothstep(.245,.349,y));
      if(y<.421) return mix(.652,.682,smoothstep(.349,.421,y));
      if(y<.554) return mix(.682,.529,smoothstep(.421,.554,y));
      if(y<.652) return mix(.529,.642,smoothstep(.554,.652,y));
      return mix(.642,.483,smoothstep(.652,.791,y));
    }
    float mobility(vec2 p) {
      // Broad local influence masks, cut by each limb's pinned attachment.
      float left=disk(p,vec2(.45,.30),vec2(.22,.15))+
                 disk(p,vec2(.30,.46),vec2(.25,.13))+
                 disk(p,vec2(.20,.62),vec2(.23,.13));
      float upper=disk(p,vec2(.755,.132),vec2(.26,.13));
      float right=disk(p,vec2(.86,.35),vec2(.17,.115));
      return min(1., left+upper+right);
    }
    vec2 branch(vec2 uv,vec2 root,vec2 tip,vec2 centre,vec2 span,vec4 pose){
      vec2 delta=uv-root;
      vec2 direction=normalize(tip-root);
      float along=clamp(dot(delta,direction)/distance(root,tip),0.,1.4);
      float k=smoothstep(.11,.88,along);
      vec2 ep=(uv-centre)/span;
      // Flatter support across the photographed needles; feather outside the canopy.
      float w=1.-smoothstep(.20,1.,dot(ep,ep));
      // One inverse flow field: held attachment, compliant twig body, independent
      // smaller motion at the free tips. No moving image cut-out or stationary twin.
      vec2 hinge=vec2(-delta.y,delta.x)*(pose.x * k*k);
      float tipFactor=smoothstep(.20,1.19,along);
      float tuft=sin(uv.x*33.+uv.y*26.+pose.w)*.58+
                 sin(uv.x*61.-uv.y*37.-pose.w*.83)*.42;
      vec2 flutter=vec2(pose.y*tuft,pose.z*(.6+.4*tuft))*tipFactor;
      vec2 aim=vec2(.88,.28+direction.y*.34);
      vec2 pull=aim*(pose.x*.068*k);
      float cap=.035;
      vec2 r=hinge+pull+flutter;
      return w*r*min(1.,cap/max(.0001,length(r)));
    }
    vec2 windAt(vec2 uv) {
      vec2 edge = min(uv, 1.-uv);
      float y=uv.y;
      float periphery=smoothstep(.006,.045,min(edge.x,edge.y));
      vec2 drift=vec2(0.);

      if(y<.764 && periphery>.001){
        float thick=smoothstep(.025,.092,abs(uv.x-stemX(y)));
        float guarded=mix(1.,thick,smoothstep(.14,.25,y));
        guarded*=1.-smoothstep(.718,.765,y);
        if(guarded>.001){
          // Masks from the original 1214×916 photo: top split, upper-left, right
          // mid bough, middle-left, and the low left cascade. Bough pivots match
          // the points where the photographed branches spring from the trunk.
          if(y<.273) {
            drift+=branch(uv,vec2(.733,.219),vec2(.552,.134),vec2(.626,.136),vec2(.150,.132),uPose[0]);
            drift+=branch(uv,vec2(.737,.205),vec2(.891,.133),vec2(.808,.120),vec2(.148,.126),uPose[1]);
          }
          if(y>.179&&y<.421)
            drift+=branch(uv,vec2(.641,.369),vec2(.352,.283),vec2(.475,.287),vec2(.209,.125),uPose[2]);
          if(y>.257&&y<.453)
            drift+=branch(uv,vec2(.704,.413),vec2(.924,.350),vec2(.854,.355),vec2(.156,.109),uPose[3]);
          if(y>.319&&y<.562)
            drift+=branch(uv,vec2(.518,.539),vec2(.188,.445),vec2(.325,.438),vec2(.203,.128),uPose[4]);
          if(y>.515)
            drift+=branch(uv,vec2(.518,.685),vec2(.057,.666),vec2(.202,.624),vec2(.223,.138),uPose[5]);
          // Affect only bendable limbs; never drive the entire photograph.
          // The crown between the two upper pivots also catches wind.
          float crown=disk(uv,vec2(.707,.095),vec2(.143,.126));
          float capWave=(uPose[0].x+uPose[1].x)*.5;
          drift+=crown*vec2(.102,-.085)*capWave*(1.-smoothstep(.15,.199,y));
          vec2 point=uv-uInput.xy;
          vec2 scaled=point/vec2(.20,.24);
          float d2=dot(scaled,scaled);
          float touch=max(0.,1.-d2);
          float flexible=mobility(uv);
          vec2 fromTap=(uv-uPulse.xy)*vec2(1.,.755);
          float distanceToTap=length(fromTap);
          vec2 radial=fromTap/max(.026,distanceToTap);
          float wave=(1.-smoothstep(.018,.063,abs(distanceToTap-(.018+.25*uPulse.w))))*
                     (1.-smoothstep(.18,.26,distanceToTap));
          vec2 wake=(uv-uWake.xy)/vec2(.35,.29);
          float broad=max(0.,1.-dot(wake,wake));
          drift-=flexible*(touch*touch*uInput.zw+broad*broad*uWake.zw+radial*wave*uPulse.z*vec2(1.,1.325));
          drift*=guarded*periphery;
        }
      }
      return drift;
    }
  `;
  window.bonsaiFieldGLSL=FIELD;
  // The field varies on bough/needle scales; sample it on a fine mesh, not
  // once per physical screen pixel. The photo itself is still sampled per pixel.
  const VS = `
    precision highp float;
    attribute vec2 aPoint;
    varying mediump vec2 vUV, vDrift;
    uniform vec4 uFrame;
    ${FIELD}
    void main() {
      vUV=vec2(.5+aPoint.x*.5,.5-aPoint.y*.5);
      vDrift=windAt((vUV-uFrame.xy)/uFrame.zw);
      gl_Position=vec4(aPoint,0.,1.);
    }`;
  window.bonsaiMesh=(columns=104,rows=80)=>{
    const points=new Float32Array((columns+1)*(rows+1)*2), indices=new Uint16Array(columns*rows*6);
    let at=0,k=0;const stride=columns+1;
    for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++){points[at++]=x/columns*2-1;points[at++]=y/rows*2-1;}
    for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
      const n=y*stride+x;indices[k++]=n;indices[k++]=n+1;indices[k++]=n+stride;
      indices[k++]=n+1;indices[k++]=n+1+stride;indices[k++]=n+stride;
    }
    return {points,indices};
  };
  function sampleOffset(size,dest){
    if(size/dest<1.25)return 0;
    const x=clamp((size/dest-1.05)/.85,0,1);
    return .25*x*x*(3-2*x)/dest;
  }
  const mesh=window.bonsaiMesh();
  const FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying mediump vec2 vUV, vDrift;
    uniform sampler2D uTree, uAutumn, uArrival;
    uniform vec2 uFoot;
    vec4 lpPhoto(sampler2D tex,vec2 uv) {
      vec2 o=uFoot;
      if(max(o.x,o.y)<=0.0)return texture2D(tex,uv);
      vec2 d=vec2(o.x,-o.y);
      return .25*(texture2D(tex,uv+o)+texture2D(tex,uv-o)+texture2D(tex,uv+d)+texture2D(tex,uv-d));
    }
    uniform float uColorTime,uFullPhoto;
    uniform vec4 uFrame;
    uniform float uTime, uGust, uLive;
    float light(vec3 p) { return dot(p,vec3(.2126,.7152,.0722)); }
// Lipsumglobals / terminal-studio lighting. GLSL ES 1.00, sRGB plate.
// Insert functions before FS main(); replace the original global shine block:
//     c.rgb = lpNeedleLight(c.rgb, materialUV, drift);
// No new sampler/uniform, geometry transform, noise texture or screen-space blur.
vec3 lpNeedleLight(vec3 rgb, vec2 materialUV, vec2 inverseFlow) {
  // Root, rock and trunk are pinned by the upstream field. Fade out at the
  // last cascade also, so mesh interpolation cannot relight the ground.
  float foliage = 1.0-smoothstep(0.684,0.738,materialUV.y);
  float luminance = dot(rgb,vec3(0.2126,0.7152,0.0722));
  // Mirror the lever direction for boughs that grow on opposite sides.
  float side = smoothstep(0.64,0.82,materialUV.x);
  float turn = (-inverseFlow.x * mix(0.64,0.39,side)
               + inverseFlow.y * mix(-0.88,0.86,side))*67.0;
  turn = turn/(1.0+abs(turn));
  // Key/rim act on photographed bright needles, not on all silhouette edges.
  // The weak back transmission changes with the angle in inner midtones only.
  float tip = smoothstep(0.14,0.63,luminance);
  float back = smoothstep(0.045,0.18,luminance)*(1.0-smoothstep(0.23,0.51,luminance));
  float peak = max(rgb.r,max(rgb.g,rgb.b));
  float headroom = 1.0-smoothstep(0.82,1.0,peak);
  float relight = turn*(0.059*tip-0.017*back)*foliage;
  return rgb*(1.0+min(0.0,relight)+max(0.0,relight)*headroom);
}


    void main() {
      vec2 uv = (vUV-uFrame.xy)/uFrame.zw;
      vec2 edge = min(uv, 1.-uv);
      if(min(edge.x,edge.y)<0.) {gl_FragColor=vec4(0.);return;}
      if(uLive < .5){vec4 c=lpPhoto(uTree,uv);gl_FragColor=vec4(c.rgb*c.a,c.a);return;}
      vec2 drift=vDrift;
      vec2 materialUV=uv+drift;
      vec4 c;
      // Final state bypasses the mask. Only the original photograph is used in
      // the silver act, then both color and arrival are attached to the same bark.
      if(uColorTime>=7.8){
        c=lpPhoto(uAutumn,materialUV);
      }else{
        vec4 autumn=uFullPhoto>.5?lpPhoto(uAutumn,materialUV):lpPhoto(uTree,materialUV);
        c=vec4(vec3(light(autumn.rgb)),autumn.a);
        if(uColorTime>4.){
          float arrival=texture2D(uArrival,materialUV).r;
          float advance=clamp((uColorTime-4.)/3.8,0.,1.)*1.17-.085
            +clamp(drift.x,-.032,.032)*.6*sin((uv.y*11.+uColorTime)*2.1);
          float amt=smoothstep(arrival-.085,arrival+.085,advance);
          c=mix(c,autumn,amt);
        }
      }
      c.rgb=lpNeedleLight(c.rgb,materialUV,drift);
      gl_FragColor=vec4(clamp(c.rgb,0.,1.)*c.a,c.a);
    }`;

  // Constant phase functions and bounded interval jitter: no short animation loop.
  const beatSpacing=6.5,firstBeat=3.0;
  const limb=[
    [.36,.190,1.37,.26],[.59,.189,1.63,1.61],[.225,.154,1.46,2.42],
    [.65,.161,1.27,3.54],[.13,.124,1.16,4.35],[.04,.086,1.08,5.63]
  ];
  const smooth=(t)=>{t=clamp(t,0,1);return t*t*(3-2*t)};
  function noise(k,salt){
    let h=Math.imul(k+7,0x27d4eb2d)^Math.imul(salt+2,0x165667b1);
    h=Math.imul(h^(h>>>16),0x21f0aaad);
    h=Math.imul(h^(h>>>15),0x735a2d97);
    return ((h^(h>>>15))>>>0)/4294967296;
  }
  function gustAt(time,lag,stiffness) {
    const centre=Math.floor((time-firstBeat)/beatSpacing);
    let value=0;
    for(let i=Math.max(0,centre-1);i<=centre+1;i++){
      const sign=.75+.25*noise(i,1);
      const front=lag;
      const age=time-(firstBeat+beatSpacing*i+(noise(i,0)*2-1)*1.24+front);
      const duration=.60+.27*noise(i,2);const d=age/duration;
      if(d<0||d>=6.3) continue;
      const tension=smooth(d/.88)*(1-smooth((d-.80)/3.25));
      const recoil=d>.88?.20*Math.exp(-(d-.88)*.78)*Math.sin((d-.88)*stiffness*3.24)*(1-smooth((d-4.12)/2.14)):0;
      value+=(.52+.48*noise(i,3))*sign*(tension+recoil);
    }
    return value;
  }
  window.bonsaiPressure=(time,x=.5)=>gustAt(Math.max(0,time),.7*x,1.35);
  function poses(time,external,out) {
    for(let i=0;i<limb.length;i++){
      const [lag,compliance,stiff,phase]=limb[i],t=time-lag;
      const pressure=gustAt(time,lag,stiff);
      const weather=.87+.20*Math.sin(t*.087+.23)+.09*Math.sin(t*.057+1.6);
      const n=t*.19,cell=Math.floor(n),chop=smooth(n-cell);
      const irregular=(noise(cell,i+10)*(1-chop)+noise(cell+1,i+10)*chop-.5)*.24;
      const synchronized=(.44*Math.sin(t*1.47+.40)+.16*Math.sin(t*.81+1.25))*weather;
      const local=.225*Math.sin(t*(1.16+.19*stiff)+phase)+.141*Math.sin(t*(1.93+stiff*.12)-phase);
      const intro=external*(.38+.25*Math.sin(t*1.79+phase));
      const hinge=compliance*clamp(pressure*.96+synchronized+local+irregular+intro,-1.06,1.16);
      const flutter=(.0023+Math.abs(pressure)*.005+external*.00045)*(1-i*.11);
      out[4*i]=hinge;
      out[4*i+1]=flutter*Math.sin(t*(4.08+.39*stiff)+phase);
      out[4*i+2]=flutter*Math.sin(t*(3.28+.57*stiff)-phase)*.72;
      out[4*i+3]=((t*(3.60+.49*stiff)+phase)%6.28318530718);
    }
    return out;
  }
  // Shared scheduler for the GPU and 2D field. No accumulated error, and any
  // isolated clock sample is reproducible after hidden-tab pause / restoration.
  window.bonsaiWind=(time,gust,out)=>poses(
    Math.max(0,Number.isFinite(time)?time:0),
    clamp(gust,0,1),out&&out.length>=24?out:new Float32Array(24)
  );


  const globalPoses=new Float32Array(24);
  window.fillBonsaiWind=(gl,u,state,cssW,cssH)=>{
    const i=state.input||{};
    const into=state.windGain??1;
    poses(state.time??0,state.gust??0,globalPoses);
    if(into!==1)for(let k=0;k<24;k++)if(k%4!==3)globalPoses[k]*=into;
    gl.uniform4fv(u['uPose[0]'],globalPoses);
    gl.uniform4f(u.uInput,i.x??.5,i.y??.5,(i.dx??0)*into/cssW,(i.dy??0)*into/cssH);
    gl.uniform4f(u.uWake,i.wakeX??.5,i.wakeY??.33,(i.wakeDx??0)*into/cssW,(i.wakeDy??0)*into/cssH);
    gl.uniform4f(u.uPulse,i.pulseX??.5,i.pulseY??.33,(i.pulse??0)*into/cssW,i.pulseAge??1);
  };

  function logicalFrame(canvas,img,W,H){
    const iw=img.naturalWidth,ih=img.naturalHeight;
    const style=getComputedStyle(img);
    const fit=canvas.dataset.fit || (style.objectFit==='cover'?'cover':'contain');
    const scale=fit==='cover'?Math.max(W/iw,H/ih):fit==='fill'?null:Math.min(W/iw,H/ih);
    const width=scale?iw*scale:W,height=scale?ih*scale:H;
    const pos=(canvas.dataset.position || style.objectPosition || '50% 50%').trim().split(/\s+/);
    const anchor=(value,space) => {
      if(value === 'left' || value === 'top') return 0;
      if(value === 'right' || value === 'bottom') return space;
      if(value?.endsWith('%')) return space * parseFloat(value)/100;
      if(value?.endsWith('px')) return parseFloat(value);
      return space*.5;
    };
    if(pos[0]==='top'||pos[0]==='bottom')[pos[0],pos[1]]=[pos[1],pos[0]];
    const x=anchor(pos.length>2?null:pos[0],W-width);
    const y=anchor(pos.length>2?null:pos[1],H-height);
    return [x/W,y/H,width/W,height/H];
  }
  window.mountBonsai = function mountBonsai(canvas,image){
    if (!canvas || !image || !canvas.getContext) return empty('no-artwork');
    let gl;
    try{gl=canvas.getContext('webgl',{
      alpha:true,antialias:false,depth:false,stencil:false,
      premultipliedAlpha:true,powerPreference:'low-power'
    });}catch{return empty()}
    if(!gl)return empty();
    let program, buffer, elementBuffer, texture, U = {}, uploaded = false;
    let colorTex=null, arrivalTex=null, colorUploaded=false, arrivalUploaded=false;
    let dead = false, lost = false, previous, preview, geometry, boxKey='', status='waiting-for-artwork';
    const quality=window.bonsaiQuality?.create();
    let maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048;
    const precise=Boolean(gl.getShaderPrecisionFormat?.(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision);
    const varyModule=source=>precise?source.replace('varying mediump vec2 vUV','varying highp vec2 vUV'):source;
    const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS)||[maxTexture,maxTexture];
    const maxDimension=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)||maxTexture,viewport[0],viewport[1]);
    const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
    const coarse=typeof matchMedia==='function'?matchMedia('(max-width: 720px), (pointer: coarse)'):null;
    function compile(type,src) {
      const shader=gl.createShader(type);if(!shader)return null;
      gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null}
      return shader;
    }
    function release(){
      if(texture)gl.deleteTexture(texture);
      if(colorTex)gl.deleteTexture(colorTex);
      if(arrivalTex)gl.deleteTexture(arrivalTex);
      colorTex=arrivalTex=null;colorUploaded=arrivalUploaded=false;
      if(buffer)gl.deleteBuffer(buffer);
      if(elementBuffer)gl.deleteBuffer(elementBuffer);
      if(program)gl.deleteProgram(program);
      texture=elementBuffer=buffer=program=null;uploaded=false;
    }
    function initialize(){
      const vs=compile(gl.VERTEX_SHADER,varyModule(VS)),fs=compile(gl.FRAGMENT_SHADER,varyModule(FS));
      if(!vs||!fs){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);return false}
      program=gl.createProgram();
      if(!program){gl.deleteShader(vs);gl.deleteShader(fs);return false}
      gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
      gl.deleteShader(vs);gl.deleteShader(fs);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){release();return false}
      buffer=gl.createBuffer();elementBuffer=gl.createBuffer();texture=gl.createTexture();
      if(!buffer||!elementBuffer||!texture){release();return false}
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.points,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elementBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
      const point=gl.getAttribLocation(program,'aPoint');
      gl.enableVertexAttribArray(point);gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
      U=Object.fromEntries(['uTree','uAutumn','uArrival','uFoot','uColorTime','uFullPhoto','uFrame','uInput','uWake','uPulse','uTime','uGust','uLive','uPose[0]'].map(name=>[name,gl.getUniformLocation(program,name)]));
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.uniform1i(U.uTree,0);gl.clearColor(0,0,0,0);
      colorTex=photoSlot(gl.TEXTURE1);arrivalTex=photoSlot(gl.TEXTURE2);
      gl.uniform1i(U.uAutumn,1);gl.uniform1i(U.uArrival,2);
      gl.activeTexture(gl.TEXTURE0);
      uploaded=false;boxKey='';return true;
    }
    function photoSlot(unit){
      const tex=gl.createTexture();if(!tex)return null;
      gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      return tex;
    }
    function uploadAutumn(unit,tex,src){
      if(!tex||!src?.complete||!src.naturalWidth)return false;
      gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,tex);
      try {
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
        return gl.getError()===gl.NO_ERROR;
      }catch{return false;}
      finally {
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.BROWSER_DEFAULT_WEBGL);
        gl.activeTexture(gl.TEXTURE0);
      }
    }
    function upload(source=image){
      if(dead||lost||!texture||!source.complete||!source.naturalWidth)return;
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      try {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        let frame=source;
        const ratio=Math.min(1,maxTexture/Math.max(source.naturalWidth,source.naturalHeight));
        if(ratio<1){
          const down=document.createElement('canvas');
          down.width=Math.round(source.naturalWidth*ratio);down.height=Math.round(source.naturalHeight*ratio);
          const ctx=down.getContext('2d');if(!ctx)return;
          ctx.drawImage(source,0,0,down.width,down.height);frame=down;
        }
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame);
        uploaded=gl.getError()===gl.NO_ERROR;
              } catch {
        uploaded=false;
      }
      if(uploaded){status='ready'}
      else{
        status='texture-upload-unavailable';
        // Some GPUs return a GL error rather than throwing for an unreadable
        // source. Retry both paths with the local-safe, optional data image.
        const uri=canvas.dataset.texture;
        if(source===image&&uri?.startsWith('data:image/')){
          status='loading-inline-texture';
          if(preview?.src===uri){
            if(preview.complete&&preview.naturalWidth)upload(preview);
            else if(preview.complete)status='texture-upload-unavailable';
          }else{
            if(preview)preview.onload=preview.onerror=null;
            preview=new Image();
            preview.onload=()=>{upload(preview);if(previous)draw(previous)};
            preview.onerror=()=>{status='texture-upload-unavailable'};
            preview.src=uri;
          }
        }
      }
      boxKey='';
    }
    function draw(state={}){
      if(dead)return false;
      previous=state;
      if(lost||!program||!uploaded)return false;
      // Preserve the DOM photo for all reduced-motion users. A frame remains available
      // when the setting changes, but should be visually hidden by the caller.
      const reduced=Boolean(state.reducedMotion ?? motion?.matches);
      const rect=canvas.getBoundingClientRect();
      const cssW=rect.width,cssH=rect.height;if(!cssW||!cssH)return false;
      const isSmall=Boolean(coarse?.matches)||cssW<620;
      const dpr=state.previewDpr??window.devicePixelRatio??1;
      const q=quality?.update({cssW,cssH,dpr,coarse:isSmall,maxDimension,sourceW:image.naturalWidth,sourceH:image.naturalHeight});
      const ratio=Math.min(dpr,3,Math.sqrt((isSmall?1250000:2200000)/(cssW*cssH)),maxDimension/Math.max(cssW,cssH));
      const w=state.prewarm?160:(q?.width??Math.max(1,Math.round(cssW*ratio))),
            h=state.prewarm?Math.max(1,Math.round(160*cssH/cssW)):(q?.height??Math.max(1,Math.round(cssH*ratio)));
      const tier=String(q?.tier??quality?.state?.tier??'native');
      if(String(canvas.dataset.renderTier)!==tier)canvas.dataset.renderTier=tier;
      if(canvas.width!==w||!canvas.dataset.renderDpr)canvas.dataset.renderDpr=(w/cssW).toFixed(3);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const drawnW=gl.drawingBufferWidth,drawnH=gl.drawingBufferHeight;
      if(!drawnW||!drawnH)return false;
      gl.viewport(0,0,drawnW,drawnH);
      const key=[cssW,cssH,image.naturalWidth,image.naturalHeight,canvas.dataset.fit,canvas.dataset.position].join(' ');
      if(key!==boxKey){geometry=logicalFrame(canvas,image,cssW,cssH);boxKey=key}
      gl.uniform4f(U.uFrame,...geometry);
      const time=Math.max(0,Number.isFinite(state.time)?state.time:0),gust=reduced?0:clamp(state.gust,0,1);
      const colorTime=state.colorTime??time;
      // Decode in parallel, and upload during the silver act rather than on the arrival frame.
      if(!colorUploaded)colorUploaded=uploadAutumn(gl.TEXTURE1,colorTex,window.autumnPhoto);
      if(!arrivalUploaded)arrivalUploaded=uploadAutumn(gl.TEXTURE2,arrivalTex,window.autumnReveal);
      gl.uniform1f(U.uFullPhoto,colorUploaded?1:0);
      const plate=colorUploaded?window.autumnPhoto:image;
      const dw=Math.max(1,drawnW*geometry[2]),dh=Math.max(1,drawnH*geometry[3]);
      const useFoot=precise&&!state.prewarm&&!state.linearOnly;
      gl.uniform2f(U.uFoot,useFoot?sampleOffset(plate.naturalWidth,dw):0,useFoot?sampleOffset(plate.naturalHeight,dh):0);
      gl.uniform1f(U.uColorTime,colorUploaded&&(arrivalUploaded||colorTime>=7.8)?clamp(colorTime,0,7.8):0);
      gl.uniform1f(U.uTime,time%3600);
      gl.uniform1f(U.uGust,gust);
      gl.uniform1f(U.uLive,reduced?0:1);
      window.fillBonsaiWind(gl,U,{...state,time,gust},cssW*geometry[2],cssH*geometry[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
      return true;
    }
    function onLoad(){upload();if(previous)draw(previous)}
    function onLost(event){event.preventDefault();lost=true;status='context-lost';uploaded=false;program=buffer=elementBuffer=texture=colorTex=arrivalTex=null;colorUploaded=arrivalUploaded=false}
    function onRestore(){if(dead)return;lost=!initialize();status=lost?'shader-unavailable':'waiting-for-artwork';if(!lost)onLoad()}
    if(!initialize())return empty('shader-unavailable');
    upload();
    image.addEventListener('load',onLoad);
    canvas.addEventListener('webglcontextlost',onLost);
    canvas.addEventListener('webglcontextrestored',onRestore);
    return {
      get ready(){return uploaded&&!lost&&!dead},
      get available(){return uploaded&&!lost&&!dead},
      get reason(){return dead?'destroyed':status},
      get quality(){return quality?.state},
      sampleFrame(now){quality?.sample(now)},
      resetTiming(){quality?.resetTiming?.()},
      draw,
      destroy(){
        if(dead)return;dead=true;
        if(preview)preview.onload=preview.onerror=null;
  
        image.removeEventListener('load',onLoad);
        canvas.removeEventListener('webglcontextlost',onLost);
        canvas.removeEventListener('webglcontextrestored',onRestore);
        if(!lost){gl.clear(gl.COLOR_BUFFER_BIT);release()}
      }
    };
  };
})();

