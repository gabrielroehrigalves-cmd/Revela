'use strict';
// Estado, pipeline, interface e exportação.

const { gl, glc, tela, c2d, textura, sobe, alvo, passe, desfoca, MAX } = Motor;
const $ = i => document.getElementById(i);
const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...filhos.filter(x => x != null)); return e; };
const achata = l => l.flatMap(g => g[1]);
const TODOS_F = achata(FILTROS), TODOS_E = achata(EFEITOS);
const clone = o => JSON.parse(JSON.stringify(o));

const NOVO = () => ({ aj: {}, hsl: HSL_CORES.map(() => [0, 0, 0]), bel: {}, cabelo: { i: 0, f: 60 }, filtro: null, efeito: null, textura: null, intro: '',
 geo: { rot: 0, espelho: false, angulo: 0, formato: 'livre', cx: 0, cy: 0 }, camadas: [], remendos: [], video: { ini: 0, fim: 1, vel: 1, vol: 100 } });

let S = NOVO();
let M = null;          // mídia: {video, el, W, H, nome, exif, file, original, versao}
let hist = [], refaz = [];
const imagens = new Map(); // imagens usadas em camadas
let sel = -1;          // camada selecionada
let ferramenta = null, subaba = 0, segurando = false, pincel = null, pincelTam = 40, ocupado = false;

// ---------- avisos ----------
let some;
function aviso(t, erro) { const m = $('msg'); m.textContent = t; m.className = erro ? 'erro' : ''; clearTimeout(some); if (!erro && !t.endsWith('…')) some = setTimeout(() => m.textContent = '', 3500); }

// ---------- geometria ----------
function medidas(G, W, H) {
 const RW = G.rot % 2 ? H : W, RH = G.rot % 2 ? W : H;
 const r = (FORMATOS.find(f => f[0] === G.formato) || FORMATOS[0])[2];
 let CW = RW, CH = RH;
 if (r) { if (RW / RH > r) CW = RH * r; else CH = RW / r; }
 return { RW, RH, CW, CH };
}
// devolve função px da saída (w x h) -> px da origem (afim)
function mapeia(G, W, H, w, h) {
 const { RW, RH, CW, CH } = medidas(G, W, H);
 const a = G.angulo * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
 const z = Math.max(cs + Math.abs(sn) * CH / CW, cs + Math.abs(sn) * CW / CH);
 const ox = (RW - CW) / 2 * G.cx, oy = (RH - CH) / 2 * G.cy;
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
const carregaVisao = () => visao ??= import(V + '/vision_bundle.mjs').then(async m => ({ m, fs: await m.FilesetResolver.forVisionTasks(V + '/wasm') }));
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
 if (c?.chave === ch) return c.dado;
 cache[nome] = { chave: ch, dado: null };
 aviso(nome === 'rosto' ? 'Procurando rostos…' : 'Analisando a foto…');
 (async () => {
  const d = await detector(nome);
  if (!d) return aviso('Não consegui baixar o detector. Confira a internet.', true);
  if (cache[nome].chave !== ch || chaveGeo() !== ch) return;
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
 })();
 return null;
}
// só o recorte, sem efeitos (para os detectores e o pincel)
let tFonte, fonteEnviada;
function enviaFonte() {
 tFonte ??= textura();
 if (M.video) { if (M.el.readyState >= 2) sobe(tFonte, M.el); return; }
 if (fonteEnviada !== M.versao) { sobe(tFonte, M.el); fonteEnviada = M.versao; }
}
function recorteSimples(w, h) {
 enviaFonte(); glc.width = w; glc.height = h;
 passe('geo', null, w, h, { uT: tFonte }, { uMat: matriz(S.geo, M.W, M.H, w, h), uSrc: [M.W, M.H] });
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
 if (id === 'dobras') { for (let i = 0; i < 7; i++) { x.save(); x.translate(r() * L, r() * L); x.rotate(r() * 3.14); const g = x.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, 'transparent'); g.addColorStop(.5, '#fff6'); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(-L, -14, L * 2, 28); x.restore(); } pontos(400, 3, '#fff8'); }
 return texturas[id] = textura(c);
}

