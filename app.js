'use strict';
// Estado, pipeline, interface e exportação.

const { gl, glc, tela, c2d, textura, sobe, alvo, passe, desfoca, MAX } = Motor;
const $ = i => document.getElementById(i);
const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...filhos.filter(x => x != null)); return e; };
const achata = l => l.flatMap(g => g[1]);
const TODOS_F = achata(FILTROS), TODOS_E = achata(EFEITOS);
const clone = o => JSON.parse(JSON.stringify(o));

// base/colagem/carrossel mudam a imagem de origem (aplicaBase); mascara = pinceladas da edição seletiva
const NOVO = () => ({ aj: {}, hsl: HSL_CORES.map(() => [0, 0, 0]), bel: {}, cabelo: { i: 0, f: 60 }, tomPele: { i: 0, f: 75 }, olhoCor: { i: 0, f: 60 }, filtro: null, efeito: null, textura: null, intro: '',
 mascara: { filtro: [], efeito: [] }, base: null, colagem: null, carrossel: null,
 geo: { rot: 0, espelho: false, angulo: 0, formato: 'livre', cx: 0, cy: 0 }, camadas: [], remendos: [], video: { ini: 0, fim: 1, vel: 1, vol: 100 } });

let S = NOVO();
let M = null;          // mídia: {video, el, W, H, nome, exif, file, original, versao}
let hist = [], refaz = [];
const imagens = new Map(); // imagens usadas em camadas
let sel = -1;          // camada selecionada
let ferramenta = null, subaba = 0, segurando = false, pincel = null, pincelTam = 40, ocupado = false, cancelado = false;
// trava a interface enquanto salva; o evento 'revela:ocupado' avisa a tela
function ocupa(on) {
 ocupado = on; if (on) cancelado = false;
 for (const e of document.querySelectorAll('#inicio, header, aside, #faixaVideo, #previa')) e.inert = on;
 $('cancela').hidden = !on; document.dispatchEvent(new CustomEvent('revela:ocupado', { detail: on }));
 if (!on) pinta();
}
function cancela() { if (ocupado) cancelado = true; }
const confereCancelado = () => { if (cancelado) throw Error('Cancelado'); };

// ---------- avisos ----------
let some;
function aviso(t, erro) { const m = $('msg'); m.textContent = t; m.className = erro ? 'erro' : ''; clearTimeout(some); if (!erro && !t.endsWith('…')) some = setTimeout(() => m.textContent = '', 3500); }

// ---------- geometria ----------
function medidas(G, W, H) {
 const RW = G.rot % 2 ? H : W, RH = G.rot % 2 ? W : H;
 const r = (FORMATOS.find(f => f[0] === G.formato) || FORMATOS[0])[2];
 let CW = RW, CH = RH;
 if (r) { if (RW / RH > r) CW = Math.round(RH * r); else CH = Math.round(RW / r); }
 return { RW, RH, CW, CH };
}
// devolve função px da saída (w x h) -> px da origem (afim)
function mapeia(G, W, H, w, h) {
 const { RW, RH, CW, CH } = medidas(G, W, H);
 const a = G.angulo * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
 const z = Math.max(cs + Math.abs(sn) * CH / CW, cs + Math.abs(sn) * CW / CH);
 // origem em pixel inteiro: recorte sem reamostrar
 const sobraX = (RW - CW) / 2, sobraY = (RH - CH) / 2, ox = Math.round(sobraX * (1 + G.cx)) - sobraX, oy = Math.round(sobraY * (1 + G.cy)) - sobraY;
 const k = G.rot * Math.PI / 2, kc = Math.round(Math.cos(k)), ks = Math.round(Math.sin(k));
 return (x, y) => {
  let px = (x / w - .5) * CW, py = (y / h - .5) * CH;
  [px, py] = [(px * cs + py * sn) / z + ox, (-px * sn + py * cs) / z + oy];
  if (G.espelho) px = -px;
  return [px * kc + py * ks + W / 2, -px * ks + py * kc + H / 2];
 };
}
function matriz(G, W, H, w, h) {
 const f = mapeia(G, W, H, w, h), o = f(0, 0), x = f(1, 0), y = f(0, 1);
 return [x[0] - o[0], x[1] - o[1], 0, y[0] - o[0], y[1] - o[1], 0, o[0], o[1], 1];
}
function saida(lado) {
 const { CW, CH } = medidas(S.geo, M.W, M.H), k = Math.min(1, lado / Math.max(CW, CH));
 // vídeo precisa de lados pares
 const p = n => M.video ? Math.max(2, Math.round(n * k / 2) * 2) : Math.max(1, Math.round(n * k));
 return [p(CW), p(CH)];
}

// ---------- detecção (MediaPipe, roda no aparelho; só o programa é baixado) ----------
const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21', MODELOS = 'https://storage.googleapis.com/mediapipe-models/';
let visao;
const carregaVisao = () => visao ??= import(V + '/vision_bundle.mjs').then(async m => ({ m, fs: await m.FilesetResolver.forVisionTasks(V + '/wasm') })).catch(e => { visao = null; throw e; });
const detectores = {};
const detector = nome => detectores[nome] ??= carregaVisao().then(({ m, fs }) => {
 if (nome === 'rosto') return m.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODELOS + 'face_landmarker/face_landmarker/float16/latest/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 4 });
 const url = nome === 'pessoa' ? 'image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite' : 'image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite';
 return m.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: MODELOS + url }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
}).catch(e => { console.warn(nome, e); detectores[nome] = null; return null; });

const cache = {};      // nome -> {chave, dado}
const chaveGeo = () => M.versao + JSON.stringify(S.geo);
function detectado(nome) {
 if (M.video) return null;
 const ch = chaveGeo(), c = cache[nome];
 if (c?.chave === ch && !(c.falhou && Date.now() - c.falhou > 15000)) return c.dado;
 cache[nome] = { chave: ch, dado: null };
 aviso(nome === 'rosto' ? 'Procurando rostos…' : 'Analisando a foto…');
 const falha = () => { if (cache[nome]?.chave === ch) cache[nome].falhou = Date.now(); aviso('Não consegui baixar o detector. Confira a internet.', true); };
 (async () => {
  const d = await detector(nome);
  if (!d) return falha();
  if (cache[nome]?.chave !== ch || chaveGeo() !== ch) { if (cache[nome]?.chave === ch) delete cache[nome]; return; }
  const [w, h] = saida(768), c = recorteSimples(w, h);
  let dado;
  if (nome === 'rosto') {
   dado = d.detect(c).faceLandmarks || [];
   aviso(dado.length ? '' : 'Nenhum rosto encontrado nesta foto.');
  } else {
   const r = d.segment(c), m = r.confidenceMasks[nome === 'pessoa' ? 0 : 1], a = m.getAsFloat32Array();
   const k = tela(m.width, m.height), x = c2d(k), id = x.createImageData(m.width, m.height);
   for (let i = 0; i < a.length; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = a[i] * 255; id.data[i * 4 + 3] = 255; }
   x.putImageData(id, 0, 0); r.close(); dado = textura(k); aviso('');
  }
  cache[nome].dado = dado; pinta();
 })().catch(e => { console.warn(nome, e); falha(); });
 return null;
}
// foto: a prévia usa uma cópia reduzida (M.prev); a exportação sobe a foto no tamanho do arquivo
let tFonte, fonteEnviada, tCheia;
function enviaFonte(cheia) {
 if (cheia && !M.video) {
  if (!tCheia) {
   tCheia = textura(M.el);
   for (const p of M.remendados || []) gl.texSubImage2D(gl.TEXTURE_2D, 0, p.x, p.y, gl.RGBA, gl.UNSIGNED_BYTE, p.c);
  }
  return tCheia;
 }
 tFonte ??= textura();
 if (M.video) { if (M.el.readyState >= 2) sobe(tFonte, M.el); }
 else if (fonteEnviada !== M.versao) { sobe(tFonte, M.prev); fonteEnviada = M.versao; }
 return tFonte;
}
function soltaCheia() { if (tCheia) gl.deleteTexture(tCheia); tCheia = null; Motor.libera(); glc.width = glc.height = 1; }
// só o recorte, sem efeitos (para os detectores)
function recorteSimples(w, h) {
 const t = enviaFonte(); glc.width = w; glc.height = h;
 passe('geo', null, w, h, { uT: t }, { uMat: matriz(S.geo, M.W, M.H, w, h), uSrc: [M.W, M.H] });
 const c = tela(w, h); c2d(c).drawImage(glc, 0, 0); return c;
}

