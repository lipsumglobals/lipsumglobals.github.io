/* Canvas2D fallback: a preweighted anatomical inverse mesh over an immutable photo.
   Write only the animated region; fixed trunk/rock retain the source. */
(() => {'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)};
const arms=[
 [.733,.219,.552,.134,.626,.136,.150,.132],[.737,.205,.891,.133,.808,.120,.148,.126],
 [.641,.369,.352,.283,.475,.287,.209,.125],[.704,.413,.924,.350,.854,.355,.156,.109],
 [.518,.539,.188,.445,.325,.438,.203,.128],[.518,.685,.057,.666,.202,.624,.223,.138]
];
const axis=[[.175,.714],[.245,.741],[.349,.652],[.421,.682],[.554,.529],[.652,.642],[.791,.483]];
function stem(y){if(y<=axis[0][0])return axis[0][1];for(let j=1;j<axis.length;j++){let [z,x]=axis[j];if(y<z){let [zz,xx]=axis[j-1];return xx+(x-xx)*ease(zz,z,y)}}return .483}
const little=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
window.mountBonsaiSoft=(canvas,img)=>{
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});if(!ctx)return null;
 let C=null,M=null,X=null,Cready=false,stillPixels=null,stage=-1;
 let W=0,H=0,S=null,F=null,out=null,cols=0,rows=0,nodes=[],cells=[],active=[],shifts=[],factor=1,avg=0,lastResize=-Infinity,count=0;
 const p=new Float32Array(24);
 // Mesh knots are 4–6 CSS px apart on high-density phones; the texture itself is
 // sampled in actual backing pixels. Keep the 1214px source as the ceiling.
 function prepare(w){
  W=w;H=Math.round(W*img.naturalHeight/img.naturalWidth);canvas.width=W;canvas.height=H;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,W,H);
  F=ctx.getImageData(0,0,W,H);
  S=new Uint8Array(W*H);for(let i=0;i<S.length;i++)S[i]=F.data[i*4]; // source verified monochrome
  out=new Uint32Array(F.data.buffer);C=M=X=stillPixels=null;Cready=false;stage=-1;
  const K=Math.max(6,Math.round(W/80));cols=Math.ceil((W-1)/K)+1;rows=Math.ceil((H*.778)/K)+1;
  nodes=[];shifts=new Float32Array(cols*rows*3);active=[];cells=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const x=Math.min(W-1,i*K)/W,y=Math.min(H-1,j*K)/H;
   const hold=ease(.006,.045,Math.min(x,1-x,y,1-y))*(1-ease(.718,.765,y))*(1+(ease(.025,.092,Math.abs(x-stem(y)))-1)*ease(.14,.25,y));
   const parts=[];let influence=0;
   if(hold>.0001)for(let k=0;k<6;k++){
    const [rx,ry,tx,ty,cx,cy,sx,sy]=arms[k],dx=x-rx,dy=y-ry,u=tx-rx,v=ty-ry;
    const disk=Math.max(0,1-((x-cx)/sx)**2-((y-cy)/sy)**2);if(!disk)continue;
    const w=disk*disk*(3-2*disk)*hold,along=(dx*u+dy*v)/(u*u+v*v);
    const k0=ease(.11,.88,along),tip=ease(.20,1.19,along);
    if(k0*w<.00005)continue;
    parts.push([k*4,-dy*w*k0*k0,dx*w*k0*k0,w*tip]);influence+=w*k0;
   }
   const n={x,y,parts,m:Math.min(1,influence),phase:x*33+y*26,phase2:x*61-y*37,idx:3*nodes.length};
   nodes.push(n);if(parts.length)active.push(n);
  }
  for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
   const ix=j*cols+i;if(!(nodes[ix].m+nodes[ix+1].m+nodes[ix+cols].m+nodes[ix+cols+1].m))continue;
   const x=i*K,y=j*K,dw=Math.min(K,W-1-x),dh=Math.min(K,H-1-y);if(dw<=0||dh<=0)continue;
   cells.push([ix*3,x,y,dw,dh,1/dw,1/dh]);
  }
 }

 // Texture coordinates and the arrival atlas are bound to the same photograph.
 // Cache the nonmoving pixels separately so the pinned root can gain colour
 // without ever being driven by the branch mesh.
 function prepareColour(){
  const c=window.autumnPhoto, m=window.autumnReveal;
  if(!c?.complete||!c.naturalWidth||!m?.complete||!m.naturalWidth)return false;
  const tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;
  const g=tmp.getContext('2d',{alpha:false,willReadFrequently:true});if(!g)return false;
  try{
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   g.drawImage(c,0,0,W,H);C=g.getImageData(0,0,W,H).data;
   g.drawImage(m,0,0,W,H);const planes=g.getImageData(0,0,W,H).data;
   M=new Uint8Array(W*H);X=new Uint8Array(W*H);
   for(const [,x,y,w,h] of cells)for(let dy=0;dy<h;dy++)X.fill(1,(y+dy)*W+x,(y+dy)*W+x+w);
   let countStill=0;
   for(let i=0;i<S.length;i++){
    const j=i*4,r=C[j],g=C[j+1],b=C[j+2];
    S[i]=Math.round(r*.2126+g*.7152+b*.0722);M[i]=planes[j];
    if(!X[i]&&((r!==g||g!==b)||out[i]!==pack(r,g,b)))countStill++;
   }
   stillPixels=new Uint32Array(countStill);
   for(let i=0,j=0;i<S.length;i++){
    const n=i*4,r=C[n],g=C[n+1],b=C[n+2];
    if(!X[i]&&((r!==g||g!==b)||out[i]!==pack(r,g,b)))stillPixels[j++]=i;
   }
   X=null;Cready=true;stage=-1;return true;
  }catch{C=M=X=stillPixels=null;return false}finally{tmp.width=1;tmp.height=1}
 }
 const pack=(r,g,b)=>little?(0xff000000|(b<<16)|(g<<8)|r):((r<<24)|(g<<16)|(b<<8)|255);
 const arrive=(phase,f)=>{const a=clamp((f-phase+.085)/.17,0,1);return a*a*(3-2*a)};
 function blendStill(s,progress){
  for(let k=0;k<stillPixels.length;k++){
   const i=stillPixels[k],q=i*4,L=S[i],a=s===2?1:s===0?0:arrive(M[i]/255,progress);
   out[i]=pack(Math.round(L+a*(C[q]-L)),Math.round(L+a*(C[q+1]-L)),Math.round(L+a*(C[q+2]-L)));
  }
 }
 function draw({time=0,colorTime=time,gust=0,input=null,previewDpr}={}){
  if(!img.complete||!img.naturalWidth||!canvas.clientWidth)return false;
  const cssW=canvas.clientWidth,cssH=canvas.clientHeight||cssW*img.naturalHeight/img.naturalWidth;
  const nativeW=Math.min(img.naturalWidth,Math.max(1,Math.round(cssW*(previewDpr??window.devicePixelRatio??1))));
  const cssFloor=Math.min(nativeW,Math.max(1,Math.round(cssW)));
  const target=Math.max(cssFloor, Math.min(nativeW,Math.round(nativeW*factor)));
  if(!S||Math.abs(W-target)>14){try{prepare(target)}catch{return false}lastResize=time;count=0}
  if(!Cready)prepareColour();
  const tick=performance.now();
  const state=!Cready||colorTime<=4?0:colorTime>=7.8?2:1,progress=state===1?((colorTime-4)/3.8)*1.17-.085:state===2?1:0;
  let all=false;
  if(Cready&&(stage!==state||state===1)){
   blendStill(state,progress);all=true;
  }
  stage=state;
  let waveY=null;
  if(state===1){waveY=new Float32Array(H);for(let y=0;y<H;y++)waveY[y]=Math.sin((y/H*11+colorTime)*2.1)}

  if(typeof window.bonsaiWind!=='function')return false;
  window.bonsaiWind(time,gust,p);const v=shifts,hasInput=input&&Math.abs(input.dx||0)+Math.abs(input.dy||0)+Math.abs(input.pulse||0)+Math.abs(input.wakeDx||0)+Math.abs(input.wakeDy||0)>.004;
  const lightPhase=time*.72;
  for(let i=0;i<active.length;i++){
   const n=active[i];let dx=0,dy=0;
   for(let j=0;j<n.parts.length;j++){
    const a=n.parts[j],k=a[0],phase=p[k+3],tuft=Math.sin(n.phase+phase)*.58+Math.sin(n.phase2-phase*.83)*.42;
    dx+=a[1]*p[k]+a[3]*p[k+1]*tuft;dy+=a[2]*p[k]+a[3]*p[k+2]*(.6+.4*tuft);
   }
   if(hasInput){
    const ax=(n.x-input.x)*cssW,ay=(n.y-input.y)*cssH;
    const d2=ax*ax+ay*ay,rad=Math.max(26,.14*cssW);
    if(d2<rad*rad*7){const local=Math.exp(-d2/(rad*rad))*n.m,dist=Math.sqrt(d2+1);
     dx-=local*((input.dx||0)+(input.pulse||0)*ax/dist)/cssW;
     dy-=local*((input.dy||0)+(input.pulse||0)*ay/dist)/cssH;}
    const wa=(n.x-(input.wakeX??input.x))*cssW,wb=(n.y-(input.wakeY??input.y))*cssH;
    const wake=Math.max(0,1-(wa/(cssW*.35))**2-(wb/(cssH*.29))**2)**2*n.m;
    dx-=wake*(input.wakeDx||0)/cssW;dy-=wake*(input.wakeDy||0)/cssH;
   }
   v[n.idx]=dx*W;v[n.idx+1]=dy*H;v[n.idx+2]=Math.min(1,Math.abs(dx*cssW)+Math.abs(dy*cssH))*.013*Math.sin(lightPhase-n.y*7.7);
  }
  const pitch=cols*3;
  for(let t=0;t<cells.length;t++){
   const [q,x,y,dw,dh,iw,ih]=cells[t];
   for(let ly=0;ly<dh;ly++){
    const fy=ly*ih,py=y+ly,a=q+pitch,b=a+3;
    let dx=v[q]+(v[a]-v[q])*fy,dy=v[q+1]+(v[a+1]-v[q+1])*fy,li=v[q+2]+(v[a+2]-v[q+2])*fy;
    const sx=(v[q+3]+(v[b]-v[q+3])*fy-dx)*iw,sy=(v[q+4]+(v[b+1]-v[q+4])*fy-dy)*iw,sl=(v[q+5]+(v[b+2]-v[q+5])*fy-li)*iw;
    let dst=y*W+ly*W+x;
    for(let lx=0;lx<dw;lx++,dst++,dx+=sx,dy+=sy,li+=sl){
     const u=clamp(x+lx+dx,0,W-1.001),vv=clamp(py+dy,0,H-1.001),xx=u|0,yy=vv|0,off=yy*W+xx,fx=u-xx,fd=vv-yy;
     const kb=off+W;
     const r0=S[off]+(S[off+1]-S[off])*fx,s0=S[kb]+(S[kb+1]-S[kb])*fx,L=r0+(s0-r0)*fd;
     const lighting=1+li*.00392*L;
     if(!state){
      const value=Math.min(255,(L*lighting+.5)|0);
      out[dst]=little?0xff000000+value*65793:value*16843008+255;
      continue;
     }
     let a=1;
     if(state===1){
      const m0=M[off]+(M[off+1]-M[off])*fx,m1=M[kb]+(M[kb+1]-M[kb])*fx;
      a=arrive((m0+(m1-m0)*fd)/255,progress+clamp(dx/W,-.032,.032)*.6*waveY[yy]);
     }
     if(a<.0001){const value=clamp((L*lighting+.5)|0,0,255);out[dst]=pack(value,value,value);continue}
     const j0=off*4,j1=j0+4,j2=kb*4,j3=j2+4,br=fx*(1-fd),bl=(1-fx)*(1-fd),bb=fx*fd,bt=(1-fx)*fd;
     const mix=a*lighting,ml=(1-a)*L*lighting;
     const red=clamp((ml+mix*(bl*C[j0]+br*C[j1]+bt*C[j2]+bb*C[j3])+.5)|0,0,255);
     const green=clamp((ml+mix*(bl*C[j0+1]+br*C[j1+1]+bt*C[j2+1]+bb*C[j3+1])+.5)|0,0,255);
     const blue=clamp((ml+mix*(bl*C[j0+2]+br*C[j1+2]+bt*C[j2+2]+bb*C[j3+2])+.5)|0,0,255);
     out[dst]=pack(red,green,blue);
    }
   }
  }
  ctx.putImageData(F,0,0,0,0,W,(all?H:Math.min(H,Math.ceil(H*.78)+1)));
  const drawMs=performance.now()-tick;
  avg=avg?avg*.88+drawMs*.12:drawMs;count++;
  if(count>16&&time-lastResize>2.9&&avg>24&&factor>.56){factor=Math.max(.56,factor*.86);lastResize=time;avg=0;}
  else if(count>100&&time-lastResize>10&&avg<8&&factor<1){factor=Math.min(1,factor*1.10);lastResize=time;avg=0;}
  return true;
 }
 return {draw,destroy(){canvas.width=1;canvas.height=1;S=F=out=C=M=X=stillPixels=null;nodes=[];active=[];cells=[];shifts=[]}};
};
})();
