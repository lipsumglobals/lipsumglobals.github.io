/* Gesture layer for the photographic tree. Classic script so file:// works too.
   Coordinates: upper-left UV, output displacement in CSS pixels. sample() takes
   a requestAnimationFrame timestamp in milliseconds, not a phase in seconds. */
(function (global) {
  "use strict";
  global.installWindInput = function installWindInput(container) {
    const media = global.matchMedia("(prefers-reduced-motion: reduce)");
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const neutral = () => ({x:.5, y:.33, dx:0, dy:0, pulse:0, pulseAge:1, pulseX:.5, pulseY:.33, wakeX:.5, wakeY:.33, wakeDx:0, wakeDy:0});
    const out = neutral();
    let pointer = null, prev = null, tx = .5, ty = .33, txf=0, tyf=0;
    let vx=0, vy=0, tap=-Infinity, last=performance.now(), disposed=false;
    const bindings=[];
    const on=(t,k,f)=>{t.addEventListener(k,f,{passive:true});bindings.push([t,k,f]);};
    function reset(){
      pointer=null;prev=null;tx=.5;ty=.33;txf=tyf=vx=vy=0;tap=-Infinity;
      Object.assign(out,neutral());last=performance.now();
    }
    const blocked=e=>disposed || media.matches || document.hidden || !e.isPrimary;
    function xy(e) {
      const r=container.getBoundingClientRect();
      if(r.width<1||r.height<1) return null;
      const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      return x<0||x>1||y<0||y>1 ? null : [x,y];
    }
    function down(e) {
      if(blocked(e)||e.button!==0) return;
      const p=xy(e); if(!p) return;
      pointer=e.pointerId;const t=performance.now();
      [tx,ty]=p;[out.x,out.y]=p;[out.wakeX,out.wakeY]=p;out.wakeDx=out.wakeDy=0;
      txf=tyf=vx=vy=out.dx=out.dy=0;
      [out.pulseX,out.pulseY]=p;tap=t;
      prev=[e.clientX,e.clientY,t,e.pointerId];
    }
    function move(e) {
      if(blocked(e)||(e.pointerType!=="mouse" && pointer!==e.pointerId)) return;
      const p=xy(e); if(!p) {prev=null; return;}
      const t=performance.now(), old=prev;
      prev=[e.clientX,e.clientY,t,e.pointerId];[tx,ty]=p;
      if(!old||old[3]!==e.pointerId||t-old[2]>(e.pointerType==="mouse"?310:950)){
        if(!old && Math.hypot(out.dx,out.dy)<.25){out.x=tx;out.y=ty;}
        return;
      }
      const dt=clamp((t-old[2])*.001,.003,.095);
      const ix=(e.clientX-old[0])/dt,iy=(e.clientY-old[1])/dt;
      const speed=Math.hypot(ix,iy); if(speed<4) return;
      const force=7.6*(1-Math.exp(-speed/630)), f=-Math.expm1(-dt/.041);
      txf+=(force*ix/speed-txf)*f;
      tyf+=(force*iy/speed-tyf)*f;
    }
    function up(e){if(pointer===e.pointerId)pointer=null;prev=null;}
    function leave(){prev=null;}
    function visibility(){if(document.hidden)reset();}
    on(container,"pointerdown",down);on(container,"pointermove",move);
    on(container,"pointerup",up);on(container,"pointercancel",up);
    on(container,"pointerleave",leave);on(global,"blur",reset);
    on(document,"visibilitychange",visibility);
    if(media.addEventListener)on(media,"change",reset);
    function sample(now=performance.now()){
      if(disposed||media.matches||document.hidden) return out;
      const elapsed=(now-last)*.001;
      if(elapsed<0||elapsed>1){reset();last=now;return out;}
      last=now;const n=Math.ceil(elapsed/.012),h=n?elapsed/n:0;
      // Wet branch: a damped mass chases a short-lived push, then settles.
      for(let i=0;i<n;i++){
        const release=Math.exp(-h/.24),follow=-Math.expm1(-h/.046);
        txf*=release;tyf*=release;out.x+=(tx-out.x)*follow;out.y+=(ty-out.y)*follow;
        vx+=(170*(txf-out.dx)-19*vx)*h;vy+=(170*(tyf-out.dy)-19*vy)*h;
        out.dx+=vx*h;out.dy+=vy*h;
        // Nearby boughs catch the wake after the closest needles have moved.
        const transfer=-Math.expm1(-h/.24);
        out.wakeDx+=(out.dx*.29-out.wakeDx)*transfer;
        out.wakeDy+=(out.dy*.29-out.wakeDy)*transfer;
        out.wakeX+=(out.x+Math.max(-.12,Math.min(.12,out.dx*.024))-out.wakeX)*transfer;
        out.wakeY+=(out.y+Math.max(-.10,Math.min(.10,out.dy*.024))-out.wakeY)*transfer;
      }
      const age=Math.max(0,(now-tap)*.001);
      out.pulseAge=Math.min(1,age);
      out.pulse=age<.84 ? 3.1 * (1-Math.exp(-age/.035))*Math.exp(-age/.23) : 0;
      return out;
    }
    function destroy(){reset();disposed=true;for(const [t,k,f] of bindings)t.removeEventListener(k,f);}
    return {sample,reset,destroy};
  };
})(window);