// ---------- rosto: máscara e deformações ----------
const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const OLHO_E = [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246], OLHO_D = [362,382,381,380,374,373,390,249,263,466,388,387,386,385,384,398];
const BOCA_FORA = [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185], BOCA_DENTRO = [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191];
let tMascara, chaveMascara;
function mascaraRosto(rostos, w, h) {
 const ch = chaveGeo() + w;
 tMascara ??= textura();
 if (chaveMascara === ch) return tMascara;
 chaveMascara = ch;
 w = Math.round(w / 3); h = Math.round(h / 3);
 const c = tela(w, h), x = c2d(c);
 x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
 x.globalCompositeOperation = 'lighter';
 for (const P of rostos) {
  const forma = (ids, cor, borda) => { x.filter = `blur(${borda}px)`; x.fillStyle = cor; x.beginPath(); ids.forEach((i, n) => x[n ? 'lineTo' : 'moveTo'](P[i].x * w, P[i].y * h)); x.closePath(); x.fill(); };
  const t = Math.hypot((P[454].x - P[234].x) * w, (P[454].y - P[234].y) * h);
  forma(OVAL, '#f00', t * .04);
  x.globalCompositeOperation = 'source-over';
  for (const o of [OLHO_E, OLHO_D]) forma(o, '#000', t * .02);
  forma(BOCA_FORA, '#000', t * .015);
  x.globalCompositeOperation = 'lighter';
  for (const o of [OLHO_E, OLHO_D]) forma(o, '#0f0', t * .008);
  forma(BOCA_DENTRO, '#00f', t * .006);
 }
 x.filter = 'none';
 return sobe(tMascara, c);
}
function deformacoes(rostos, w, h) {
 const b = k => (S.bel[k] || 0) / 100, D = [], E = [];
 for (const P of rostos) {
  const p = i => [P[i].x * w, P[i].y * h];
  const meio = (a, c) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
  const t = dist(p(234), p(454)), centro = p(1);
  const dx = [(P[454].x - P[234].x) * w / t, (P[454].y - P[234].y) * h / t]; // eixo horizontal do rosto
  const por = (c, r, esc, mx = 0, my = 0) => { if ((esc || mx || my) && D.length < 56) { D.push(c[0], c[1], r, esc); E.push(mx * dx[0] - my * dx[1], mx * dx[1] + my * dx[0]); } };
  // olhos
  const oe = meio(p(33), p(133)), od = meio(p(362), p(263));
  por(oe, t * .17, b('olhos') * .28, -b('olhosDist') * t * .035); por(od, t * .17, b('olhos') * .28, b('olhosDist') * t * .035);
  // mandíbula e bochechas: empurra para dentro
  por(p(172), t * .36, 0, b('largura') * t * .06); por(p(397), t * .36, 0, -b('largura') * t * .06);
  por(p(50), t * .28, 0, b('bochecha') * t * .045); por(p(280), t * .28, 0, -b('bochecha') * t * .045);
  por(p(152), t * .3, 0, 0, b('queixo') * t * .06);
  // nariz
  por(p(129), t * .13, 0, -b('nariz') * t * .03); por(p(358), t * .13, 0, b('nariz') * t * .03);
  por(centro, t * .17, 0, 0, -b('narizAlto') * t * .045);
  // boca
  por(meio(p(13), p(14)), t * .24, b('labios') * .22);
  por(p(61), t * .15, 0, -b('bocaLarg') * t * .03); por(p(291), t * .15, 0, b('bocaLarg') * t * .03);
 }
 return { D, E };
}

// íris (pontos 468-477 do detector), recortada pela abertura do olho
let tIris, chaveIris;
function mascaraIris(rostos, w, h) {
 const ch = chaveGeo() + w;
 tIris ??= textura();
 if (chaveIris === ch) return tIris;
 chaveIris = ch;
 w = Math.round(w / 2); h = Math.round(h / 2);
 const c = tela(w, h), x = c2d(c);
 x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
 for (const P of rostos) if (P.length > 473) for (const [olho, i] of [[OLHO_E, 468], [OLHO_D, 473]]) {
  x.save(); x.beginPath(); olho.forEach((j, n) => x[n ? 'lineTo' : 'moveTo'](P[j].x * w, P[j].y * h)); x.closePath(); x.clip();
  const r = Math.hypot((P[i + 1].x - P[i].x) * w, (P[i + 1].y - P[i].y) * h), g = x.createRadialGradient(P[i].x * w, P[i].y * h, r * .7, P[i].x * w, P[i].y * h, r * 1.1);
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore();
 }
 return sobe(tIris, c);
}

// ---------- edição seletiva ----------
// traços em coordenadas da imagem de origem (0..1), para sobreviver a recorte e giro
function traco(campo, pontos, { raio = .05, apaga = true, dureza = .5, forca = 1 } = {}) {
 const [w, h] = saida(LADO_PREVIA), f = mapeia(S.geo, M.W, M.H, w, h), o = f(0, 0), u = f(1, 0), k = Math.hypot(u[0] - o[0], u[1] - o[1]);
 S.mascara = { ...S.mascara, [campo]: [...S.mascara[campo], { p: pontos.map(([a, b]) => { const q = f(a * w, b * h); return [q[0] / M.W, q[1] / M.H]; }), r: raio * w * k / M.W, apaga, dureza, forca }] };
 marca(); pinta();
}
const tSeletiva = {};
function mascaraSeletiva(campo, tracos, G, w, h) {
 const t = tSeletiva[campo] ??= { t: textura() }, ch = JSON.stringify([tracos, G, M.versao, w]);
 if (t.ch === ch) return t.t;
 t.ch = ch;
 const red = Math.min(.5, 2048 / Math.max(w, h)), mw = Math.max(2, Math.round(w * red)), mh = Math.max(2, Math.round(h * red)), c = tela(mw, mh), x = c2d(c);
 x.fillStyle = '#fff'; x.fillRect(0, 0, mw, mh);
 const f = mapeia(G, M.W, M.H, mw, mh), o = f(0, 0), a = f(1, 0), b = f(0, 1);
 const inv = new DOMMatrix([a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]]).inverse(), esc = Math.hypot(inv.a, inv.b);
 x.lineCap = x.lineJoin = 'round';
 for (const s of tracos) {
  // borda macia por sombra deslocada: o Safari não tem ctx.filter
  x.setTransform(new DOMMatrix([1, 0, 0, 1, -1e4, 0]).multiply(inv));
  x.shadowOffsetX = 1e4; x.shadowColor = x.strokeStyle = s.apaga ? '#000' : '#fff'; x.shadowBlur = (1 - s.dureza) * s.r * M.W * esc; x.globalAlpha = s.forca;
  x.lineWidth = 2 * s.r * M.W * (1 - (1 - s.dureza) * .4);
  x.beginPath(); s.p.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * M.W, p[1] * M.H)); if (s.p.length === 1) x.lineTo(s.p[0][0] * M.W + .1, s.p[0][1] * M.H); x.stroke();
 }
 sobe(t.t, c); return t.t;
}

// ---------- texturas geradas ----------
const texturas = {};
function sorteio(n) { return () => (n = (n * 16807) % 2147483647) / 2147483647; }
function texturaPronta(id) {
 if (texturas[id]) return texturas[id];
 const L = 1280, c = tela(L, L), x = c2d(c), r = sorteio(id.length * 7919 + 13);
 x.fillStyle = id === 'papel' ? '#f3ead9' : '#000'; x.fillRect(0, 0, L, L);
 const bola = (cx, cy, raio, cor) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, raio); g.addColorStop(0, cor); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(cx - raio, cy - raio, raio * 2, raio * 2); };
 const risco = (n, esp, cor, comp) => { x.strokeStyle = cor; for (let i = 0; i < n; i++) { const px = r() * L, py = r() * L; x.lineWidth = esp * r() + .4; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + (r() - .5) * 40, py + comp / 2, px + (r() - .5) * 60, py + comp * r()); x.stroke(); } };
 const pontos = (n, raio, cor) => { x.fillStyle = cor; for (let i = 0; i < n; i++) { x.beginPath(); x.arc(r() * L, r() * L, raio * r() * r() + .3, 0, 7); x.fill(); } };
 if (id === 'poeira') { pontos(900, 5, '#fff'); risco(30, 1.5, '#fff9', 60); }
 if (id === 'riscos') { risco(90, 2, '#fff8', 700); risco(200, 1, '#fff5', 90); }
 if (id === 'papel') { pontos(26000, 2.4, '#7a5a3822'); risco(900, 1, '#8a6a4422', 24); for (let i = 0; i < 14; i++) bola(r() * L, r() * L, 100 + r() * 300, '#c9a87522'); }
 if (id === 'flare') { x.globalCompositeOperation = 'lighter'; bola(L * .82, L * .16, L * .5, '#ff9a3caa'); bola(L * .82, L * .16, L * .12, '#fff6'); for (let i = 1; i < 7; i++) bola(L * (.82 - i * .11), L * (.16 + i * .11), 20 + r() * 80, ['#7ab8ff55', '#ffd27a66', '#ff7ab055'][i % 3]); }
 if (id === 'luz') { x.globalCompositeOperation = 'lighter'; bola(L, L * .35, L * .7, '#ff4d10dd'); bola(L * .92, L * .75, L * .45, '#ffb02aaa'); bola(0, L * .1, L * .45, '#d0104488'); }
 if (id === 'chuvisco') { for (let i = 0; i < 60000; i++) { const v = r() * 90 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(r() * L, r() * L, 3, 2); } }
 if (id === 'bokeh') { x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 70; i++) bola(r() * L, r() * L, 18 + r() * 90, ['#ffb35c66', '#7ab8ff55', '#ff6fae55', '#ffe9a866'][i % 4]); }
 if (id === 'vcr') { for (let y = 0; y < L; y += 6) { x.fillStyle = r() > .93 ? '#ffffff55' : '#ffffff12'; x.fillRect(0, y, L, 2); } for (let i = 0; i < 5; i++) { x.fillStyle = ['#ff004033', '#00d0ff33'][i % 2]; x.fillRect(0, r() * L, L, 10 + r() * 40); } }
 if (id === 'gotas') { for (let i = 0; i < 420; i++) { const px = r() * L, py = r() * L, raio = 3 + 22 * r() * r(); bola(px, py, raio, '#ffffff38'); bola(px - raio * .3, py - raio * .3, raio * .35, '#ffffffdd'); } }
 if (id === 'pontos') { x.fillStyle = '#555'; for (let y = 0; y < L; y += 14) for (let px = (y / 14 % 2) * 7; px < L; px += 14) { x.beginPath(); x.arc(px, y, 2.6, 0, 7); x.fill(); } }
 if (id === 'moldura') { x.fillStyle = '#e8e4da'; for (let y = 20; y < L; y += 90) for (const px of [18, L - 58]) x.fillRect(px, y, 40, 54); x.fillRect(90, 0, 4, L); x.fillRect(L - 94, 0, 4, L); }
 if (id === 'dobras') { for (let i = 0; i < 7; i++) { x.save(); x.translate(r() * L, r() * L); x.rotate(r() * 3.14); const g = x.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, 'transparent'); g.addColorStop(.5, '#fff6'); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(-L, -14, L * 2, 28); x.restore(); } pontos(400, 3, '#fff8'); }
 return texturas[id] = textura(c);
}

