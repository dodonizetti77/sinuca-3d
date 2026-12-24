// Física da sinuca. Sem tela e sem sorteio: a mesma tacada dá sempre o mesmo resultado,
// o que permite usar este arquivo no servidor do modo online.
// Unidades: metros, segundos, radianos. x = comprimento da mesa, z = largura, y = altura.
(function (raiz) {
  const R = 0.028575, G = 9.81, DT = 0.001;
  const L = 1.27, W = 0.635;                 // metade do campo de jogo (mesa de 9 pés)
  const MU_DESLIZE = 0.2, MU_ROLA = 0.008, FREIO_GIRO = 10;
  const E_BOLA = 0.96, MU_BOLA = 0.055, E_TABELA = 0.88, MU_TABELA = 0.16;
  const BOCA_CANTO = 0.097, BOCA_MEIO = 0.071, FUNDO = 0.05;
  const ANG_CANTO = 38 * Math.PI / 180, ANG_MEIO = 76 * Math.PI / 180;
  const VMAX = 10.5;

  const cacapas = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cacapas.push({ x: sx * (L + 0.035), z: sz * (W + 0.035), r: 0.066, cap: 0.074, canto: true, bx: sx * (L - 0.03), bz: sz * (W - 0.03) });
  for (const sz of [-1, 1])
    cacapas.push({ x: 0, z: sz * (W + 0.055), r: 0.062, cap: 0.062, canto: false, bx: 0, bz: sz * (W + 0.005) });

  // Tabelas: trapézios vistos de cima. a-b é a borda que a bola toca; a2-b2 é o fundo.
  const tabelas = [];
  const recuoC = FUNDO / Math.tan(ANG_CANTO), recuoM = FUNDO / Math.tan(ANG_MEIO);
  for (const s of [-1, 1]) {
    for (const m of [-1, 1]) tabelas.push({
      a: [m * BOCA_MEIO, s * W], b: [m * (L - BOCA_CANTO), s * W],
      a2: [m * (BOCA_MEIO - recuoM), s * (W + FUNDO)], b2: [m * (L - BOCA_CANTO + recuoC), s * (W + FUNDO)]
    });
    tabelas.push({
      a: [s * L, -(W - BOCA_CANTO)], b: [s * L, W - BOCA_CANTO],
      a2: [s * (L + FUNDO), -(W - BOCA_CANTO + recuoC)], b2: [s * (L + FUNDO), W - BOCA_CANTO + recuoC]
    });
  }
  const segs = [];
  for (const t of tabelas) for (const [p, q] of [[t.a, t.b], [t.a, t.a2], [t.b, t.b2]]) {
    const dx = q[0] - p[0], dz = q[1] - p[1];
    segs.push({ x: p[0], z: p[1], dx, dz, l2: dx * dx + dz * dz });
  }

  function novaBola(n, x, z) {
    return { n, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, ativa: true, mov: false };
  }

  class Mesa {
    constructor(bolas) { this.bolas = bolas || []; this.eventos = []; this.t = 0; }
    clonar() { return new Mesa(this.bolas.map(b => Object.assign({}, b))); }
    bola(n) { return this.bolas.find(b => b.n === n); }
    ativas() { return this.bolas.filter(b => b.ativa).map(b => b.n); }
    get parada() { for (const b of this.bolas) if (b.mov) return false; return true; }

    // dx,dz: direção; forca 0..1; lado e alto: ponto de contato do taco (-0.5..0.5 do raio)
    tacada({ dx, dz, forca, lado = 0, alto = 0 }) {
      const h = Math.sqrt(dx * dx + dz * dz); dx /= h; dz /= h;
      const v = velocidade(forca), k = 2.5 * v / R, b = this.bola(0);
      b.vx = dx * v; b.vz = dz * v;
      b.wx = k * alto * dz; b.wz = -k * alto * dx; b.wy = k * lado;
      b.mov = true; this.eventos = []; this.t = 0;
    }

    passo() {
      const bs = this.bolas, dt = DT;
      this.t += dt;
      for (const b of bs) if (b.mov) { this._atrito(b, dt); b.x += b.vx * dt; b.z += b.vz * dt; }
      for (let i = 0; i < bs.length; i++) {
        const a = bs[i]; if (!a.ativa) continue;
        for (let j = i + 1; j < bs.length; j++) {
          const b = bs[j]; if (!b.ativa || !(a.mov || b.mov)) continue;
          const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
          if (d2 < 4 * R * R) this._bolaBola(a, b, dx, dz, d2, dt);
        }
      }
      for (const b of bs) if (b.mov && (Math.abs(b.x) > L - R - 0.02 || Math.abs(b.z) > W - R - 0.02)) this._borda(b);
    }

    _atrito(b, dt) {
      const ux = b.vx + R * b.wz, uz = b.vz - R * b.wx, u = Math.sqrt(ux * ux + uz * uz);
      const passo = MU_DESLIZE * G * dt;
      if (u > 3.5 * passo) {
        const ax = -passo * ux / u, az = -passo * uz / u;
        b.vx += ax; b.vz += az; b.wx -= 2.5 / R * az; b.wz += 2.5 / R * ax;
      } else {
        b.vx -= ux / 3.5; b.vz -= uz / 3.5;
        const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz), f = MU_ROLA * G * dt;
        const k = v > f ? (v - f) / v : 0;
        b.vx *= k; b.vz *= k; b.wx = b.vz / R; b.wz = -b.vx / R;
        if (k === 0) { b.vx = b.vz = b.wx = b.wz = 0; if (Math.abs(b.wy) < 1) { b.wy = 0; b.mov = false; } }
      }
      const g = FREIO_GIRO * dt;
      b.wy = Math.abs(b.wy) > g ? b.wy - Math.sign(b.wy) * g : 0;
    }

    _bolaBola(a, b, dx, dz, d2, dt) {
      const rvx = b.vx - a.vx, rvz = b.vz - a.vz, B = dx * rvx + dz * rvz;
      let d = Math.sqrt(d2) || 1e-9;
      if (B >= 0) { this._separar(a, b, dx / d, dz / d, 2 * R - d); return; }
      // volta ao instante exato do toque, para o ângulo de saída ser preciso
      const A = rvx * rvx + rvz * rvz;
      const tau = Math.min(dt, (B + Math.sqrt(B * B - A * (d2 - 4 * R * R))) / A);
      a.x -= a.vx * tau; a.z -= a.vz * tau; b.x -= b.vx * tau; b.z -= b.vz * tau;
      let nx = b.x - a.x, nz = b.z - a.z; d = Math.sqrt(nx * nx + nz * nz); nx /= d; nz /= d;
      const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (vn > 0) {
        const J = (1 + E_BOLA) / 2 * vn;
        // velocidade relativa das superfícies no contato (gera arrasto e passa efeito)
        const sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
        let tx = a.vx - b.vx - vn * nx + R * sy * nz;
        let ty = R * (sz * nx - sx * nz);
        let tz = a.vz - b.vz - vn * nz - R * sy * nx;
        const tm = Math.sqrt(tx * tx + ty * ty + tz * tz);
        a.vx -= J * nx; a.vz -= J * nz; b.vx += J * nx; b.vz += J * nz;
        if (tm > 1e-9) {
          const j = Math.min(MU_BOLA * J, tm / 7); tx *= j / tm; ty *= j / tm; tz *= j / tm;
          a.vx -= tx; a.vz -= tz; b.vx += tx; b.vz += tz;
          const c = 2.5 / R, wx = -nz * ty * c, wy = (nz * tx - nx * tz) * c, wz = nx * ty * c;
          a.wx -= wx; a.wy -= wy; a.wz -= wz; b.wx -= wx; b.wy -= wy; b.wz -= wz;
        }
        a.mov = b.mov = true;
        this.eventos.push({ t: 'bola', a: a.n, b: b.n, v: vn, em: this.t });
      }
      a.x += a.vx * tau; a.z += a.vz * tau; b.x += b.vx * tau; b.z += b.vz * tau;
    }
    _separar(a, b, nx, nz, p) {
      a.x -= nx * p / 2; a.z -= nz * p / 2; b.x += nx * p / 2; b.z += nz * p / 2;
    }

    _borda(b) {
      for (let i = 0; i < cacapas.length; i++) {
        const c = cacapas[i], dx = b.x - c.x, dz = b.z - c.z;
        if (dx * dx + dz * dz < c.cap * c.cap) return this._cair(b, i);
      }
      if (Math.abs(b.x) > L + 0.07 || Math.abs(b.z) > W + 0.09) {   // segurança
        let m = 0, md = 9; cacapas.forEach((c, i) => { const d = Math.hypot(b.x - c.x, b.z - c.z); if (d < md) { md = d; m = i; } });
        return this._cair(b, m);
      }
      for (const s of segs) {
        let k = ((b.x - s.x) * s.dx + (b.z - s.z) * s.dz) / s.l2; k = k < 0 ? 0 : k > 1 ? 1 : k;
        let nx = b.x - s.x - k * s.dx, nz = b.z - s.z - k * s.dz;
        const d = Math.sqrt(nx * nx + nz * nz); if (d >= R || d < 1e-9) continue;
        nx /= d; nz /= d; b.x += nx * (R - d); b.z += nz * (R - d);
        const vn = -(b.vx * nx + b.vz * nz); if (vn <= 0) continue;
        const e = E_TABELA - 0.018 * Math.min(vn, 8), J = (1 + e) * vn;
        const tx = -nz, tz = nx;
        const ut = b.vx * tx + b.vz * tz + R * b.wy;  // efeito lateral agarra na borracha
        const j = -Math.sign(ut) * Math.min(MU_TABELA * J, Math.abs(ut) / 3.5);
        b.vx += J * nx + j * tx; b.vz += J * nz + j * tz;
        b.wy += 2.5 / R * j;
        const wt = b.wx * tx + b.wz * tz;             // a borracha come quase todo o giro de avanço
        b.wx -= 1.45 * wt * tx; b.wz -= 1.45 * wt * tz;
        if (vn > 0.02) this.eventos.push({ t: 'tabela', a: b.n, v: vn, em: this.t });
      }
    }
    _cair(b, i) {
      this.eventos.push({ t: 'cacapa', a: b.n, p: i, v: Math.hypot(b.vx, b.vz), vx: b.vx, vz: b.vz, x: b.x, z: b.z, em: this.t });
      b.ativa = b.mov = false; b.vx = b.vz = b.wx = b.wy = b.wz = 0;
    }

    simular(max = 25000) { let i = 0; while (!this.parada && i++ < max) this.passo(); return this.eventos; }

    livre(x, z, ignora = 0) {
      if (Math.abs(x) > L - R || Math.abs(z) > W - R) return false;
      return !this.bolas.some(b => b.ativa && b.n !== ignora && Math.hypot(b.x - x, b.z - z) < 2 * R + 0.0005);
    }
    recolocar(n, x, z) {
      const b = this.bola(n);
      for (let k = 0; k < 400; k++) {
        const px = x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.006;
        if (this.livre(px, z, n)) { x = px; break; }
      }
      Object.assign(b, novaBola(n, x, z));
    }

    // Primeira coisa que a branca vai encontrar nessa direção (para a linha de mira e o computador)
    mirar(x, z, dx, dz, ignora = 0) {
      let t = 9, alvo = null, nx = 0, nz = 0;
      for (const b of this.bolas) {
        if (!b.ativa || b.n === ignora) continue;
        const ex = b.x - x, ez = b.z - z, p = ex * dx + ez * dz; if (p <= 0) continue;
        const q = ex * ex + ez * ez - p * p; if (q >= 4 * R * R) continue;
        const k = p - Math.sqrt(4 * R * R - q); if (k < t) { t = k; alvo = b; }
      }
      for (const s of segs) {
        const l = Math.sqrt(s.l2); let mx = -s.dz / l, mz = s.dx / l;
        if ((x - s.x) * mx + (z - s.z) * mz < 0) { mx = -mx; mz = -mz; }
        const vn = dx * mx + dz * mz; if (vn >= 0) continue;
        const k = (R - ((x - s.x) * mx + (z - s.z) * mz)) / vn; if (k < 0 || k >= t) continue;
        const px = x + dx * k - s.x, pz = z + dz * k - s.z, u = (px * s.dx + pz * s.dz) / s.l2;
        if (u >= 0 && u <= 1) { t = k; alvo = null; nx = mx; nz = mz; }
      }
      return { t, x: x + dx * t, z: z + dz * t, alvo, nx, nz };
    }
  }
  function velocidade(f) { return 0.25 + Math.pow(Math.max(0, Math.min(1, f)), 1.6) * (VMAX - 0.25); }

  raiz.Fisica = { R, L, W, DT, FUNDO, cacapas, tabelas, Mesa, novaBola, velocidade };
})(typeof window !== 'undefined' ? window : module.exports);