// ---------- camadas (texto, adesivos, imagens, carimbos) ----------
let tCamada;
function medeCamada(k, w, h) {
 const u = Math.min(w, h);
 if (k.tipo === 'texto') {
  const e = TEXTOS.find(t => t.id === k.estilo) || TEXTOS[0], tam = u * .11 * k.s, linhas = (e.cx ? k.texto.toUpperCase() : k.texto).split('\n');
  const x = c2d(tMedida); x.font = `${e.peso} ${tam}px ${e.fonte}`; x.letterSpacing = (k.espaco || 0) * tam / 100 + 'px';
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
  x.font = `${e.peso} ${tam}px ${e.fonte}`; x.letterSpacing = (k.espaco || 0) * tam / 100 + 'px'; x.textAlign = al; x.textBaseline = 'middle';
  const px = al === 'left' ? -m.larg / 2 : al === 'right' ? m.larg / 2 : 0;
  linhas.forEach((l, i) => {
   const py = (i - (linhas.length - 1) / 2) * alt;
   if (e.caixa) { const lw = x.measureText(l).width, ex = al === 'left' ? px : al === 'right' ? px - lw : -lw / 2; x.fillStyle = k.cor === '#000000' ? '#fff' : '#000b'; x.fillRect(ex - tam * .25, py - alt / 2, lw + tam * .5, alt); }
   if (e.sombra) { x.shadowColor = '#0009'; x.shadowBlur = tam * .15; x.shadowOffsetY = tam * .05; }
   if (e.contorno) { x.lineWidth = tam * .035; x.strokeStyle = k.cor; x.strokeText(l, px, py); }
   else { x.fillStyle = k.cor; x.fillText(l, px, py); }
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
function renderiza(E, w, h, { tempo = 0, intro = 0, detectar = true } = {}) {
 enviaFonte();
 const a = alvo('p0' + (w < 400 ? 'm' : ''), w, h), b = alvo('p1' + (w < 400 ? 'm' : ''), w, h);
 let cur = a;
 const roda = (nome, tex, uni) => { const d = cur === a ? b : a; passe(nome, d, w, h, { uT: cur.t, ...tex }, uni); cur = d; };
 const borra = (raio, n) => desfoca(cur.t, w, h, raio * Math.min(w, h) / 1080, n + (w < 400 ? 'm' : ''));
 passe('geo', a, w, h, { uT: tFonte }, { uMat: matriz(E.geo, M.W, M.H, w, h), uSrc: [M.W, M.H] });

 const v = (o, k) => (o[k] || 0) / 100, A = k => v(E.aj, k), B = k => v(E.bel, k);
 // beleza
 const pixel = temValor(E.bel, ['suave', 'tom', 'dentes', 'olhosDet']);
 const forma = temValor(E.bel, ['largura', 'bochecha', 'queixo', 'olhos', 'olhosDist', 'nariz', 'narizAlto', 'labios', 'bocaLarg']);
 const rostos = detectar && (pixel || forma) ? detectado('rosto') : null;
 const cabelo = detectar && E.cabelo.i ? detectado('cabelo') : null;
 if ((pixel && rostos?.length) || cabelo) {
  const c = E.cabelo.i ? CORES_CABELO[E.cabelo.i] : '#000000';
  const rgb = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16) / 255);
  const mascara = rostos?.length ? mascaraRosto(rostos, w, h) : null;
  const suave = borra(22, 'bel');
  roda('beleza', { uB: suave, uM: mascara || tFonte, uH: cabelo || tFonte }, { suave: mascara ? B('suave') : 0, tom: mascara ? B('tom') : 0, dentes: mascara ? B('dentes') : 0, olhosDet: mascara ? B('olhosDet') : 0, cabelo: [...rgb, cabelo ? E.cabelo.f / 100 : 0] });
 }
 if (forma && rostos?.length) {
  const { D, E: mv } = deformacoes(rostos.map(P => P), w, h);
  if (D.length) roda('deforma', {}, { uD: D, uE: mv, uN: D.length / 4 });
 }
 // ajustes de cor
 const neutro = { expo: 0, brilho: 0, contraste: 0, altas: 0, sombras: 0, preto: 0, fade: 0, satur: 1, vibra: 0, densidade: 0, temp: 0, tint: 0, pele: 0, brilhante: 0, pushpull: 0, limpeza: 0, troca: 0, temPB: 0, mistura: 1, sh: [0, 0, 0], hi: [0, 0, 0], gam: [1, 1, 1], pb: [.3, .6, .1], temHSL: 0, hsl: new Array(18).fill(0), centro: HSL_CORES.map(c => c[1]) };
 const temHSL = E.hsl.some(x => x.some(Boolean));
 if (temHSL || temValor(E.aj, ['expo', 'brilho', 'contraste', 'altas', 'sombras', 'preto', 'fade', 'satur', 'vibra', 'densidade', 'temp', 'tint', 'pele', 'brilhante', 'pushpull', 'limpeza', 'vintage']))
  roda('cor', {}, { ...neutro, expo: A('expo'), brilho: A('brilho'), contraste: A('contraste'), altas: A('altas'), sombras: A('sombras'), preto: A('preto'), fade: A('fade') + A('vintage') * .35, satur: 1 + A('satur'), vibra: A('vibra'), densidade: A('densidade'), temp: A('temp') + A('vintage') * .25, tint: A('tint'), pele: A('pele'), brilhante: A('brilhante'), pushpull: A('pushpull'), limpeza: A('limpeza'), temHSL: temHSL ? 1 : 0, hsl: E.hsl.flat().map(x => x / 100) });
 if (temValor(E.aj, ['nitidez', 'ultra', 'claridade', 'hdr', 'neblina', 'meios'])) {
  const curto = borra(8, 'dc'), largo = borra(60, 'dl');
  roda('detalhe', { uB: curto, uM: largo }, { nitidez: A('nitidez'), ultra: A('ultra'), claridade: A('claridade'), hdr: A('hdr'), neblina: A('neblina'), meios: A('meios') });
 }
 if (temValor(E.aj, ['gauss', 'bordas', 'zoom', 'radial', 'direcional', 'fundo', 'fisheye', 'vintage'])) {
  const pessoa = detectar && A('fundo') ? detectado('pessoa') : null;
  const bl = borra(10 + 40 * Math.max(A('gauss'), A('bordas'), A('fundo')), 'op');
  roda('optica', { uB: bl, uM: pessoa || tFonte }, { gauss: Math.max(A('gauss'), A('vintage') * .25), bordas: A('bordas'), zoom: A('zoom'), radial: A('radial'), direcional: A('direcional'), fundo: pessoa ? A('fundo') : 0, fisheye: A('fisheye') });
 }
 // filtro
 let grao = A('grao'), vin = A('vinheta');
 const f = E.filtro && TODOS_F.find(x => x.id === E.filtro.id);
 if (f) {
  const va = VARIACOES[E.filtro.v] || {}, k = E.filtro.f / 100, soma = (x, y) => x.map((n, i) => n + (y?.[i] || 0));
  roda('cor', {}, { ...neutro, mistura: k, expo: f.expo || 0, contraste: (f.con || 0) + (va.con || 0), temp: (f.temp || 0) + (va.temp || 0), tint: f.tint || 0, satur: (f.sat ?? 1) * (va.sat ?? 1), fade: (f.fade || 0) + (va.fade || 0), preto: f.preto || 0, troca: f.troca || 0, temPB: f.pb ? 1 : 0, pb: f.pb || neutro.pb, gam: f.gam || neutro.gam, sh: soma(f.sh || neutro.sh, va.sh), hi: f.hi || neutro.hi });
  const borrao = E.filtro.borrao / 100;
  if (borrao) { const bl = borra(26, 'fb'); roda('optica', { uB: bl, uM: tFonte }, { gauss: 0, bordas: borrao, zoom: 0, radial: 0, direcional: 0, fundo: 0, fisheye: 0 }); }
  grao = Math.max(grao, E.filtro.grao / 100);
  vin += (f.vin || 0) * k;
 }
 const fx = E.efeito && TODOS_E.find(x => x.id === E.efeito.id);
 if (fx) { const bl = borra(36, 'fx'); roda('efeito', { uB: bl }, { tipo: fx.tipo, mistura: 1, dose: E.efeito.f / 100, tempo }); }
 if (E.textura) roda('textura', { uM: texturaPronta(E.textura.id) }, { mistura: E.textura.f / 100, modo: E.textura.id === 'papel' ? 1 : 0 });
 if (E.camadas.length || fx?.carimbo || fx?.moldura) {
  const c = tela(w, h), x = c2d(c);
  if (fx?.moldura) { const m = Math.min(w, h) * .05; x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, w, m); x.fillRect(0, 0, m, h); x.fillRect(w - m, 0, m, h); x.fillRect(0, h - m * 3.6, w, m * 3.6); }
  if (fx?.carimbo) carimbo(x, w, h, fx.carimbo, tempo);
  for (const k of E.camadas) desenhaCamada(x, k, w, h);
  tCamada ??= textura(); sobe(tCamada, c);
  roda('camada', { uM: tCamada });
 }
 // acabamento, direto no canvas
 const forte = Math.max(A('mist'), A('glow'));
 const bl = borra(40, 'ac');
 glc.width !== w && (glc.width = w); glc.height !== h && (glc.height = h);
 passe('acaba', null, w, h, { uT: cur.t, uB: bl }, { vinheta: Math.max(-1, Math.min(1, vin)), mist: A('mist'), glow: A('glow'), aberra: A('aberra'), rgb: A('rgb'), grao, poeira: A('poeira'), tempo, intro, tintro: tempo, tipoIntro: intro > 0 ? INTROS.findIndex(i => i[0] === E.intro) : 0 });
 return glc;
}

// ---------- prévia ----------
const LADO_PREVIA = 1280;
let pedido = 0;
function pinta() { if (!pedido && M && !ocupado) pedido = requestAnimationFrame(pintaJa); }
function estadoVisivel() { return segurando ? { ...NOVO(), geo: S.geo } : S; }
function pintaJa() {
 pedido = 0; if (!M || ocupado) return;
 const [w, h] = saida(LADO_PREVIA), E = estadoVisivel();
 let tempo = 0, intro = 0;
 if (M.video) { tempo = M.el.currentTime; const t = (tempo - E.video.ini * M.dur) / E.video.vel; if (E.intro && !M.el.paused) intro = Math.max(0, 1 - t / 1.2); }
 const g = renderiza(E, w, h, { tempo, intro });
 const v = $('previa'); v.width = w; v.height = h; const x = c2d(v); x.drawImage(g, 0, 0);
 if (sel >= 0 && S.camadas[sel] && !segurando) {
  const k = S.camadas[sel], m = medeCamada(k, w, h);
  x.save(); x.translate(k.x * w, k.y * h); x.rotate(k.rot * Math.PI / 180); x.setLineDash([8, 6]); x.lineWidth = Math.max(1.5, w / 500); x.strokeStyle = '#fff'; x.strokeRect(-m.larg / 2 - 8, -m.alt / 2 - 8, m.larg + 16, m.alt + 16); x.restore();
 }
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
let remendosFeitos = '[]';
function aplicaRemendos() {
 if (!M || M.video) return;
 const agora = JSON.stringify(S.remendos);
 if (agora === remendosFeitos) return;
 const c = tela(M.W, M.H); c2d(c).drawImage(M.original, 0, 0);
 for (const r of S.remendos) remenda(c, r);
 M.el = c; M.versao++; remendosFeitos = agora;
}

// ---------- histórico e projeto guardado ----------
let ultimo = JSON.stringify(S);
function marca() {
 const agora = JSON.stringify(S);
 if (agora === ultimo) return;
 hist.push(ultimo); if (hist.length > 60) hist.shift(); refaz = []; ultimo = agora; botoesHist(); guarda();
}
function volta(de, para) { if (!de.length) return; para.push(ultimo); ultimo = de.pop(); S = JSON.parse(ultimo); sel = -1; aplicaRemendos(); botoesHist(); painel(); pinta(); guarda(); }
function botoesHist() { $('desfaz').disabled = !hist.length; $('refaz').disabled = !refaz.length; }

const banco = () => new Promise((ok, no) => { const r = indexedDB.open('revela', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const disco = async (modo, fn) => { const db = await banco(); return new Promise((ok, no) => { const t = db.transaction('p', modo), r = fn(t.objectStore('p')); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = () => no(t.error); }); };
let esperaGuarda;
function guarda() { clearTimeout(esperaGuarda); esperaGuarda = setTimeout(() => { if (M?.file) disco('readwrite', s => s.put({ file: M.file, S: clone({ ...S, camadas: S.camadas.filter(k => k.tipo !== 'img') }) }, 'atual')).catch(e => console.warn(e)); }, 600); }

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
 const c = reduz(await imagem(file), MAX), exif = await exifDe(file);
 const q = exif && /(\d{4}):(\d\d):(\d\d) \d\d:/.exec(new TextDecoder('latin1').decode(exif));
 if (q) base.data = new Date(+q[1], q[2] - 1, +q[3]);
 return { ...base, video: false, el: c, original: c, W: c.width, H: c.height, exif };
}
async function abre(file, estado) {
 if (!file || ocupado) return;
 aviso('Abrindo…');
 let nova;
 try { nova = await midia(file); } catch (e) { console.warn(e); return aviso('Não consegui abrir este arquivo.', true); }
 if (M?.video) { M.el.pause(); URL.revokeObjectURL(M.el.src); }
 M = nova; S = { ...NOVO(), ...estado }; hist = []; refaz = []; ultimo = JSON.stringify(S); sel = -1; remendosFeitos = '[]'; miniCache.clear();
 aplicaRemendos();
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
async function fotoFinal(sufixo = 'revela') {
 const [w, h] = saida(MAX);
 // garante que rosto e segmentação estejam prontos antes de salvar
 for (let i = 0; i < 300; i++) { renderiza(S, ...saida(512)); if (Object.values(cache).every(c => c.chave !== chaveGeo() || c.dado)) break; await new Promise(r => setTimeout(r, 100)); }
 chaveMascara = '';
 const g = renderiza(S, w, h), c = tela(w, h); c2d(c).drawImage(g, 0, 0);
 const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95));
 Motor.libera(); glc.width = glc.height = 1;
 return { blob: await comExif(blob, M.exif), nome: `${M.nome}-${sufixo}.jpg`, w, h };
}
let audio; // um grafo de áudio por vídeo
async function videoFinal() {
 const v = M.el, [w, h] = saida(1920), ini = S.video.ini * M.dur, fim = S.video.fim * M.dur;
 const tipo = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
 ocupado = true; v.pause();
 try {
  glc.width = w; glc.height = h;
  await new Promise(ok => { v.onseeked = ok; v.currentTime = Math.max(.001, ini); });
  renderiza(S, w, h, { tempo: ini, intro: S.intro ? 1 : 0 });
  const fluxo = glc.captureStream(30);
  if (S.video.vol > 0) {
   try {
    if (!v.som) { audio ??= new AudioContext(); v.som = { g: audio.createGain(), d: audio.createMediaStreamDestination() }; audio.createMediaElementSource(v).connect(v.som.g); v.som.g.connect(v.som.d); }
    v.muted = false; await audio.resume(); v.som.g.gain.value = S.video.vol / 100;
    v.som.d.stream.getAudioTracks().forEach(t => fluxo.addTrack(t));
   } catch (e) { console.warn('áudio', e); }
  }
  const rec = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: 12e6 }), partes = [];
  rec.ondataavailable = e => e.data.size && partes.push(e.data);
  const parou = new Promise(ok => rec.onstop = ok);
  v.playbackRate = S.video.vel; rec.start(200);
  await v.play().catch(() => { v.muted = true; aviso('O aparelho não liberou o áudio; salvando sem som.', true); return v.play(); });
  await new Promise(ok => (function quadro() {
   const t = v.currentTime, passou = (t - ini) / S.video.vel;
   renderiza(S, w, h, { tempo: t, intro: S.intro ? Math.max(0, 1 - passou / 1.2) : 0 });
   const x = c2d($('previa')); x.drawImage(glc, 0, 0, $('previa').width, $('previa').height);
   aviso(`Gravando ${Math.min(100, Math.round((t - ini) / (fim - ini) * 100))}%…`);
   if (t >= fim - .03 || v.ended) return ok();
   requestAnimationFrame(quadro);
  })());
  v.pause(); rec.stop(); await parou;
  return { blob: new Blob(partes, { type: tipo.split(';')[0] }), nome: `${M.nome}-revela.${tipo.includes('mp4') ? 'mp4' : 'webm'}`, w, h };
 } finally { ocupado = false; v.muted = true; v.onseeked = () => pinta(); v.currentTime = ini; }
}
async function salva() {
 if (!M || ocupado) return;
 $('salvar').disabled = true; sel = -1;
 if (M.video) { audio ??= new AudioContext(); audio.resume(); } // precisa nascer dentro do toque (iPhone)
 aviso(M.video ? 'Gravando, deixe esta tela aberta…' : 'Preparando…');
 await new Promise(r => setTimeout(r, 50));
 try { await entrega([M.video ? await videoFinal() : await fotoFinal()]); }
 catch (e) { console.warn(e); aviso('Não salvou: ' + e.message, true); }
 $('salvar').disabled = false; pinta();
}
// aplica a edição atual em várias fotos
async function lote(files) {
 if (!files.length) return;
 const guardaM = M, guardaS = S, prontos = [];
 try {
  for (const [i, f] of files.entries()) {
   aviso(`Foto ${i + 1} de ${files.length}…`);
   M = await midia(f); S = { ...clone(guardaS), geo: { ...NOVO().geo, formato: guardaS.geo.formato }, camadas: [], remendos: [] };
   prontos.push(await fotoFinal());
  }
  await entrega(prontos);
 } catch (e) { console.warn(e); aviso('Parou: ' + e.message, true); }
 M = guardaM; S = guardaS; pinta();
}
// corta a foto em slides 4:5 para carrossel
async function carrossel(n) {
 aviso('Cortando…');
 const antes = S.geo.formato;
 S.geo.formato = 'livre';
 const [w, h] = saida(MAX), g = tela(w, h); c2d(g).drawImage(renderiza(S, w, h), 0, 0);
 S.geo.formato = antes;
 const alt = Math.min(h, w / n * 1.25), larg = alt * .8, x0 = (w - larg * n) / 2, y0 = (h - alt) / 2, rs = [];
 for (let i = 0; i < n; i++) {
  const c = tela(1080, 1350); const x = c2d(c); x.imageSmoothingQuality = 'high'; x.drawImage(g, x0 + i * larg, y0, larg, alt, 0, 0, 1080, 1350);
  rs.push({ blob: await new Promise(r => c.toBlob(r, 'image/jpeg', .95)), nome: `${M.nome}-slide${i + 1}.jpg` });
 }
 entrega(rs); pinta();
}
async function colagem(files) {
 files = files.filter(f => !ehVideo(f)).slice(0, 4);
 if (files.length < 2) return aviso('Escolha de 2 a 4 fotos.', true);
 aviso('Montando…');
 const imgs = await Promise.all(files.map(imagem)), W = 2160, H = 2700, c = tela(W, H), x = c2d(c), m = 24;
 x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
 const caixas = { 2: [[0, 0, 1, .5], [0, .5, 1, .5]], 3: [[0, 0, 1, .6], [0, .6, .5, .4], [.5, .6, .5, .4]], 4: [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]] }[imgs.length];
 imgs.forEach((i, n) => {
  const [a, b, cw, ch] = caixas[n], dx = a * W + m / 2, dy = b * H + m / 2, dw = cw * W - m, dh = ch * H - m, k = Math.max(dw / i.width, dh / i.height);
  x.imageSmoothingQuality = 'high'; x.drawImage(i, (i.width - dw / k) / 2, (i.height - dh / k) / 2, dw / k, dh / k, dx, dy, dw, dh);
 });
 const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .97));
 abre(new File([blob], 'colagem.jpg', { type: 'image/jpeg' }));
}