// ---------- camadas (texto, adesivos, imagens, carimbos) ----------
let tCamada;
function medeCamada(k, w, h) {
 const u = Math.min(w, h);
 if (k.tipo === 'texto') {
  const e = TEXTOS.find(t => t.id === k.estilo) || TEXTOS[0], tam = u * .11 * k.s, linhas = (e.cx ? k.texto.toUpperCase() : k.texto).split('\n');
  const x = c2d(tMedida); x.font = `${e.italico ? 'italic ' : ''}${e.peso} ${tam}px ${e.fonte}`; x.letterSpacing = (k.espaco || 0) * tam / 100 + 'px';
  return { e, tam, linhas, larg: Math.max(1, ...linhas.map(l => x.measureText(l).width)), alt: linhas.length * tam * (k.entre || 1.15) };
 }
 if (k.tipo === 'emoji') return { tam: u * .2 * k.s, larg: u * .22 * k.s, alt: u * .22 * k.s };
 const i = imagens.get(k.img), larg = u * .6 * k.s;
 return { i, larg, alt: i ? larg * i.height / i.width : larg };
}
const tMedida = tela(1, 1);
function desenhaCamada(x, k, w, h) {
 const m = medeCamada(k, w, h);
 x.save(); x.translate(k.x * w, k.y * h); x.rotate(k.rot * Math.PI / 180); x.globalAlpha = k.alfa ?? 1;
 if (k.tipo === 'img') { if (m.i) x.drawImage(m.i, -m.larg / 2, -m.alt / 2, m.larg, m.alt); }
 else if (k.tipo === 'emoji') { x.font = `${m.tam}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k.texto, 0, 0); }
 else {
  const { e, tam, linhas } = m, alt = tam * (k.entre || 1.15), al = k.alinha || 'center';
  x.font = `${e.italico ? 'italic ' : ''}${e.peso} ${tam}px ${e.fonte}`; x.letterSpacing = (k.espaco || 0) * tam / 100 + 'px'; x.textAlign = al; x.textBaseline = 'middle';
  const px = al === 'left' ? -m.larg / 2 : al === 'right' ? m.larg / 2 : 0;
  linhas.forEach((l, i) => {
   const py = (i - (linhas.length - 1) / 2) * alt;
   if (e.caixa) { const lw = x.measureText(l).width, ex = al === 'left' ? px : al === 'right' ? px - lw : -lw / 2; x.fillStyle = e.caixa !== 1 ? e.caixa : k.cor === '#000000' ? '#fff' : '#000b'; x.fillRect(ex - tam * .25, py - alt / 2, lw + tam * .5, alt); }
   if (e.sombra) { x.shadowColor = '#0009'; x.shadowBlur = tam * .15; x.shadowOffsetY = tam * .05; }
   const cor = typeof e.caixa === 'string' && k.cor === '#ffffff' ? '#141414' : k.cor; // branco sumiria no fundo claro
   if (e.eco) { x.fillStyle = k.cor === '#ff3d71' ? '#35d0ff' : '#ff3d71'; x.fillText(l, px + tam * .08, py + tam * .08); }
   if (e.neon) { x.shadowColor = cor; x.shadowBlur = tam * .35; x.fillStyle = cor; x.fillText(l, px, py); x.fillText(l, px, py); x.fillStyle = '#fff'; x.fillText(l, px, py); }
   else if (e.contorno === 1) { x.lineWidth = tam * .035; x.strokeStyle = cor; x.strokeText(l, px, py); }
   else { if (e.contorno === 2) { x.lineJoin = 'round'; x.lineWidth = tam * .14; x.strokeStyle = cor === '#000000' ? '#fff' : '#000'; x.strokeText(l, px, py); } x.fillStyle = cor; x.fillText(l, px, py); }
  });
 }
 x.restore();
}
function carimbo(x, w, h, tipo, t) {
 const u = Math.min(w, h), z = n => String(n).padStart(2, '0'), d = M.data, mono = 'px Menlo,Consolas,monospace';
 x.save(); x.shadowColor = '#000a'; x.shadowBlur = u * .012; x.fillStyle = '#f4f4f4'; x.font = `700 ${u * .042}${mono}`; x.textBaseline = 'alphabetic';
 if (tipo === 'data') { x.fillStyle = '#ffa640'; x.textAlign = 'right'; x.shadowColor = '#ff4a00'; x.fillText(`'${z(d.getFullYear() % 100)} ${z(d.getMonth() + 1)} ${z(d.getDate())}`, w - u * .05, h - u * .05); }
 if (tipo === 'vhs') { x.fillText('PLAY ►', u * .05, u * .085); x.fillText(`${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}`, u * .05, h - u * .05); }
 if (tipo === 'rec') { x.fillText('REC', u * .11, u * .085); x.fillStyle = '#ff3b30'; x.beginPath(); x.arc(u * .07, u * .07, u * .018, 0, 7); x.fill(); x.fillStyle = '#f4f4f4'; x.textAlign = 'right'; x.fillText(`00:${z(t / 60 | 0)}:${z(t % 60 | 0)}`, w - u * .05, h - u * .05); }
 x.restore();
}

// ---------- pipeline ----------
const temValor = (o, ids) => ids.some(k => o[k]);
const hexRGB = c => [1, 3, 5].map(i => parseInt((c || '#000000').substr(i, 2), 16) / 255);
// camadas numa textura do tamanho da saída, desenhadas em faixas: o canvas do iPhone não aceita a foto inteira
function sobeCamadas(E, fx, w, h, tempo) {
 tCamada ??= textura();
 const faixa = Math.min(h, 2048), c = tela(w, faixa), x = c2d(c);
 gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCamada);
 gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
 for (let y = 0; y < h; y += faixa) {
  c.height = Math.min(faixa, h - y);
  x.translate(0, -y);
  if (fx?.moldura) { const m = Math.min(w, h) * .05; x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, w, m); x.fillRect(0, 0, m, h); x.fillRect(w - m, 0, m, h); x.fillRect(0, h - m * 3.6, w, m * 3.6); }
  if (fx?.carimbo) carimbo(x, w, h, fx.carimbo, tempo);
  for (const k of E.camadas) desenhaCamada(x, k, w, h);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, c);
 }
 return tCamada;
}
// Ordem igual à do original: beleza 100, ajustes 200, filtro 300, olho de peixe 390, efeito 400, textos 500,
// vinheta/névoa/glow/aberração/RGB 750, grão/poeira 755.
// cheia: lê a foto na resolução do arquivo e devolve o alvo pronto para ler (exportação)
function renderiza(E, w, h, { tempo = 0, intro = 0, detectar = true, cheia = false } = {}) {
 const fonte = enviaFonte(cheia), suf = w < 400 ? 'm' : '';
 const a = alvo('p0' + suf, w, h), b = alvo('p1' + suf, w, h);
 let cur = a;
 const roda = (nome, tex, uni) => { const d = cur === a ? b : a; passe(nome, d, w, h, { uT: cur.t, ...tex }, uni); cur = d; };
 const borra = (raio, n) => desfoca(cur.t, w, h, raio * Math.min(w, h) / 1080, n + suf);
 passe('geo', a, w, h, { uT: fonte }, { uMat: matriz(E.geo, M.W, M.H, w, h), uSrc: [M.W, M.H] });

 const v = (o, k) => (o[k] || 0) / 100, A = k => v(E.aj, k), B = k => v(E.bel, k);
 // beleza (100)
 const tomPele = E.tomPele?.i || 0, olho = E.olhoCor?.i || 0;
 const pixel = temValor(E.bel, ['suave', 'tom', 'dentes', 'olhosDet', 'retoque']) || tomPele || olho;
 const forma = temValor(E.bel, ['largura', 'bochecha', 'queixo', 'olhos', 'olhosDist', 'nariz', 'narizAlto', 'labios', 'bocaLarg']);
 const rostos = detectar && (pixel || forma) ? detectado('rosto') : null;
 const cabelo = detectar && E.cabelo.i ? detectado('cabelo') : null;
 if ((pixel && rostos?.length) || cabelo) {
  const mascara = rostos?.length ? mascaraRosto(rostos, w, h) : null, iris = olho && mascara ? mascaraIris(rostos, w, h) : null;
  const suave = borra(22, 'bel');
  roda('beleza', { uB: suave, uM: mascara || fonte, uH: cabelo || fonte, uI: iris || fonte }, {
   suave: mascara ? B('suave') : 0, tom: mascara ? B('tom') : 0, dentes: mascara ? B('dentes') : 0, olhosDet: mascara ? B('olhosDet') : 0,
   retoque: mascara ? B('retoque') : 0, retoqueDet: B('retoqueDet'), tomPele: [...hexRGB(TONS_PELE[tomPele]), mascara && tomPele ? E.tomPele.f / 100 : 0],
   olhoCor: [...hexRGB(CORES_OLHO[olho]), iris ? E.olhoCor.f / 100 : 0], cabelo: [...hexRGB(CORES_CABELO[E.cabelo.i]), cabelo ? E.cabelo.f / 100 : 0] });
 }
 if (forma && rostos?.length) {
  const { D, E: mv } = deformacoes(rostos, w, h);
  if (D.length) roda('deforma', {}, { uD: D, uE: mv, uN: D.length / 4 });
 }
 // ajustes (200)
 const neutroAj = { expo: 0, brilho: 0, contraste: 0, altas: 0, sombras: 0, preto: 0, fade: 0, satur: 0, vibra: 0, densidade: 0, temp: 0, tint: 0, pele: 0, temHSL: 0, hsl: new Array(18).fill(0) };
 const COR = ['expo', 'brilho', 'contraste', 'altas', 'sombras', 'preto', 'fade', 'satur', 'vibra', 'densidade', 'temp', 'tint', 'pele'];
 const temHSL = E.hsl.some(x => x.some(Boolean));
 if (temHSL || temValor(E.aj, COR)) roda('ajuste', {}, { ...neutroAj, ...Object.fromEntries(COR.map(k => [k, A(k)])), temHSL: temHSL ? 1 : 0, hsl: E.hsl.flat().map(x => x / 100) });
 if (A('nitidez') || A('ultra')) roda('nitido', { uB: borra(8 + 8 * A('ultra'), 'nt') }, { nitidez: A('nitidez'), ultra: A('ultra') });
 const cl = A('claridade'), mt = A('meios');
 if (cl) roda('local', { uB: borra(5.5 * Math.abs(cl), 'cl') }, { k: .67 * cl, sino: 0 });
 if (mt) roda('local', { uB: borra(mt > 0 ? 15 : 10 * -mt, 'mt') }, { k: mt > 0 ? mt * 1.2 : mt * .6, sino: 1 });
 if (A('vintage')) roda('ajuste', {}, { ...neutroAj, temp: A('vintage') * .25, fade: A('vintage') * .3 });
 if (A('neblina')) roda('neblina', { uB: borra(60, 'nb') }, { neblina: A('neblina') });
 const gauss = Math.max(A('gauss'), A('vintage') * .25);
 const semOtica = { gauss: 0, bordas: 0, zoom: 0, radial: 0, direcional: 0, fundo: 0, fisheye: 0 };
 if (gauss || temValor(E.aj, ['bordas', 'zoom', 'radial', 'direcional', 'fundo'])) {
  const pessoa = detectar && A('fundo') ? detectado('pessoa') : null;
  const bl = borra(10 + 70 * Math.max(gauss, A('bordas'), A('fundo')), 'op');
  roda('optica', { uB: bl, uM: pessoa || fonte }, { ...semOtica, gauss: Math.min(1, gauss * 2), bordas: A('bordas'), zoom: A('zoom'), radial: A('radial'), direcional: A('direcional'), fundo: pessoa ? A('fundo') : 0 });
 }
 if (temValor(E.aj, ['pushpull', 'brilhante', 'hdr', 'limpeza'])) roda('tom', { uB: borra(5, 'tc'), uM: borra(60, 'tl') }, { pushpull: A('pushpull'), brilhante: A('brilhante'), hdr: A('hdr'), limpeza: A('limpeza') });
 // filtro (300), com desfoque, grão e vinheta próprios
 // guarda a imagem antes do item e devolve onde o pincel apagou
 const antes = campo => { if (!E.mascara?.[campo]?.length) return () => {}; const g = alvo('antes' + suf, w, h); passe('copia', g, w, h, { uT: cur.t }); return () => roda('mascara', { uB: g.t, uM: mascaraSeletiva(campo, E.mascara[campo], E.geo, w, h) }); };
 const f = E.filtro && TODOS_F.find(x => x.id === E.filtro.id);
 if (f) {
  const volta = antes('filtro'), va = VARIACOES[E.filtro.v] || {}, k = E.filtro.f / 100, soma = (x, y) => x.map((n, i) => n + (y?.[i] || 0));
  // intensidade é mistura linear; desfoque e grão têm sliders próprios e não mudam com ela
  roda('cor', {}, { expo: f.expo || 0, brilho: 0, contraste: (f.con || 0) + (va.con || 0), altas: 0, sombras: 0, preto: f.preto || 0, fade: (f.fade || 0) + (va.fade || 0), satur: (f.sat ?? 1) * (va.sat ?? 1), vibra: 0, densidade: 0,
   temp: (f.temp || 0) + (va.temp || 0), tint: f.tint || 0, pele: 0, brilhante: 0, pushpull: 0, limpeza: 0, troca: f.troca || 0, temPB: f.pb ? 1 : 0, pb: f.pb || [.3, .6, .1], mistura: k,
   gam: f.gam || [1, 1, 1], sh: soma(f.sh || [0, 0, 0], va.sh), hi: f.hi || [0, 0, 0], temHSL: 0, hsl: neutroAj.hsl, centro: HSL_CORES.map(c => c[1]) });
  if (E.filtro.borrao) roda('optica', { uB: borra(26, 'fb'), uM: fonte }, { ...semOtica, bordas: E.filtro.borrao / 100 });
  if (E.filtro.grao || f.vin) roda('granula', {}, { grao: E.filtro.grao / 100, vinheta: (f.vin || 0) * k, tempo });
  volta();
 }
 if (A('fisheye')) roda('optica', { uB: fonte, uM: fonte }, { ...semOtica, fisheye: A('fisheye') }); // 390
 // efeito (400)
 const fx = E.efeito && TODOS_E.find(x => x.id === E.efeito.id);
 if (fx) {
  const q = E.efeito, volta = antes('efeito'), bl = borra(36, 'fx');
  roda('efeito', { uB: bl }, { tipo: fx.tipo, mistura: (q.op ?? 100) / 100, dose: q.f / 100, matiz: (q.matiz || 0) / 100, tempo });
  if (q.desfoque) roda('optica', { uB: borra(24, 'fxb'), uM: fonte }, { ...semOtica, gauss: q.desfoque / 100 });
  if (q.grao) roda('granula', {}, { grao: q.grao / 100, vinheta: 0, tempo });
  volta();
 }
 if (E.textura) {
  const t = E.textura;
  roda('textura', { uM: texturaPronta(t.id) }, { mistura: t.f / 100, modo: t.id === 'papel' ? 1 : 0, escala: (t.esc || 100) / 100, angulo: (t.rot || 0) * Math.PI / 180, espelho: t.esp ? 1 : 0, tinta: [...hexRGB(t.cor), t.cor ? 1 : 0] });
 }
 // textos, adesivos e imagens (500)
 if (E.camadas.length || fx?.carimbo || fx?.moldura) roda('camada', { uM: sobeCamadas(E, fx, w, h, tempo) });
 // 750 e 755; na prévia vai direto ao canvas
 const tipoIntro = intro > 0 ? INTROS.findIndex(i => i[0] === E.intro) : 0;
 const bl = A('mist') || A('glow') || tipoIntro === 4 ? borra(50, 'ac') : cur.t;
 const mudou = cur !== a || temValor(E.aj, ['vinheta', 'mist', 'glow', 'aberra', 'rgb', 'grao', 'poeira']);
 const destino = cheia ? (cur === a ? b : a) : null;
 if (!cheia) { if (glc.width !== w) glc.width = w; if (glc.height !== h) glc.height = h; }
 passe('acaba', destino, w, h, { uT: cur.t, uB: bl }, { vinheta: A('vinheta'), mist: A('mist'), glow: A('glow'), aberra: A('aberra'), rgb: A('rgb'), grao: A('grao'), poeira: A('poeira'), tempo, intro, tintro: tempo, tipoIntro,
  pontilha: mudou ? 1 : 0 }); // sem edição não há pontilhado: os pixels saem iguais aos do arquivo
 return destino || glc;
}

