/* Procedural artwork for the glass spheres and the work tiles.
   Everything is drawn in code (no photos), seeded so it looks the same on every visit.
   Exposes window.Textures = { list, sphere(i), tile(i) }. */
(function () {
  const SIZE = 256;

  function rng(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Smooth 2D value noise + fractal sum, for organic fields.
  function makeNoise(seed) {
    const rand = rng(seed);
    const N = 256, perm = new Uint8Array(N * 2), vals = new Float32Array(N);
    for (let i = 0; i < N; i++) { perm[i] = i; vals[i] = rand(); }
    for (let i = N - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < N; i++) perm[N + i] = perm[i];
    const v = (x, y) => vals[perm[(perm[x & 255] + y) & 511]];
    const s = t => t * t * (3 - 2 * t);
    const noise = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
      const u = s(xf), w = s(yf);
      return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    };
    return (x, y, oct = 4) => {
      let sum = 0, amp = 0.5, f = 1, norm = 0;
      for (let i = 0; i < oct; i++) { sum += amp * noise(x * f, y * f); norm += amp; amp *= 0.5; f *= 2; }
      return sum / norm;
    };
  }

  function canvas(w = SIZE, h = SIZE) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  const mix = (a, b, t) => a + (b - a) * t;
  const mixRGB = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  function ramp(stops, t) {
    t = Math.max(0, Math.min(0.9999, t));
    const seg = t * (stops.length - 1), i = Math.floor(seg);
    return mixRGB(stops[i], stops[i + 1], seg - i);
  }
  function pixels(c, fn) {
    const ctx = c.getContext('2d'), img = ctx.createImageData(c.width, c.height), d = img.data;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const [r, g, b] = fn(x / c.width, y / c.height, x, y), k = (y * c.width + x) * 4;
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return ctx;
  }
  function grain(ctx, amount, seed) {
    const r = rng(seed), { width: w, height: h } = ctx.canvas, img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    ctx.putImageData(img, 0, 0);
  }

  /* ---------- the sphere artworks ---------- */
  const painters = {
    // Isometric cube faces filled with fine parallel lines (op-art linework).
    linework(c) {
      const ctx = c.getContext('2d'), S = SIZE, cx = S / 2, cy = S / 2, R = S * 0.62;
      ctx.fillStyle = '#16161b'; ctx.fillRect(0, 0, S, S);
      const pt = a => [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
      const hex = [0, 1, 2, 3, 4, 5].map(i => pt(-Math.PI / 2 + i * Math.PI / 3));
      const faces = [[hex[0], hex[1], [cx, cy], hex[5]], [hex[1], hex[2], hex[3], [cx, cy]], [hex[3], hex[4], hex[5], [cx, cy]]];
      const angles = [0, Math.PI / 3, -Math.PI / 3];
      faces.forEach((f, k) => {
        ctx.save(); ctx.beginPath(); f.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip();
        ctx.translate(cx, cy); ctx.rotate(angles[k]);
        ctx.strokeStyle = '#e9e9ee'; ctx.lineWidth = 1.6;
        for (let y = -S; y < S; y += 6 + k) { ctx.beginPath(); ctx.moveTo(-S, y); ctx.lineTo(S, y); ctx.stroke(); }
        ctx.restore();
      });
      // outer field: rings of the same rhythm
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, S, S); hex.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip('evenodd');
      ctx.strokeStyle = '#9a9aa6'; ctx.lineWidth = 1.2;
      for (let r = R + 4; r < S; r += 7) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    },
    // Warm anomaly heatmap on cream paper.
    heatmap(c) {
      const n = makeNoise(11);
      const ctx = pixels(c, (u, v) => {
        const d = Math.hypot(u - 0.52, v - 0.46);
        const hot = Math.max(0, 1 - d * 2.6) * 0.85 + (n(u * 5, v * 5) - 0.5) * 0.35 + Math.max(0, 1 - Math.hypot(u - 0.3, v - 0.72) * 6) * 0.45;
        return ramp([[246, 234, 200], [238, 205, 150], [210, 132, 84], [150, 70, 52], [92, 38, 40]], hot);
      });
      grain(ctx, 14, 3);
    },
    // Black/white concentric aperture with radial spokes.
    rings(c) {
      const ctx = c.getContext('2d'), S = SIZE;
      ctx.fillStyle = '#f4f4f2'; ctx.fillRect(0, 0, S, S);
      for (let r = S * 0.75; r > 2; r -= 5) {
        ctx.beginPath(); ctx.arc(S / 2 + Math.sin(r * 0.05) * 4, S / 2, r, 0, Math.PI * 2);
        ctx.fillStyle = (Math.round(r / 5) % 2) ? '#121212' : '#f4f4f2'; ctx.fill();
      }
      ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 48; i += 2) {
        const a0 = i / 48 * Math.PI * 2, a1 = (i + 1) / 48 * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(S / 2, S / 2); ctx.arc(S / 2, S / 2, S, a0, a1); ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    // Topographic contour map in greens.
    contours(c) {
      const n = makeNoise(27);
      const ctx = pixels(c, (u, v) => {
        const h = n(u * 3 + 2, v * 3 + 1, 5), band = h * 14, f = band - Math.floor(band);
        let col = ramp([[34, 58, 42], [70, 102, 70], [126, 152, 106], [196, 205, 168], [238, 240, 228]], (Math.floor(band) / 14 - 0.2) * 1.6);
        if (f < 0.09) col = mixRGB(col, [24, 36, 28], 0.65);
        return col;
      });
      grain(ctx, 10, 5);
    },
    // Ivory sand dunes: soft wavy bands.
    sand(c) {
      const n = makeNoise(41);
      const ctx = pixels(c, (u, v) => {
        const w = Math.sin((v * 9 + Math.sin(u * 5 + n(u * 2, v * 2) * 3) * 0.9) * Math.PI * 2);
        const t = 0.55 + w * 0.25 + (n(u * 8, v * 8) - 0.5) * 0.2;
        return ramp([[178, 158, 128], [214, 198, 170], [240, 232, 214], [252, 249, 240]], t);
      });
      grain(ctx, 12, 8);
    },
    // Night water: deep blue with thin moving highlights.
    water(c) {
      const n = makeNoise(53);
      const ctx = pixels(c, (u, v) => {
        const base = ramp([[10, 22, 44], [20, 46, 84], [36, 76, 120]], v * 0.8 + n(u * 3, v * 3) * 0.3);
        const ripple = Math.sin((v * 46 + Math.sin(u * 9 + v * 4) * 2.2 + n(u * 6, v * 10) * 6)) ;
        const hi = Math.max(0, ripple - 0.82) * 5 * (0.4 + v * 0.8);
        return mixRGB(base, [200, 222, 245], Math.min(1, hi));
      });
      grain(ctx, 8, 9);
    },
    // Perspective grid floor under a dusk sky.
    horizon(c) {
      const ctx = c.getContext('2d'), S = SIZE, hz = S * 0.48;
      const sky = ctx.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#2a2140'); sky.addColorStop(0.65, '#a5566a'); sky.addColorStop(1, '#f0a36b');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, S, hz);
      ctx.fillStyle = '#121019'; ctx.fillRect(0, hz, S, S - hz);
      ctx.beginPath(); ctx.arc(S / 2, hz, S * 0.16, Math.PI, 0); ctx.fillStyle = '#ffd7a0'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,150,.85)'; ctx.lineWidth = 1.3;
      for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(S / 2 + i * 4, hz); ctx.lineTo(S / 2 + i * 44, S); ctx.stroke(); }
      for (let k = 1; k < 14; k++) { const y = hz + (S - hz) * Math.pow(k / 13, 2.2); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); }
    },
    // Point cloud of a rippled surface, white dots on black.
    pointcloud(c) {
      const ctx = c.getContext('2d'), S = SIZE, r = rng(77);
      ctx.fillStyle = '#060607'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 2600; i++) {
        const x = r() * 2 - 1, z = r() * 2 - 1, y = Math.sin(x * 3) * Math.cos(z * 3) * 0.35;
        const depth = (z + 1.4) / 2.4, sx = S / 2 + x * S * 0.42 * depth * 1.2, sy = S * 0.55 + (y - (z - 0.2) * 0.45) * S * 0.6;
        ctx.globalAlpha = 0.25 + depth * 0.6; ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 0.6 + depth * 1.6, 0.6 + depth * 1.6);
      }
      ctx.globalAlpha = 1;
    },
    // Quantised colour mosaic, like a CNN feature map.
    mosaic(c) {
      const n = makeNoise(91), ctx = c.getContext('2d'), S = SIZE, cell = 16;
      for (let y = 0; y < S; y += cell) for (let x = 0; x < S; x += cell) {
        const t = n(x / 70, y / 70, 3);
        const [r, g, b] = ramp([[20, 44, 52], [32, 110, 118], [128, 176, 160], [232, 196, 120], [204, 104, 56]], t * 1.25 - 0.1);
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`; ctx.fillRect(x, y, cell - 1, cell - 1);
      }
    },
    // Soft field with detection boxes, a nod to object detection.
    detection(c) {
      const n = makeNoise(103);
      const ctx = pixels(c, (u, v) => ramp([[64, 78, 66], [118, 132, 112], [178, 186, 166], [222, 224, 212]], n(u * 2.4, v * 2.4, 5) * 1.2 - 0.05 + v * 0.1));
      grain(ctx, 12, 4);
      const boxes = [[52, 70, 92, 104, '#ffd166'], [150, 54, 70, 80, '#ffffff'], [120, 150, 96, 70, '#7cf0d4']];
      ctx.lineWidth = 2.2;
      boxes.forEach(([x, y, w, h, col]) => {
        ctx.strokeStyle = col; ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = col; ctx.fillRect(x - 1.1, y - 10, 26, 10);
      });
    },
    // A small neural network: layered nodes and edges on light paper.
    network(c) {
      const ctx = c.getContext('2d'), S = SIZE;
      ctx.fillStyle = '#eceae4'; ctx.fillRect(0, 0, S, S);
      const layers = [4, 6, 6, 3], nodes = layers.map((k, li) => Array.from({ length: k }, (_, i) => [S * (0.16 + li * 0.23), S * (0.5 + (i - (k - 1) / 2) * 0.13)]));
      ctx.strokeStyle = 'rgba(40,40,46,.35)'; ctx.lineWidth = 1;
      for (let l = 0; l < nodes.length - 1; l++) nodes[l].forEach(a => nodes[l + 1].forEach(b => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }));
      nodes.flat().forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fillStyle = i % 5 === 0 ? '#c2551c' : '#25252b'; ctx.fill(); });
    },
    // Peach-to-blue sky with a low sun and film grain.
    sunset(c) {
      const n = makeNoise(117);
      const ctx = pixels(c, (u, v) => {
        let col = ramp([[70, 104, 150], [150, 160, 180], [236, 180, 150], [246, 214, 180]], v * 1.05 + (n(u * 3, v * 6) - 0.5) * 0.15);
        const d = Math.hypot(u - 0.62, v - 0.7);
        col = mixRGB(col, [255, 240, 214], Math.max(0, 1 - d * 9));
        return col;
      });
      grain(ctx, 16, 6);
    },
    // Quiet grey room with a lit panel, concrete texture.
    concrete(c) {
      const n = makeNoise(131);
      const ctx = pixels(c, (u, v) => {
        const t = 0.42 + (n(u * 9, v * 9) - 0.5) * 0.18 + (1 - Math.abs(u - 0.5)) * 0.12 - Math.abs(v - 0.5) * 0.1;
        return ramp([[70, 68, 64], [128, 124, 116], [196, 190, 178]], t);
      });
      ctx.fillStyle = 'rgba(244,236,214,.92)'; ctx.fillRect(SIZE * 0.36, SIZE * 0.36, SIZE * 0.28, SIZE * 0.22);
      ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(0, SIZE * 0.72, SIZE, SIZE * 0.28);
      grain(ctx, 14, 2);
    },
    // Folded plaster: deep sculpted ridges, lit from the top left.
    folds(c) {
      const n = makeNoise(149);
      const ctx = pixels(c, (u, v) => {
        const warp = Math.sin(v * 3.2 + u * 1.5) * 0.9 + (n(u * 2, v * 2) - 0.5) * 1.2;
        const ph = u * 7.5 + warp;
        const ridge = Math.sin(ph * Math.PI * 2);
        const slope = Math.cos(ph * Math.PI * 2);                 // which side of a ridge faces the light
        const t = 0.6 + ridge * 0.16 - slope * 0.26 + (n(u * 14, v * 14) - 0.5) * 0.08;
        return ramp([[70, 66, 60], [150, 145, 136], [222, 218, 208], [250, 248, 243]], t);
      });
      grain(ctx, 8, 7);
    },
  };

  const list = Object.keys(painters);
  const cache = new Map();
  function sphere(i) {
    const name = list[((i % list.length) + list.length) % list.length];
    if (!cache.has(name)) { const c = canvas(); painters[name](c); cache.set(name, c); }
    return cache.get(name);
  }

  /* ---------- the wide work tiles: painted landscapes ---------- */
  const tilePalettes = [
    { sky: [[204, 214, 220], [236, 228, 212]], hills: [[120, 138, 116], [78, 98, 82], [44, 60, 52]] },   // misty green
    { sky: [[232, 208, 176], [246, 232, 210]], hills: [[186, 140, 96], [138, 96, 66], [86, 60, 46]] },   // dry ochre
    { sky: [[178, 196, 214], [226, 230, 234]], hills: [[112, 128, 150], [74, 90, 112], [42, 54, 70]] },  // blue ridge
    { sky: [[218, 210, 230], [244, 236, 228]], hills: [[150, 132, 150], [104, 92, 112], [62, 56, 72]] }, // dusk violet
  ];
  const tileCache = new Map();
  function tile(i) {
    if (tileCache.has(i)) return tileCache.get(i);
    const W = 896, H = 474, c = canvas(W, H), ctx = c.getContext('2d'), p = tilePalettes[i % tilePalettes.length], n = makeNoise(200 + i * 13);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `rgb(${p.sky[0]})`); sky.addColorStop(1, `rgb(${p.sky[1]})`);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    p.hills.forEach((col, k) => {
      const base = H * (0.45 + k * 0.17), amp = H * (0.16 - k * 0.03);
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) ctx.lineTo(x, base - n(x / 260 + k * 7, k * 3.1, 5) * amp * 2 + amp * 0.6);
      ctx.lineTo(W, H); ctx.closePath();
      ctx.fillStyle = `rgb(${col})`; ctx.filter = k === 0 ? 'blur(3px)' : 'none'; ctx.fill(); ctx.filter = 'none';
    });
    grain(ctx, 18, 50 + i);
    tileCache.set(i, c);
    return c;
  }

  window.Textures = { list, sphere, tile, rng };
})();
