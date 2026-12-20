'use strict';
// Painéis, ferramentas e gestos.

const ICONES = {
 efeitos: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.9 2.1 2.1.9-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
 filtros: 'M9 15a6 6 0 100-12 6 6 0 000 12zM15 21a6 6 0 100-12 6 6 0 000 12z',
 ajustes: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM8 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
 recorte: 'M7 2v15h15M2 7h15v15', texto: 'M5 6V4h14v2M12 4v16M9 20h6', camada: 'M4 4h12v12H4zM8 20h12V8',
 remover: 'M4 17l9-9 6 6-6 6H8zM9 12l6 6M14 20h6', beleza: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 14s1.2 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01',
 textura: 'M4 4h16v16H4zM4 12l8-8M4 20L20 4M12 20l8-8', adesivo: 'M20 12a8 8 0 10-8 8c0-4.4 3.6-8 8-8zM12 20a8 8 0 008-8',
 intro: 'M5 4l14 8-14 8z', video: 'M6 6l12 12M6 18L18 6M5 8a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', mais: 'M5 12h.01M12 12h.01M19 12h.01',
};
const icone = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', ICONES[n]); s.append(p); return s; };

const FERRAMENTAS = [['efeitos', 'Efeitos'], ['filtros', 'Filtros'], ['ajustes', 'Ajustes'], ['recorte', 'Recorte'], ['texto', 'Texto'], ['camada', 'Sobrepor', 'foto'], ['remover', 'Remover', 'foto'], ['beleza', 'Beleza', 'foto'], ['textura', 'Textura'], ['video', 'Cortar', 'video'], ['adesivo', 'Adesivos'], ['intro', 'Intro', 'video'], ['mais', 'Mais']];

function deslizante(nome, valor, min, max, muda, padrao = 0) {
 const i = el('input', { type: 'range', min, max, value: valor, ariaLabel: nome }), o = el('output', { textContent: Math.round(valor) });
 const pinta_ = () => i.style.setProperty('--v', (i.value - min) / (max - min) * 100 + '%');
 pinta_();
 i.oninput = () => { o.textContent = i.value; pinta_(); muda(+i.value); pinta(); };
 i.onchange = () => marca();
 const n = el('button', { className: 'rotulo', textContent: nome, title: 'Voltar ao padrão', onclick: () => { i.value = padrao; i.oninput(); marca(); } });
 return el('div', { className: 'slider' }, n, i, o);
}
const fileira = (...f) => el('div', { className: 'fileira' }, ...f);
const chip = (t, on, fn) => { const b = el('button', { className: 'chip', textContent: t, onclick: fn }); b.setAttribute('aria-pressed', !!on); return b; };
const acao = (t, fn) => el('button', { className: 'chip acao', textContent: t, onclick: fn });
const muda = fn => { fn(); marca(); painel(); pinta(); };

// ---------- miniaturas ----------
const miniCache = new Map();
function miniatura(chave, estado) {
 const c = tela(112, 140), x = c2d(c);
 const k = chave + M.versao + JSON.stringify(S.geo);
 if (miniCache.has(k)) { x.drawImage(miniCache.get(k), 0, 0); return c; }
 fila.push(() => {
  const [w, h] = saida(220), g = renderiza(estado, w, h, { tempo: 1.3, detectar: false });
  const e = Math.max(112 / w, 140 / h); x.drawImage(g, (112 - w * e) / 2, (140 - h * e) / 2, w * e, h * e);
  miniCache.set(k, c);
 });
 return c;
}
let fila = [], rodando = false;
function esvazia() {
 if (rodando) return; rodando = true;
 (function um() { const f = fila.shift(); if (!f || ocupado) { rodando = false; return; } f(); pinta(); setTimeout(um, 0); })();
}
function cartao(nome, canvas, on, fn) {
 const b = el('button', { className: 'cartao', onclick: fn }, canvas, el('span', { textContent: nome }));
 b.setAttribute('aria-pressed', !!on); return b;
}

// ---------- favoritos e presets ----------
const le = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const grava = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const DA_RECEITA = ['aj', 'hsl', 'bel', 'cabelo', 'filtro', 'efeito', 'textura'];
const receita = () => Object.fromEntries(DA_RECEITA.map(k => [k, clone(S[k])]));

