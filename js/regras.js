// Regras: recebe o que aconteceu na tacada e devolve o novo estado da partida.
(function (raiz) {
  const F = raiz.Fisica || require('./fisica.js').Fisica;
  const PE = F.L / 2, CABECA = -F.L / 2;
  const grupoDe = n => n >= 1 && n <= 7 ? 'lisas' : n >= 9 ? 'listradas' : null;
  const NOME = { lisas: 'lisas (1 a 7)', listradas: 'listradas (9 a 15)' };

  function embaralhar(v, rnd) { for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } return v; }

  function arrumar(modo, rnd = Math.random) {
    const bolas = [F.novaBola(0, CABECA, 0)], d = 2 * F.R + 0.0004, h = d * Math.sqrt(3) / 2;
    const por = (n, lin, col, tam) => bolas.push(F.novaBola(n, PE + lin * h + (rnd() - 0.5) * 0.0002, (col - (tam - 1) / 2) * d + (rnd() - 0.5) * 0.0002));
    if (modo === 'bola9') {
      const r = embaralhar([2, 3, 4, 5, 6, 7, 8], rnd); let k = 0;
      [1, 2, 3, 2, 1].forEach((tam, lin) => { for (let c = 0; c < tam; c++) por(lin === 0 ? 1 : lin === 2 && c === 1 ? 9 : r[k++], lin, c, tam); });
    } else {
      const li = embaralhar([1, 2, 3, 4, 5, 6, 7], rnd), ls = embaralhar([9, 10, 11, 12, 13, 14, 15], rnd);
      const cantos = embaralhar([li.pop(), ls.pop()], rnd), r = embaralhar(li.concat(ls), rnd); let k = 0;
      for (let lin = 0; lin < 5; lin++) for (let c = 0; c <= lin; c++)
        por(lin === 2 && c === 1 ? 8 : lin === 4 && c === 0 ? cantos[0] : lin === 4 && c === 4 ? cantos[1] : r[k++], lin, c, lin + 1);
    }
    return new F.Mesa(bolas);
  }

  const novoEstado = (modo, vez = 0) => ({ modo, vez, grupos: [null, null], saida: true, naMao: true, soCabeca: true, fim: null });

  // Bolas que podem ser tocadas primeiro
  function alvos(est, ativas) {
    const v = ativas.filter(n => n > 0);
    if (est.modo === 'bola9') return v.length ? [Math.min(...v)] : [];
    if (est.modo === 'treino') return v;
    const g = est.grupos[est.vez];
    if (!g) return est.saida ? v : v.filter(n => n !== 8);
    const m = v.filter(n => grupoDe(n) === g);
    return m.length ? m : [8];
  }

  function resumir(eventos) {
    const r = { primeira: null, caidas: [], tabelaDepois: false };
    for (const e of eventos) {
      if (e.t === 'bola' && r.primeira === null && (e.a === 0 || e.b === 0)) r.primeira = e.a || e.b;
      else if (e.t === 'tabela' && r.primeira !== null) r.tabelaDepois = true;
      else if (e.t === 'cacapa') r.caidas.push(e.a);
    }
    return r;
  }

  function avaliar(est, antes, eventos) {
    const r = resumir(eventos), n = JSON.parse(JSON.stringify(est));
    const branca = r.caidas.includes(0), obj = r.caidas.filter(x => x > 0), pode = alvos(est, antes);
    const out = { estado: n, falta: null, msg: '', repor: [], continua: false };
    n.saida = false; n.naMao = false; n.soCabeca = false;

    if (branca) out.falta = 'A branca caiu';
    if (est.modo === 'treino') {
      out.continua = true; n.naMao = branca; out.msg = branca ? 'A branca caiu. Posicione de novo.' : '';
      if (antes.length - 1 - obj.length === 0) { out.rearrumar = true; out.msg = 'Mesa limpa! Bolas arrumadas de novo.'; }
      out.falta = null; return out;
    }
    if (!out.falta) {
      if (r.primeira === null) out.falta = 'Não acertou nenhuma bola';
      else if (!pode.includes(r.primeira)) out.falta = est.modo === 'bola9' ? `Tinha que tocar primeiro na ${pode[0]}` : r.primeira === 8 ? 'Tocou primeiro na 8' : 'Tocou primeiro na bola do adversário';
      else if (!obj.length && !r.tabelaDepois) out.falta = 'Nenhuma bola chegou à tabela';
    }

    if (est.modo === 'bola9') {
      if (obj.includes(9)) { if (out.falta) out.repor.push(9); else n.fim = { vencedor: est.vez, motivo: 'Matou a bola 9' }; }
      out.continua = !out.falta && obj.length > 0;
    } else {
      if (obj.includes(8)) {
        if (est.saida) out.repor.push(8);
        else if (out.falta) n.fim = { vencedor: 1 - est.vez, motivo: 'Bola 8 caiu com falta' };
        else if (pode.length === 1 && pode[0] === 8) n.fim = { vencedor: est.vez, motivo: 'Matou a bola 8' };
        else n.fim = { vencedor: 1 - est.vez, motivo: 'Bola 8 caiu antes da hora' };
      }
      const val = obj.filter(x => x !== 8);
      if (!out.falta && !est.saida && !est.grupos[est.vez] && val.length) {
        const g = grupoDe(val[0]); n.grupos[est.vez] = g; n.grupos[1 - est.vez] = g === 'lisas' ? 'listradas' : 'lisas';
        out.definiu = NOME[g];
      }
      const g = n.grupos[est.vez];
      out.continua = !out.falta && (g ? val.some(x => grupoDe(x) === g) : obj.length > 0);
    }
    if (out.falta) n.naMao = true;
    if (!out.continua) n.vez = 1 - est.vez;
    return out;
  }

  raiz.Regras = { arrumar, novoEstado, alvos, resumir, avaliar, grupoDe, NOME, PE, CABECA };
})(typeof window !== 'undefined' ? window : module.exports);