// ---------- prévia ----------
const LADO_PREVIA = 1280;
let pedido = 0;
function pinta() { if (!pedido && M && !ocupado) pedido = requestAnimationFrame(pintaJa); }
function estadoVisivel() { return segurando ? { ...NOVO(), geo: S.geo } : S; }
let introDe = 0; // foto: início da prévia da intro
function tocaIntro() { introDe = performance.now(); pinta(); }
function pintaJa() {
 pedido = 0; if (!M || ocupado) return;
 aplicaBase();
 const [w, h] = saida(LADO_PREVIA), E = estadoVisivel();
 let tempo = 0, intro = 0;
 if (M.video) { tempo = M.el.currentTime; const t = (tempo - E.video.ini * M.dur) / E.video.vel; if (E.intro && !M.el.paused) intro = Math.max(0, 1 - t / 1.2); }
 else if (introDe) { tempo = (performance.now() - introDe) / 1000; intro = E.intro ? Math.max(0, 1 - tempo / 1.2) : 0; if (intro) pinta(); else introDe = 0; }
 const g = renderiza(E, w, h, { tempo, intro });
 const v = $('previa'); v.width = w; v.height = h; const x = c2d(v); x.drawImage(g, 0, 0);
 if (sel >= 0 && S.camadas[sel] && !segurando) {
  const k = S.camadas[sel], m = medeCamada(k, w, h);
  x.save(); x.translate(k.x * w, k.y * h); x.rotate(k.rot * Math.PI / 180); x.setLineDash([8, 6]); x.lineWidth = Math.max(1.5, w / 500); x.strokeStyle = '#fff'; x.strokeRect(-m.larg / 2 - 8, -m.alt / 2 - 8, m.larg + 16, m.alt + 16); x.restore();
 }
 if (S.carrossel) { x.save(); x.setLineDash([10, 8]); x.lineWidth = 2; x.strokeStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = 3; for (let i = 1; i < S.carrossel.n; i++) { x.beginPath(); x.moveTo(w * i / S.carrossel.n, 0); x.lineTo(w * i / S.carrossel.n, h); x.stroke(); } x.restore(); }
 if (pincel?.pontos.length) { x.strokeStyle = '#ff5a5a99'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = pincel.raio * 2 * w; x.beginPath(); pincel.pontos.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * w, p[1] * h)); if (pincel.pontos.length === 1) x.lineTo(pincel.pontos[0][0] * w + .1, pincel.pontos[0][1] * h); x.stroke(); }
}
// efeitos animados e vídeo tocando
(function anima() {
 if (M && !ocupado) {
  if (M.video && !M.el.paused) { const fim = S.video.fim * M.dur; if (M.el.currentTime >= fim - .03 || M.el.ended) { M.el.currentTime = S.video.ini * M.dur; M.el.play(); } pinta(); $('tempo').value = M.el.currentTime / M.dur; }
 }
 requestAnimationFrame(anima);
})();