let aberto = false; // controles do item selecionado
function listaComMiniaturas(grupos, campo, padrao) {
 const favs = le('favoritos', []), meus = campo === 'filtro' ? le('presets', []) : [];
 const todos = achata(grupos);
 const abas = [...grupos, ['Favoritos', todos.filter(f => favs.includes(f.id))], ...(campo === 'filtro' ? [['Meus', []]] : [])];
 subaba = Math.min(subaba, abas.length - 1);
 const tiraDe = el('div', { className: 'tira' });
 const vazio = { ...NOVO(), geo: S.geo };
 tiraDe.append(cartao('Nenhum', miniatura('nada', vazio), !S[campo], () => muda(() => { S[campo] = null; aberto = false; })));
 if (abas[subaba][0] === 'Meus') {
  meus.forEach((p, i) => {
   const c = cartao(p.nome, miniatura('meu' + JSON.stringify(p.r), { ...vazio, ...p.r, bel: {}, cabelo: { i: 0, f: 0 } }), false, () => muda(() => Object.assign(S, clone(p.r))));
   c.oncontextmenu = e => { e.preventDefault(); if (confirm(`Apagar "${p.nome}"?`)) { meus.splice(i, 1); grava('presets', meus); painel(); } };
   tiraDe.append(c);
  });
  if (!meus.length) tiraDe.append(el('p', { className: 'nota', textContent: 'Salve sua receita em Mais > Guardar como filtro.' }));
 }
 for (const f of abas[subaba][1]) {
  const on = S[campo]?.id === f.id;
  const est = { ...vazio, [campo]: padrao(f) };
  tiraDe.append(cartao(f.nome, miniatura(campo + f.id, est), on, () => { if (on) { aberto = !aberto; painel(); } else muda(() => { S[campo] = padrao(f); aberto = false; }); }));
 }
 const partes = [fileira(...abas.map(([n], i) => chip(n, i === subaba, () => { subaba = i; painel(); })))];
 if (S[campo]) {
  const id = S[campo].id, fav = favs.includes(id);
  const linha = fileira();
  if (campo === 'filtro') linha.append(...[0, 1, 2].map(v => chip(String(v + 1), S.filtro.v === v, () => muda(() => S.filtro.v = v))));
  linha.append(chip(fav ? '★ Favorito' : '☆ Favoritar', fav, () => { grava('favoritos', fav ? favs.filter(x => x !== id) : [...favs, id]); painel(); }), chip('Intensidade', aberto, () => { aberto = !aberto; painel(); }));
  partes.push(linha);
  if (aberto) {
   partes.push(deslizante('Intensidade', S[campo].f, 0, 100, v => S[campo].f = v, 80));
   if (campo === 'filtro') partes.push(deslizante('Desfoque', S.filtro.borrao, 0, 100, v => S.filtro.borrao = v), deslizante('Grão', S.filtro.grao, 0, 100, v => S.filtro.grao = v));
  }
 }
 partes.push(tiraDe);
 return partes;
}

// ---------- camadas ----------
function novaCamada(c) { S.camadas.push({ x: .5, y: .5, s: 1, rot: 0, alfa: 1, ...c }); sel = S.camadas.length - 1; }
function controlesCamada() {
 const k = S.camadas[sel];
 if (!k) return [];
 const p = [];
 if (k.tipo === 'texto') {
  const t = el('textarea', { value: k.texto, rows: 2, ariaLabel: 'Texto' });
  t.oninput = () => { k.texto = t.value; pinta(); }; t.onchange = () => marca();
  const cor = el('input', { type: 'color', value: k.cor, ariaLabel: 'Cor do texto' });
  cor.oninput = () => { k.cor = cor.value; pinta(); }; cor.onchange = () => marca();
  p.push(t, fileira(cor, ...['#ffffff', '#000000', '#ffd45c', '#ff6b6b', '#8ec5ff', '#b8f26a', '#ff9ad5'].map(c => { const b = el('button', { className: 'cor', ariaLabel: c, onclick: () => muda(() => k.cor = c) }); b.style.background = c; return b; })),
   fileira(...TEXTOS.map(e => chip(e.nome, k.estilo === e.id, () => muda(() => k.estilo = e.id)))),
   fileira(...[['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']].map(([v, n]) => chip(n, (k.alinha || 'center') === v, () => muda(() => k.alinha = v)))),
   deslizante('Letras', k.espaco || 0, -5, 60, v => k.espaco = v), deslizante('Linhas', (k.entre || 1.15) * 100, 80, 220, v => k.entre = v / 100, 115));
 }
 p.push(deslizante('Tamanho', k.s * 100, 15, 400, v => k.s = v / 100, 100), deslizante('Giro', k.rot, -180, 180, v => k.rot = v), deslizante('Opacidade', (k.alfa ?? 1) * 100, 5, 100, v => k.alfa = v / 100, 100),
  fileira(acao('Duplicar', () => muda(() => novaCamada({ ...clone(k), x: k.x + .05, y: k.y + .05 }))), acao('Excluir', () => muda(() => { S.camadas.splice(sel, 1); sel = -1; })), acao('Pronto', () => { sel = -1; painel(); pinta(); })));
 return p;
}

