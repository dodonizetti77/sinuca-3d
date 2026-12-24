// Sons gerados na hora, sem arquivos.
(function () {
  let ctx, ruido, ligado = true;
  function iniciar() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    ruido = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
    const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function sopro(freq, q, vol, dur, tipo = 'bandpass', em = 0) {
    const t = ctx.currentTime + em, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruido; f.type = tipo; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(ctx.destination); s.start(t); s.stop(t + dur);
  }
  function tom(freq, vol, dur, fim = freq, em = 0) {
    const t = ctx.currentTime + em, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(fim, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
  }
  const ok = () => ctx && ligado;
  window.Som = {
    iniciar, alternar() { return ligado = !ligado; },
    bola(v) { if (!ok()) return; const k = Math.min(1, v / 5) ** 0.7, f = 0.94 + Math.random() * 0.12; tom(2350 * f, 0.24 * k, 0.035); tom(4100 * f, 0.12 * k, 0.02); sopro(3400, 1.2, 0.5 * k, 0.018); },
    tabela(v) { if (!ok()) return; const k = Math.min(1, v / 4); tom(150, 0.35 * k, 0.09, 80); sopro(380, 0.8, 0.4 * k, 0.07, 'lowpass'); },
    taco(f) { if (!ok()) return; tom(820, 0.16 + 0.2 * f, 0.03, 420); sopro(1500, 0.9, 0.25 + 0.5 * f, 0.03); },
    cacapa(v) { if (!ok()) return; const k = 0.4 + Math.min(0.6, v / 5); tom(130, 0.5 * k, 0.16, 62); sopro(500, 0.7, 0.5 * k, 0.12, 'lowpass'); tom(1700, 0.07, 0.03, 1500, 0.14); tom(1500, 0.05, 0.03, 1300, 0.23); }
  };
})();
