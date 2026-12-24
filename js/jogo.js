// Junta tudo: menu, turnos, controles, câmera e realidade aumentada.
(async function () {
  const $ = s => document.querySelector(s), ui = $('#ui'), { R, L, W } = Fisica, Rg = Regras;
  const texto64 = k => new TextDecoder().decode(Uint8Array.from(atob(ARQ[k]), c => c.charCodeAt(0)));
  const modulo = t => URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
  let C, T;
  try {
    const nucleo = modulo(texto64('three.core.min.js')), url = modulo(texto64('three.module.min.js').replaceAll('./three.core.min.js', nucleo));
    T = await import(url);
    const { HDRLoader } = await import(modulo(texto64('HDRLoader.js').replace(/from 'three'/, `from '${url}'`)));
    C = Cena.criar(T, HDRLoader, $('#tela'));
  } catch (e) { console.error(e); $('#carregando').textContent = 'Não consegui iniciar o 3D. Abra no Chrome ou no Edge atualizado e confira se a aceleração de vídeo está ligada.'; return; }

  // ---------- escolhas do menu ----------
  const op = Object.assign({ mesa: 'classica', pano: 'verde', ambiente: 'salao', modo: 'bola8', contra: 'medio', guia: 'completa', taco: 'classico' }, (() => { try { return JSON.parse(localStorage.sinuca || '{}'); } catch { return {}; } })());
  if (op.ambiente === 'ar') op.ambiente = 'salao'; if (!Cena.TACOS[op.taco]) op.taco = 'classico';
  const LISTAS = {
    mesa: Object.entries(Cena.MESAS).map(([k, v]) => [k, v.nome]),
    pano: Object.entries(Cena.PANOS).map(([k, c]) => [k, k[0].toUpperCase() + k.slice(1), c]),
    ambiente: [...Object.entries(Cena.AMBIENTES).map(([k, v]) => [k, v.nome]), ['ar', 'Meu ambiente, pela câmera do celular']],
    modo: [['bola8', 'Bola 8'], ['bola9', 'Bola 9'], ['treino', 'Treino livre']],
    contra: [['facil', 'PC fácil'], ['medio', 'PC médio'], ['dificil', 'PC difícil'], ['amigo', 'Amigo aqui']],
    guia: [['completa', 'Completa'], ['curta', 'Só a branca'], ['nao', 'Desligada']]
  };
  let arPode = false, arMotivo = '';
  function montarMenu() {
    for (const [k, itens] of Object.entries(LISTAS)) {
      $('#op-' + k).replaceChildren(...itens.map(([v, nome, cor]) => {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', op[k] === v);
        if (cor) { const i = document.createElement('i'); i.style.background = cor; b.append(i); }
        const s = document.createElement('span'); s.textContent = nome; b.append(s);
        if (k === 'ambiente') { if (v === 'ar') b.className = 'camera'; else b.style.backgroundImage = `url(${ARQ['mini-' + v]})`; }
        b.onclick = () => escolher(k, v); return b;
      }));
    }
    $('#f-contra').hidden = op.modo === 'treino';
    $('#jogar').textContent = op.ambiente === 'ar' ? 'Ligar câmera' : 'Jogar';
    const a = $('#aviso-ar'); a.hidden = op.ambiente !== 'ar' || arPode; a.textContent = arMotivo; $('#jogar').disabled = op.ambiente === 'ar' && !arPode;
  }
  function escolher(k, v) {
    op[k] = v; if (k === 'mesa') op.pano = Cena.MESAS[v].pano;
    try { localStorage.sinuca = JSON.stringify(op); } catch { }
    if (k === 'mesa' || k === 'pano') C.estilo(op.mesa, op.pano);
    if (k === 'ambiente' && v !== 'ar') C.ambiente(v).catch(() => aviso('Não consegui abrir esse ambiente'));
    if (k === 'modo') { mesa = Rg.arrumar(v); C.orientar(); }
    montarMenu();
  }
  (async () => {
    if (!navigator.xr) arMotivo = !isSecureContext ? 'A câmera só liga quando o jogo está em um endereço https.' : 'Este aparelho não tem suporte. Funciona em celular Android, no Chrome, com o jogo aberto por um endereço https.';
    else { arPode = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false); arMotivo = 'Este aparelho não tem suporte. Abra o jogo em um celular Android compatível com ARCore, no Chrome.'; }
    montarMenu();
  })();

  // ---------- estado ----------
  let fase = 'menu', mesa = Rg.arrumar(op.modo), est = Rg.novoEstado(op.modo), antes = [], golpe = null, rodada = 0;
  let mira = 0, forca = 0, lado = 0, alto = 0, resto = 0, lidos = 0;
  let deCima = false, passo = 0.27, dist = 1.15, olhar = 0, ar = null;
  const teclas = {}, pc = v => op.modo !== 'treino' && op.contra !== 'amigo' && v === 1;
  const nomeJ = v => op.contra === 'amigo' ? `Jogador ${v + 1}` : v ? 'Computador' : 'Você';
  const humano = () => fase === 'mira';

  function mudar(f) {
    fase = f; ui.dataset.fase = f;
    ui.classList.toggle('jogando', ['mira', 'pensando', 'batendo', 'rolando'].includes(f));
    ui.classList.toggle('espera', f !== 'mira'); ui.classList.toggle('pondo', f === 'mira' && est.naMao && !!ar && !ar.solta);
  }
  let relogioMsg; function aviso(t, falta) { const m = $('#msg'); m.textContent = t; m.className = 'on' + (falta ? ' falta' : ''); clearTimeout(relogioMsg); relogioMsg = setTimeout(() => m.className = '', 3600); }

  function placar() {
    const bolinha = (n, foi) => `<i class="${n > 8 ? 'l ' : ''}${foi ? 'foi' : ''}" style="--c:${Cena.corBola(n)}">${n}</i>`, at = mesa.ativas();
    for (const v of [0, 1]) {
      const e = $('#j' + v); e.classList.toggle('vez', est.vez === v); e.hidden = op.modo === 'treino' && v === 1; e.firstElementChild.textContent = op.modo === 'treino' ? 'Treino livre' : nomeJ(v);
      const g = est.grupos[v], s = e.lastElementChild;
      if (op.modo === 'treino') s.textContent = `${at.length - 1} bolas na mesa`;
      else if (op.modo === 'bola9') s.textContent = est.vez === v ? `Bola da vez: ${Rg.alvos(est, at)[0] ?? ''}` : '';
      else if (!g) s.textContent = 'Mesa aberta';
      else { const m = (g === 'lisas' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15]); s.innerHTML = m.map(n => bolinha(n, !at.includes(n))).join('') + (m.every(n => !at.includes(n)) ? bolinha(8) : ''); }
    }
    $('#meio').innerHTML = op.modo === 'bola9' ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => bolinha(n, !at.includes(n))).join('') : '';
  }

  function novaPartida(vez = 0) {
    rodada++; mesa = Rg.arrumar(op.modo); est = Rg.novoEstado(op.modo, vez); C.orientar(); golpe = null; resto = 0;
    zerarTacada(); mira = 0; if (ar) ar.solta = false; turno();
    aviso(op.modo === 'treino' ? 'Treine à vontade' : pc(vez) ? 'O computador dá a saída' : `${nomeJ(vez)}: dê a saída`);
  }
  function zerarTacada() { forca = lado = alto = 0; mostrarEfeito(); mostrarForca(); }

  function turno() {
    placar(); olhar = 0; if (ar) { ar.travada = false; ar.solta = !est.naMao; travar(false); }
    if (est.fim) {
      mudar('fim'); const eu = op.contra !== 'amigo';
      $('#fim h2').textContent = eu ? (est.fim.vencedor === 0 ? 'Você ganhou!' : 'O computador ganhou') : `${nomeJ(est.fim.vencedor)} ganhou!`; $('#fim p').textContent = est.fim.motivo; return;
    }
    const b = mesa.bola(0);
    if (est.naMao && !b.ativa) mesa.recolocar(0, Rg.CABECA, 0);
    if (pc(est.vez)) {
      mudar('pensando'); const r = rodada;
      Computador.pensar(mesa, est, op.contra).then(j => { if (r === rodada && fase === 'pensando') executar(j, true); }).catch(e => { console.error(e); if (r === rodada) executar({ dx: 1, dz: 0, forca: 0.4, lado: 0, alto: 0 }, true); });
    } else {
      if (!est.saida) { // já aponta para uma bola que pode ser jogada
        const alvo = Computador.diretas(mesa, Rg.alvos(est, mesa.ativas()), b.x, b.z)[0]; const x = Rg.alvos(est, mesa.ativas()).map(n => mesa.bola(n))[0];
        if (alvo) mira = Math.atan2(alvo.dz, alvo.dx); else if (x) mira = Math.atan2(x.z - b.z, x.x - b.x);
      }
      mudar('mira');
    }
  }

  // Toda tacada passa por aqui com os mesmos dados. No online, é isto que viaja pela rede.
  function executar(j, doPc) {
    if (j.pos) Object.assign(mesa.bola(0), { x: j.pos.x, z: j.pos.z, ativa: true });
    const para = Math.atan2(j.dz, j.dx); let d = para - mira; d = Math.atan2(Math.sin(d), Math.cos(d));
    golpe = { j, t: 0, de: mira, gira: d, espera: doPc ? 1.5 : 0, puxada: 0.02 + j.forca * 0.28 };
    antes = mesa.ativas(); mudar('batendo');
  }
  function atirar() {
    if (!humano() || forca < 0.03) { forca = 0; mostrarForca(); return; }
    if (ar && est.naMao && !ar.solta) { forca = 0; mostrarForca(); aviso('Solte a branca primeiro'); return; }
    executar({ dx: Math.cos(mira), dz: Math.sin(mira), forca, lado, alto });
  }
  function terminar() {
    const r = Rg.avaliar(est, antes, mesa.eventos), eraVez = est.vez; est = r.estado;
    for (const n of r.repor) mesa.recolocar(n, Rg.PE, 0);
    if (r.rearrumar) { mesa = Rg.arrumar(op.modo); est.naMao = true; C.orientar(); }
    zerarTacada(); turno(); if (est.fim) return;
    if (r.falta) aviso(`Falta: ${r.falta}. ${nomeJ(est.vez)} fica com a branca na mão.`, true);
    else if (r.definiu) aviso(`${nomeJ(eraVez)} fica com as ${r.definiu}`);
    else if (r.msg) aviso(r.msg);
    else if (est.vez !== eraVez && !pc(est.vez)) aviso(op.contra === 'amigo' ? `Vez do ${nomeJ(est.vez)}` : 'Sua vez');
  }

  // ---------- física quadro a quadro ----------
  function avancar(dt) {
    if (fase === 'batendo') {
      const g = golpe; g.t += dt; const giro = g.espera ? Math.min(1, g.t / 0.8) : 1; mira = g.de + g.gira * giro * giro * (3 - 2 * giro);
      const t = g.t - g.espera; g.recuo = t < 0 ? g.puxada * Math.max(0, Math.min(1, (g.t - 0.85) / 0.5)) : g.puxada * (1 - t / 0.07);
      if (t >= 0.07) { mira = g.de + g.gira; mesa.tacada(g.j); Som.taco(g.j.forca); lidos = 0; resto = 0; g.recuo = 0; g.t = 0; mudar('rolando'); }
    } else if (fase === 'rolando') {
      golpe.t += dt; resto += Math.min(dt, 0.08);
      while (resto >= Fisica.DT && !mesa.parada) { mesa.passo(); resto -= Fisica.DT; for (const b of mesa.bolas) if (b.mov) C.girar(b, Fisica.DT); }
      for (; lidos < mesa.eventos.length; lidos++) { const e = mesa.eventos[lidos]; if (e.t === 'bola') Som.bola(e.v); else if (e.t === 'tabela') Som.tabela(e.v); else { Som.cacapa(e.v); C.derrubar(e); } }
      if (mesa.parada && !C.bolas.some(b => b.queda)) terminar();
    }
  }

  // ---------- controles ----------
  const tela = $('#tela'), dedos = new Map(); let arrasto = null, pinca = 0;
  const ndc = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  const podePor = p => mesa.livre(p.x, p.z) && (!est.soCabeca || p.x <= Rg.CABECA + 1e-6);
  function levarBranca(p) {
    if (!p) return; const lx = est.soCabeca ? Rg.CABECA : L - R - 0.001;
    p = { x: Math.max(-(L - R - 0.001), Math.min(lx, p.x)), z: Math.max(-(W - R - 0.001), Math.min(W - R - 0.001, p.z)) };
    if (podePor(p)) Object.assign(mesa.bola(0), p);
  }
  tela.addEventListener('contextmenu', e => e.preventDefault());
  tela.addEventListener('pointerdown', e => {
    Som.iniciar(); if (e.pointerType === 'touch') ui.classList.add('toque');
    tela.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 2) { arrasto = null; pinca = 0; return; }
    arrasto = e.button === 2 ? 'olhar' : 'mira';
    if (humano() && est.naMao && e.button === 0) { const p = C.noPano(...ndc(e), C.camera, R), b = mesa.bola(0); if (p && Math.hypot(p.x - b.x, p.z - b.z) < R * (e.pointerType === 'touch' ? 4 : 2.2)) arrasto = 'branca'; }
    if (arrasto === 'mira') { olhar = 0; if (deCima) mirarPonto(e); }
  });
  function mirarPonto(e) { const p = C.noPano(...ndc(e)), b = mesa.bola(0); if (humano() && p && Math.hypot(p.x - b.x, p.z - b.z) > R) mira = Math.atan2(p.z - b.z, p.x - b.x); }
  tela.addEventListener('pointermove', e => {
    const a = dedos.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 2) { const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinca) zoom(pinca / d); pinca = d; return; }
    if (arrasto === 'branca') return levarBranca(C.noPano(...ndc(e), C.camera, R));
    if (deCima && fase !== 'menu') { if (arrasto === 'mira') { if (e.shiftKey) { if (humano()) mira += dx * 0.0003; } else mirarPonto(e); } return; }
    const k = e.shiftKey ? 0.0003 : 0.0024;
    if (arrasto === 'olhar' || !humano()) olhar += dx * 0.004; else mira += dx * k;
    if (!e.shiftKey) passo = Math.max(0.13, Math.min(1.35, passo + dy * 0.003));
  });
  const soltar = e => { dedos.delete(e.pointerId); arrasto = null; pinca = 0; };
  tela.addEventListener('pointerup', soltar); tela.addEventListener('pointercancel', soltar);
  const zoom = k => dist = Math.max(0.45, Math.min(2.8, dist * k));
  tela.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });

  const barra = $('#forca'); let puxando = null;
  function mostrarForca() { $('#cheio').style.height = forca * 100 + '%'; barra.lastElementChild.textContent = forca > 0.02 ? Math.round(forca * 100) + '%' : 'Puxe e solte'; }
  barra.addEventListener('pointerdown', e => { if (!humano()) return; Som.iniciar(); barra.setPointerCapture(e.pointerId); puxando = e.clientY; if (ar) ar.pausa = true; });
  barra.addEventListener('pointermove', e => { if (puxando === null) return; forca = Math.max(0, Math.min(1, (e.clientY - puxando) / (barra.clientHeight * 0.75))); mostrarForca(); });
  barra.addEventListener('pointerup', () => { if (puxando === null) return; puxando = null; if (ar) ar.pausa = false; atirar(); });
  barra.addEventListener('pointercancel', () => { puxando = null; forca = 0; mostrarForca(); if (ar) ar.pausa = false; });

  const ef = $('#efeito'); let mexendo = false;
  function mostrarEfeito() { const i = ef.firstElementChild; i.style.left = 50 + lado * 85 + '%'; i.style.top = 50 - alto * 85 + '%'; }
  function porEfeito(e) { const r = ef.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width - 0.5) / 0.85, y = -((e.clientY - r.top) / r.height - 0.5) / 0.85; const d = Math.hypot(x, y); if (d > 0.5) { x *= 0.5 / d; y *= 0.5 / d; } if (d < 0.05) x = y = 0; lado = x; alto = y; mostrarEfeito(); }
  ef.addEventListener('pointerdown', e => { if (!humano()) return; mexendo = true; ef.setPointerCapture(e.pointerId); porEfeito(e); });
  ef.addEventListener('pointermove', e => mexendo && porEfeito(e)); for (const n of ['pointerup', 'pointercancel']) ef.addEventListener(n, () => mexendo = false);
  ef.addEventListener('dblclick', () => { lado = alto = 0; mostrarEfeito(); });

  let carga = null;
  addEventListener('keydown', e => {
    if (fase === 'menu' || fase === 'fim') return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && humano()) { Som.iniciar(); carga = 0; } }
    else if (e.code === 'KeyV' && !e.repeat) vista(); else if (e.code === 'Escape') { carga = null; puxando = null; forca = 0; mostrarForca(); }
    else if (e.code.startsWith('Arrow')) { e.preventDefault(); teclas[e.code] = true; teclas.fina = e.shiftKey; }
  });
  addEventListener('keyup', e => { teclas[e.code] = false; if (e.code === 'Space' && carga !== null) { e.preventDefault(); carga = null; atirar(); } });
  addEventListener('blur', () => { for (const k in teclas) teclas[k] = false; carga = null; if (puxando === null) { forca = 0; mostrarForca(); } });
  function vista() { deCima = !deCima; $('#b-vista').textContent = deCima ? 'Ver do taco' : 'Ver de cima'; }
  $('#b-vista').onclick = e => { vista(); e.currentTarget.blur(); };
  $('#b-som').onclick = e => { e.currentTarget.textContent = Som.alternar() ? 'Som ligado' : 'Som desligado'; e.currentTarget.blur(); };
  function irMenu() { rodada++; if (ar) return ar.sessao.end(); mesa = Rg.arrumar(op.modo); C.orientar(); mudar('menu'); montarMenu(); }
  $('#b-menu').onclick = irMenu; $('#fim-menu').onclick = irMenu;
  $('#de-novo').onclick = () => novaPartida(op.modo === 'treino' ? 0 : est.fim ? est.fim.vencedor : 0);
  $('#menu').addEventListener('submit', e => { e.preventDefault(); Som.iniciar(); if (document.activeElement) document.activeElement.blur(); op.ambiente === 'ar' ? ligarAR() : novaPartida(); });
  let giroFino = 0; for (const b of document.querySelectorAll('#fino [data-g]')) { b.onpointerdown = () => { giroFino = +b.dataset.g; if (ar) travar(true); }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => giroFino = 0; }

  // ---------- realidade aumentada ----------
  function travar(v) { if (ar) ar.travada = v; ui.classList.toggle('travado', v); $('#b-travar').classList.toggle('on', v); $('#b-travar').textContent = v ? 'Mira travada' : 'Travar mira'; }
  $('#b-travar').onclick = () => travar(!ar.travada);
  $('#b-soltar').onclick = () => { ar.solta = true; mudar('mira'); };
  function arrumar(v) { ui.classList.toggle('arrumando', v); $('#b-arrumar').setAttribute('aria-expanded', v); }   // mostra ou esconde os botões de mudar as peças de lugar
  $('#b-arrumar').onclick = () => arrumar(!ui.classList.contains('arrumando'));
  for (const id of ['#b-mover', '#b-tacos', '#b-placa']) $(id).addEventListener('click', () => arrumar(false));
  $('#b-mover').onclick = () => { if (fase === 'mira') { ar.voltar = true; mudar('ar'); } };
  // Ajuste da mesa e dos tacos com os dedos, sem painel na frente
  const aj = { s: 0.5, alt: 0.8, giro: 0, giroP: 0, placa: 1.1, usou: false };
  function tamanhoAR() { ar.altura = C.tamanho(aj.s, aj.alt); }
  const DICA_MESA = 'Pinça: tamanho · Arraste para o lado: girar · Para cima ou para baixo: altura';
  const dizer = (id, texto) => { const e = $(id); if (e.textContent !== texto) e.textContent = texto; e.hidden = !texto; };
  const toques = new Map(), chao = $('#gestos'); let eixo = null, inicio = null, sumir = 0;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), par2 = () => { const [a, b] = toques.values(); return { d: Math.hypot(a.x - b.x, a.y - b.y), g: Math.atan2(b.y - a.y, b.x - a.x) }; };
  function medida(texto) { aj.usou = true; $('#medida').textContent = texto; ui.classList.add('medindo'); clearTimeout(sumir); sumir = setTimeout(() => ui.classList.remove('medindo'), 900); }
  function girarAR(v) { const k = fase === 'ar' ? 'giro' : 'giroP'; aj[k] += v; medida('Girando'); }
  chao.onpointerdown = e => { chao.setPointerCapture(e.pointerId); toques.set(e.pointerId, { x: e.clientX, y: e.clientY }); eixo = null; inicio = toques.size === 2 ? par2() : { x: e.clientX, y: e.clientY }; };
  chao.onpointermove = e => {
    const p = toques.get(e.pointerId); if (!p || !ar) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (toques.size === 2) {
      const n = par2(); let g = n.g - inicio.g; g = Math.atan2(Math.sin(g), Math.cos(g));
      if (!eixo) { if (Math.abs(n.d - inicio.d) > 14) eixo = 'pinca'; else if (Math.abs(g) > 0.14) eixo = 'torcer'; else return; inicio = n; return; }
      const razao = n.d / inicio.d; inicio = n; if (eixo === 'torcer') return girarAR(-g);
      if (eixo === 'pinca' && fase === 'ar') { aj.s = lim(aj.s * razao, 0.15, 1.1); tamanhoAR(); medida((Cena.COMPRIMENTO * aj.s).toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + ' m de comprimento'); }
      if (eixo === 'pinca' && fase === 'parede' && ar.peca === 'placa') { aj.placa = lim(aj.placa * razao, 0.3, 2.5); C.letreiro.scale.setScalar(aj.placa); medida(Math.round(aj.placa * 100) + ' cm de largura'); }
    } else if (toques.size === 1) {
      if (!eixo) { const ax = Math.abs(p.x - inicio.x), ay = Math.abs(p.y - inicio.y); if (Math.max(ax, ay) < 10) return; eixo = ax > ay || fase !== 'ar' ? 'lado' : 'altura'; return; }
      if (eixo === 'lado') girarAR(dx * 0.012);
      else if (eixo === 'altura') { aj.alt = lim(aj.alt - dy * 0.0025, 0, 1.1); tamanhoAR(); medida(aj.alt / aj.s > 0.24 ? `${Math.round(aj.alt * 100)} cm do chão` : 'Apoiada, sem pernas'); }
    }
  };
  chao.onpointerup = chao.onpointercancel = e => { toques.delete(e.pointerId); eixo = 'espera'; if (!toques.size) eixo = null; };
  $('#ar-colocar').onclick = () => { if (!ar.ponto) return; if (ar.voltar) { ar.voltar = false; mudar('mira'); } else irParede('tacos', false); };
  // Depois da mesa, os tacos e a placa vão cada um para uma parede de verdade
  const PECAS = {
    tacos: { obj: C.suporte, por: 'Colocar tacos', sem: 'Sem tacos', dica: 'Agora os tacos: aponte para uma parede e mexa o celular devagar. Se ela não for achada, aponte para o pé da parede, no chão.' },
    placa: { obj: C.letreiro, por: 'Colocar placa', sem: 'Sem placa', dica: 'Agora a placa Souza Bike: aponte para a parede onde ela vai ficar. Pinça muda o tamanho.' }
  };
  function irParede(peca, voltar) {
    const p = PECAS[peca]; ar.peca = peca; ar.voltar = voltar; ar.parede = null; ar.desde = relogio; p.obj.visible = false; aj.giroP = 0; C.letreiro.scale.setScalar(aj.placa);
    $('#pa-colocar').disabled = true; $('#pa-colocar').textContent = p.por; $('#pa-pular').textContent = p.sem; dizer('#pa-dica', p.dica); mudar('parede');
  }
  function sairParede(ficou) {
    PECAS[ar.peca].obj.visible = ficou;
    if (ar.voltar) { ar.voltar = false; mudar('mira'); } else if (ar.peca === 'tacos') return irParede('placa', false); else novaPartida();
    if (C.suporte.visible) aviso('Aponte para um taco para escolher');
  }
  $('#pa-colocar').onclick = () => ar.parede && sairParede(true); $('#pa-pular').onclick = () => sairParede(false);
  $('#b-tacos').onclick = () => { if (fase === 'mira') irParede('tacos', true); }; $('#b-placa').onclick = () => { if (fase === 'mira') irParede('placa', true); };
  $('#b-pegar').onclick = () => { if (!ar || !ar.taco) return; op.taco = ar.taco; try { localStorage.sinuca = JSON.stringify(op); } catch { } C.estiloTaco(op.taco); Som.taco(0.3); aviso(`Taco ${Cena.TACOS[op.taco].nome} na mão`); };
  async function ligarAR() {
    let sessao;
    try { sessao = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: ui } }); }
    catch (e) { console.error(e); aviso('Não consegui abrir a câmera. Confira a permissão e tente de novo.'); return; }
    ar = { sessao, fonte: null, ponto: null, quadros: 0, travada: false, solta: false, pausa: false, giroBase: 0 };
    ui.classList.add('em-ar'); C.modoAR(true); C.mundo.visible = false; mudar('ar'); $('#ar-colocar').disabled = true; aj.usou = false; toques.clear(); dizer('#ar-dica', 'Lendo o chão: mexa o celular devagar.'); tamanhoAR();
    ui.addEventListener('beforexrselect', e => e.preventDefault());
    sessao.addEventListener('end', () => { ar = null; rodada++; arrumar(false); ui.classList.remove('em-ar', 'travado', 'vendo-taco'); C.modoAR(false); setTimeout(C.redimensionar, 60); mesa = Rg.arrumar(op.modo); C.orientar(); mudar('menu'); montarMenu(); });
    C.renderer.xr.setReferenceSpaceType('local'); await C.renderer.xr.setSession(sessao);
    const visor = await sessao.requestReferenceSpace('viewer'); if (ar) { ar.fonte = await sessao.requestHitTestSource({ space: visor }); ar.fonteParede = await sessao.requestHitTestSource({ space: visor, entityTypes: ['plane', 'point'] }).catch(() => ar && ar.fonte); }
  }
  const camPos = new T.Vector3();
  // Primeiro ponto detectado cuja superfície tem a inclinação pedida (1 = chão, 0 = parede)
  function achar(quadro, fonte, serve) { const ref = C.renderer.xr.getReferenceSpace(); for (const h of quadro.getHitTestResults(fonte)) { const p = h.getPose(ref); if (p && serve(p.transform.matrix[5])) return p; } return null; }
  const pPar = new T.Vector3(), volta = a => Math.atan2(Math.sin(a), Math.cos(a));
  // Filtro contra tremor: diferença pequena quase não mexe, movimento de verdade acompanha rápido
  const suave = (dif, ganho, dt, base = 0.8) => 1 - Math.exp(-dt * Math.min(12, base + Math.max(0, dif - 0.015) * ganho));
  function seguir(obj, alvo, dt, base) { obj.position.lerp(alvo, suave(obj.position.distanceTo(alvo), 40, dt, base)); }
  const alvoMesa = new T.Vector3(), olho = new T.Vector3();
  // Para onde o celular aponta numa altura y, sempre à frente e entre as distâncias min e max
  function naFrente(cam, y, min, max, sai) {
    camPos.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(olho); const plano = Math.hypot(olho.x, olho.z) || 1e-3, desce = camPos.y - y;
    const d = lim(desce > 0 && olho.y < -0.05 ? desce * plano / -olho.y : max, min, max); return sai.set(camPos.x + olho.x / plano * d, y, camPos.z + olho.z / plano * d);
  }
  // Altura do chão: começa estimada (celular a 1,4 m) e é corrigida pelo que a câmera reconhece
  function lerChao(quadro, dt) {
    const c = ar.chao || (ar.chao = { y: camPos.y - 1.4, tipo: 0, t: 0 }); c.t += dt; if (!quadro) return c;
    const serve = n => n > 0.7; let p = ar.fonte && achar(quadro, ar.fonte, serve), tipo = 2; if (!p && ar.fonteParede) { p = achar(quadro, ar.fonteParede, serve); tipo = 1; }
    if (!p || tipo < c.tipo) return c; const y = p.transform.matrix[13], dif = y - c.y; if (camPos.y - y < 0.5 || (tipo === c.tipo && dif > 0.25)) return c;   // sofá, cama e móveis não são o chão
    if (tipo > c.tipo) { c.tipo = tipo; c.y = y; } else c.y += dif * suave(Math.abs(dif), 40, dt); return c;
  }
  // Guarda a direção da última parede vista, para a mesa nascer alinhada com o quarto
  function lembrarParede(quadro) {
    const p = ar.fonteParede && achar(quadro, ar.fonteParede, n => Math.abs(n) < 0.3); if (!p) return;
    const m = p.transform.matrix, a = Math.atan2(m[4], m[6]); ar.rumo = ar.rumo === undefined ? a : ar.rumo + volta(4 * (a - ar.rumo)) / 4 * 0.15;   // de 90 em 90 graus
  }
  function alinhar(a) { // lado da mesa mais perto de quem olha; só troca de lado com folga, para não ficar pulando
    if (ar.rumo === undefined) return a;
    const q = Math.PI / 2; if (ar.lado === undefined || Math.abs(volta(a - ar.rumo - ar.lado * q)) > 1) ar.lado = Math.round(volta(a - ar.rumo) / q); return ar.rumo + ar.lado * q;
  }
  function quadroParede(quadro, cam, dt) {
    if (!quadro) return; camPos.setFromMatrixPosition(cam.matrixWorld);
    const par = ar.fonteParede && achar(quadro, ar.fonteParede, n => Math.abs(n) < 0.3), m = par && par.transform.matrix;
    if (par) pPar.set(m[12], m[13], m[14]); else naFrente(cam, lerChao(quadro, dt).y, 0.8, 3, pPar); let nx = camPos.x - pPar.x, nz = camPos.z - pPar.z;
    if (par) { const s = m[4] * nx + m[6] * nz < 0 ? -1 : 1; nx = m[4] * s; nz = m[6] * s; } else pPar.y = Math.max(pPar.y + 0.85, camPos.y - 0.15);
    const primeira = !ar.parede || (par && !ar.parede.real); const obj = PECAS[ar.peca].obj, rumo = Math.atan2(nx, nz); ar.parede = { real: !!par }; obj.visible = true; if (primeira) obj.position.copy(pPar); else seguir(obj, pPar, dt, 2.5);
    const vira = primeira ? 0 : volta(rumo - ar.rumoP); ar.rumoP = primeira ? rumo : ar.rumoP + vira * suave(Math.abs(vira), 20, dt, 2.5); obj.rotation.y = ar.rumoP + aj.giroP; $('#pa-colocar').disabled = false;
    dizer('#pa-dica', par ? '' : relogio - ar.desde < 5 ? PECAS[ar.peca].dica : 'Ainda não achei a parede. Aponte para o pé dela, no chão, e arraste para o lado para alinhar.');
  }
  function verTaco(cam) {
    const v = ['mira', 'pensando', 'batendo', 'rolando'].includes(fase) ? C.tacoNaMira(cam) : null, id = v && v.livre && !ar.pausa ? v.id : null;
    if (id !== ar.taco) { ar.taco = id; ui.classList.toggle('vendo-taco', !!id); if (id) $('#b-pegar').textContent = `Pegar o taco ${Cena.TACOS[id].nome}`; }
    return !!v;
  }
  function quadroAR(quadro, dt) {
    const cam = C.camera; // durante a AR, segue a posição do celular
    if (fase === 'ar') {
      if (!quadro || !quadro.getViewerPose(C.renderer.xr.getReferenceSpace()) || ++ar.quadros < 4) return;   // espera o celular saber onde está
      camPos.setFromMatrixPosition(cam.matrixWorld); lembrarParede(quadro);
      const c = lerChao(quadro, dt), nova = !ar.ponto, y = c.y + ar.altura; ar.ponto = c; C.mundo.visible = true;   // a mesa aparece na hora, sem esperar o chão
      naFrente(cam, y, 0.3 + Cena.COMPRIMENTO * aj.s * 0.6, 3.5, alvoMesa); const rumo = alinhar(Math.atan2(camPos.x - alvoMesa.x, camPos.z - alvoMesa.z));
      if (nova || !toques.size) {   // com o dedo na tela, a mesa fica parada no lugar e só muda o que o dedo ajusta
        const vira = nova ? 0 : volta(rumo - ar.rumoM); ar.rumoM = nova ? rumo : ar.rumoM + vira * suave(Math.abs(vira), 20, dt);
        if (nova) C.mundo.position.copy(alvoMesa); else seguir(C.mundo, alvoMesa, dt);
      }
      C.mundo.position.y = y; C.mundo.rotation.y = ar.rumoM + aj.giro;
      const pronto = c.tipo > 0 || c.t > 6; $('#ar-colocar').disabled = !pronto; dizer('#ar-dica', c.tipo ? aj.usou ? '' : DICA_MESA : pronto ? 'Ainda não li o chão. Acerte a altura com o dedo, para cima ou para baixo.' : 'Lendo o chão: mexa o celular devagar.'); return;
    }
    if (fase === 'parede') return quadroParede(quadro, cam, dt);
    if (verTaco(cam)) return;                       // olhando para os tacos, a mira da mesa fica parada
    if (!humano() || ar.pausa) return;
    const b = mesa.bola(0);
    if (est.naMao && !ar.solta) return levarBranca(C.noPano(0, 0, cam, R));
    if (!ar.travada) { const p = C.noPano(0, 0, cam); if (p && Math.abs(p.x) < L + 0.4 && Math.abs(p.z) < W + 0.4 && Math.hypot(p.x - b.x, p.z - b.z) > R * 1.5) { const v = volta(Math.atan2(p.z - b.z, p.x - b.x) - mira); mira += v * (1 - Math.exp(-dt * Math.min(20, 5 + Math.abs(v) * 150))); } }
  }

  // ---------- câmera ----------
  const pos = new T.Vector3(0, 2, 3), foco = new T.Vector3(), pos2 = new T.Vector3(), foco2 = new T.Vector3(); let relogio = 0;
  function moverCamera(dt) {
    const cam = C.camera, b = mesa.bola(0), estreita = innerWidth < innerHeight; let vel = 5;
    const orbita = (cx, cy, cz, a, p, d) => { foco2.set(cx, cy, cz); pos2.set(cx - Math.cos(a) * Math.cos(p) * d, cy + Math.sin(p) * d, cz - Math.sin(a) * Math.cos(p) * d); };
    if (fase === 'menu') { orbita(0, 0.1, 0, 0.35 + relogio * 0.05 + olhar, 0.3, estreita ? 4.6 : 3.3); vel = 3; }
    else if (deCima) { foco2.set(0, 0, 0); pos2.set(0, 2.75, 0.02); if (estreita) pos2.set(0.02, 3.4, 0); }
    else if (fase === 'mira' || (fase === 'batendo' && !golpe.espera)) { const dx = Math.cos(mira), dz = Math.sin(mira), f = 0.25 * dist; orbita(b.x + dx * f, 0.02, b.z + dz * f, mira + olhar, passo, dist + f); vel = arrasto ? 22 : 7; }
    else orbita(b.ativa ? b.x * 0.25 : 0, 0, b.ativa ? b.z * 0.25 : 0, mira + olhar, 0.62, estreita ? 3.4 : 2.35), vel = 1.8;
    const k = 1 - Math.exp(-vel * dt); pos.lerp(pos2, k); foco.lerp(foco2, k); cam.position.copy(pos); cam.lookAt(foco);
    if (fase === 'menu' && !estreita) cam.setViewOffset(innerWidth, innerHeight, -Math.min(230, innerWidth * 0.17), 0, innerWidth, innerHeight);
    else if (fase === 'menu') cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.33, innerWidth, innerHeight); else if (cam.view) cam.clearViewOffset();
  }

  function atualizar(dt, quadro) {
    relogio += dt; C.piscar(relogio);
    if (humano()) {
      const v = (teclas.fina ? 0.03 : 0.25) * dt; mira += ((teclas.ArrowRight ? 1 : 0) - (teclas.ArrowLeft ? 1 : 0)) * v + giroFino * 0.06 * dt;
      passo = Math.max(0.13, Math.min(1.35, passo + ((teclas.ArrowUp ? 1 : 0) - (teclas.ArrowDown ? 1 : 0)) * dt * 0.6));
      if (carga !== null) { carga += dt / 1.5; const c = carga % 2; forca = c < 1 ? c : 2 - c; mostrarForca(); }
    }
    if (ar) quadroAR(quadro, dt);
    avancar(dt); C.posicionar(mesa.bolas, dt);
    const b = mesa.bola(0), dx = Math.cos(mira), dz = Math.sin(mira), h = humano(), segurando = ar && est.naMao && !ar.solta;
    C.guia.visible = h && op.guia !== 'nao' && !segurando; if (C.guia.visible) C.mostrarGuia(mesa, dx, dz, Rg.alvos(est, mesa.ativas()), op.guia === 'completa');
    C.anelMao.visible = h && est.naMao && b.ativa; if (C.anelMao.visible) C.anelMao.position.set(b.x, 0.002, b.z);
    C.taco.visible = (h && !segurando && arrasto !== 'branca') || fase === 'batendo' || (fase === 'rolando' && golpe.t < 0.35);
    if (h) C.porTaco(b, dx, dz, 0.012 + forca * 0.28, lado, alto);
    else if (fase === 'batendo') C.porTaco(b, dx, dz, golpe.recuo + 0.012 * (golpe.t < golpe.espera ? 1 : 0), golpe.j.lado, golpe.j.alto);
    if (!ar) moverCamera(dt);
  }
  let ultimo = 0;
  function quadro(t, xr) { const dt = Math.min(0.1, Math.max(0, (t - ultimo) / 1000)); ultimo = t; atualizar(dt, xr); C.medir(dt); C.renderer.render(C.cena, C.camera); }

  C.estilo(op.mesa, op.pano); C.estiloTaco(op.taco); C.tamanho(1); C.orientar(); montarMenu(); mostrarForca();
  await C.ambiente(op.ambiente).catch(e => console.error('ambiente', e));
  mudar('menu'); C.renderer.setAnimationLoop(quadro);
  window.sinuca = { get mesa() { return mesa; }, get est() { return est; }, get fase() { return fase; }, set mira(v) { mira = v; }, get mira() { return mira; }, C, op, executar, novaPartida, escolher, atualizar, desenhar: () => C.renderer.render(C.cena, C.camera) };
})();