// ---------- painéis ----------
const PAINEIS = {
 filtros: () => listaComMiniaturas(FILTROS, 'filtro', f => ({ id: f.id, v: 0, f: 80, borrao: Math.round((f.borrao || 0) * 100), grao: Math.round((f.grao || 0) * 100) })),
 efeitos: () => listaComMiniaturas(EFEITOS, 'efeito', f => ({ id: f.id, f: 80 })),
 ajustes() {
  const [grupo, itens] = AJUSTES[subaba] || AJUSTES[0];
  const p = [fileira(...AJUSTES.map(([n], i) => chip(n, i === subaba, () => { subaba = i; painel(); })))];
  const lista = el('div', { className: 'lista' });
  if (grupo === 'HSL') {
   const cor = PAINEIS.hslCor || 0;
   p.push(fileira(...HSL_CORES.map(([n], i) => chip(n, i === cor, () => { PAINEIS.hslCor = i; painel(); }))));
   ['Matiz', 'Saturação', 'Luz'].forEach((n, j) => lista.append(deslizante(n, S.hsl[cor][j], -100, 100, v => S.hsl[cor][j] = v)));
  } else for (const [id, n, min] of itens) lista.append(deslizante(n, S.aj[id] || 0, min, 100, v => S.aj[id] = v));
  p.push(lista); return p;
 },
 beleza() {
  if (M.video) return [el('p', { className: 'nota', textContent: 'Beleza funciona em fotos.' })];
  const grupos = [...BELEZA, ['Cabelo', []]], [grupo, itens] = grupos[subaba] || grupos[0];
  const p = [fileira(...grupos.map(([n], i) => chip(n, i === subaba, () => { subaba = i; painel(); })))], lista = el('div', { className: 'lista' });
  if (grupo === 'Cabelo') {
   p.push(fileira(...CORES_CABELO.map((c, i) => { const b = el('button', { className: 'cor', ariaLabel: i ? 'Cor ' + i : 'Sem cor', textContent: i ? '' : '⦸', onclick: () => muda(() => S.cabelo.i = i) }); b.style.background = c; b.setAttribute('aria-pressed', S.cabelo.i === i); return b; })));
   lista.append(deslizante('Intensidade', S.cabelo.f, 0, 100, v => S.cabelo.f = v, 60));
  } else for (const [id, n, min] of itens) lista.append(deslizante(n, S.bel[id] || 0, min, 100, v => S.bel[id] = v));
  p.push(lista); return p;
 },
 recorte() {
  const G = S.geo, { RW, RH, CW, CH } = medidas(G, M.W, M.H);
  const p = [fileira(acao('↻ Girar', () => muda(() => G.rot = (G.rot + 1) % 4)), acao('⇋ Espelhar', () => muda(() => G.espelho = !G.espelho)), acao('Restaurar', () => muda(() => S.geo = NOVO().geo))),
   fileira(...FORMATOS.map(([id, n]) => chip(id === 'livre' ? n : `${id} ${n === id ? '' : n}`, G.formato === id, () => muda(() => { G.formato = id; G.cx = G.cy = 0; })))),
   deslizante('Ângulo', G.angulo, -45, 45, v => G.angulo = v)];
  if (RW - CW > 1) p.push(deslizante('Posição ↔', G.cx * 100, -100, 100, v => G.cx = v / 100));
  if (RH - CH > 1) p.push(deslizante('Posição ↕', G.cy * 100, -100, 100, v => G.cy = v / 100));
  return p;
 },
 texto() {
  const p = [fileira(acao('+ Texto', () => muda(() => novaCamada({ tipo: 'texto', texto: 'Seu texto', estilo: 'titulo', cor: '#ffffff' }))), ...TEXTOS.map(e => chip(e.nome, false, () => muda(() => { const k = S.camadas[sel]; if (k?.tipo === 'texto') k.estilo = e.id; else novaCamada({ tipo: 'texto', texto: 'Seu texto', estilo: e.id, cor: '#ffffff' }); }))))];
  if (S.camadas[sel]?.tipo === 'texto') p.push(el('div', { className: 'lista' }, ...controlesCamada()));
  return p;
 },
 adesivo() {
  const p = [fileira(acao('+ Minha imagem', () => imagemNova())), el('div', { className: 'emojis' }, ...EMOJIS.map(e => el('button', { textContent: e, onclick: () => muda(() => novaCamada({ tipo: 'emoji', texto: e })) })))];
  if (S.camadas[sel] && S.camadas[sel].tipo !== 'texto') p.unshift(el('div', { className: 'lista' }, ...controlesCamada()));
  return p;
 },
 camada() {
  const p = [fileira(acao('+ Foto por cima', () => imagemNova()))];
  if (S.camadas[sel]?.tipo === 'img') p.push(el('div', { className: 'lista' }, ...controlesCamada()));
  else p.push(el('p', { className: 'nota', textContent: 'Arraste para mover. Use dois dedos para redimensionar e girar.' }));
  return p;
 },
 textura() {
  const vazio = { ...NOVO(), geo: S.geo };
  const t = el('div', { className: 'tira' }, cartao('Nenhuma', miniatura('nada', vazio), !S.textura, () => muda(() => S.textura = null)),
   ...TEXTURAS.map(([id, n]) => cartao(n, miniatura('tx' + id, { ...vazio, textura: { id, f: 80 } }), S.textura?.id === id, () => muda(() => S.textura = { id, f: 70 }))));
  return S.textura ? [deslizante('Intensidade', S.textura.f, 0, 100, v => S.textura.f = v, 70), t] : [t];
 },
 remover: () => M.video ? [el('p', { className: 'nota', textContent: 'Remover funciona em fotos.' })] : [
  el('p', { className: 'nota', textContent: 'Pinte sobre o que quer apagar. Funciona melhor em manchas e objetos pequenos.' }),
  deslizante('Pincel', pincelTam, 8, 120, v => pincelTam = v, 40)],
 video() {
  const q = S.video, seg = f => (f * M.dur).toFixed(1) + ' s';
  const info = el('p', { className: 'nota', textContent: `De ${seg(q.ini)} a ${seg(q.fim)}` });
  const corta = (lado, v) => { q[lado] = lado === 'ini' ? Math.min(v / 1000, q.fim - .02) : Math.max(v / 1000, q.ini + .02); M.el.currentTime = q[lado] * M.dur; info.textContent = `De ${seg(q.ini)} a ${seg(q.fim)}`; };
  return [info, deslizante('Início', q.ini * 1000, 0, 1000, v => corta('ini', v)), deslizante('Fim', q.fim * 1000, 0, 1000, v => corta('fim', v), 1000),
   fileira(...[.5, .75, 1, 1.5, 2].map(v => chip(v + 'x', q.vel === v, () => muda(() => { q.vel = v; M.el.playbackRate = v; })))),
   deslizante('Volume', q.vol, 0, 100, v => q.vol = v, 100)];
 },
 intro: () => [fileira(...INTROS.map(([id, n]) => chip(n, S.intro === id, () => muda(() => { S.intro = id; M.el.currentTime = S.video.ini * M.dur; toca(true); }))))],
 mais: () => [
  fileira(acao('Guardar como filtro', () => { const nome = prompt('Nome do filtro', 'Meu filtro'); if (!nome) return; grava('presets', [...le('presets', []), { nome, r: receita() }]); aviso('Guardado em Filtros > Meus.'); })),
  fileira(acao('Aplicar em várias fotos', () => escolhe('image/*', true, lote))),
  ...(M.video ? [] : [el('p', { className: 'nota', textContent: 'Carrossel: divide a foto em slides 4:5.' }), fileira(...[2, 3, 4].map(n => acao(n + ' slides', () => carrossel(n))))]),
  fileira(acao('Recomeçar', () => muda(() => { S = NOVO(); sel = -1; aplicaRemendos(); })), acao('Trocar arquivo', () => escolhe('image/*,video/*', false, f => abre(f[0])))),
 ],
};
function imagemNova() {
 escolhe('image/*', false, async ([f]) => {
  if (!f) return;
  const c = reduz(await imagem(f), 2048), semFundo = tela(c.width, c.height);
  // PNG com transparência precisa do canvas sem fundo branco
  const i = await imagem(f); c2d(semFundo).drawImage(i, 0, 0, c.width, c.height);
  const id = 'i' + Date.now(); imagens.set(id, semFundo);
  muda(() => novaCamada({ tipo: 'img', img: id }));
 });
}

