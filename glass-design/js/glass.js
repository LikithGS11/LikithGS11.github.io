/* Glass spheres: a small WebGL renderer that draws each artwork through a lens
   (magnified centre, compressed rim, colour fringing, fresnel and softbox reflections).
   Falls back to a Canvas 2D approximation when WebGL is unavailable.
   Scenes: the hero ring (intro sweep + scroll rotation) and the footer field (slow 3D spin). */
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smooth = t => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  const VERT = `
attribute vec2 a_pos;
uniform vec2 u_res;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_pad;
varying vec2 v_p;
void main() {
  v_p = a_pos * u_pad;
  vec2 px = u_center + v_p * u_radius;
  vec2 clip = px / u_res * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

  const FRAG = `
precision highp float;
uniform sampler2D u_tex;
uniform float u_time;
uniform float u_rot;
uniform float u_blur;
uniform float u_alpha;
uniform float u_radius;
varying vec2 v_p;

vec3 tex(vec2 uv, float bias) {
  return texture2D(u_tex, clamp(uv, 0.002, 0.998), bias).rgb;
}

void main() {
  float r = length(v_p);
  // the edge widens as the sphere goes out of focus
  float soft = (1.4 + u_blur * u_radius * 0.05) / u_radius;
  float a = 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.4, r);
  if (a <= 0.001) discard;
  vec2 q = r > 1.0 ? v_p / r : v_p;
  float rr = min(r, 1.0);
  float z = sqrt(max(0.0, 1.0 - rr * rr));
  float edge = smoothstep(0.6, 1.0, rr);

  // lens: magnify the middle, squeeze the rim, let the rim wobble a little
  float ang = atan(q.y, q.x);
  float wob = sin(ang * 5.0 + u_time * 0.6) * sin(ang * 3.0 - u_time * 0.4);
  vec2 lens = q / (1.0 + z * 1.35);
  lens += q * edge * wob * 0.04;
  float c = cos(u_rot), s = sin(u_rot);
  lens = mat2(c, -s, s, c) * lens;
  vec2 uv = lens * 0.5 + 0.5;

  // chromatic fringing grows toward the rim
  float disp = edge * edge * 0.014;
  float bias = u_blur;
  vec3 col = vec3(tex(uv + q * disp, bias).r, tex(uv, bias).g, tex(uv - q * disp, bias).b);

  vec3 n = vec3(q, z);
  float fres = pow(1.0 - z, 3.0);
  float spec = pow(max(dot(n, normalize(vec3(-0.5, -0.62, 0.72))), 0.0), 64.0);
  vec2 h = mat2(0.8, -0.6, 0.6, 0.8) * (q - vec2(-0.42, -0.57));
  float box = exp(-pow(abs(h.x) / 0.1, 4.0) - pow(abs(h.y) / 0.21, 4.0));
  float side = exp(-pow((rr - 0.9) / 0.035, 2.0)) * pow(max(dot(normalize(q + 0.0001), normalize(vec2(0.9, 0.32))), 0.0), 22.0);
  float rim = exp(-pow((rr - 0.963) / 0.018, 2.0));
  float inner = exp(-pow((rr - 0.926) / 0.02, 2.0));

  col *= 1.0 - (fres * 0.24 + inner * 0.13);
  col = mix(col, vec3(0.96, 0.98, 1.0), fres * 0.24);
  col += spec * 0.24 + rim * 0.16;
  col = mix(col, vec3(1.0), box * 0.38 + side * 0.26);
  gl_FragColor = vec4(col * a, a) * u_alpha;
}`;

  /* ---------- renderers ---------- */
  function createGL(canvas) {
    let gl;
    try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (e) { gl = null; }
    if (!gl) return null;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.bindAttribLocation(prog, 0, 'a_pos'); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { console.warn('Glass shader failed, using 2D fallback.', e); return null; }
    gl.useProgram(prog);
    const U = {}; ['res', 'center', 'radius', 'pad', 'tex', 'time', 'rot', 'blur', 'alpha'].forEach(k => U[k] = gl.getUniformLocation(prog, 'u_' + k));
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    gl.uniform1i(U.tex, 0);
    const textures = new Map();
    const texFor = src => {
      if (textures.has(src)) return textures.get(src);
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      textures.set(src, t); return t;
    };
    return {
      kind: 'webgl',
      draw(spheres, w, h, dpr, time) {
        gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.res, w, h); gl.uniform1f(U.time, time);
        for (const s of spheres) {
          if (s.alpha <= 0.002 || s.radius < 1) continue;
          gl.bindTexture(gl.TEXTURE_2D, texFor(s.src));
          gl.uniform2f(U.center, s.x, s.y); gl.uniform1f(U.radius, s.radius);
          gl.uniform1f(U.pad, 1 + (3 + s.blur * 1.5) / s.radius);
          gl.uniform1f(U.rot, s.rot || 0); gl.uniform1f(U.blur, s.blur || 0); gl.uniform1f(U.alpha, s.alpha);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      },
      lost: () => gl.isContextLost(),
    };
  }

  function create2D(canvas) {
    const ctx = canvas.getContext('2d');
    return {
      kind: '2d',
      draw(spheres, w, h, dpr) {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const s of spheres) {
          if (s.alpha <= 0.002 || s.radius < 1) continue;
          const { x, y, radius: r } = s;
          ctx.save(); ctx.globalAlpha = s.alpha;
          if (s.blur > 0.5) ctx.filter = `blur(${(s.blur * 0.6).toFixed(1)}px)`;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
          ctx.translate(x, y); ctx.rotate(s.rot || 0);
          ctx.drawImage(s.src, -r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          let g = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
          g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.85, 'rgba(0,0,0,.12)'); g.addColorStop(1, 'rgba(255,255,255,.55)');
          ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
          g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.45, 0, x - r * 0.38, y - r * 0.45, r * 0.4);
          g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
          ctx.restore();
        }
      },
      lost: () => false,
    };
  }

  function makeRenderer(canvas) { return createGL(canvas) || create2D(canvas); }

  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    return { w, h, dpr };
  }

  /* ---------- hero ring ---------- */
  // Spheres rise from below the ring and sweep clockwise into eight evenly spaced seats.
  const INTRO_MS = 2100;
  function ringScene(canvas, hero, sources) {
    const r = makeRenderer(canvas), count = sources.length, step = Math.PI * 2 / count;
    const total = (count - 1) * step + Math.PI / 3 + Math.PI / 24;   // travel of the first sphere
    const spheres = sources.map(src => ({ src, x: 0, y: 0, radius: 0, alpha: 0, blur: 0, rot: 0 }));
    let start = Infinity, raf = 0, running = true, scrollTurn = 0, done = false;

    function layout(now) {
      const { w, h, dpr } = fit(canvas);
      const heroH = hero.clientHeight;
      const R = Math.min(320, w * 0.37, heroH * 0.38), size = Math.max(28, Math.min(64, R * 0.27));
      const elapsed = reduceMotion.matches ? INTRO_MS : now - start;
      const p = clamp01(elapsed / INTRO_MS), eased = 1 - Math.pow(1 - p, 3);
      const cx = w / 2, cy = heroH / 2;
      spheres.forEach((s, i) => {
        const travel = Math.max(0, total * eased - i * step);
        const k = smooth(clamp01(travel / (Math.PI / 3)));     // 0 while rising, 1 once seated on the ring
        const a = Math.PI / 2 + travel + (done ? scrollTurn : 0);
        s.x = cx + Math.cos(a) * R;
        s.y = cy + Math.sin(a) * R + (h - cy + 2 * size - R) * (1 - k);
        s.radius = size * (0.72 + 0.28 * k);
        s.alpha = clamp01(travel * 4);
        s.rot = reduceMotion.matches ? 0 : Math.sin(now / 4000 + i) * 0.012;
      });
      if (p >= 1) done = true;
      r.draw(spheres, w, h, dpr, reduceMotion.matches ? 0 : now / 1000);
    }
    function frame(now) {
      raf = 0;
      if (!running || document.hidden) return;
      layout(now);
      raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf && running) raf = requestAnimationFrame(frame); };
    const io = new IntersectionObserver(([e]) => { running = e.isIntersecting; kick(); });
    io.observe(canvas);
    window.addEventListener('scroll', () => { scrollTurn = reduceMotion.matches ? 0 : window.scrollY * 0.0016; }, { passive: true });
    document.addEventListener('visibilitychange', kick);
    window.addEventListener('resize', kick);
    kick();
    return { restart() { start = performance.now(); done = false; kick(); } };
  }

  /* ---------- footer field ---------- */
  // Spheres sit on a Fibonacci sphere that turns slowly; far ones shrink and blur.
  function fieldScene(canvas, sources, isVisible) {
    const r = makeRenderer(canvas), rand = window.Textures.rng(0x21a11ec7), n = sources.length;
    const golden = Math.PI * (3 - Math.sqrt(5)), tilt = (rand() - 0.5) * 0.5, ct = Math.cos(tilt), st = Math.sin(tilt), off = rand() * Math.PI * 2;
    const pts = Array.from({ length: n }, (_, i) => {
      const y = 1 - (i + 0.5) / n * 2, rad = Math.sqrt(1 - y * y), th = i * golden + off + (rand() - 0.5) * 0.08, c = 0.8 + 0.2 * rand();
      const x = c * rad * Math.cos(th), z0 = c * rad * Math.sin(th);
      return { x, y: c * (y * ct - z0 * st), z: c * (y * st + z0 * ct), size: 0.94 + 0.12 * rand(), phase: rand() * Math.PI * 2 };
    });
    const spheres = sources.map(src => ({ src, x: 0, y: 0, radius: 0, alpha: 1, blur: 0, rot: 0, z: 0 }));
    let raf = 0, t = 0, last = performance.now();
    function frame(now) {
      raf = 0;
      if (document.hidden || !isVisible()) return;
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (!reduceMotion.matches) t += dt;
      const { w, h, dpr } = fit(canvas);
      const angle = t * Math.PI / 60, ca = Math.cos(angle), sa = Math.sin(angle);
      const base = Math.max(24, Math.min(54, 0.06 * Math.min(w, h)));
      pts.forEach((p, i) => {
        const x = p.x * ca + p.z * sa, z = -p.x * sa + p.z * ca, o = clamp01((z + 1) / 2), s = spheres[i];
        s.z = z;
        s.radius = base * p.size * lerp(0.56, 1.36, o);
        s.x = w / 2 + x * w * 0.48;
        s.y = h / 2 + p.y * h * 0.47 + (reduceMotion.matches ? 0 : Math.sin(0.45 * t + p.phase) * (1.5 + 1.8 * p.size));
        s.blur = 6 * smooth(clamp01((0.5 - o) / 0.48)) * 0.55;
        s.rot = reduceMotion.matches ? 0 : 0.012 * Math.sin(0.25 * t + i);
      });
      const order = spheres.slice().sort((a, b) => a.z - b.z);
      r.draw(order, w, h, dpr, t);
      raf = requestAnimationFrame(frame);
    }
    return { kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } } };
  }

  /* ---------- static snapshots (small icons) ---------- */
  // One shared offscreen canvas, so icons don't each open their own WebGL context.
  let snapCanvas = null, snapRenderer = null;
  function snapshot(src, px) {
    if (!snapCanvas || snapCanvas.width !== px) {
      snapCanvas = document.createElement('canvas'); snapCanvas.width = snapCanvas.height = px;
      snapRenderer = makeRenderer(snapCanvas);
    }
    snapRenderer.draw([{ src, x: px / 2, y: px / 2, radius: px / 2 - 1, alpha: 1, blur: 0, rot: 0 }], px, px, 1, 0);
    return snapCanvas.toDataURL('image/png');
  }

  window.Glass = { ringScene, fieldScene, snapshot };
})();
