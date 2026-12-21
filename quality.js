/* Adaptive drawing-buffer quality for the bonsai shader.
 * Feed sample(now) every requestAnimationFrame, independent of actual draws.
 * Feed update(...) at draw time; this never resizes or re-encodes the source photo.
 */
(() => {
  'use strict';
  const tiers = [1, 1, .88, .75, .64, .54];
  const MAX_SAMPLES = 336;
  const WINDOW_MS = 1050;
  const positive = (n, fallback) => Number.isFinite(n) && n > 0 ? n : fallback;

  function create() {
    const intervals = new Float32Array(MAX_SAMPLES);
    let at = NaN, sum = 0, count = 0, long = 0;
    let tier = 0, badWindows = 0, goodWindows = 0;
    let changed = -Infinity, recoveryWait = 10000;
    let locked30 = false;
    const profile = {width:1,height:1,dpr:1,nativeDpr:1,tier:0,fps:60,medianFrameMs:0,lateFrameMs:0};
    const limits = {mobilePixels:2450000,desktopPixels:4700000,edge:4096};

    function clearWindow() { sum=0; count=0; long=0; }

    function resetTiming() {
      at = NaN; clearWindow();
      badWindows = goodWindows = 0; locked30 = false;
      profile.medianFrameMs = profile.lateFrameMs = 0;
    }

    function sample(now) {
      if (!Number.isFinite(now)) return;
      const dt = now-at;
      at = now;
      if (!Number.isFinite(dt) || dt<=0 || dt>2400) {
        clearWindow(); badWindows=goodWindows=0; return;
      }
      if (dt<2) return;
      intervals[count++] = Math.min(dt,180);
      sum += dt;
      if (dt>29) long++;
      if ((sum<WINDOW_MS || count<4) && count<MAX_SAMPLES) return;

      // Sorting a preallocated buffer once per second avoids allocations per frame.
      const current = intervals.subarray(0,count);
      current.sort();
      const p20=current[Math.floor((count-1)*.20)];
      const mid=current[Math.floor((count-1)*.50)];
      const p90=current[Math.floor((count-1)*.90)];
      const late=long/count;
      profile.medianFrameMs=mid; profile.lateFrameMs=p90;
      // Some platforms deliberately lock rAF near 30Hz (power saving, emulation).
      // A stable 33ms cadence is not itself proof that artwork pixels are the bottleneck.
      locked30=p20>=30 && mid>=31.5 && mid<=35.5 && p90<=36.5;
      const slow=!locked30 && (mid>22.5 || (p90>32 && late>.24));
      const healthy=mid<19.5 && p90<24;

      if (slow) {
        goodWindows=0;
        if (++badWindows>=2 && tier<tiers.length-1) {
          if (now-changed<5500) recoveryWait=Math.min(34000,recoveryWait+5500);
          tier++; changed=now; badWindows=0;
        }
      } else if (healthy) {
        badWindows=0;
        if (++goodWindows>=8 && tier>0 && now-changed>=recoveryWait) {
          tier--; changed=now; goodWindows=0;
        }
      } else {
        badWindows=Math.max(0,badWindows-1);
        goodWindows=0;
      }
      clearWindow();
    }

    function update(input={}) {
      const cssW=positive(input.cssW,1), cssH=positive(input.cssH,1);
      const native=positive(input.dpr,1);
      const maxPixels=positive(input.maxPixels,input.coarse?limits.mobilePixels:limits.desktopPixels);
      const maxDimension=Math.min(limits.edge,positive(input.maxDimension,limits.edge));
      const base=Math.min(native,positive(input.sourceW,Infinity)/cssW,positive(input.sourceH,Infinity)/cssH,Math.sqrt(maxPixels/(cssW*cssH)),maxDimension/Math.max(cssW,cssH));
      const ratio=Math.max(Math.min(base,1),base*tiers[tier]);
      profile.width=Math.max(1,Math.round(cssW*ratio));
      profile.height=Math.max(1,Math.round(cssH*ratio));
      profile.dpr=ratio;
      profile.nativeDpr=native;
      profile.tier=tier;
      profile.fps=locked30 || tier>=4 ? 30 : tier>=3 ? 45 : 60;
      return profile;
    }

    return {sample,resetTiming,update,get state(){return profile;}};
  }

  window.bonsaiQuality = Object.freeze({create});
})();