// ---------- remover (preenche a área pintada com textura vizinha) ----------
function remenda(c, { pontos, raio }) {
 const xs = pontos.map(p => p[0]), ys = pontos.map(p => p[1]), R = Math.max(3, raio), m = Math.ceil(R * 1.6);
 const x0 = Math.max(0, Math.floor(Math.min(...xs) - m)), y0 = Math.max(0, Math.floor(Math.min(...ys) - m));
 const W = Math.min(c.width, Math.ceil(Math.max(...xs) + m)) - x0, H = Math.min(c.height, Math.ceil(Math.max(...ys) + m)) - y0;
 if (W < 2 || H < 2) return;
 const mk = tela(W, H), mx = mk.getContext('2d', { willReadFrequently: true });
 const traco = larg => { mx.clearRect(0, 0, W, H); mx.lineCap = mx.lineJoin = 'round'; mx.strokeStyle = '#000'; mx.lineWidth = larg; mx.beginPath(); pontos.forEach((p, i) => mx[i ? 'lineTo' : 'moveTo'](p[0] - x0, p[1] - y0)); if (pontos.length === 1) mx.lineTo(pontos[0][0] - x0 + .1, pontos[0][1] - y0); mx.stroke(); return mx.getImageData(0, 0, W, H).data; };
 const dentro = traco(R * 2), fora = traco(R * 2 + Math.max(6, R * .5));
 const x = c2d(c, { willReadFrequently: true }), img = x.getImageData(x0, y0, W, H), d = img.data, orig = d.slice();
 const passo = Math.max(1, Math.round(R / 14)), anel = [];
 for (let j = 0; j < H; j += passo) for (let i = 0; i < W; i += passo) { const k = (j * W + i) * 4 + 3; if (fora[k] > 128 && dentro[k] <= 128) anel.push(i, j); }
 // área total da foto como fonte: procura o deslocamento cuja borda mais combina
 const todo = c2d(c).getImageData(0, 0, c.width, c.height).data, sob = (i, j) => i >= 0 && j >= 0 && i < W && j < H && dentro[(j * W + i) * 4 + 3] > 8;
 let melhor = null;
 for (let dist = 1; dist <= 3; dist += .5) for (let a = 0; a < 16; a++) {
  const ang = a * Math.PI / 8, mxs = Math.max(...xs) - Math.min(...xs) + R * 2, mys = Math.max(...ys) - Math.min(...ys) + R * 2;
  const dx = Math.round(Math.cos(ang) * mxs * dist), dy = Math.round(Math.sin(ang) * mys * dist);
  if (x0 + dx < 0 || y0 + dy < 0 || x0 + W + dx > c.width || y0 + H + dy > c.height) continue;
  let erro = 0, n = 0, dif = [0, 0, 0], ruim = false;
  for (let p = 0; p < anel.length && !ruim; p += 2) {
   const i = anel[p], j = anel[p + 1];
   if (sob(i + dx, j + dy)) { ruim = true; break; }
   const o = (j * W + i) * 4, f = ((y0 + j + dy) * c.width + x0 + i + dx) * 4;
   for (let k = 0; k < 3; k++) { const e = orig[o + k] - todo[f + k]; erro += e * e; dif[k] += e; } n++;
  }
  if (ruim || !n) continue;
  erro = erro / n - dif.reduce((s, v) => s + (v / n) ** 2, 0) + dist * 20;
  if (!melhor || erro < melhor.erro) melhor = { erro, dx, dy, dif: dif.map(v => v / n) };
 }
 const suave = traco(R * 2);
 for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const o = (j * W + i) * 4, a = suave[o + 3] / 255; if (!a) continue;
  let cor;
  if (melhor) { const f = ((y0 + j + melhor.dy) * c.width + x0 + i + melhor.dx) * 4; cor = [0, 1, 2].map(k => todo[f + k] + melhor.dif[k]); }
  else { let s = 0, r = [0, 0, 0]; for (let p = 0; p < anel.length; p += 2) { const q = 1 / (((anel[p] - i) ** 2 + (anel[p + 1] - j) ** 2) ** 2 + 1), k = (anel[p + 1] * W + anel[p]) * 4; s += q; for (let n = 0; n < 3; n++) r[n] += orig[k + n] * q; } cor = r.map(v => v / s); }
  for (let k = 0; k < 3; k++) d[o + k] = orig[o + k] * (1 - a) + cor[k] * a;
 }
 x.putImageData(img, x0, y0);
}
// ---------- imagem de origem: mesclada ou colagem, remoções e carrossel ----------
const imgBlobs = new Map(); // id -> arquivo, para guardar no aparelho
let numImagem = 0;
const idImagem = () => `i${Date.now().toString(36)}-${numImagem++}_`;
// sem redução quando cabe: usa a própria imagem decodificada
async function novaImagem(file, id = idImagem(), max = 4096) {
 const i = await imagem(file), k = Math.min(1, max / Math.max(i.width, i.height));
 let c = i;
 if (k < 1) { c = tela(Math.round(i.width * k), Math.round(i.height * k)); const x = c2d(c); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); }
 imagens.set(id, c); imgBlobs.set(id, file); return id;
}
const razao = id => (FORMATOS.find(f => f[0] === id) || [])[2] || .8;
// desenha a imagem na caixa. cheia: cobre; senão cabe inteira. x,y de -1 a 1, z = zoom
function encaixa(ctx, i, dx, dy, dw, dh, { z = 1, x = 0, y = 0 }, cheia = true) {
 const k = (cheia ? Math.max : Math.min)(dw / i.width, dh / i.height) * z;
 ctx.save(); ctx.beginPath(); ctx.rect(dx, dy, dw, dh); ctx.clip(); ctx.imageSmoothingQuality = 'high';
 ctx.drawImage(i, dx + (dw - i.width * k) / 2 * (1 + x), dy + (dh - i.height * k) / 2 * (1 + y), i.width * k, i.height * k);
 ctx.restore();
}
const modelos = C => COLAGENS[C.celulas.length];
function caixas(C, W, H) {
 const m = C.borda * W / 2700;
 return (modelos(C)[C.modelo] || modelos(C)[0]).map(([a, b, cw, ch]) => [m + a * (W - m), m + b * (H - m), cw * (W - m) - m, ch * (H - m) - m]);
}
const telas = {};
function reusa(nome, W, H, fundo) { const c = telas[nome] ??= tela(1, 1); c.width = W; c.height = H; const x = c2d(c); x.fillStyle = fundo; x.fillRect(0, 0, W, H); return c; }
function montaColagem(C) {
 const r = razao(C.prop), W = Math.round(r < 1 ? 4050 * r : 4050), H = Math.round(W / r), c = reusa('colagem', W, H, C.cor), x = c2d(c);
 caixas(C, W, H).forEach((q, n) => { const i = imagens.get(C.celulas[n].img); if (i) encaixa(x, i, ...q, C.celulas[n]); });
 return c;
}
function montaCarrossel(foto, K) {
 // slides no tamanho dos pixels da foto, no mínimo 1080; o total respeita o canvas do iPhone (16,7 MP)
 const r = razao(K.prop), lw = Math.floor(Math.min(Math.max(1080, Math.min(foto.width / K.n, foto.height * r)), Math.sqrt(16777216 * r / K.n), MAX / K.n));
 const lh = Math.round(lw / r), c = reusa('carrossel', lw * K.n, lh, K.fundo), m = K.margem || 0;
 encaixa(c2d(c), foto, m, m, c.width - 2 * m, lh - 2 * m, K, !K.inteira);
 return c;
}
// remoções calculadas numa janela ao redor de cada traço, sem precisar da foto inteira num canvas
function calculaRemendos(fonte, lista) {
 const prontos = [];
 for (const { pontos, raio } of lista) {
  const xs = pontos.map(p => p[0]), ys = pontos.map(p => p[1]), R = Math.max(3, raio);
  const mx = 3 * (Math.max(...xs) - Math.min(...xs) + R * 2) + R * 2, my = 3 * (Math.max(...ys) - Math.min(...ys) + R * 2) + R * 2;
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - mx)), y0 = Math.max(0, Math.floor(Math.min(...ys) - my));
  const w = Math.min(fonte.width, Math.ceil(Math.max(...xs) + mx)) - x0, h = Math.min(fonte.height, Math.ceil(Math.max(...ys) + my)) - y0;
  if (w < 2 || h < 2) continue;
  const c = tela(w, h), x = c2d(c, { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(fonte, x0, y0, w, h, 0, 0, w, h);
  for (const p of prontos) x.drawImage(p.c, p.x - x0, p.y - y0);
  remenda(c, { pontos: pontos.map(p => [p[0] - x0, p[1] - y0]), raio });
  prontos.push({ c, x: x0, y: y0 });
 }
 return prontos;
}
const LADO_PROXY = 2560;
function copia(fonte, remendados, max) {
 const k = Math.min(1, max / Math.max(fonte.width, fonte.height)), c = tela(Math.max(1, Math.round(fonte.width * k)), Math.max(1, Math.round(fonte.height * k))), x = c2d(c);
 x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(fonte, 0, 0, c.width, c.height);
 for (const p of remendados) x.drawImage(p.c, p.x * k, p.y * k, p.c.width * k, p.c.height * k);
 return c;
}
let baseFeita = '';
function aplicaBase() {
 if (!M || M.video) return;
 const agora = JSON.stringify([S.base, S.colagem, S.carrossel, S.remendos]);
 if (agora === baseFeita) return;
 let c = S.base ? imagens.get(S.base) : S.colagem ? montaColagem(S.colagem) : M.original;
 let remendados = calculaRemendos(c, S.remendos);
 if (S.carrossel) { c = montaCarrossel(remendados.length ? copia(c, remendados, MAX) : c, S.carrossel); remendados = []; }
 M.el = c; M.remendados = remendados; M.W = c.width; M.H = c.height; M.prev = copia(c, remendados, LADO_PROXY); M.versao++; baseFeita = agora; miniCache.clear();
}
// índice da célula da colagem no ponto (u, v) da prévia, ou -1
function celulaEm(u, v) {
 if (!S.colagem || S.base) return -1;
 const [px, py] = mapeia(S.geo, M.W, M.H, 1, 1)(u, v);
 return caixas(S.colagem, M.W, M.H).findIndex(([x, y, w, h]) => px >= x && px <= x + w && py >= y && py <= y + h);
}
async function trocaCelula(n, file) {
 try { const img = await novaImagem(file); S.colagem.celulas[n] = { img, z: 1, x: 0, y: 0 }; marca(); pinta(); }
 catch (e) { console.warn(e); aviso('Não consegui abrir esta foto.', true); }
}
// liga ou ajusta o editor de carrossel; null desliga
function modoCarrossel(op) {
 if (!M || M.video) return;
 if (op && !S.carrossel) Object.assign(S, { geo: NOVO().geo, mascara: NOVO().mascara, camadas: [] });
 S.carrossel = op && { n: 3, prop: '4:5', fundo: '#ffffff', margem: 0, inteira: false, z: 1, x: 0, y: 0, ...S.carrossel, ...op };
 if (S.carrossel) S.carrossel.n = Math.max(2, Math.min(6, S.carrossel.n));
 aplicaBase(); marca(); pinta();
}
// Mesclar: achata tudo numa imagem sem perda. Desfazer volta.
async function mescla() {
 if (!M || M.video || ocupado || S.carrossel) return;
 ocupa(true); aviso('Mesclando…');
 try {
  const r = await renderFinal(MAX), blob = await pngDe(r), id = await novaImagem(blob, idImagem(), MAX);
  confereCancelado();
  S = { ...NOVO(), base: id }; sel = -1; aplicaBase(); marca(); aviso('');
 } catch (e) { console.warn(e); aviso(cancelado ? 'Cancelado.' : 'Não mesclou: ' + e.message, true); }
 soltaCheia(); ocupa(false); painel();
}
function recomeca() { S = { ...NOVO(), ...clone(M.inicial || {}) }; sel = -1; aplicaBase(); }

