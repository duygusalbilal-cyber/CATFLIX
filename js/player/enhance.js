// CATFLIX_4K_V1
// CATFLIX görüntü iyileştirme
// Yöntemler (yapay zekâ DEĞİLDİR, gerçek çözünürlük artmaz):
//  • CSS filtreleri: parlaklık, kontrast, doygunluk — tüm tarayıcılarda
//  • SVG filtresi: gürültü azaltma + keskinleştirme — Chrome/Edge/Firefox
//  • WebGL (GPU): ekran çözünürlüğünde bikübik-benzeri ölçekleme + keskinlik maskesi + renk ayarları — kaynak izin veriyorsa (CORS)
const SVG_ID = 'catflix-enhance-svg';
export const DEFAULTS = { on: false, sharp: 35, bright: 100, contrast: 105, sat: 108, denoise: 0, gpu: false };
const LS = 'catflix.enhance';
export const loadEnh = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS)) }; } catch { return { ...DEFAULTS }; } };
export const saveEnh = (s) => localStorage.setItem(LS, JSON.stringify(s));

const ua = navigator.userAgent;
export const IS_SAFARI = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg\//.test(ua) || /iPhone|iPad|iPod/.test(ua);
export const SVG_OK = !IS_SAFARI; // Safari'de video üzerinde SVG filtreleri desteklenmiyor
export const GL_OK = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl') || c.getContext('experimental-webgl')); } catch { return false; } })();

function ensureSvg() {
  if (document.getElementById(SVG_ID)) return document.getElementById(SVG_ID);
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = SVG_ID; s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.style.position = 'absolute';
  s.innerHTML = `<filter id="cf-enh" color-interpolation-filters="sRGB"><feGaussianBlur id="cf-dn" stdDeviation="0" result="b"/><feConvolveMatrix id="cf-sh" in="b" order="3" preserveAlpha="true" kernelMatrix="0 0 0 0 1 0 0 0 0"/></filter>`;
  document.body.appendChild(s);
  return s;
}

export class Enhancer {
  constructor(video, host, onNotice) {
    this.v = video; this.host = host; this.notice = onNotice; this.s = loadEnh(); this.compare = false; this.gl = null;
  }
  apply() {
    const s = this.s, v = this.v;
    const css = s.on && !this.compare ? `brightness(${s.bright / 100}) contrast(${s.contrast / 100}) saturate(${s.sat / 100})` : 'none';
    if (s.on && s.gpu && !this.compare && GL_OK) { this.startGL(); } else { this.stopGL(); }
    if (this.gl) { v.style.filter = 'none'; return; }
    let f = css;
    if (s.on && !this.compare && SVG_OK && (s.sharp > 0 || s.denoise > 0)) {
      ensureSvg();
      const k = (s.sharp / 100) * 0.9;
      document.getElementById('cf-sh').setAttribute('kernelMatrix', `0 ${-k} 0 ${-k} ${1 + 4 * k} ${-k} 0 ${-k} 0`);
      document.getElementById('cf-dn').setAttribute('stdDeviation', String((s.denoise / 100) * 0.9));
      f = (css === 'none' ? '' : css + ' ') + 'url(#cf-enh)';
    }
    v.style.filter = f;
  }
  set(patch) { Object.assign(this.s, patch); saveEnh(this.s); this.apply(); }
  setCompare(on) { this.compare = on; this.apply(); }

  // ---------- WebGL yolu ----------
  startGL() {
    if (this.gl) { this.uniforms(); return; }
    const c = document.createElement('canvas');
    c.className = 'enh-canvas';
    const gl = c.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: false }) || c.getContext('experimental-webgl');
    if (!gl) return;
    const vs = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2((p.x+1.)/2.,1.-(p.y+1.)/2.);gl_Position=vec4(p,0.,1.);}`;
    const fs = `precision highp float;
varying vec2 uv;
uniform sampler2D t;
uniform vec2 px;
uniform float sharp,bright,con,sat,noise;

float sinc(float x){
    x=abs(x);
    if(x<0.0001)return 1.0;
    float p=3.14159265*x;
    return sin(p)/p;
}