function painel() {
 if (!M) return;
 fila = [];
 const barra = $('barra'), p = $('painel');
 const rolagem = p.querySelector('.tira')?.scrollLeft, rolaLista = p.querySelector('.lista')?.scrollTop;
 p.replaceChildren(...(ferramenta ? PAINEIS[ferramenta]() : []));
 const t = p.querySelector('.tira'), l = p.querySelector('.lista'); if (t && rolagem) t.scrollLeft = rolagem; if (l && rolaLista) l.scrollTop = rolaLista;
 if (ferramenta) barra.replaceChildren(el('button', { className: 'volta', textContent: '‹ Voltar', onclick: () => { ferramenta = null; sel = -1; subaba = 0; aberto = false; painel(); pinta(); } }), el('strong', { textContent: FERRAMENTAS.find(f => f[0] === ferramenta)[1] }));
 else barra.replaceChildren(...FERRAMENTAS.filter(f => !f[2] || (f[2] === 'video') === M.video).map(([id, n]) => el('button', { className: 'ferr', onclick: () => { ferramenta = id; subaba = 0; aberto = false; painel(); pinta(); } }, icone(id), el('span', { textContent: n }))));
 esvazia();
}

// ---------- gestos na prévia ----------
const previa = $('previa'), dedos = new Map();
let gesto = null, segura;
const uv = e => { const r = previa.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function acha([x, y]) {
 const w = previa.width, h = previa.height;
 for (let i = S.camadas.length - 1; i >= 0; i--) {
  const k = S.camadas[i], m = medeCamada(k, w, h), a = -k.rot * Math.PI / 180, dx = (x - k.x) * w, dy = (y - k.y) * h;
  if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= m.larg / 2 + 16 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= m.alt / 2 + 16) return i;
 }
 return -1;
}
previa.onpointerdown = e => {
 previa.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e);
 const p = uv(e);
 if (ferramenta === 'remover' && !M.video) { const r = previa.getBoundingClientRect(); pincel = { pontos: [p], raio: pincelTam / 2 / r.width }; return pinta(); }
 if (dedos.size === 2 && S.camadas[sel]) { const [a, b] = [...dedos.values()]; gesto = { d: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), a: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX), s: S.camadas[sel].s, rot: S.camadas[sel].rot }; clearTimeout(segura); return; }
 const i = acha(p);
 if (i >= 0) {
  sel = i; const k = S.camadas[i]; gesto = { dx: k.x - p[0], dy: k.y - p[1] };
  const alvoF = { texto: 'texto', emoji: 'adesivo', img: 'camada' }[k.tipo];
  if (ferramenta !== alvoF) ferramenta = alvoF;
  painel(); pinta(); return;
 }
 if (sel >= 0) { sel = -1; painel(); }
 segura = setTimeout(() => { segurando = true; pinta(); }, 220);
};
previa.onpointermove = e => {
 if (!dedos.has(e.pointerId)) return;
 dedos.set(e.pointerId, e);
 if (pincel) { pincel.pontos.push(uv(e)); return pinta(); }
 const k = S.camadas[sel];
 if (!gesto || !k) return;
 if (dedos.size === 2 && gesto.d) { const [a, b] = [...dedos.values()]; k.s = Math.max(.15, Math.min(4, gesto.s * Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) / gesto.d)); k.rot = gesto.rot + (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) - gesto.a) * 180 / Math.PI; }
 else if (gesto.dx != null) { const p = uv(e); k.x = p[0] + gesto.dx; k.y = p[1] + gesto.dy; }
 pinta();
};
previa.onpointerup = previa.onpointercancel = e => {
 dedos.delete(e.pointerId); clearTimeout(segura);
 if (segurando) { segurando = false; pinta(); }
 else if (M?.video && !gesto && !pincel && e.type === 'pointerup') toca();
 if (pincel) {
  const [w, h] = saida(LADO_PREVIA), f = mapeia(S.geo, M.W, M.H, w, h), o = f(0, 0), u = f(1, 0), escala = Math.hypot(u[0] - o[0], u[1] - o[1]);
  S.remendos.push({ pontos: pincel.pontos.map(p => f(p[0] * w, p[1] * h).map(Math.round)), raio: Math.round(pincel.raio * w * escala) });
  pincel = null; aviso('Apagando…');
  setTimeout(() => { aplicaRemendos(); marca(); miniCache.clear(); aviso(''); pinta(); }, 30);
 }
 if (!dedos.size) { if (gesto) { marca(); painel(); } gesto = null; }
};
previa.oncontextmenu = e => e.preventDefault();