// ---------- histórico e projeto guardado ----------
let ultimo = JSON.stringify(S);
function marca() {
 const agora = JSON.stringify(S);
 if (agora === ultimo) return;
 hist.push(ultimo); if (hist.length > 60) hist.shift(); refaz = []; ultimo = agora; botoesHist(); guarda();
}
function volta(de, para) { if (!de.length || ocupado) return; para.push(ultimo); ultimo = de.pop(); S = JSON.parse(ultimo); sel = -1; aplicaBase(); botoesHist(); painel(); pinta(); guarda(); }
function botoesHist() { $('desfaz').disabled = !hist.length; $('refaz').disabled = !refaz.length; }

const banco = () => new Promise((ok, no) => { const r = indexedDB.open('revela', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const disco = async (modo, fn) => { const db = await banco(); return new Promise((ok, no) => { const t = db.transaction('p', modo), r = fn(t.objectStore('p')); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = () => no(t.error); }); };
let esperaGuarda;
function guarda() {
 clearTimeout(esperaGuarda);
 if (!M?.file && !M?.colagem) return;
 // copia agora: o lote troca M e S enquanto o temporizador espera
 const file = M.file, estado = clone(S), h = hist.slice();
 esperaGuarda = setTimeout(() => {
  const usados = JSON.stringify([estado, h]), imgs = Object.fromEntries([...imgBlobs].filter(([id]) => usados.includes(id)));
  disco('readwrite', s => s.put({ file, S: estado, hist: h, imgs }, 'atual')).catch(e => console.warn(e));
 }, 600);
}

// ---------- abrir ----------
async function imagem(file) { const i = new Image(); i.src = URL.createObjectURL(file); try { await i.decode(); } finally { URL.revokeObjectURL(i.src); } return i; }
function reduz(img, max) { const k = Math.min(1, max / Math.max(img.width, img.height)), c = tela(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k))), x = c2d(c); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return c; }
// EXIF do JPG original (data, local, câmera), com rotação zerada
async function exifDe(file) {
 const b = new Uint8Array(await file.slice(0, 262144).arrayBuffer()), v = new DataView(b.buffer);
 if (b.length < 4 || v.getUint16(0) !== 0xFFD8) return null;
 for (let o = 2; o + 10 < b.length && b[o] === 0xFF && b[o + 1] !== 0xDA; o += 2 + v.getUint16(o + 2)) {
  if (b[o + 1] !== 0xE1 || v.getUint32(o + 4) !== 0x45786966) continue;
  const t = b.slice(o + 10, o + 2 + v.getUint16(o + 2)), d = new DataView(t.buffer), le = t[0] === 0x49;
  try { const i = d.getUint32(4, le), n = d.getUint16(i, le);
   for (let k = 0; k < n; k++) { const e = i + 2 + k * 12; if (d.getUint16(e, le) === 0x112) d.setUint16(e + 8, 1, le); }
   d.setUint32(i + 2 + n * 12, 0, le); return t; } catch { return null; }
 }
 return null;
}
async function comExif(blob, t) {
 if (!t) return blob;
 if (blob.type === 'image/png') return new Blob([blob.slice(0, 33), bloco('eXIf', t), blob.slice(33)], { type: blob.type });
 const h = new DataView(await blob.slice(0, 6).arrayBuffer()), p = h.getUint16(2) === 0xFFE0 ? 4 + h.getUint16(4) : 2, c = new Uint8Array(10), v = new DataView(c.buffer);
 v.setUint16(0, 0xFFE1); v.setUint16(2, t.length + 8); v.setUint32(4, 0x45786966);
 return new Blob([blob.slice(0, p), c, t, blob.slice(p)], { type: blob.type });
}
const ehVideo = f => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
async function midia(file) {
 const base = { file, nome: (file.name || 'foto').replace(/\.[^.]+$/, ''), data: new Date(file.lastModified || Date.now()), versao: Math.random() };
 if (ehVideo(file)) {
  const v = el('video', { src: URL.createObjectURL(file), playsInline: true, muted: true, preload: 'auto' });
  await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(Error('vídeo não suportado')); v.load(); });
  if (v.readyState < 2) { const carregou = new Promise(ok => v.onloadeddata = ok); await v.play().then(() => v.pause(), () => {}); if (v.readyState < 2) await carregou; }
  if (!isFinite(v.duration)) { v.currentTime = 1e7; await new Promise(ok => v.ontimeupdate = ok); v.ontimeupdate = null; v.currentTime = 0; }
  v.onseeked = () => pinta();
  return { ...base, video: true, el: v, W: v.videoWidth, H: v.videoHeight, dur: v.duration };
 }
 // a foto fica no tamanho do arquivo; só reduz se passar do limite de textura da GPU
 let c = await imagem(file);
 if (Math.max(c.width, c.height) > MAX) c = reduz(c, MAX);
 const exif = await exifDe(file);
 const q = exif && /(\d{4}):(\d\d):(\d\d) \d\d:/.exec(new TextDecoder('latin1').decode(exif));
 if (q) base.data = new Date(+q[1], q[2] - 1, +q[3]);
 return { ...base, video: false, el: c, prev: copia(c, [], LADO_PROXY), original: c, W: c.width, H: c.height, exif };
}
const midiaColagem = () => ({ file: null, colagem: true, nome: 'colagem', data: new Date(), versao: Math.random(), video: false, el: null, original: null, W: 1, H: 1, exif: null });
// guardado: projeto salvo no aparelho ({imgs, hist})
async function abre(file, estado, guardado = {}) {
 if ((!file && !estado?.colagem && !estado?.base) || ocupado) return;
 aviso('Abrindo…');
 let nova;
 try {
  for (const [id, b] of Object.entries(guardado.imgs || {})) await novaImagem(b, id, MAX);
  nova = file ? await midia(file) : midiaColagem();
 } catch (e) { console.warn(e); return aviso('Não consegui abrir este arquivo.', true); }
 if (M?.video) { M.el.pause(); URL.revokeObjectURL(M.el.src); }
 M = nova; S = { ...NOVO(), ...estado }; hist = guardado.hist || []; refaz = []; ultimo = JSON.stringify(S); sel = -1; baseFeita = ''; miniCache.clear();
 if (M.colagem) M.inicial = S.colagem ? { colagem: clone(S.colagem) } : { base: S.base }; // sem arquivo, Recomeçar volta aqui
 aplicaBase();
 document.body.classList.remove('inicio'); $('faixaVideo').hidden = !M.video; botoesHist();
 ferramenta = null; painel(); pinta(); guarda(); aviso('');
 if (M.video) $('tempo').value = 0;
}
function escolhe(aceita, varios, fim) { const i = el('input', { type: 'file', accept: aceita, multiple: varios }); i.onchange = () => fim([...i.files]); i.click(); }