float lanczos(float x){
    x=abs(x);
    if(x>=2.0)return 0.0;
    return sinc(x)*sinc(x/2.0);
}

vec3 upscale(vec2 coord){
    vec2 pos=coord/px-0.5;
    vec2 base=floor(pos);
    vec2 f=fract(pos);
    vec3 sum=vec3(0.0);
    float total=0.0;

    for(int y=-1;y<=2;y++){
        for(int x=-1;x<=2;x++){
            vec2 o=vec2(float(x),float(y));
            float w=lanczos(o.x-f.x)
                   *lanczos(o.y-f.y);

            sum+=texture2D(
                t,(base+o+0.5)*px
            ).rgb*w;

            total+=w;
        }
    }

    return clamp(sum/max(total,0.0001),0.0,1.0);
}

vec3 improve(vec2 p,float strength,float noise){
    vec3 c=upscale(p);

    vec3 n=texture2D(t,p+vec2(0.0,px.y)).rgb;
    vec3 s=texture2D(t,p-vec2(0.0,px.y)).rgb;
    vec3 e=texture2D(t,p+vec2(px.x,0.0)).rgb;
    vec3 w=texture2D(t,p-vec2(px.x,0.0)).rgb;

    vec3 avg=(n+s+e+w)*0.25;
    vec3 detail=c-avg;

    float edge=length(detail);
    float clean=1.0-smoothstep(0.015,0.12,edge);

    c=mix(c,avg,noise*clean);

    float adaptive=smoothstep(0.02,0.15,edge)
                  *(1.0-smoothstep(0.25,0.65,edge));

    return clamp(c+detail*strength*adaptive,0.0,1.0);
}
void main(){
    vec3 c=improve(uv,sharp,noise);
    c=c*bright;
    c=(c-0.5)*con+0.5;
    float l=dot(c,vec3(0.299,0.587,0.114));
    c=mix(vec3(l),c,sat);
    gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);
}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl.getExtension("WEBGL_lose_context")?.loseContext(); this.fail("GPU shader desteklenmiyor."); return; } gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.gl = { c, gl, pr, u: ['px', 'sharp', 'bright', 'con', 'sat', 'noise'].reduce((o, k) => ((o[k] = gl.getUniformLocation(pr, k)), o), {}), frames: [], slow: 0 };
    this.v.after(c);
    this.v.classList.add('enh-hidden');
    this.uniforms();
    this.loop();
  }
  uniforms() {
    const { gl, u } = this.gl; const s = this.s;
    gl.uniform1f(u.noise, s.denoise / 100); gl.uniform1f(u.sharp, (s.sharp / 100) * 0.6); gl.uniform1f(u.bright, s.bright / 100); gl.uniform1f(u.con, s.contrast / 100); gl.uniform1f(u.sat, s.sat / 100);
  }
  // CATFLIX_GPU_V40
  loop() {
    const g = this.gl;
    if (!g) return;

    const v = this.v;
    const { gl, c, u } = g;

    const levels = [720, 1080, 1440, 2160];

    let tier = 3;
    let stable = 0;
    let slow = 0;
    let lastTime = performance.now();
    let lastQuality = v.getVideoPlaybackQuality?.();
    let rendered = 0;
    let cpuTotal = 0;
    let lastMediaTime = -1;

    const stats = document.createElement('div');

    stats.style.cssText =
      'position:absolute;top:12px;left:12px;z-index:20;' +
      'background:rgba(0,0,0,.78);color:#8de8ff;' +
      'padding:8px 12px;border-radius:8px;' +
      'font:12px monospace;pointer-events:none;';

    stats.textContent = 'CATFLIX GPU V40';
    this.host.appendChild(stats);
    g.stats = stats;

    const schedule = () => {
      if (this.gl !== g) return;

      g.handle = v.requestVideoFrameCallback
        ? v.requestVideoFrameCallback(draw)
        : requestAnimationFrame(draw);
    };

    const draw = () => {
      if (this.gl !== g) return;

      if (gl.isContextLost()) {
        this.fail('GPU baglantisi kesildi.');
        return;
      }

      if (
        v.readyState < 2 ||
        !v.videoWidth ||
        !v.videoHeight
      ) {
        schedule();
        return;
      }

      if (
        !v.requestVideoFrameCallback &&
        lastMediaTime === v.currentTime
      ) {
        schedule();
        return;
      }

      lastMediaTime = v.currentTime;

      const t0 = performance.now();

      const limit = Math.min(
        gl.getParameter(gl.MAX_TEXTURE_SIZE),
        gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
      );

      const height = levels[tier];

      const target = Math.min(
        height * 16 / 9 / v.videoWidth,
        height / v.videoHeight,
        limit / Math.max(v.videoWidth,v.videoHeight)
      );

      const w = Math.max(
        1,Math.round(v.videoWidth * target)
      );

      const h = Math.max(
        1,Math.round(v.videoHeight * target)
      );

      const r = this.host.getBoundingClientRect();

      const scale = Math.min(
        r.width / v.videoWidth,
        r.height / v.videoHeight
      );

      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
        gl.viewport(0,0,w,h);
      }

      c.style.width = `${v.videoWidth * scale}px`;
      c.style.height = `${v.videoHeight * scale}px`;

      gl.uniform2f(
        u.px,
        1 / v.videoWidth,
        1 / v.videoHeight
      );

      try {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          v
        );

        gl.drawArrays(
          gl.TRIANGLE_STRIP,0,4
        );

      } catch (e) {
        this.fail(
          'GPU kullanilamiyor. Standart goruntuye donuldu.'
        );
        return;
      }

      rendered++;
      cpuTotal += performance.now() - t0;

      const now = performance.now();
      const elapsed = now - lastTime;

      if (elapsed >= 1000) {

        const q = v.getVideoPlaybackQuality?.();

        const valid = q && lastQuality &&
          q.totalVideoFrames >= lastQuality.totalVideoFrames &&
          q.droppedVideoFrames >= lastQuality.droppedVideoFrames;

        const total = valid
          ? q.totalVideoFrames - lastQuality.totalVideoFrames
          : 0;

        const dropped = valid
          ? q.droppedVideoFrames - lastQuality.droppedVideoFrames
          : 0;

        const ratio = total > 0
          ? dropped / total
          : 0;

        const fps = Math.round(
          rendered * 1000 / elapsed
        );

        const avg = cpuTotal / Math.max(1,rendered);

        if (!v.paused && elapsed < 2500) {

          if (ratio > 0.05 || avg > 14) {
            slow++;
            stable = 0;

            if (slow >= 2) {
              if (tier > 0) {
                tier--;
              } else {
                this.fail(
                  'Performans korumasi: standart goruntuye donuldu.'
                );
                return;
              }

              slow = 0;
            }

          } else {
            slow = 0;
            stable++;

            if (stable >= 20 && tier < 3) {
              tier++;
              stable = 0;
            }
          }

        } else {
          slow = 0;
          stable = 0;
        }

        stats.textContent =
          'CATFLIX GPU V40 | ' +
          'Kaynak: ' + v.videoWidth + 'x' + v.videoHeight +
          ' | GPU: ' + w + 'x' + h +
          ' | FPS: ' + fps +
          ' | Dusen: ' + (q?.droppedVideoFrames ?? '-') +
          ' | Islem: ' + avg.toFixed(1) + ' ms';

        rendered = 0;
        cpuTotal = 0;
        lastTime = now;
        lastQuality = q;
      }

      schedule();
    };

    draw();
  }
  fail(msg) { this.s.gpu = false; saveEnh(this.s); this.stopGL(); this.apply(); this.notice?.(msg); }
  stopGL() {
    if (!this.gl) return;
    const g = this.gl; this.gl = null;
    try { this.v.cancelVideoFrameCallback?.(g.handle); cancelAnimationFrame(g.handle); } catch {}
    g.gl.getExtension('WEBGL_lose_context')?.loseContext();
    g.stats?.remove(); g.c.remove();
    this.v.classList.remove('enh-hidden');
  }
  destroy() { this.stopGL(); this.v.style.filter = ''; }
}
