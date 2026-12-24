// Adversário: testa jogadas na mesma física do jogo e escolhe a melhor. O nível muda o erro da mão.
(function (raiz) {
  const F = raiz.Fisica, Rg = raiz.Regras, R = F.R;
  const NIVEL = {
    facil: { ang: 1.5, forca: 0.12, cand: 3, pos: false },
    medio: { ang: 0.5, forca: 0.06, cand: 5, pos: true },
    dificil: { ang: 0.09, forca: 0.02, cand: 7, pos: true }
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2831853 * Math.random());

  function caminhoLivre(mesa, x1, z1, x2, z2, ignora) {
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1e-9;
    return !mesa.bolas.some(b => {
      if (!b.ativa || ignora.includes(b.n)) return false;
      const k = ((b.x - x1) * dx + (b.z - z1) * dz) / l; if (k < 0 || k > l) return false;
      return Math.abs((b.x - x1) * dz - (b.z - z1) * dx) / l < 2 * R * 0.985;
    });
  }

  // Tacadas diretas possíveis, da mais fácil para a mais difícil
  function diretas(mesa, alvos, bx, bz) {
    const v = [];
    for (const n of alvos) {
      const b = mesa.bola(n);
      for (const c of F.cacapas) {
        let px = c.bx - b.x, pz = c.bz - b.z; const dp = Math.hypot(px, pz); px /= dp; pz /= dp;
        if (!c.canto && Math.abs(pz) < 0.55) continue;
        const gx = b.x - px * 2 * R, gz = b.z - pz * 2 * R;
        if (Math.abs(gx) > F.L - R || Math.abs(gz) > F.W - R) continue;
        if (!caminhoLivre(mesa, b.x, b.z, c.bx, c.bz, [n, 0])) continue;
        const item = { n, gx, gz, px, pz, dp };
        if (bx !== undefined) {
          let dx = gx - bx, dz = gz - bz; const d = Math.hypot(dx, dz); if (d < 1e-4) continue; dx /= d; dz /= d;
          const cos = dx * px + dz * pz; if (cos < 0.22 || !caminhoLivre(mesa, bx, bz, gx, gz, [n, 0])) continue;
          Object.assign(item, { dx, dz, d, nota: cos * cos / (0.35 + dp) / (0.6 + d) });
        } else item.nota = 1 / (0.35 + dp);
        v.push(item);
      }
    }
    return v.sort((a, b) => b.nota - a.nota);
  }

  async function pensar(mesa, est, nivel) {
    const N = NIVEL[nivel], antes = mesa.ativas(), pode = Rg.alvos(est, antes), ini = performance.now();
    let pausa = ini;
    const respirar = async () => { if (performance.now() - pausa > 9) { await new Promise(r => setTimeout(r, 0)); pausa = performance.now(); } };
    const sim = mesa.clonar(), branca = sim.bola(0); let pos = null;

    if (est.saida) {
      const z = (Math.random() - 0.5) * 0.4, x = Rg.CABECA;
      const dx = Rg.PE - x, dz = -z, e = gauss() * N.ang * 0.4 * Math.PI / 180;
      return { pos: { x, z }, dx: dx - dz * e, dz: dz + dx * e, forca: 0.93 + Math.random() * 0.07, lado: 0, alto: 0.05 };
    }
    if (est.naMao) {
      branca.ativa = false; let melhor = null;
      for (const c of diretas(sim, pode)) for (const dist of [0.18, 0.3, 0.45, 0.1]) for (const a of [0.15, -0.15, 0, 0.4, -0.4]) {
        const ca = Math.cos(a), sa = Math.sin(a), ux = c.px * ca - c.pz * sa, uz = c.px * sa + c.pz * ca;
        const x = c.gx - ux * dist, z = c.gz - uz * dist;
        if (!sim.livre(x, z) || !caminhoLivre(sim, x, z, c.gx, c.gz, [c.n, 0])) continue;
        const nota = c.nota - Math.abs(a) * 0.1; if (!melhor || nota > melhor.nota) melhor = { x, z, nota };
      }
      pos = melhor;
      for (let k = 0; !pos && k < 500; k++) { const x = (Math.random() * 2 - 1) * (F.L - 0.1), z = (Math.random() * 2 - 1) * (F.W - 0.1); if (sim.livre(x, z)) pos = { x, z }; }
      Object.assign(branca, { ativa: true, x: pos.x, z: pos.z });
    }

    const testar = j => {
      const m = sim.clonar(); m.tacada(j);
      const r = Rg.avaliar(est, antes, m.simular(16000));
      if (r.estado.fim) return r.estado.fim.vencedor === est.vez ? 1000 : -1000;
      if (r.falta) return -200;
      const prox = Rg.alvos(r.estado, m.ativas()), b = m.bola(0), op = N.pos ? diretas(m, prox, b.x, b.z)[0] : null;
      const q = op ? Math.min(op.nota, 3) * 15 : 0;
      return r.continua ? 100 + q : 10 - q;
    };
    let melhor = null;
    const considerar = async (j) => { const nota = testar(j) + Math.random(); if (!melhor || nota > melhor.nota) melhor = { ...j, nota }; await respirar(); return nota; };

    const lim = 2600;
    for (const c of diretas(sim, pode, branca.x, branca.z).slice(0, N.cand)) {
      if (performance.now() - ini > lim) break;
      const base = Math.min(0.75, 0.26 + 0.12 * (c.d + c.dp) / Math.max(0.35, c.dx * c.px + c.dz * c.pz));
      for (const f of [base, base * 1.45]) for (const o of [0, 0.004, -0.004, 0.009, -0.009]) {
        const forca = Math.min(0.9, f), j = { dx: c.dx - c.dz * o, dz: c.dz + c.dx * o, forca, lado: 0, alto: 0 };
        if (await considerar(j) >= 90 && N.pos) { for (const alto of [0.35, -0.35]) await considerar({ ...j, alto }); break; }
      }
    }
    // Sem bola direta: procura ao menos uma tacada legal, inclusive por tabela
    if (!melhor || melhor.nota < 0) {
      const ini2 = performance.now(), g0 = Math.random() * 6.28;
      for (let k = 0; k < 240 && performance.now() - ini2 < lim; k++) {
        const a = g0 + k * 2.399963;
        await considerar({ dx: Math.cos(a), dz: Math.sin(a), forca: 0.3 + 0.25 * (k % 3), lado: 0, alto: 0 });
        if (melhor.nota > 90) break;
      }
    }
    const e = gauss() * N.ang * Math.PI / 180, { dx, dz } = melhor;
    return { pos, dx: dx - dz * e, dz: dz + dx * e, lado: 0, alto: melhor.alto, forca: Math.max(0.08, Math.min(1, melhor.forca * (1 + gauss() * N.forca))) };
  }
  raiz.Computador = { pensar, diretas };
})(window);
