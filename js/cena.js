// Tudo que é 3D: mesas, bolas, taco, luzes e ambientes.
(function () {
  const { R, L, W, cacapas, tabelas } = Fisica;
  const CHAO = 0.79, BORDA = 0.05, LARG = 0.125, ALT = 0.046;
  const CORES = { 1: '#f2b705', 2: '#1546a8', 3: '#d3202a', 4: '#4b2a86', 5: '#f0661c', 6: '#0f7a45', 7: '#7d1622', 8: '#111214' };
  const corBola = n => n === 0 ? '#f4f1e6' : CORES[n > 8 ? n - 8 : n];
  const MESAS = {
    classica: { nome: 'Clássica', madeira: 'rosewood_veneer1', tom: 0xffffff, metal: 0xc9a14a, pano: 'verde' },
    moderna: { nome: 'Moderna', madeira: 'dark_wood', tom: 0x55585c, metal: 0xc4c9ce, pano: 'azul' },
    boteco: { nome: 'Boteco', madeira: 'oak_veneer_01', tom: 0xffe2b8, metal: 0x2a2a2a, pano: 'vinho' }
  };
  const PANOS = { verde: '#0c7a43', azul: '#1a72ad', vinho: '#8d1b2b', grafite: '#44494f' };
  // Os tacos mudam só a aparência; todos jogam igual
  const TACOS = {
    classico: { nome: 'Clássico', fuste: 0xe2bd86, cabo: 0x3b1410, pega: 0x17181a, anel: 0xc9a14a },
    ebano: { nome: 'Ébano', fuste: 0xd9b27a, cabo: 0x0d0d0f, pega: 0x3a3d42, anel: 0xd8dde2 },
    rubi: { nome: 'Rubi', fuste: 0xe6c593, cabo: 0x8c0f1e, pega: 0x1a1011, anel: 0xe3b75a },
    oceano: { nome: 'Oceano', fuste: 0xe2bd86, cabo: 0x0d4f8c, pega: 0x0c1a2a, anel: 0xd8dde2 },
    neon: { nome: 'Neon', fuste: 0x1c1f26, cabo: 0x14161c, pega: 0x0d0e12, anel: 0xff3d8b, brilho: 0xff3d8b }
  };
  const AMBIENTES = {
    salao: { nome: 'Salão', altura: 1.6, raio: 7, luz: 0.75, env: 0.55, placa: { u: 0.775, y: 1.72, w: 1.9 } },
    bar: { nome: 'Bar', altura: 1.6, raio: 8, luz: 0.8, env: 0.4, placa: { u: 0.147, y: 1.95, w: 1.5 } },
    lounge: { nome: 'Lounge', altura: 1.6, raio: 8, luz: 0.7, env: 0.5, placa: { u: 0.225, y: 1.9, w: 1.7 } },
    cobertura: { nome: 'Cobertura', altura: 1.7, raio: 16, luz: 0.9, env: 0.7, placa: { u: 0.2, y: 2.9, w: 4 } }
  };

  // Gira cada ambiente para a parede do letreiro ficar de frente para quem dá a saída
  for (const a of Object.values(AMBIENTES)) a.gira = 2 * Math.PI * a.placa.u + Math.PI - 0.42;

  function criar(T, HDRLoader, canvas) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.xr.enabled = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const cena = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, 0.02, 60);
    const mundo = new T.Group(); cena.add(mundo);        // no modo AR este grupo muda de lugar e tamanho
    const pmrem = new T.PMREMGenerator(renderer), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // ---------- texturas ----------
    const carregadas = {};
    function textura(chave, cor) {
      if (carregadas[chave]) return carregadas[chave];
      const t = new T.Texture(), im = new Image();
      im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = ARQ[chave];
      t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; if (cor) t.colorSpace = T.SRGBColorSpace;
      return carregadas[chave] = t;
    }
    function tela(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }

    const feltro = tela(512, 512, (g, w, h) => {
      const d = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) { const v = 205 + (Math.random() + Math.random() - 1) * 42; d.data.set([v, v, v, 255], i * 4); }
      g.putImageData(d, 0, 0);
      for (let i = 0; i < 5200; i++) {                   // fibras da lã
        const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 3 + Math.random() * 8;
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(60,60,60,.13)'; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.6) * l * 1.6, y + Math.sin(a + 0.6) * l * 1.6); g.stroke();
      }
    });
    const tPano = new T.CanvasTexture(feltro); tPano.wrapS = tPano.wrapT = T.RepeatWrapping; tPano.repeat.set(5, 5); tPano.anisotropy = aniso; tPano.colorSpace = T.SRGBColorSpace;
    const tPanoB = tPano.clone(); tPanoB.colorSpace = T.NoColorSpace;
    const mPano = new T.MeshPhysicalMaterial({ map: tPano, bumpMap: tPanoB, bumpScale: 0.6, roughness: 0.95, sheen: 0.35, sheenRoughness: 0.6, side: T.DoubleSide, envMapIntensity: 0.6 });

    const mMadeira = new T.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.16 });
    const mCorpo = new T.MeshPhysicalMaterial({ roughness: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.3 });
    const mMetal = new T.MeshStandardMaterial({ metalness: 1, roughness: 0.28 });
    const mCouro = new T.MeshStandardMaterial({ color: 0x0c0b0b, roughness: 0.7, side: T.DoubleSide });
    const mFundo = new T.MeshBasicMaterial({ color: 0x020202, side: T.DoubleSide });
    const mMarca = new T.MeshStandardMaterial({ color: 0xf1ead9, roughness: 0.35 });

    // ---------- mesa ----------
    const mesa = new T.Group(), pernas = new T.Group(); mundo.add(mesa); mesa.add(pernas);
    const add = (geo, mat, x = 0, y = 0, z = 0, pai = mesa) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };

    { // pano com os furos das caçapas
      const s = new T.Shape(), X = L + 0.115, Z = W + 0.118;
      s.moveTo(-X, -Z); s.lineTo(X, -Z); s.lineTo(X, Z); s.lineTo(-X, Z);
      for (const c of cacapas) { const p = new T.Path(); p.absarc(c.x, c.z, c.r - 0.003, 0, Math.PI * 2, true); s.holes.push(p); }
      const m = add(new T.ShapeGeometry(s, 40).rotateX(-Math.PI / 2), mPano); m.castShadow = false;
    }
    for (const t of tabelas) { // borrachas forradas
      const P = [[t.a, 0.037], [t.b, 0.037], [t.b2, 0.0445], [t.a2, 0.0445], [t.a, 0.029], [t.b, 0.029], [t.b2, 0], [t.a2, 0]].map(([p, y]) => [p[0], y, p[1]]);
      const pos = [], uv = [];
      for (const f of [[0, 1, 2, 3], [4, 5, 1, 0], [7, 6, 5, 4], [0, 3, 7, 4], [1, 2, 6, 5]]) for (const k of [0, 1, 2, 0, 2, 3]) { const p = P[f[k]]; pos.push(...p); uv.push(p[0], p[2] + p[1]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      add(g, mPano);
    }

    // moldura de madeira: quatro peças unidas em 45 graus, contornando as caçapas
    const Xi = L + BORDA, Zi = W + BORDA, Xo = Xi + LARG, Zo = Zi + LARG, RQ = 0.05, arcos = [];
    const arco = (cx, cz, r, a, b, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [cx + r * Math.cos(t), cz + r * Math.sin(t)]; });
    const cc = cacapas[3], cm = cacapas[5], rq = cc.r + 0.002, q = Math.PI / 4;
    const aA = Math.PI - Math.asin((Zi - cc.z) / rq), aB = Math.asin((Xi - cc.x) / rq) - Math.PI / 2;
    const mA = Math.PI + Math.asin((cm.z - Zi) / cm.r), mB = -Math.asin((cm.z - Zi) / cm.r);
    const cantoA = arco(cc.x, cc.z, rq, aA, q), cantoB = arco(cc.x, cc.z, rq, q, aB), meio = arco(cm.x, cm.z, cm.r, mA, mB, 26);
    const esp = p => p.map(([x, z]) => [-x, z]).reverse();
    const longa = [...esp(cantoA), ...meio, ...cantoA, ...arco(Xo - RQ, Zo - RQ, RQ, q, Math.PI / 2, 6), ...esp(arco(Xo - RQ, Zo - RQ, RQ, q, Math.PI / 2, 6))];
    const curta = [...cantoB, ...cantoB.map(([x, z]) => [x, -z]).reverse(), ...arco(Xo - RQ, Zo - RQ, RQ, 0, q, 6).map(([x, z]) => [x, -z]).reverse(), ...arco(Xo - RQ, Zo - RQ, RQ, 0, q, 6)];
    const peca = (pts, troca) => {
      const g = new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), { depth: 0.075, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelOffset: -0.004, bevelSegments: 3, curveSegments: 1 });
      g.rotateX(Math.PI / 2).translate(0, ALT - 0.004, 0);
      const p = g.attributes.position, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const al = troca ? p.getZ(i) : p.getX(i), tr = (troca ? p.getX(i) : p.getZ(i)) + p.getY(i); u.setXY(i, tr / 0.7, al / 0.7); }
      return g;
    };
    const gL = peca(longa), gC = peca(curta, true);
    for (const s of [1, -1]) { add(gL, mMadeira).rotation.y = s < 0 ? Math.PI : 0; add(gC, mMadeira).rotation.y = s < 0 ? Math.PI : 0; }

    // caçapas: copo escuro, parede de couro e aro
    const inteiro = [...cantoA, ...cantoB.slice(1)];
    for (const c of cacapas) {
      const pts = (c.canto ? inteiro : meio).map(([x, z]) => [x * (c.canto ? Math.sign(c.x) : 1), z * Math.sign(c.z)]);
      add(new T.CylinderGeometry(c.r + 0.001, c.r * 0.86, 0.13, 32, 1, true), mCouro, c.x, -0.066, c.z).castShadow = false;
      add(new T.CircleGeometry(c.r, 24).rotateX(-Math.PI / 2), mFundo, c.x, -0.125, c.z).castShadow = false;
      const v = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; v.push(a[0], ALT - 0.002, a[1], b[0], ALT - 0.002, b[1], b[0], -0.01, b[1], a[0], ALT - 0.002, a[1], b[0], -0.01, b[1], a[0], -0.01, a[1]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); add(g, mCouro);
      add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], ALT, p[1]))), 40, 0.0045, 8), mMetal);
    }
    { // marcações (diamantes) nas bordas
      const g = new T.CylinderGeometry(0.0055, 0.0055, 0.001, 4);
      for (let i = 1; i < 8; i++) if (i !== 4) for (const s of [-1, 1]) add(g, mMarca, -L + i * L / 4, ALT + 0.0003, s * (Zi + LARG * 0.5)).castShadow = false;
      for (let i = 1; i < 4; i++) for (const s of [-1, 1]) add(g, mMarca, s * (Xi + LARG * 0.5), ALT + 0.0003, -W + i * W / 2).castShadow = false;
    }
    { // saia e pernas
      const caixa = (w, h, d, x, y, z, pai) => { const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const lado = Math.abs(n.getX(i)) > 0.5; u.setXY(i, p.getY(i) / 0.7, (lado ? p.getZ(i) : p.getX(i)) / 0.7); } return add(g, mCorpo, x, y, z, pai); };
      const sy = -0.035 - 0.075;
      for (const s of [-1, 1]) { caixa(2 * Xo - 0.05, 0.16, 0.03, 0, sy, s * (Zo - 0.04)); caixa(0.03, 0.16, 2 * Zo - 0.05, s * (Xo - 0.04), sy, 0); caixa(2 * Xo - 0.04, 0.012, 0.012, 0, sy - 0.07, s * (Zo - 0.02)).material = mMetal; }
      caixa(2 * Xo - 0.08, 0.01, 2 * Zo - 0.08, 0, sy - 0.075, 0);
      const perfil = [[0.075, 0], [0.075, 0.12], [0.05, 0.14], [0.062, 0.17], [0.068, 0.3], [0.045, 0.48], [0.038, 0.53], [0.055, 0.55], [0.055, 0.605]].map(p => new T.Vector2(p[0], -p[1]));
      const gp = new T.LatheGeometry(perfil.reverse(), 28);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(gp, mCorpo, sx * (Xo - 0.22), -CHAO + 0.0 + 0.605, sz * (Zo - 0.17), pernas).material.side = T.DoubleSide;
    }

    // ---------- bolas ----------
    function texBola(n) {
      const t = new T.CanvasTexture(tela(1024, 512, (g, w, h) => {
        const cor = corBola(n), marfim = '#f3efe2';
        g.fillStyle = n > 8 ? marfim : cor; g.fillRect(0, 0, w, h);
        if (n > 8) { g.fillStyle = cor; g.fillRect(0, h * 0.27, w, h * 0.46); }
        for (const x of [0.25, 0.75]) {
          if (n === 0) continue;
          g.fillStyle = marfim; g.beginPath(); g.arc(w * x, h / 2, 62, 0, 7); g.fill();
          g.fillStyle = '#141414'; g.font = `bold ${n > 9 ? 68 : 78}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, w * x, h / 2 + 4);
          if (n === 6 || n === 9) g.fillRect(w * x - 20, h / 2 + 36, 40, 6);
        }
        if (n === 0) { g.fillStyle = '#c3272f'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w * (i + 0.5) / 4, h / 2, 9, 0, 7); g.fill(); } }
      }));
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return t;
    }
    const gBola = new T.SphereGeometry(R, 48, 32), bolas = [];
    const tSombra = new T.CanvasTexture(tela(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.35, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
    const mSombra = new T.MeshBasicMaterial({ map: tSombra, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const gSombra = new T.PlaneGeometry(R * 2.5, R * 2.5).rotateX(-Math.PI / 2);
    for (let n = 0; n < 16; n++) {
      const m = add(gBola, new T.MeshPhysicalMaterial({ map: texBola(n), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 }), 0, R, 0, mundo);
      const s = add(gSombra, mSombra, 0, 0.0008, 0, mundo); s.castShadow = s.receiveShadow = false; s.renderOrder = 1;
      m.visible = s.visible = false; bolas.push({ m, s, queda: null });
    }
    const eixo = new T.Vector3(), dq = new T.Quaternion();
    function girar(b, dt) {
      const w = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz); if (w < 1e-4) return;
      eixo.set(b.wx / w, b.wy / w, b.wz / w); bolas[b.n].m.quaternion.premultiply(dq.setFromAxisAngle(eixo, w * dt));
    }
    function orientar() { for (const b of bolas) { b.m.quaternion.random(); b.queda = null; } }
    function derrubar(e) { bolas[e.a].queda = { c: cacapas[e.p], x: e.x, z: e.z, y: R, vx: e.vx * 0.55, vz: e.vz * 0.55, vy: 0 }; }
    function posicionar(lista, dt) {
      const vistos = new Set();
      for (const b of lista) {
        const v = bolas[b.n]; vistos.add(b.n);
        if (b.ativa) { v.queda = null; v.m.position.set(b.x, R, b.z); v.s.position.x = b.x; v.s.position.z = b.z; v.m.visible = v.s.visible = true; continue; }
        v.s.visible = false; const f = v.queda; v.m.visible = !!f; if (!f) continue;
        f.vy -= 9.81 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
        const dx = f.x - f.c.x, dz = f.z - f.c.z, d = Math.hypot(dx, dz), lim = f.c.r - R;
        if (d > lim && f.y < R * 0.7) { f.x = f.c.x + dx / d * lim; f.z = f.c.z + dz / d * lim; f.vx *= -0.3; f.vz *= -0.3; }
        v.m.position.set(f.x, f.y, f.z); if (f.y < -0.16) v.queda = null;
      }
      bolas.forEach((v, n) => { if (!vistos.has(n)) v.m.visible = v.s.visible = false; });
    }

    // ---------- tacos ----------
    const verniz = o => new T.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.12, ...o });
    const mGiz = new T.MeshStandardMaterial({ color: 0x2f7fb8, roughness: 1 }), mPonta = verniz({ color: 0xf4f0e4 });
    const coresTaco = id => { const t = TACOS[id]; return { fuste: verniz({ color: t.fuste }), cabo: verniz({ color: t.cabo }), pega: new T.MeshStandardMaterial({ color: t.pega, roughness: 0.85 }), anel: new T.MeshStandardMaterial({ color: t.anel, metalness: 0.85, roughness: 0.25, emissive: t.brilho || 0, emissiveIntensity: 0.9 }) }; };
    function montarTaco(pai, m) {   // ponta em x = 0, cabo para -x
      let x = 0; const tot = 1.45, rx = d => 0.0062 + 0.0083 * d / tot;
      const parte = (c, mat) => { const p = add(new T.CylinderGeometry(rx(x), rx(x + c), c, 20).rotateZ(-Math.PI / 2), mat, -x - c / 2, 0, 0, pai); p.receiveShadow = false; x += c; };
      parte(0.011, mGiz); parte(0.024, mPonta); parte(0.69, m.fuste); parte(0.02, m.anel); parte(0.2, m.cabo); parte(0.008, m.anel);
      parte(0.3, m.pega); parte(0.008, m.anel); parte(0.17, m.cabo); parte(0.02, mCouro);
    }
    const taco = new T.Group(), meuTaco = coresTaco('classico'); mundo.add(taco); montarTaco(taco, meuTaco);
    function estiloTaco(id) { const n = coresTaco(id); for (const k in n) { meuTaco[k].copy(n[k]); n[k].dispose(); } for (const v of vagas) v.g.visible = v.id !== id; }

    // suporte de parede, em tamanho real: x ao longo da parede, y para cima, z saindo dela
    const suporte = new T.Group(), vagas = [], PASSO = 0.15; suporte.visible = false; cena.add(suporte);
    {
      const ids = Object.keys(TACOS), larg = ids.length * PASSO + 0.1;
      const tabua = (h, d, y) => { const g = new T.BoxGeometry(larg, h, d), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getY(i) + p.getZ(i)) / 0.7, p.getX(i) / 0.7); add(g, mMadeira, 0, y, d / 2, suporte); };
      tabua(0.12, 0.022, 0.46); tabua(0.12, 0.022, -0.6); tabua(0.03, 0.085, -0.745); tabua(0.1, 0.012, -0.71);
      ids.forEach((id, i) => {
        const x = (i - (ids.length - 1) / 2) * PASSO, g = new T.Group(); montarTaco(g, coresTaco(id)); g.rotation.z = Math.PI / 2; g.position.set(x, 0.722, 0.05); suporte.add(g);
        add(new T.TorusGeometry(0.017, 0.004, 8, 20, Math.PI * 1.5).rotateX(Math.PI / 2).rotateY(Math.PI * 0.75), mMetal, x, 0.46, 0.05, suporte);
        const luz = new T.Mesh(new T.PlaneGeometry(PASSO * 0.86, 1.56), new T.MeshBasicMaterial({ color: 0x29d3ff, transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false })); luz.position.set(x, 0, 0.024); luz.visible = false; luz.renderOrder = 1; suporte.add(luz);
        vagas.push({ id, g, luz, x });
      });
      for (const y of [0.55, -0.45]) { const l = new T.PointLight(0xfff1dc, 1.7, 2.4, 2); l.position.set(0, y, 0.85); suporte.add(l); }   // luz própria, para não sumir na parede
      suporte.traverse(m => { m.castShadow = false; m.receiveShadow = false; });
    }
    // Qual taco do suporte está no centro da tela do celular (null se nenhum)
    function tacoNaMira(cam) {
      let achou = null;
      if (suporte.visible) {
        suporte.updateMatrixWorld(); raio.setFromCamera(ndc.set(0, 0), cam); const r = raio.ray.clone().applyMatrix4(inv.copy(suporte.matrixWorld).invert()), t = (0.05 - r.origin.z) / r.direction.z;
        if (t > 0 && r.origin.z > 0) { const x = r.origin.x + r.direction.x * t, y = r.origin.y + r.direction.y * t; if (Math.abs(y) < 0.85) for (const v of vagas) if (Math.abs(x - v.x) <= PASSO / 2) achou = v; }
      }
      for (const v of vagas) { const on = v === achou && v.g.visible; v.luz.visible = on; v.g.position.z = on ? 0.09 : 0.05; }
      return achou && { id: achou.id, livre: achou.g.visible };
    }
    function porTaco(b, dx, dz, puxada, lado, alto) {
      // levanta o taco só o necessário para passar por cima da borda
      const tx = dx > 0 ? (b.x + Xi) / dx : dx < 0 ? (b.x - Xi) / dx : 9, tz = dz > 0 ? (b.z + Zi) / dz : dz < 0 ? (b.z - Zi) / dz : 9;
      const d = Math.max(0.03, Math.min(tx, tz) - R), y = R + alto * R;
      const e = Math.min(0.6, Math.max(0.045, Math.atan2(ALT + 0.014 - y, d)));
      const g = R * Math.sqrt(1 - lado * lado - alto * alto) + 0.004 + puxada;
      taco.position.set(b.x - dx * g - dz * lado * R, y + Math.tan(e) * (puxada + 0.004), b.z - dz * g + dx * lado * R);
      taco.rotation.set(0, Math.atan2(-dz, dx), -e, 'YXZ');
    }

    // ---------- linha de mira ----------
    const guia = new T.Group(); mundo.add(guia);
    const mLinha = (o) => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
    const linhas = [0.75, 0.9, 0.45].map(o => { const m = new T.Mesh(new T.PlaneGeometry(1, 0.0032).rotateX(-Math.PI / 2), mLinha(o)); m.renderOrder = 2; guia.add(m); return m; });
    const anel = new T.Mesh(new T.RingGeometry(R - 0.0028, R, 40).rotateX(-Math.PI / 2), mLinha(0.9)); anel.renderOrder = 2; guia.add(anel);
    const anelMao = new T.Mesh(new T.RingGeometry(R * 1.35, R * 1.55, 40).rotateX(-Math.PI / 2), mLinha(0.8)); anelMao.renderOrder = 2; mundo.add(anelMao);
    const ligar = (m, x1, z1, x2, z2) => { const d = Math.hypot(x2 - x1, z2 - z1); m.visible = d > 0.004; m.scale.x = Math.max(d, 1e-4); m.position.set((x1 + x2) / 2, 0.003, (z1 + z2) / 2); m.rotation.y = Math.atan2(z1 - z2, x2 - x1); };
    function mostrarGuia(msa, dx, dz, pode, completa) {
      const b = msa.bola(0), h = msa.mirar(b.x, b.z, dx, dz);
      ligar(linhas[0], b.x + dx * R * 1.1, b.z + dz * R * 1.1, h.x - dx * R, h.z - dz * R); anel.position.set(h.x, 0.003, h.z);
      linhas[1].visible = linhas[2].visible = false;
      const ruim = h.alvo && !pode.includes(h.alvo.n); anel.material.color.set(ruim ? 0xff4a3d : 0xffffff);
      if (!completa) return;
      if (h.alvo) {
        const nx = (h.alvo.x - h.x) / (2 * R), nz = (h.alvo.z - h.z) / (2 * R), c = dx * nx + dz * nz, tx = dx - c * nx, tz = dz - c * nz;
        if (!ruim) ligar(linhas[1], h.alvo.x + nx * R, h.alvo.z + nz * R, h.alvo.x + nx * (R + 0.42 * c), h.alvo.z + nz * (R + 0.42 * c));
        const s = Math.hypot(tx, tz); if (s > 0.02) ligar(linhas[2], h.x + tx / s * R, h.z + tz / s * R, h.x + tx / s * (R + 0.3 * s), h.z + tz / s * (R + 0.3 * s));
      } else if (h.t < 9) { const c = dx * h.nx + dz * h.nz, rx = dx - 2 * c * h.nx, rz = dz - 2 * c * h.nz; ligar(linhas[2], h.x + rx * R, h.z + rz * R, h.x + rx * 0.3, h.z + rz * 0.3); }
    }

    // ---------- luz e ambiente ----------
    const focos = [-0.85, 0, 0.85].map((x, i) => {
      const l = new T.SpotLight(0xfff0d8, 10, 0, 0.98, 0.75, 2); l.position.set(x, 1.25, 0); l.target.position.set(x * 0.9, 0, 0);
      l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.4; l.shadow.camera.far = 3; l.shadow.bias = -0.0015; l.shadow.normalBias = 0.004; l.shadow.radius = 5;
      mundo.add(l, l.target); return l;
    });
    const piso = new T.Mesh(new T.PlaneGeometry(6, 5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.85,
      map: new T.CanvasTexture(tela(384, 320, (g, w, h) => { g.filter = 'blur(20px)'; g.fillStyle = '#000'; const pw = 2 * Xo / 6 * w, ph = 2 * Zo / 5 * h; g.fillRect((w - pw) / 2 + 6, (h - ph) / 2 + 6, pw - 12, ph - 12); })) }));
    piso.position.y = -CHAO + 0.002; piso.renderOrder = -1; mundo.add(piso);

    // letreiro neon da parede: troque o texto aqui
    const tNeon = new T.CanvasTexture(tela(1024, 320, (g, w, h) => {
      g.fillStyle = 'rgba(9,11,16,.93)'; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 36); g.fill();
      g.font = 'bold 168px Bahnschrift, "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const a = 'Souza', b = ' Bike', la = g.measureText(a).width, k = Math.min(1, (w - 110) / (la + g.measureText(b).width)); g.translate(w / 2, h / 2 + 8); g.scale(k, k); g.translate(-(la + g.measureText(b).width) / 2, 0);
      for (const [t, x, cor] of [[a, 0, '#ff3d8b'], [b, la, '#29d3ff']]) {
        g.strokeStyle = g.shadowColor = cor; g.lineWidth = 11; for (const s of [60, 28, 12]) { g.shadowBlur = s; g.strokeText(t, x, 0); }
        g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.strokeText(t, x, 0);
      }
    }));
    tNeon.colorSpace = T.SRGBColorSpace; tNeon.anisotropy = aniso;
    // bicicletinha de LED: 8 quadros lado a lado, trocados por piscar()
    const QL = 512, QA = 320, tBike = new T.CanvasTexture(tela(QL * 4, QA * 2, g => {
      const roda1 = [150, 200], roda2 = [362, 200], pedal = [242, 200], selim = [212, 112], guidao = [326, 108], rr = 62;
      for (let q = 0; q < 8; q++) {
        g.save(); g.translate(q % 4 * QL, (q >> 2) * QA); g.fillStyle = 'rgba(9,11,16,.95)'; g.beginPath(); g.roundRect(6, 6, QL - 12, QA - 12, 26); g.fill(); g.lineCap = 'round';
        const led = (cor, f, aceso = 1) => { for (const [larg, c, s, op] of [[8, cor, 16, 1], [3.2, '#fff', 0, 0.9]]) { g.globalAlpha = aceso * op; g.strokeStyle = g.shadowColor = c; g.shadowBlur = s * aceso; g.lineWidth = larg; g.setLineDash([0.1, 11.5]); g.beginPath(); f(); g.stroke(); } g.globalAlpha = 1; };
        const linha = (...p) => () => p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
        for (const [i, [x, y]] of [roda1, roda2].entries()) {
          led('#29d3ff', () => g.arc(x, y, rr, 0, 6.2832));
          for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + q * Math.PI / 16 + i * 0.3; led('#ffd23d', linha([x + Math.cos(a) * 12, y + Math.sin(a) * 12], [x + Math.cos(a) * 50, y + Math.sin(a) * 50])); }
        }
        led('#ff3d8b', linha(roda1, selim, pedal, roda1)); led('#ff3d8b', linha([222, 128], [320, 128], pedal)); led('#ff3d8b', linha(guidao, [320, 128], roda2));
        led('#7dff6a', linha([190, 104], [234, 104])); led('#7dff6a', linha([326, 100], [352, 92], [364, 106]));
        const p = q * Math.PI / 8; led('#7dff6a', linha([242 - Math.cos(p) * 24, 200 - Math.sin(p) * 24], [242 + Math.cos(p) * 24, 200 + Math.sin(p) * 24]));
        led('#ff9a2e', linha([392, 104], [424, 98]), q < 4 ? 1 : 0.12); led('#ff9a2e', linha([392, 118], [430, 118]), q < 4 ? 1 : 0.12); led('#ff9a2e', linha([392, 132], [424, 138]), q < 4 ? 1 : 0.12); // farol
        for (const [i, y] of [150, 180, 210].entries()) led('#29d3ff', linha([70 - i % 2 * 14, y], [38 - i % 2 * 14 + 10, y]), (q + i * 2) % 8 < 4 ? 1 : 0.12); // vento
        let n = 0; const luz = (x, y) => { const on = n++ % 4 === (q >> 1) % 4; g.fillStyle = g.shadowColor = on ? '#ff5c5c' : '#4a1720'; g.shadowBlur = on ? 14 : 0; g.beginPath(); g.arc(x, y, on ? 5 : 4, 0, 7); g.fill(); };
        for (let k = 0; k < 20; k++) luz(28 + k * 24, 24); for (let k = 1; k < 12; k++) luz(484, 24 + k * 24.7); for (let k = 0; k < 20; k++) luz(484 - k * 24, 296); for (let k = 11; k > 0; k--) luz(28, 24 + k * 24.7);
        g.restore();
      }
    }));
    tBike.colorSpace = T.SRGBColorSpace; tBike.repeat.set(0.25, 0.5); tBike.offset.set(0, 0.5); tBike.generateMipmaps = false; tBike.minFilter = T.LinearFilter;
    const mBike = new T.MeshBasicMaterial({ map: tBike, transparent: true, toneMapped: false }), quieto = matchMedia('(prefers-reduced-motion: reduce)');
    function piscar(t) {
      const calmo = quieto.matches, q = Math.floor(t * (calmo ? 4 : 7)) % 8; // mais devagar se o sistema pede menos animação
      tBike.offset.set(q % 4 * 0.25, q < 4 ? 0.5 : 0);
      const c = t % 6; mBike.color.setScalar(!calmo && (c < 0.12 || (c > 0.4 && c < 0.5)) ? 0.3 : 1);   // falha rápida, como neon de rua
    }
    function placa(A) {
      const m = new T.Mesh(new T.PlaneGeometry(A.placa.w, A.placa.w * 0.3125), new T.MeshBasicMaterial({ map: tNeon, transparent: true, toneMapped: false })), a = 2 * Math.PI * A.placa.u, d = A.raio * 0.9;
      m.position.set(-Math.cos(a) * d, A.placa.y - A.altura, -Math.sin(a) * d); m.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); m.renderOrder = -4;
      const lb = A.placa.w * 0.66, b = new T.Mesh(new T.PlaneGeometry(lb, lb * QA / QL), mBike); b.position.y = -(A.placa.w * 0.3125 + lb * QA / QL) / 2 - 0.05; b.renderOrder = -4; m.add(b); return m;
    }

    // a mesma placa para uma parede de verdade: grupo centrado, largura 1 (escala = metros), z saindo da parede
    const letreiro = new T.Group(); letreiro.visible = false; cena.add(letreiro);
    {
      const hn = 0.3125, lb = 0.66, hb = lb * QA / QL, vao = 0.04, topo = (hn + vao + hb) / 2;
      const n = new T.Mesh(new T.PlaneGeometry(1, hn), new T.MeshBasicMaterial({ map: tNeon, transparent: true, toneMapped: false })), b = new T.Mesh(new T.PlaneGeometry(lb, hb), mBike);
      n.position.set(0, topo - hn / 2, 0.02); b.position.set(0, hb / 2 - topo, 0.02); letreiro.add(n, b);
    }

    let ceu = null, ambAtual = null; const envs = {};
    const script = src => new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = erro; document.head.append(s); });
    async function ambiente(id) {
      ambAtual = id; const A = AMBIENTES[id];
      if (!envs[id]) {
        const k = 'amb-' + id; if (!ARQ[k]) await script(`assets/${k}.js`);
        const bin = Uint8Array.from(atob(ARQ[k].hdr), c => c.charCodeAt(0)), d = new HDRLoader().parse(bin.buffer);
        const t = new T.DataTexture(d.data, d.width, d.height, T.RGBAFormat, d.type, T.EquirectangularReflectionMapping, T.ClampToEdgeWrapping, T.ClampToEdgeWrapping, T.LinearFilter, T.LinearFilter);
        t.flipY = true; t.needsUpdate = true; const env = pmrem.fromEquirectangular(t).texture; t.dispose();
        const im = new Image(); await new Promise((ok, erro) => { im.onload = ok; im.onerror = erro; im.src = ARQ[k].jpg; });
        const fundo = new T.Texture(im); fundo.colorSpace = T.SRGBColorSpace; fundo.anisotropy = aniso; fundo.needsUpdate = true;
        const g = new T.SphereGeometry(A.raio, 96, 64); g.scale(1, 1, -1); const p = g.attributes.position, v = new T.Vector3(), y1 = -A.altura * 1.5;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y < 0) { v.multiplyScalar(v.y < y1 ? -A.altura / v.y : 1 - v.y * v.y / (3 * y1 * y1)); p.setXYZ(i, v.x, v.y, v.z); } }
        const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: fundo, toneMapped: false, color: new T.Color(A.luz, A.luz, A.luz), depthWrite: false })); m.renderOrder = -5; m.frustumCulled = false;
        m.position.y = -CHAO + A.altura; m.rotation.y = A.gira; m.add(placa(A)); envs[id] = { env, m }; delete ARQ[k];
      }
      if (ambAtual !== id) return;
      if (ceu) cena.remove(ceu); ceu = envs[id].m; cena.add(ceu);
      cena.environment = envs[id].env; cena.environmentIntensity = A.env; cena.environmentRotation.y = A.gira;
    }

    function estilo(idMesa, idPano) {
      const m = MESAS[idMesa];
      for (const x of [mMadeira, mCorpo]) { x.map = textura(m.madeira + '-diff', true); x.roughnessMap = textura(m.madeira + '-rough'); x.color.set(m.tom); x.needsUpdate = true; }
      mCorpo.color.multiplyScalar(0.7); mMetal.color.set(m.metal); mPano.color.set(PANOS[idPano]); mPano.sheenColor.set(PANOS[idPano]).multiplyScalar(0.6);
    }

    // ---------- realidade aumentada ----------
    function modoAR(ligado) {
      if (ceu) ceu.visible = !ligado;
      if (!ligado) { suporte.visible = letreiro.visible = false; mundo.position.set(0, 0, 0); mundo.rotation.y = 0; tamanho(1); mundo.visible = true; }
    }
    function tamanho(s, altura = CHAO * s) {    // altura real do pano acima do chão, em metros
      const h = altura / s, comPernas = h > 0.24, k = comPernas ? (h - 0.185) / (CHAO - 0.185) : 1;
      mundo.scale.setScalar(s); pernas.visible = comPernas; pernas.scale.y = k; pernas.position.y = 0.185 * (k - 1);   // as pernas esticam até o chão
      piso.position.y = comPernas ? 0.002 - h : -0.188;
      focos.forEach(l => { l.intensity = 10 * s * s; l.shadow.camera.near = 0.4 * s; l.shadow.camera.far = 3 * s; l.shadow.camera.updateProjectionMatrix(); });
      return comPernas ? altura : 0.19 * s;
    }

    let escala = Math.min(devicePixelRatio, 1.5);
    function redimensionar() {
      if (renderer.xr.isPresenting) return;
      const w = innerWidth || 1280, h = innerHeight || 720; renderer.setPixelRatio(escala); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.fov = w < h ? 62 : 42; camera.updateProjectionMatrix();
    }
    let lentos = 0, quadros = 0;
    function medir(dt) { // baixa a resolução sozinho se o computador estiver sofrendo
      quadros++; if (dt > 0.03 && dt < 0.2) lentos++;
      if (quadros >= 90) { if (lentos > 50 && escala > 0.7 && !renderer.xr.isPresenting) { escala = Math.max(0.7, escala * 0.82); redimensionar(); } lentos = quadros = 0; }
    }
    addEventListener('resize', redimensionar); redimensionar();

    const raio = new T.Raycaster(), inv = new T.Matrix4(), ndc = new T.Vector2();
    // Ponto do pano sob uma posição da tela (-1..1), nas medidas da mesa
    function noPano(x, y, cam = camera, alt = 0) {
      raio.setFromCamera(ndc.set(x, y), cam); mundo.updateMatrixWorld(); const r = raio.ray.clone().applyMatrix4(inv.copy(mundo.matrixWorld).invert());
      const t = (alt - r.origin.y) / r.direction.y; return t > 0 ? { x: r.origin.x + r.direction.x * t, z: r.origin.z + r.direction.z * t } : null;
    }
    return { T, piscar, suporte, letreiro, estiloTaco, tacoNaMira, renderer, cena, camera, mundo, taco, guia, anelMao, bolas, girar, orientar, derrubar, posicionar, porTaco, mostrarGuia, ambiente, estilo, modoAR, tamanho, medir, noPano, redimensionar };
  }
  window.Cena = { criar, TACOS, MESAS, PANOS, AMBIENTES, corBola, COMPRIMENTO: 2 * (L + BORDA + LARG) };
})();