function toca(forca) {
 const v = M.el;
 if (forca || v.paused) { if (v.currentTime >= S.video.fim * M.dur - .05) v.currentTime = S.video.ini * M.dur; v.playbackRate = S.video.vel; v.play(); }
 else v.pause();
 $('tocar').textContent = v.paused ? '▶' : '❚❚';
}

// ---------- botões fixos ----------
$('abreFoto').onclick = () => escolhe('image/*', false, f => abre(f[0]));
$('abreVideo').onclick = () => escolhe('video/*', false, f => abre(f[0]));
$('abreColagem').onclick = () => escolhe('image/*', true, colagem);
$('fechar').onclick = () => { if (ocupado) return; if (M?.video) M.el.pause(); M = null; document.body.classList.add('inicio'); oferece(); };
$('desfaz').onclick = () => volta(hist, refaz);
$('refaz').onclick = () => volta(refaz, hist);
$('salvar').onclick = salva;
$('tocar').onclick = () => toca();
$('tempo').oninput = e => { M.el.currentTime = e.target.value * M.dur; };
$('prontaFecha').onclick = () => $('pronta').close();
addEventListener('paste', e => abre(e.clipboardData.files[0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); abre(e.dataTransfer.files[0]); });
async function oferece() {
 try {
  const p = await disco('readonly', s => s.get('atual'));
  $('continua').hidden = !p;
  if (p) $('continua').onclick = () => abre(p.file, p.S);
 } catch (e) { console.warn(e); }
}
oferece();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn(e));

