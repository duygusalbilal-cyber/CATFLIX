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
    const fs = `precision highp float;varying vec2 uv;uniform sampler2D t;uniform vec2 px;uniform float sharp,bright,con,sat;
      float cubic(float x){
    x=abs(x);
    if(x<=1.0)
        return 1.5*x*x*x-2.5*x*x+1.0;
    if(x<2.0)
        return -0.5*x*x*x+2.5*x*x-4.0*x+2.0;
    return 0.0;
}
vec3 bicubic(vec2 coord){
    vec2 pos=coord/px-0.5;
    vec2 base=floor(pos);
    vec2 f=fract(pos);
    vec3 sum=vec3(0.0);
    float total=0.0;
    for(int y=-1;y<=2;y++){
        for(int x=-1;x<=2;x++){
            vec2 offset=vec2(float(x),float(y));
            float weight=cubic(offset.x-f.x)
                        *cubic(offset.y-f.y);
            sum+=texture2D(
                t,(base+offset+0.5)*px
            ).rgb*weight;
            total+=weight;
        }
    }
    return clamp(sum/max(total,0.0001),0.0,1.0);
}
void main(){vec3 c=bicubic(uv);
      vec3 n=texture2D(t,uv+vec2(0.,-px.y)).rgb+texture2D(t,uv+vec2(0.,px.y)).rgb+texture2D(t,uv+vec2(-px.x,0.)).rgb+texture2D(t,uv+vec2(px.x,0.)).rgb;
      vec3 o=c+(c*4.-n)*sharp;o=o*bright;o=(o-.5)*con+.5;float l=dot(o,vec3(.299,.587,.114));o=mix(vec3(l),o,sat);gl_FragColor=vec4(clamp(o,0.,1.),1.);}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl.getExtension("WEBGL_lose_context")?.loseContext(); this.fail("GPU shader desteklenmiyor."); return; } gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.gl = { c, gl, pr, u: ['px', 'sharp', 'bright', 'con', 'sat'].reduce((o, k) => ((o[k] = gl.getUniformLocation(pr, k)), o), {}), frames: [], slow: 0 };
    this.v.after(c);
    this.v.classList.add('enh-hidden');
    this.uniforms();
    this.loop();
  }
  uniforms() {
    const { gl, u } = this.gl; const s = this.s;
    gl.uniform1f(u.sharp, (s.sharp / 100) * 0.6); gl.uniform1f(u.bright, s.bright / 100); gl.uniform1f(u.con, s.contrast / 100); gl.uniform1f(u.sat, s.sat / 100);
  }
  loop() {
    const g = this.gl; if (!g) return;
    const v = this.v, { gl, c, u } = g;
    const draw = () => {
      if (!this.gl) return;
      const t0 = performance.now();
      if (v.readyState >= 2 && v.videoWidth) {
        // Ekran çözünürlüğünde çiz (en fazla 2x piksel yoğunluğu) — gerçek çözünürlük artmaz, ölçekleme + keskinleştirme yapılır
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = this.host.getBoundingClientRect();
        const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
        const limit = Math.min(
    gl.getParameter(gl.MAX_TEXTURE_SIZE),
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
);
const target = Math.min(
    3840 / v.videoWidth,
    2160 / v.videoHeight,
    limit / Math.max(v.videoWidth, v.videoHeight)
);
const w = Math.max(1, Math.round(v.videoWidth * target));
const h = Math.max(1, Math.round(v.videoHeight * target));
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = `${v.videoWidth * scale}px`; c.style.height = `${v.videoHeight * scale}px`; gl.viewport(0, 0, w, h); }
        gl.uniform2f(u.px, 1 / v.videoWidth, 1 / v.videoHeight);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); }
        catch (e) { this.fail('Bu yayın kaynağı GPU ile işlemeye izin vermiyor (CORS). Standart iyileştirme kullanılıyor.'); return; }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        // Performans koruması: kare başına süre uzarsa (ısınma / zayıf GPU) GPU modunu kapat
        const dt = performance.now() - t0;
        g.frames.push(dt); if (g.frames.length > 60) g.frames.shift();
        const avg = g.frames.reduce((a, b) => a + b, 0) / g.frames.length;
        if (g.frames.length >= 60 && avg > 14) { if (++g.slow > 3) { this.fail('Cihaz performansını korumak için GPU iyileştirme kapatıldı.'); return; } g.frames = []; }
      }
      g.handle = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
    };
    draw();
  }
  fail(msg) { this.s.gpu = false; saveEnh(this.s); this.stopGL(); this.apply(); this.notice?.(msg); }
  stopGL() {
    if (!this.gl) return;
    const g = this.gl; this.gl = null;
    try { this.v.cancelVideoFrameCallback?.(g.handle); cancelAnimationFrame(g.handle); } catch {}
    g.gl.getExtension('WEBGL_lose_context')?.loseContext();
    g.c.remove();
    this.v.classList.remove('enh-hidden');
  }
  destroy() { this.stopGL(); this.v.style.filter = ''; }
}