// ---------- salvar ----------
const celular = matchMedia('(pointer:coarse)').matches;
const baixa = r => { const a = el('a', { href: URL.createObjectURL(r.blob), download: r.nome }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
async function entrega(rs) {
 if (!celular) { rs.forEach(baixa); return aviso(rs.length > 1 ? `${rs.length} arquivos em Downloads.` : `${rs[0].nome} em Downloads.`); }
 // o Safari só abre a janela de compartilhar a partir de um toque recente
 $('pronta').querySelector('h2').textContent = rs.length > 1 ? `${rs.length} arquivos prontos` : 'Pronto';
 $('partilha').onclick = async () => {
  const files = rs.map(r => new File([r.blob], r.nome, { type: r.blob.type }));
  if (!navigator.canShare?.({ files })) return rs.forEach(baixa);
  try { await navigator.share({ files }); $('pronta').close(); } catch (e) { if (e.name !== 'AbortError') rs.forEach(baixa); }
 };
 aviso(''); $('pronta').showModal();
}
let semDetector = false, reduzida = false; // avisos do último render
// renderiza na resolução pedida; o resultado é lido em faixas (ler), sem canvas do tamanho da foto
async function renderFinal(lado) {
 aplicaBase();
 // fonte web só carrega quando o canvas pede: espera antes de salvar (sem internet segue com a reserva)
 await Promise.allSettled(S.camadas.filter(k => k.tipo === 'texto').map(k => TEXTOS.find(t => t.id === k.estilo) || TEXTOS[0]).map(e => document.fonts.load(`${e.italico ? 'italic ' : ''}${e.peso} 40px ${e.fonte}`)));
 for (const k in cache) if (cache[k].falhou) delete cache[k]; // nova tentativa
 // garante que rosto e segmentação estejam prontos antes de salvar
 for (let i = 0; i < 300; i++) {
  confereCancelado(); renderiza(S, ...saida(512));
  if (Object.values(cache).every(c => c.chave !== chaveGeo() || c.dado || c.falhou)) break;
  await new Promise(r => setTimeout(r, 100));
 }
 semDetector = Object.values(cache).some(c => c.chave === chaveGeo() && !c.dado);
 chaveMascara = chaveIris = ''; reduzida = false;
 for (let max = lado; ; max = 4096) {
  const [w, h] = saida(max);
  while (gl.getError());
  const fim = renderiza(S, w, h, { cheia: true });
  if (!gl.getError() && !gl.isContextLost()) return { w, h, ler(y, n, buf) { gl.bindFramebuffer(gl.FRAMEBUFFER, fim.f); gl.readPixels(0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, buf); return buf; } };
  soltaCheia();
  if (max <= 4096 || gl.isContextLost()) throw Error('a foto é grande demais para este aparelho');
  reduzida = true; // sem memória de vídeo: tenta em 4096
 }
}
const ladoSaida = () => Math.min(MAX, OPCOES.lado || MAX);
// o Safari limita a área do canvas: confere antes de confiar
function cabe(w, h) {
 if (w * h <= 16777216) return true;
 const c = tela(w, h), x = c2d(c); if (!x) return false;
 x.fillRect(w - 1, h - 1, 1, 1); let ok = false; try { ok = x.getImageData(w - 1, h - 1, 1, 1).data[3] === 255; } catch {} c.width = 0; return ok;
}
function canvasDe(r) {
 const c = tela(r.w, r.h), x = c2d(c);
 for (let y = 0; y < r.h; y += 512) { const id = x.createImageData(r.w, Math.min(512, r.h - y)); r.ler(y, id.height, new Uint8Array(id.data.buffer)); x.putImageData(id, 0, y); }
 return c;
}
// PNG escrito faixa a faixa: sem perda e sem limite de canvas
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
function bloco(tipo, dados) {
 const o = new Uint8Array(dados.length + 12), v = new DataView(o.buffer); v.setUint32(0, dados.length);
 for (let i = 0; i < 4; i++) o[4 + i] = tipo.charCodeAt(i); o.set(dados, 8);
 let c = -1; for (let i = 4; i < o.length - 4; i++) c = CRC[(c ^ o[i]) & 255] ^ (c >>> 8); v.setUint32(o.length - 4, ~c >>> 0); return o;
}
async function pngDe({ w, h, ler }) {
 const cs = new CompressionStream('deflate'), sai = cs.writable.getWriter(), partes = [], n = w * 3, buf = new Uint8Array(w * 4 * 256);
 const le = (async () => { const r = cs.readable.getReader(); for (let q; !(q = await r.read()).done;) partes.push(bloco('IDAT', q.value)); })();
 let ant = new Uint8Array(n);
 for (let y = 0; y < h; y += 256) {
  confereCancelado();
  const m = Math.min(256, h - y), o = new Uint8Array(m * (n + 1)); ler(y, m, buf);
  for (let j = 0; j < m; j++) {
   const a = new Uint8Array(n), p = j * (n + 1);
   for (let i = 0, k = j * w * 4, z = 0; i < w; i++, k += 4) { a[z++] = buf[k]; a[z++] = buf[k + 1]; a[z++] = buf[k + 2]; }
   o[p] = 4; // filtro Paeth
   for (let i = 0; i < n; i++) { const A = i > 2 ? a[i - 3] : 0, B = ant[i], C = i > 2 ? ant[i - 3] : 0, pa = Math.abs(B - C), pb = Math.abs(A - C), pc = Math.abs(A + B - 2 * C); o[p + 1 + i] = a[i] - (pa <= pb && pa <= pc ? A : pb <= pc ? B : C); }
   ant = a;
  }
  await sai.write(o);
 }
 await sai.close(); await le;
 const ih = new Uint8Array(13), v = new DataView(ih.buffer); v.setUint32(0, w); v.setUint32(4, h); ih[8] = 8; ih[9] = 2;
 // cICP marca o espaço de cor: 12 = Display P3, 1 = sRGB
 return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ih), bloco('cICP', new Uint8Array([Motor.P3 ? 12 : 1, 13, 0, 1])), ...partes, bloco('IEND', new Uint8Array(0))], { type: 'image/png' });
}
const ext = b => b.type === 'image/png' ? 'png' : 'jpg';
const codifica = c => new Promise(r => c.toBlob(r, OPCOES.formato === 'png' ? 'image/png' : 'image/jpeg', OPCOES.qualidade));
// apaga o bloco GPS do EXIF (local), mantendo data e câmera
function semLocal(t) {
 const b = t.slice(), d = new DataView(b.buffer), le = b[0] === 0x49, T = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
 try {
  const i = d.getUint32(4, le), n = d.getUint16(i, le);
  for (let k = 0; k < n; k++) {
   const e = i + 2 + k * 12; if (d.getUint16(e, le) !== 0x8825) continue;
   const g = d.getUint32(e + 8, le), m = d.getUint16(g, le);
   for (let j = 0; j < m; j++) { const q = g + 2 + j * 12, tam = (T[d.getUint16(q + 2, le)] || 1) * d.getUint32(q + 4, le); if (tam > 4) b.fill(0, d.getUint32(q + 8, le), d.getUint32(q + 8, le) + tam); }
   b.fill(0, g, g + 2 + m * 12 + 4);
  }
  return b;
 } catch { return null; } // EXIF estranho: melhor sem nenhum
}
const exifSaida = () => !M.exif || OPCOES.exif === 'remover' ? null : OPCOES.exif === 'semLocal' ? semLocal(M.exif) : M.exif;
async function fotoFinal(sufixo = 'revela') {
 try {
  const r = await renderFinal(ladoSaida());
  let blob = null;
  if (OPCOES.formato !== 'png' && cabe(r.w, r.h)) { const c = canvasDe(r); blob = await codifica(c); c.width = 0; }
  blob ||= await pngDe(r); // canvas não aguenta esta área: PNG em faixas
  return { blob: await comExif(blob, exifSaida()), nome: `${M.nome}-${sufixo}.${ext(blob)}`, w: r.w, h: r.h };
 } finally { soltaCheia(); }
}
async function fatia(c, n) {
 const larg = c.width / n, rs = [];
 for (let i = 0; i < n; i++) {
  const s = tela(Math.round(larg), c.height); c2d(s).drawImage(c, i * larg, 0, larg, c.height, 0, 0, s.width, s.height);
  const blob = await codifica(s);
  rs.push({ blob, nome: `${M.nome}-slide${i + 1}.${ext(blob)}`, w: s.width, h: s.height });
 }
 return rs;
}
// resolução e tamanho antes de salvar: mede numa versão menor e escala pela área
async function estima() {
 if (M.video) { const [w, h] = saida(OPCOES.videoLado); return { w, h, bytes: Math.round(OPCOES.mbps * 1e6 / 8 * (S.video.fim - S.video.ini) * M.dur / S.video.vel) }; }
 const [W, H] = saida(ladoSaida()), [w, h] = saida(Math.min(1080, ladoSaida())), c = tela(w, h); c2d(c).drawImage(renderiza(S, w, h), 0, 0);
 const blob = await codifica(c); pinta();
 return { w: W, h: H, bytes: Math.round(blob.size * W * H / (w * h)) };
}
// miniaturas da linha do tempo (Cortar)
async function quadros(n = 8, alt = 80) {
 if (!M?.video) return [];
 const v = el('video', { src: M.el.src, muted: true, playsInline: true, preload: 'auto' }), dur = M.dur, rs = [];
 const espera = ev => new Promise(ok => { v.addEventListener(ev, ok, { once: true }); setTimeout(ok, 3000); });
 const carregou = espera('loadeddata'); v.load(); v.play().then(() => v.pause(), () => {}); await carregou;
 for (let i = 0; i < n; i++) {
  const pronto = espera('seeked'); v.currentTime = (i + .5) / n * dur; await pronto;
  const c = tela(Math.max(1, Math.round(alt * v.videoWidth / v.videoHeight)), alt); c2d(c).drawImage(v, 0, 0, c.width, c.height); rs.push(c);
 }
 v.removeAttribute('src'); v.load(); return rs;
}
let audio; // um grafo de áudio por vídeo
// vídeo editado, ou alguns segundos de uma foto com intro
async function videoFinal() {
 if (!M.video) { await renderFinal(512); soltaCheia(); } // espera os detectores
 const v = M.video ? M.el : null, [w, h] = saida(OPCOES.videoLado).map(n => Math.max(2, Math.round(n / 2) * 2));
 const ini = v ? S.video.ini * M.dur : 0, fim = v ? S.video.fim * M.dur : OPCOES.segundos, vel = v ? S.video.vel : 1;
 const tipo = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
 v?.pause();
 try {
  glc.width = w; glc.height = h;
  if (v) await new Promise(ok => { v.onseeked = ok; v.currentTime = Math.max(.001, ini); });
  renderiza(S, w, h, { tempo: ini, intro: S.intro ? 1 : 0 });
  const fluxo = glc.captureStream(30);
  if (v && S.video.vol > 0) {
   try {
    if (!v.som) { audio ??= new AudioContext(); v.som = { g: audio.createGain(), d: audio.createMediaStreamDestination() }; audio.createMediaElementSource(v).connect(v.som.g); v.som.g.connect(v.som.d); }
    v.muted = false; await audio.resume(); v.som.g.gain.value = S.video.vol / 100;
    v.som.d.stream.getAudioTracks().forEach(t => fluxo.addTrack(t));
   } catch (e) { console.warn('áudio', e); }
  }
  const rec = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: OPCOES.mbps * 1e6 }), partes = [];
  rec.ondataavailable = e => e.data.size && partes.push(e.data);
  const parou = new Promise(ok => rec.onstop = ok);
  if (v) v.playbackRate = vel;
  rec.start(200);
  await v?.play().catch(() => { v.muted = true; aviso('O aparelho não liberou o áudio; salvando sem som.', true); return v.play(); });
  const comeco = performance.now();
  await new Promise(ok => (function quadro() {
   if (cancelado) return ok();
   const t = v ? v.currentTime : (performance.now() - comeco) / 1000, passou = (t - ini) / vel;
   renderiza(S, w, h, { tempo: t, intro: S.intro ? Math.max(0, 1 - passou / 1.2) : 0 });
   const x = c2d($('previa')); x.drawImage(glc, 0, 0, $('previa').width, $('previa').height);
   aviso(`Gravando ${Math.min(100, Math.round((t - ini) / (fim - ini) * 100))}%…`);
   if (t >= fim - .03 || v?.ended) return ok();
   requestAnimationFrame(quadro);
  })());
  v?.pause(); rec.stop(); await parou;
  confereCancelado();
  return { blob: new Blob(partes, { type: tipo.split(';')[0] }), nome: `${M.nome}-revela.${tipo.includes('mp4') ? 'mp4' : 'webm'}`, w, h };
 } finally { if (v) { v.pause(); v.muted = true; v.onseeked = () => pinta(); v.currentTime = ini; } }
}
async function salva() {
 if (!M || ocupado) return;
 $('salvar').disabled = true; sel = -1;
 const grava = M.video || (S.intro && !S.carrossel);
 if (M.video) { audio ??= new AudioContext(); audio.resume(); } // precisa nascer dentro do toque (iPhone)
 ocupa(true); semDetector = reduzida = false;
 aviso(grava ? 'Gravando, deixe esta tela aberta…' : 'Preparando…');
 await new Promise(r => setTimeout(r, 50));
 try {
  const rs = grava ? [await videoFinal()] : S.carrossel ? await fatia(canvasDe(await renderFinal(MAX)), S.carrossel.n) : [await fotoFinal()];
  soltaCheia(); confereCancelado();
  await entrega(rs);
  if (semDetector) aviso('Salvo sem beleza/fundo: o detector não baixou.', true);
  if (reduzida) aviso('Este aparelho não tem memória para o tamanho original: salvo em 4096 px.', true);
 } catch (e) { console.warn(e); soltaCheia(); aviso(cancelado ? 'Cancelado.' : 'Não salvou: ' + e.message, true); }
 $('salvar').disabled = false; ocupa(false);
}
// Textos, adesivos e imagens vão junto; remoções e pincel são de cada foto e ficam de fora.
async function lote(files) {
 if (!files.length || !M || ocupado) return;
 const guardaM = M, guardaS = S, prontos = [], falhas = [];
 let semIA = false;
 ocupa(true);
 try {
  for (const [i, f] of files.entries()) {
   confereCancelado();
   aviso(`Foto ${i + 1} de ${files.length}…`);
   try { M = await midia(f); } catch (e) { console.warn(e); falhas.push(f.name); continue; }
   const N = NOVO();
   S = { ...clone(guardaS), geo: { ...N.geo, formato: guardaS.geo.formato }, remendos: [], mascara: N.mascara, base: null, colagem: null, carrossel: null };
   baseFeita = '';
   prontos.push(await fotoFinal(`revela-${i + 1}`)); semIA ||= semDetector;
  }
 } catch (e) { console.warn(e); if (!cancelado) aviso('Parou: ' + e.message, true); }
 M = guardaM; S = guardaS; baseFeita = ''; aplicaBase(); ocupa(false);
 if (cancelado) return aviso('Lote cancelado.');
 if (prontos.length) await entrega(prontos);
 const obs = [falhas.length && `${falhas.length} arquivo(s) não abriram`, semIA && 'sem beleza/fundo (detector não baixou)', (guardaS.remendos.length || guardaS.mascara.filtro.length || guardaS.mascara.efeito.length) && 'remoções e pincel não foram copiados'].filter(Boolean);
 if (obs.length) aviso(obs.join('; ') + '.', true);
}
// atalho: corta a foto em slides 4:5 e já salva (o editor é modoCarrossel)
async function carrossel(n) {
 if (!M || ocupado) return;
 ocupa(true); aviso('Cortando…');
 const antes = S.geo.formato;
 let rs;
 try {
  S.geo.formato = 'livre';
  const g = canvasDe(await renderFinal(MAX)), w = g.width, h = g.height;
  S.geo.formato = antes;
  // recorte sem reamostrar: cada slide tem os pixels da própria foto
  const alt = Math.floor(Math.min(h, w / n * 1.25)), larg = Math.floor(alt * .8), p = tela(larg * n, alt);
  c2d(p).drawImage(g, Math.floor((w - larg * n) / 2), Math.floor((h - alt) / 2), larg * n, alt, 0, 0, larg * n, alt);
  rs = await fatia(p, n);
 } catch (e) { console.warn(e); aviso(cancelado ? 'Cancelado.' : 'Não salvou: ' + e.message, true); }
 S.geo.formato = antes; soltaCheia(); ocupa(false);
 if (rs) await entrega(rs);
}
async function colagem(files) {
 files = files.filter(f => !ehVideo(f)).slice(0, 4);
 if (files.length < 2) return aviso('Escolha de 2 a 4 fotos.', true);
 if (ocupado) return;
 aviso('Montando…');
 let ids;
 try { ids = await Promise.all(files.map(f => novaImagem(f))); } catch (e) { console.warn(e); return aviso('Não consegui abrir uma das fotos.', true); }
 // modelo = índice em COLAGENS[n] · borda em px de 2700 · célula: zoom z, posição x/y de -1 a 1
 await abre(null, { colagem: { prop: '4:5', modelo: 0, cor: '#ffffff', borda: 24, celulas: ids.map(img => ({ img, z: 1, x: 0, y: 0 })) } });
}
$('cancela').onclick = cancela;
document.fonts.addEventListener('loadingdone', pinta);