// Autoteste: rode testar() no console. Cada filtro, efeito, textura e ajuste precisa mudar a imagem.
window.testar = async () => {
 const c = tela(600, 800), x = c2d(c), g = x.createLinearGradient(0, 0, 600, 800); g.addColorStop(0, '#123'); g.addColorStop(.5, '#e8b090'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, 600, 800);
 for (let i = 0; i < 160; i++) { x.fillStyle = `hsl(${i * 37} 70% 50%)`; x.fillRect(i * 97 % 600, i * 61 % 800, 40, 30); }
 await abre(new File([await new Promise(r => c.toBlob(r))], 'teste.png', { type: 'image/png' }));
 const px = E => { const [w, h] = [300, 400], k = tela(w, h); c2d(k).drawImage(renderiza(E, w, h, { tempo: 1.3, detectar: false }), 0, 0); return c2d(k).getImageData(0, 0, w, h).data; };
 const dif = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); s += d; m = Math.max(m, d); } return [s / a.length, m]; };
 const base = px(NOVO()), falhas = [];
 const confere = (nome, E) => { const [, max] = dif(px({ ...NOVO(), ...E }), base); if (max < 6) falhas.push(nome); const erro = gl.getError(); if (erro) falhas.push(nome + ' gl ' + erro); };
 for (const f of TODOS_F) confere('filtro ' + f.id, { filtro: { id: f.id, v: 0, f: 100, borrao: 0, grao: 0 } });
 for (const f of TODOS_E) confere('efeito ' + f.id, { efeito: { id: f.id, f: 100 } });
 for (const [id] of TEXTURAS) confere('textura ' + id, { textura: { id, f: 100 } });
 for (const [id] of achata(AJUSTES).map(a => a)) if (id !== 'fundo') confere('ajuste ' + id, { aj: { [id]: 100 } });
 confere('hsl', { hsl: HSL_CORES.map(() => [100, 100, 0]) });
 confere('texto', { camadas: [{ tipo: 'texto', texto: 'Oi', estilo: 'titulo', cor: '#ff0000', x: .5, y: .5, s: 2, rot: 0 }] });
 confere('recorte', { geo: { ...NOVO().geo, formato: '1:1', rot: 1 } });
 const igual = dif(px({ ...NOVO(), filtro: { id: TODOS_F[0].id, v: 0, f: 0, borrao: 0, grao: 0 } }), base)[1];
 if (igual > 2) falhas.push('intensidade 0 altera a foto: ' + igual);
 const [w, h] = saida(MAX); if (w !== 600 || h !== 800) falhas.push(`tamanho ${w}x${h}`);
 const final = await fotoFinal(); if (!(final.blob.size > 1000 && final.w === 600)) falhas.push('exportação');
 return falhas.length ? falhas : 'ok';
};
