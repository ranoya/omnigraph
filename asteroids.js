//
// -- ASTEROIDES ---------------------------------------------------------------------------
//
// Jogo de nave que acontece no próprio fundo do Canvas Infinito: a nave, os asteroides, o disco
// voador e os tiros são vetores que passam por baixo das janelas, em coordenadas do canvas (seguem
// o pan e o zoom).
//
// Uso:  asteroides(propriedades)       (opcional; ex.: asteroides({ quantidade: 60, atrito: 0 }))
//       asteroidesprops()              abre a janela de propriedades (ou a traz para a tela)
//       noasteroides()                 encerra o jogo (fechar a janela de controles faz o mesmo)
//
// Controles, com o mouse sobre a janela "Asteroides":  A / D giram · W acelera · ESPAÇO atira
// As teclas desenhadas na janela também funcionam por toque ou clique (várias ao mesmo tempo).
// Sem ninguém pilotando, a nave fica protegida por um escudo tracejado.
//
// Minimapa: usa window.miniMapLayers, um ponto de extensão da miniMap(). Num Canvas Infinito sem esse
// ponto o jogo funciona igual, só não aparece no mapa.
//
(function () {
  'use strict';

  var TITULO = 'Asteroides', TITULO_PROPS = 'Asteroides: propriedades';
  var PASSO = 1 / 120;                    // passo fixo da simulação, em segundos
  var RAIOS = { 3: 58, 2: 31, 1: 16 };    // raio por tamanho, em pixels do canvas
  var PONTOS = { 3: 20, 2: 50, 1: 100 };
  var SEM_MOUSE = !!window.matchMedia && matchMedia('(hover: none)').matches;
  var COR_DISCO = '#e5484d';
  var MAX_ASTEROIDES = 260;

  // chave, rótulo, mínimo, máximo, passo, padrão, unidade
  var GRUPOS = [
    ['Nave', [
      ['giro', 'Giro', 60, 540, 10, 250, '°/s'],
      ['aceleracao', 'Aceleração', 50, 1500, 10, 430, 'px/s²'],
      ['velmax', 'Velocidade máxima', 100, 2000, 20, 720, 'px/s'],
      ['atrito', 'Atrito', 0, 3, 0.05, 0.3, '']
    ]],
    ['Tiros', [
      ['tirovel', 'Velocidade', 200, 2000, 20, 800, 'px/s'],
      ['tiroalcance', 'Alcance', 100, 1000, 10, 1000, 'px'],
      ['cadencia', 'Cadência', 1, 20, 1, 6, '/s'],
      ['leque', 'Tiros por disparo', 1, 9, 1, 1, '']
    ]],
    ['Asteroides', [
      ['quantidade', 'Quantidade por perto', 0, 80, 1, 30, ''],
      ['astvel', 'Velocidade', 0, 500, 5, 90, 'px/s'],
      ['asttam', 'Tamanho', 0.4, 3, 0.05, 1, '×'],
      ['fragmentos', 'Pedaços ao quebrar', 0, 6, 1, 2, ''],
      ['atracao', 'Atração pela nave', -100, 100, 5, 0, ''],
      ['distancia', 'Somem a', 2500, 6000, 100, 6000, 'px']
    ]],
    ['Disco voador', [
      ['discocada', 'Aparece a cada', 3, 90, 1, 22, 's'],
      ['discovel', 'Velocidade', 50, 700, 10, 190, 'px/s'],
      ['discocadencia', 'Cadência de tiro', 0, 5, 0.1, 0.8, '/s'],
      ['pontaria', 'Pontaria', 0, 100, 5, 45, '%']
    ]],
    ['Ambiente', [
      ['tempo', 'Passagem do tempo', 0.1, 2, 0.05, 1, '×'],
      ['radar', 'Raio no minimapa', 1000, 6000, 100, 2500, 'px']
    ]]
  ];
  var CHAVES = [['camera', 'A tela acompanha a nave', true], ['invencivel', 'Nave invencível', false], ['som', 'Som', false]];

  var PADRAO = {}, LIMITES = {};
  GRUPOS.forEach(function (g) { g[1].forEach(function (p) { PADRAO[p[0]] = p[5]; LIMITES[p[0]] = [p[2], p[3]]; }); });
  CHAVES.forEach(function (c) { PADRAO[c[0]] = c[2]; });

  function ler(k) { try { return localStorage.getItem('asteroides:' + k); } catch (e) { return null; } }
  function gravar(k, v) { try { localStorage.setItem('asteroides:' + k, v); } catch (e) {} }

  var cfg = Object.assign({}, PADRAO);
  function definir(o) { // só aceita chaves conhecidas, dentro dos limites
    Object.keys(o || {}).forEach(function (k) {
      if (!(k in PADRAO)) return;
      if (LIMITES[k]) { var v = Number(o[k]); if (isFinite(v)) cfg[k] = Math.min(LIMITES[k][1], Math.max(LIMITES[k][0], v)); }
      else cfg[k] = !!o[k];
    });
  }
  try { definir(JSON.parse(ler('props') || '{}')); } catch (e) {}

  var J = null;          // o jogo em andamento
  var painel = null;     // { el, pintar } da janela de propriedades
  var controles = null;  // { win, ... } da janela de controles

  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };

  // ---- câmera: o pan e o zoom são lidos do próprio #canvas ----
  function vista() {
    var m = /scale\(([-\d.e]+)\)\s*translate\(([-\d.e]+)px(?:,\s*([-\d.e]+)px)?/.exec(document.getElementById('canvas').style.transform || '');
    var vp = document.getElementById('viewport');
    var z = m ? +m[1] : 1, px = m ? +m[2] : 0, py = m ? +(m[3] || 0) : 0;
    return { z: z, px: px, py: py, W: vp.clientWidth, H: vp.clientHeight,
             x: -px, y: -py, w: vp.clientWidth / z, h: vp.clientHeight / z };
  }

  // ---- som (sintetizado; desligado por padrão) ----
  var audio = null, ronco = null;
  function contexto() {
    if (!cfg.som) return null;
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (audio.state === 'suspended') audio.resume().catch(function () {});
    return audio;
  }
  function bipe(f0, f1, dur, tipo, vol) {
    var a = contexto(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
  }
  var ruido = null;
  function fonteRuido(a) {
    if (!ruido) {
      ruido = a.createBuffer(1, a.sampleRate, a.sampleRate);
      var d = ruido.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = a.createBufferSource(); s.buffer = ruido; s.loop = true; return s;
  }
  function estrondo(tam, x, y) {
    var a = contexto(); if (!a) return;
    var d = J ? Math.hypot(x - J.nave.x, y - J.nave.y) : 0, vol = 0.28 * Math.max(0, 1 - d / 2200);
    if (vol < 0.01) return;
    var s = fonteRuido(a), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime, dur = 0.2 + tam * 0.16;
    f.type = 'lowpass'; f.frequency.value = 1500 / tam;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + dur);
  }
  function motor(ligado) {
    if (ligado && !ronco) {
      var a = contexto(); if (!a) return;
      var s = fonteRuido(a), f = a.createBiquadFilter(), g = a.createGain();
      f.type = 'lowpass'; f.frequency.value = 170; g.gain.value = 0.22;
      s.connect(f).connect(g).connect(a.destination); s.start(); ronco = s;
    } else if (!ligado && ronco) { try { ronco.stop(); } catch (e) {} ronco = null; }
  }

  // ---- criação dos elementos ----
  function forma() { // contorno irregular, com raios relativos
    var n = 9 + Math.floor(Math.random() * 5), p = [];
    for (var i = 0; i < n; i++) {
      var a = (i + rnd(-0.25, 0.25)) / n * Math.PI * 2, r = Math.random() < 0.22 ? rnd(0.55, 0.7) : rnd(0.82, 1.08);
      p.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return p;
  }
  function asteroide(x, y, t, ang) {
    var v = rnd(0.5, 1.35) * (t === 3 ? 0.8 : t === 2 ? 1.2 : 1.6); // relativo: o slider de velocidade vale na hora
    return { x: x, y: y, t: t, dx: Math.cos(ang) * v, dy: Math.sin(ang) * v, gx: 0, gy: 0, a: rnd(0, 6.28), va: rnd(-0.9, 0.9), p: forma() };
  }
  function raio(a) { return RAIOS[a.t] * cfg.asttam; }

  function novaNave(x, y) { return { x: x, y: y, vx: 0, vy: 0, a: -Math.PI / 2, viva: true, escudo: 2.5, volta: 0, motor: false, espera: 0 }; }

  function semear() { // campo inicial: espalhado em volta da nave, inclusive na parte visível
    J.asts = [];
    for (var i = 0; i < cfg.quantidade; i++) {
      var a = rnd(0, 6.28), d = Math.sqrt(rnd(0.05, 1)) * 2000;
      J.asts.push(asteroide(J.nave.x + Math.cos(a) * d, J.nave.y + Math.sin(a) * d, Math.random() < 0.7 ? 3 : 2, rnd(0, 6.28)));
    }
    var v = vista(), feitos = 0; // alguns já à vista, longe da nave
    for (i = 0; i < 40 && feitos < Math.min(5, cfg.quantidade); i++) {
      var p = asteroide(v.x + rnd(0, v.w), v.y + rnd(0, v.h), 3, rnd(0, 6.28));
      if (dist(p, J.nave) > 230) { J.asts[feitos++] = p; }
    }
  }
  function pontoFora(v) { // ponto em volta da nave, fora da parte visível do canvas
    var n = J.nave, min = Math.min(4300, Math.max(900, Math.hypot(v.w, v.h) / 2 + 120)), max = Math.min(cfg.distancia - 200, Math.max(2000, min + 700));
    min = Math.min(min, max - 100);
    for (var i = 0; i < 12; i++) {
      var a = rnd(0, 6.28), d = rnd(min, max), x = n.x + Math.cos(a) * d, y = n.y + Math.sin(a) * d;
      if (x < v.x - 100 || x > v.x + v.w + 100 || y < v.y - 100 || y > v.y + v.h + 100) return { x: x, y: y, max: max };
    }
    return null;
  }
  function repor(v) { // mantém a quantidade pedida perto da nave
    var n = J.nave, perto = 0, lim = Math.min(cfg.distancia, Math.max(2000, Math.min(4300, Math.hypot(v.w, v.h) / 2 + 120) + 700));
    J.asts.forEach(function (a) { if (dist(a, n) < lim) perto += a.t === 3 ? 1 : a.t === 2 ? 0.5 : 0.25; });
    for (var k = 0; k < 3 && perto + 1 <= cfg.quantidade && J.asts.length < MAX_ASTEROIDES; k++, perto++) {
      var p = pontoFora(v); if (!p) return;
      var alvo = Math.atan2(n.y + rnd(-700, 700) - p.y, n.x + rnd(-700, 700) - p.x);
      J.asts.push(asteroide(p.x, p.y, Math.random() < 0.75 ? 3 : 2, alvo));
    }
  }

  function faiscas(x, y, n, cor, forca) {
    for (var i = 0; i < n && J.parts.length < 500; i++) {
      var a = rnd(0, 6.28), s = rnd(0.2, 1) * forca;
      J.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, a: rnd(0, 6.28), va: rnd(-7, 7), l: rnd(3, 9), v: 1, k: rnd(1, 2.2), cor: cor });
    }
  }

  function quebrar(i, meu) {
    var a = J.asts[i], r = raio(a);
    J.asts.splice(i, 1);
    faiscas(a.x, a.y, 5 + a.t * 4, 'text', 90 + a.t * 45);
    estrondo(a.t, a.x, a.y);
    if (a.t > 1) for (var k = 0; k < cfg.fragmentos && J.asts.length < MAX_ASTEROIDES + 60; k++) {
      var ang = Math.atan2(a.dy, a.dx) + (cfg.fragmentos === 1 ? 0 : (k / (cfg.fragmentos - 1) - 0.5) * 2.2) + rnd(-0.35, 0.35);
      J.asts.push(asteroide(a.x + Math.cos(ang) * r * 0.4, a.y + Math.sin(ang) * r * 0.4, a.t - 1, ang));
    }
    if (meu) pontuar(PONTOS[a.t]);
  }
  function pontuar(n) {
    var antes = Math.floor(J.pontos / 10000);
    J.pontos += n;
    if (Math.floor(J.pontos / 10000) > antes) { J.vidas++; bipe(660, 1320, 0.35, 'triangle', 0.12); }
    if (J.pontos > J.recorde) { J.recorde = J.pontos; J.gravarRecorde = true; }
  }
  function protegida() { return !J.piloto || J.nave.escudo > 0 || cfg.invencivel; }
  function morrer() {
    var n = J.nave;
    if (!n.viva || protegida()) return;
    n.viva = false; n.volta = 1.8; n.motor = false;
    faiscas(n.x, n.y, 26, 'accent', 230);
    estrondo(3, n.x, n.y);
    J.vidas--;
    if (J.vidas <= 0) { J.fim = true; J.fimEm = performance.now(); }
    if (J.gravarRecorde) { gravar('recorde', J.recorde); J.gravarRecorde = false; }
  }
  function explodirDisco(meu) {
    var d = J.disco; if (!d) return;
    faiscas(d.x, d.y, 22, 'disco', 210); estrondo(2, d.x, d.y);
    if (meu) pontuar(d.peq ? 1000 : 200);
    J.disco = null; J.proxDisco = cfg.discocada * rnd(0.7, 1.3);
  }
  function recomecar() {
    var n = J.nave;
    J.pontos = 0; J.vidas = 3; J.fim = false; J.tiros = []; J.disco = null; J.proxDisco = cfg.discocada;
    J.nave = novaNave(n.x, n.y);
    semear();
  }

  // ---- simulação ----
  var tecla = { a: false, d: false, w: false, espaco: false };

  function passo(dt) {
    var n = J.nave, i, k, a, t, d;
    J.t += dt;

    if (n.viva) {
      if (tecla.a) n.a -= cfg.giro * Math.PI / 180 * dt;
      if (tecla.d) n.a += cfg.giro * Math.PI / 180 * dt;
      n.motor = tecla.w;
      if (tecla.w) { n.vx += Math.cos(n.a) * cfg.aceleracao * dt; n.vy += Math.sin(n.a) * cfg.aceleracao * dt; }
      var f = Math.exp(-cfg.atrito * dt), s;
      n.vx *= f; n.vy *= f;
      s = Math.hypot(n.vx, n.vy);
      if (s > cfg.velmax) { n.vx *= cfg.velmax / s; n.vy *= cfg.velmax / s; }
      n.x += n.vx * dt; n.y += n.vy * dt;
      if (n.escudo > 0 && J.piloto) n.escudo -= dt;
      n.espera -= dt;
      if (tecla.espaco && n.espera <= 0) {
        n.espera = 1 / cfg.cadencia;
        for (k = 0; k < cfg.leque; k++) {
          var ang = n.a + (k - (cfg.leque - 1) / 2) * 0.13;
          J.tiros.push({ x: n.x + Math.cos(n.a) * 17, y: n.y + Math.sin(n.a) * 17, vx: n.vx + Math.cos(ang) * cfg.tirovel, vy: n.vy + Math.sin(ang) * cfg.tirovel, foi: 0, meu: true });
        }
        bipe(880, 180, 0.13, 'square', 0.05);
      }
    } else if (!J.fim) {
      n.volta -= dt;
      var livre = !J.asts.some(function (q) { return dist(q, n) < raio(q) + 170; });
      if (n.volta <= 0 && (livre || n.volta < -2)) J.nave = n = novaNave(n.x, n.y);
    }

    // asteroides
    for (i = J.asts.length - 1; i >= 0; i--) {
      a = J.asts[i]; d = dist(a, n);
      if (d > cfg.distancia) { J.asts.splice(i, 1); continue; }
      if (cfg.atracao && n.viva) { // soma uma velocidade própria, que se dissipa quando a atração é zerada
        var g = cfg.atracao * 220 / Math.max(d, 220);
        a.gx += (n.x - a.x) / (d || 1) * g * dt; a.gy += (n.y - a.y) / (d || 1) * g * dt;
        var gs = Math.hypot(a.gx, a.gy); if (gs > 450) { a.gx *= 450 / gs; a.gy *= 450 / gs; }
      } else if (a.gx || a.gy) { a.gx *= 1 - 0.8 * dt; a.gy *= 1 - 0.8 * dt; }
      a.x += (a.dx * cfg.astvel + a.gx) * dt; a.y += (a.dy * cfg.astvel + a.gy) * dt; a.a += a.va * dt;
      if (n.viva && !protegida() && d < raio(a) * 0.88 + 9) { quebrar(i, true); morrer(); }
    }

    // disco voador
    if (!J.disco) {
      if (J.piloto && !J.fim) J.proxDisco -= dt;
      if (J.proxDisco > cfg.discocada * 1.3) J.proxDisco = cfg.discocada; // o intervalo foi reduzido no slider
      if (J.proxDisco <= 0) {
        var p = pontoFora(vista());
        if (p) J.disco = { x: p.x, y: p.y, dir: 0, muda: 0, tiro: 1.2, vida: 45, peq: Math.random() < Math.min(0.7, 0.15 + J.pontos / 20000) };
      }
    } else {
      var u = J.disco, du = dist(u, n), ru = u.peq ? 14 : 24;
      u.muda -= dt; u.vida -= dt;
      if (u.muda <= 0) { u.muda = rnd(0.8, 2.2); u.dir = Math.atan2(n.y - u.y, n.x - u.x) + rnd(-1, 1) * (du < 450 ? 2.4 : 0.8); }
      if (u.vida < 0) u.dir = Math.atan2(u.y - n.y, u.x - n.x);
      u.x += Math.cos(u.dir) * cfg.discovel * dt; u.y += Math.sin(u.dir) * cfg.discovel * dt;
      u.tiro -= dt * cfg.discocadencia;
      if (u.tiro <= 0) {
        u.tiro = 1;
        if (n.viva && J.piloto && du < 1000) {
          var at = Math.atan2(n.y + n.vy * du / 520 - u.y, n.x + n.vx * du / 520 - u.x) + rnd(-1, 1) * (1 - cfg.pontaria / 100) * 1.1;
          J.tiros.push({ x: u.x + Math.cos(at) * ru, y: u.y + Math.sin(at) * ru, vx: Math.cos(at) * 520, vy: Math.sin(at) * 520, foi: 0, meu: false });
          bipe(420, 140, 0.18, 'sawtooth', 0.04);
        }
      }
      if (n.viva && !protegida() && du < ru + 10) { explodirDisco(true); morrer(); }
      else if (du > Math.min(cfg.distancia, u.vida < 0 ? 2500 : 6000)) { J.disco = null; J.proxDisco = cfg.discocada * rnd(0.7, 1.3); }
      else for (i = J.asts.length - 1; i >= 0; i--) if (dist(J.asts[i], u) < raio(J.asts[i]) * 0.8 + ru * 0.7 && du < 1600) { quebrar(i, false); explodirDisco(false); break; }
    }

    // tiros
    for (i = J.tiros.length - 1; i >= 0; i--) {
      t = J.tiros[i];
      t.x += t.vx * dt; t.y += t.vy * dt; t.foi += Math.hypot(t.vx, t.vy) * dt;
      var fim = t.foi > (t.meu ? cfg.tiroalcance : 1000);
      if (!fim) for (k = J.asts.length - 1; k >= 0; k--) if (dist(J.asts[k], t) < raio(J.asts[k]) * 0.96 + 2) { quebrar(k, t.meu); fim = true; break; }
      if (!fim && t.meu && J.disco && dist(J.disco, t) < (J.disco.peq ? 17 : 27)) { explodirDisco(true); fim = true; }
      if (!fim && !t.meu && n.viva && !protegida() && dist(n, t) < 13) { morrer(); fim = true; }
      if (fim) J.tiros.splice(i, 1);
    }
    for (i = J.parts.length - 1; i >= 0; i--) {
      t = J.parts[i]; t.x += t.vx * dt; t.y += t.vy * dt; t.a += t.va * dt; t.v -= t.k * dt;
      if (t.v <= 0) J.parts.splice(i, 1);
    }
  }

  // ---- desenho ----
  function cores() {
    var s = getComputedStyle(document.documentElement), c = function (v, p) { return s.getPropertyValue(v).trim() || p; };
    return { text: c('--text', '#222'), accent: c('--accent', '#4f6df5'), disco: COR_DISCO };
  }
  function desenhar(v) {
    var cv = J.cv, x = J.ctx, dpr = window.devicePixelRatio || 1, W = Math.round(v.W * dpr), H = Math.round(v.H * dpr), n = J.nave, C = J.cores;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    var k = v.z * dpr;
    x.setTransform(k, 0, 0, k, v.px * k, v.py * k);
    x.lineJoin = x.lineCap = 'round';
    x.lineWidth = Math.max(1.8, 1.3 / v.z); // nunca some com o zoom afastado
    var ve = function (o, r) { return o.x + r > v.x && o.x - r < v.x + v.w && o.y + r > v.y && o.y - r < v.y + v.h; };

    x.strokeStyle = C.text;
    J.asts.forEach(function (a) {
      var r = raio(a); if (!ve(a, r * 1.2)) return;
      var c = Math.cos(a.a) * r, s = Math.sin(a.a) * r;
      x.beginPath();
      a.p.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](a.x + p[0] * c - p[1] * s, a.y + p[0] * s + p[1] * c); });
      x.closePath(); x.stroke();
    });
    J.parts.forEach(function (p) {
      if (!ve(p, 10)) return;
      var c = Math.cos(p.a) * p.l, s = Math.sin(p.a) * p.l;
      x.globalAlpha = Math.max(0, p.v); x.strokeStyle = C[p.cor];
      x.beginPath(); x.moveTo(p.x - c, p.y - s); x.lineTo(p.x + c, p.y + s); x.stroke();
    });
    x.globalAlpha = 1;
    J.tiros.forEach(function (t) {
      var s = 9 / (Math.hypot(t.vx, t.vy) || 1);
      x.strokeStyle = t.meu ? C.accent : C.disco;
      x.beginPath(); x.moveTo(t.x, t.y); x.lineTo(t.x - t.vx * s, t.y - t.vy * s); x.stroke();
    });
    if (J.disco) {
      var u = J.disco, e = u.peq ? 0.6 : 1;
      x.save(); x.translate(u.x, u.y); x.scale(e, e); x.lineWidth /= e; x.strokeStyle = C.disco;
      x.beginPath();
      x.moveTo(-26, 2); x.lineTo(-11, -6); x.lineTo(11, -6); x.lineTo(26, 2); x.lineTo(12, 10); x.lineTo(-12, 10); x.closePath();
      x.moveTo(-26, 2); x.lineTo(26, 2);
      x.moveTo(-10, -6); x.quadraticCurveTo(-8, -17, 0, -17); x.quadraticCurveTo(8, -17, 10, -6);
      x.stroke(); x.restore();
    }
    if (n.viva) {
      x.save(); x.translate(n.x, n.y); x.strokeStyle = C.accent;
      if (protegida()) {
        x.globalAlpha = 0.65; x.setLineDash([5, 6]); x.lineDashOffset = -J.t * 18;
        x.beginPath(); x.arc(0, 0, 25, 0, 6.2832); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
      }
      x.rotate(n.a);
      x.beginPath(); x.moveTo(17, 0); x.lineTo(-12, -10.5); x.lineTo(-7, 0); x.lineTo(-12, 10.5); x.closePath(); x.stroke();
      if (n.motor) {
        x.strokeStyle = C.text;
        x.beginPath(); x.moveTo(-10, -5); x.lineTo(-17 - Math.random() * 12, 0); x.lineTo(-10, 5); x.stroke();
      }
      x.restore();
    }
  }

  // ---- minimapa ----
  function camadaMapa() {
    if (!J) return null;
    var n = J.nave, R = cfg.radar, m = [];
    J.asts.forEach(function (a) { m.push({ x: a.x, y: a.y, r: raio(a), min: a.t === 3 ? 1.7 : a.t === 2 ? 1.2 : 0.8, cor: J.cores.text, alfa: 0.75 }); });
    if (J.disco) m.push({ forma: 'disco', x: J.disco.x, y: J.disco.y, cor: J.cores.disco });
    if (n.viva) m.push({ forma: 'nave', x: n.x, y: n.y, ang: n.a, cor: J.cores.accent });
    return { area: { x: n.x - R, y: n.y - R, w: 2 * R, h: 2 * R }, marcas: m };
  }

  // ---- laço ----
  function quadro(agora) {
    if (!J) return;
    if (!controles || !controles.win.isConnected) { window.noasteroides(); return; }
    J.raf = requestAnimationFrame(quadro);
    var dt = Math.min(0.1, (agora - J.antes) / 1000); J.antes = agora;
    if (J.n++ % 30 === 0) J.cores = cores();
    var maxi = document.querySelector('#canvas .win.maximized'); // com uma janela maximizada, o jogo espera
    var v = vista();
    if (!J.pausa && !maxi) {
      if (J.n % 10 === 0) repor(v);
      J.acum += dt * cfg.tempo;
      while (J.acum >= PASSO) { passo(PASSO); J.acum -= PASSO; }
      var n = J.nave;
      if (cfg.camera && J.piloto && n.viva && window.setPan) { // só se mexe quando a nave sai da região central
        var mx = v.W * 0.34, // embaixo a margem é maior, por causa da janela de controles
            sx = (n.x + v.px) * v.z, sy = (n.y + v.py) * v.z;
        var ex = sx < mx ? sx - mx : sx > v.W - mx ? sx - v.W + mx : 0, ey = sy < v.H * 0.26 ? sy - v.H * 0.26 : sy > v.H * 0.48 ? sy - v.H * 0.48 : 0;
        if (ex || ey) {
          var s = 1 - Math.exp(-dt * 7);
          window.setPan(v.px - ex * s / v.z, v.py - ey * s / v.z);
          v = vista();
        }
      }
    }
    motor(cfg.som && J.nave.viva && J.nave.motor && !J.pausa && !maxi);
    desenhar(v);
    controles.pintar();
  }

  // ---- entrada: teclado (com o mouse sobre a janela de controles) e toque nas teclas desenhadas ----
  var COD = { KeyA: 'a', KeyD: 'd', KeyW: 'w', Space: 'espaco' };
  var fontes = { teclado: {}, toque: {} };
  function qual(e) { var k = (e.key || '').toLowerCase(); return k === 'a' || k === 'd' || k === 'w' ? k : k === ' ' ? 'espaco' : COD[e.code]; }
  function somar() {
    Object.keys(tecla).forEach(function (k) {
      tecla[k] = !!fontes.teclado[k] || Object.keys(fontes.toque).some(function (id) { return fontes.toque[id] === k; });
    });
  }
  function apertou(k) {
    if (!J) return;
    if (!J.piloto) { J.piloto = true; J.nave.escudo = Math.max(J.nave.escudo, 1.5); }
    if (J.pausa && k !== undefined) J.pausa = false;
    if (J.fim && k === 'espaco' && performance.now() - J.fimEm > 900) recomecar();
    somar();
  }
  function soltarTudo() { fontes.teclado = {}; fontes.toque = {}; somar(); }
  function aoApertar(e) {
    if (!J || !controles || !controles.sobre || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = qual(e); if (!k) return;
    e.preventDefault(); e.stopImmediatePropagation(); // nem a barra de comando nem o campo com foco recebem a tecla
    if (fontes.teclado[k]) return;
    fontes.teclado[k] = true; apertou(k);
  }
  function aoSoltar(e) {
    var k = qual(e); if (!k || !fontes.teclado[k]) return;
    e.preventDefault(); e.stopImmediatePropagation();
    fontes.teclado[k] = false; somar();
  }
  function foraDosControles(e) { if (J && controles && !controles.win.contains(e.target)) { J.piloto = false; } }

  // ---- janelas ----
  var CSS =
    '.ast{position:absolute;inset:0;padding:10px 12px;display:flex;flex-direction:column;gap:8px;color:var(--text);font-size:12px;' +
      'overflow:hidden;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}' +
    '.ast button{font:inherit;color:var(--text);background:transparent;border:1px solid var(--win-border);border-radius:4px;cursor:pointer}' +
    '.ast button:hover{border-color:var(--text)}.ast button:focus-visible,.asp :focus-visible{outline:2px solid var(--accent);outline-offset:1px}' +
    '.ast-topo{flex:none;display:flex;align-items:center;gap:12px;font-variant-numeric:tabular-nums}' +
    '.ast-pts{font-size:20px;font-weight:700;line-height:1}.ast-vidas{display:flex;gap:4px;color:var(--accent);height:14px}' +
    '.ast-rec{margin-left:auto;color:var(--muted)}' +
    '.ast-tecl{flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr 1fr 2.1fr;gap:6px;touch-action:none}' +
    '.ast .ast-k{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:2px;border-bottom-width:3px;' +
      'background:var(--win-header);font-weight:700;font-size:15px;touch-action:none;min-width:0}' +
    '.ast .ast-k small{font-weight:400;font-size:11px;color:var(--muted)}' +
    '.ast .ast-k.on{background:var(--accent);border-color:var(--accent);color:var(--accent-text);transform:translateY(1px)}' +
    '.ast .ast-k.on small{color:inherit}' +
    '.ast-pe{flex:none;display:flex;align-items:center;gap:6px}.ast-pe button{flex:none;height:26px;padding:0 8px}' +
    '.ast-st{flex:1;min-width:0;line-height:1.25;color:var(--muted)}.ast-st.on{color:var(--accent)}' +
    '.asp{position:absolute;inset:0;overflow:auto;padding:4px 14px 14px;color:var(--text);font-size:12px;user-select:none;-webkit-user-select:none}' +
    '.asp h4{margin:12px 0 4px;font-size:13px}' +
    '.asp label{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1.1fr) 70px;align-items:center;gap:8px;min-height:26px}' +
    '.asp output{text-align:right;font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}' +
    '.asp input[type=range]{width:100%;margin:0;accent-color:var(--accent)}' +
    '.asp .asp-ch{display:flex;gap:8px;cursor:pointer}.asp-ch input{accent-color:var(--accent);margin:0}' +
    '.asp button{margin-top:12px;width:100%;height:30px;font:inherit;color:var(--text);background:var(--win-header);border:1px solid var(--win-border);border-radius:4px;cursor:pointer}' +
    '.asp button:hover{border-color:var(--text)}';
  function injetarCSS() {
    if (document.getElementById('ast-css')) return;
    var s = document.createElement('style'); s.id = 'ast-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  var VIDA = '<svg width="12" height="14" viewBox="-11 -13 22 28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><path d="M0-12L9 12L0 7L-9 12Z"/></svg>';

  window.appasteroides = function (id) {
    injetarCSS();
    var el = document.getElementById(id), win = el.closest('.win');
    el.style.position = 'relative';
    function k(q, nome, txt) { return '<button type="button" tabindex="-1" class="ast-k" data-k="' + q + '" aria-label="' + nome + ': ' + txt + '">' + nome + '<small>' + txt + '</small></button>'; }
    el.innerHTML = '<div class="ast"><div class="ast-topo"><span class="ast-pts">0</span><span class="ast-vidas"></span><span class="ast-rec"></span></div>' +
      '<div class="ast-tecl">' + k('a', 'A', '↺ gira') + k('w', 'W', 'acelera') + k('d', 'D', 'gira ↻') + k('espaco', 'ESPAÇO', 'atira') + '</div>' +
      '<div class="ast-pe"><span class="ast-st" role="status"></span><button type="button" class="ast-pausa">Pausar</button><button type="button" class="ast-props">Propriedades</button></div></div>';
    var q = function (s) { return el.querySelector(s); };
    var pts = q('.ast-pts'), vidas = q('.ast-vidas'), rec = q('.ast-rec'), st = q('.ast-st'), bp = q('.ast-pausa'), ks = [].slice.call(el.querySelectorAll('.ast-k'));
    var visto = '';
    var c = controles = { win: win, sobre: false, pintar: function () {
      ks.forEach(function (b) { b.classList.toggle('on', tecla[b.dataset.k]); });
      var temFoco = document.hasFocus(), msg = J.fim ? 'Fim de jogo. ESPAÇO recomeça' : J.pausa ? 'Em pausa' : !c.sobre ? (J.piloto ? 'Pilotando' : SEM_MOUSE ? 'Toque para pilotar' : 'Mouse aqui para pilotar') : temFoco ? 'Teclado ligado' : 'Clique aqui para ligar o teclado';
      var sig = [J.pontos, J.vidas, J.recorde, msg].join('|');
      if (sig === visto) return; visto = sig;
      pts.textContent = J.pontos; rec.textContent = 'Recorde ' + J.recorde;
      vidas.innerHTML = J.vidas > 5 ? VIDA + '<span>×' + J.vidas + '</span>' : new Array(Math.max(0, J.vidas) + 1).join(VIDA);
      vidas.setAttribute('aria-label', J.vidas + ' vidas');
      st.textContent = msg; st.classList.toggle('on', msg === 'Teclado ligado' || msg === 'Pilotando');
      bp.textContent = J.pausa ? 'Continuar' : 'Pausar';
    } };
    win.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return;
      c.sobre = true;
      var ae = document.activeElement; // um iframe com foco ficaria com as teclas
      if (ae && ae.tagName === 'IFRAME') { ae.blur(); window.focus(); }
    });
    win.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch') return;
      c.sobre = false; fontes.teclado = {}; somar();
      if (J) J.piloto = false;
    });
    ks.forEach(function (b) {
      b.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        e.preventDefault(); e.stopPropagation(); window.focus();
        try { b.setPointerCapture(e.pointerId); } catch (x) {}
        fontes.toque[e.pointerId] = b.dataset.k; apertou(b.dataset.k);
      });
      var solta = function (e) { delete fontes.toque[e.pointerId]; somar(); };
      b.addEventListener('pointerup', solta); b.addEventListener('pointercancel', solta); b.addEventListener('lostpointercapture', solta);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    bp.addEventListener('click', function () { J.pausa = !J.pausa; bp.blur(); });
    q('.ast-props').addEventListener('click', function (e) { window.asteroidesprops(); e.currentTarget.blur(); });
  };

  window.appasteroidesprops = function (id) {
    injetarCSS();
    var el = document.getElementById(id), h = '<div class="asp">';
    el.style.position = 'relative';
    GRUPOS.forEach(function (g) {
      h += '<h4>' + g[0] + '</h4>';
      g[1].forEach(function (p) { h += '<label><span>' + p[1] + '</span><input type="range" data-p="' + p[0] + '" data-u="' + p[6] + '" min="' + p[2] + '" max="' + p[3] + '" step="' + p[4] + '"><output></output></label>'; });
    });
    CHAVES.forEach(function (c) { h += '<label class="asp-ch"><input type="checkbox" data-p="' + c[0] + '">' + c[1] + '</label>'; });
    el.innerHTML = h + '<button type="button">Restaurar o padrão</button></div>';
    var ins = [].slice.call(el.querySelectorAll('input'));
    function pintar() {
      ins.forEach(function (i) {
        var v = cfg[i.dataset.p];
        if (i.type === 'checkbox') { i.checked = v; return; }
        i.value = v;
        var u = i.dataset.u;
        i.nextElementSibling.textContent = String(Number(v.toFixed(2))).replace('.', ',') + (/^[a-z]/.test(u) ? ' ' : '') + u;
      });
    }
    painel = { el: el, pintar: pintar };
    ins.forEach(function (i) {
      i.addEventListener('input', function () {
        var o = {}; o[i.dataset.p] = i.type === 'checkbox' ? i.checked : i.value;
        definir(o); pintar(); gravar('props', JSON.stringify(cfg));
        if (i.dataset.p === 'som' && cfg.som) bipe(440, 880, 0.15, 'triangle', 0.1);
      });
    });
    el.querySelector('button').addEventListener('click', function () { definir(PADRAO); pintar(); gravar('props', JSON.stringify(cfg)); });
    pintar();
  };

  window.asteroidesprops = function (fora) {
    var v = vista(), estreita = v.W < 760;
    var w = Math.min(350, v.W - 24) / v.z, h = Math.min(560, v.H - (estreita ? 260 : 110)) / v.z;
    var x = v.x + v.w - w - (estreita ? 12 : 84) / v.z, y = v.y + 24 / v.z;
    if (fora && estreita) x = v.x + v.w + 40 / v.z; // tela pequena: nasce ao lado, sem cobrir a nave
    if (window.exist(TITULO_PROPS)) { window.setPosition(TITULO_PROPS, null, null, x, y); return; }
    var win = window.run(TITULO_PROPS, 'appasteroidesprops', {}, w, h, x, y);
    win._minW = 260; win._minH = 160;
    return win;
  };

  window.asteroides = function (props) {
    if (props) { definir(props); if (painel && painel.el.isConnected) painel.pintar(); }
    if (J) return;
    var v = vista(), vp = document.getElementById('viewport'), cv = document.createElement('canvas');
    cv.id = 'asteroidesLayer'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    vp.insertBefore(cv, document.getElementById('canvas')); // antes do #canvas: fica por baixo de todas as janelas
    J = { cv: cv, ctx: cv.getContext('2d'), nave: null, asts: [], tiros: [], parts: [], disco: null, proxDisco: cfg.discocada * 0.6,
      pontos: 0, vidas: 3, recorde: +ler('recorde') || 0, piloto: false, pausa: false, fim: false, fimEm: 0, t: 0, acum: 0, n: 0, antes: performance.now(), cores: cores() };
    J.nave = novaNave(v.x + v.w / 2, v.y + v.h * 0.42);
    semear();

    if (window.miniMapLayers) window.miniMapLayers.push(camadaMapa);
    if (window.miniMap && !document.getElementById('miniMap')) window.miniMap(v.W < 760 ? 'top left' : 'bottom left');

    if (!window.exist(TITULO_PROPS)) window.asteroidesprops(true);
    var estreita = v.W < 760, w = estreita ? v.W - 76 : 380, h = 200; // tela pequena: deixa livre a coluna do zoom
    window.run(TITULO, 'appasteroides', {}, w / v.z, h / v.z);
    window.widget(TITULO, w, h, estreita ? 12 : Math.round((v.W - w) / 2), v.H - h - (v.W < 760 ? 74 : 78));

    window.addEventListener('keydown', aoApertar, true);
    window.addEventListener('keyup', aoSoltar, true);
    window.addEventListener('blur', soltarTudo);
    window.addEventListener('pointerdown', foraDosControles, true);
    J.raf = requestAnimationFrame(quadro);
  };

  window.noasteroides = function () {
    if (!J) return;
    if (J.gravarRecorde) gravar('recorde', J.recorde);
    cancelAnimationFrame(J.raf); motor(false); J.cv.remove(); J = null; soltarTudo();
    window.removeEventListener('keydown', aoApertar, true);
    window.removeEventListener('keyup', aoSoltar, true);
    window.removeEventListener('blur', soltarTudo);
    window.removeEventListener('pointerdown', foraDosControles, true);
    var L = window.miniMapLayers, i = L ? L.indexOf(camadaMapa) : -1;
    if (i >= 0) L.splice(i, 1);
    controles = null;
    [TITULO, TITULO_PROPS].forEach(function (t) { if (window.exist(t)) window.remove(t); });
  };
  window.asteroides._estado = function () { return J; }; // para inspecionar ou testar pelo console
})();