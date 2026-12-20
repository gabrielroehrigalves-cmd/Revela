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

const FERRAMENTAS = [['colagem', 'Colagem', () => !!S.colagem && !S.base], ['carrossel', 'Carrossel', () => !!S.carrossel], ['efeitos', 'Efeitos'], ['filtros', 'Filtros'], ['ajustes', 'Ajustes'], ['recorte', 'Recorte', () => !S.carrossel], ['texto', 'Texto'], ['camada', 'Sobrepor', () => !M.video], ['remover', 'Remover', () => !M.video && !S.carrossel], ['beleza', 'Beleza', () => !M.video], ['textura', 'Textura'], ['video', 'Cortar', () => M.video], ['volume', 'Volume', () => M.video], ['adesivo', 'Adesivos'], ['intro', 'Intro'], ['mais', 'Mais']];
Object.assign(ICONES, { colagem: 'M4 4h16v16H4zM4 12h16M12 12v8', carrossel: 'M7 5h10v14H7zM3 7v10M21 7v10', volume: 'M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 010 6' });

let aberto = false, ctl = 0;             // controles finos do item escolhido / subaba da barra
let pincelando = null;                   // edição seletiva: 'filtro' | 'efeito'
const brocha = { apaga: true, tam: 60, dureza: 50, forca: 100 };
let termo = null, cel = -1, corHSL = 0;  // busca, célula da colagem, cor do HSL
let rolaFerramentas = 0;                 // rolagem da barra de ferramentas ao voltar de uma

// régua: nome à esquerda, valor à direita
function deslizante(nome, valor, min, max, muda, padrao = 0) {
 const i = el('input', { type: 'range', min, max, value: valor, ariaLabel: nome }), o = el('output', { textContent: Math.round(valor) });
 i.oninput = () => { o.textContent = Math.round(i.value); muda(+i.value); pinta(); };
 i.onchange = () => marca();
 const n = el('button', { className: 'rotulo', textContent: nome, title: 'Voltar ao padrão', onclick: () => { i.value = padrao; i.oninput(); marca(); } });
 return el('div', { className: 'slider' }, n, o, i);
}
const fileira = (...f) => el('div', { className: 'fileira' }, ...f);
const tira = (...f) => el('div', { className: 'tira' }, ...f);
const marcado = (b, on) => { b.setAttribute('aria-pressed', !!on); return b; };
const chip = (t, on, fn) => marcado(el('button', { className: 'chip', textContent: t, onclick: fn }), on);
const acao = (t, fn) => el('button', { className: 'chip acao', textContent: t, onclick: fn });
const nota = t => el('p', { className: 'nota', textContent: t });
const lista = (...f) => el('div', { className: 'lista' }, ...f);
const muda = fn => { fn(); marca(); painel(); pinta(); };
const amostras = (cores, atual, fn) => fileira(...cores.map((c, i) => { const b = el('button', { className: 'cor', ariaLabel: c ? 'Cor ' + c : 'Sem cor', textContent: c ? '' : '⦸', onclick: () => fn(i, c) }); b.style.background = c; return marcado(b, atual === i || atual === c); }));
const FUNDOS = ['#ffffff', '#000000', '#e8dcc8', '#ff9ad5', '#8ec5ff', '#c6f36b'];
// abas de categoria: devolve [fileira, índice atual]
function categorias(nomes) {
 subaba = Math.max(0, Math.min(subaba, nomes.length - 1));
 return [fileira(...nomes.map((n, i) => chip(n, i === subaba, () => { subaba = i; painel(); }))), subaba];
}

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
const DA_RECEITA = ['aj', 'hsl', 'bel', 'cabelo', 'tomPele', 'olhoCor', 'filtro', 'efeito', 'textura'];
const receita = () => Object.fromEntries(DA_RECEITA.map(k => [k, clone(S[k])]));

const PADRAO = { filtro: f => filtroPadrao(f), efeito: f => ({ id: f.id, f: 80 }) };
const GRUPOS = { filtro: FILTROS, efeito: EFEITOS };
// [rótulo, campo, mínimo, padrão] — sem padrão, vale o do próprio item
const CONTROLES = {
 filtro: [['Filtro', 'f', 0], ['Desfoque', 'borrao', 0], ['Grão', 'grao', 0]],
 efeito: [['Intensidade', 'f', 0, 80], ['Opacidade', 'op', 0, 100], ['Matiz', 'matiz', -100, 0], ['Desfoque', 'desfoque', 0, 0], ['Grão', 'grao', 0, 0]],
};
function escolheItem(campo, f) {
 if (S[campo]?.id === f.id) { aberto = true; ctl = 0; return painel(); } // 2º toque abre os controles
 muda(() => S[campo] = PADRAO[campo](f)); aviso(f.nome);
}
function cartaoItem(campo, f, vazio) {
 const on = S[campo]?.id === f.id;
 const c = cartao(f.nome, miniatura(campo + f.id, { ...vazio, [campo]: PADRAO[campo](f) }), on, () => escolheItem(campo, f));
 if (on) c.classList.add('ajustavel');
 return c;
}
function favorita(id) { const favs = le('favoritos', []); grava('favoritos', favs.includes(id) ? favs.filter(x => x !== id) : [...favs, id]); painel(); }
function listaComMiniaturas(campo) {
 const todos = achata(GRUPOS[campo]), vazio = { ...NOVO(), geo: S.geo }, item = S[campo] && todos.find(x => x.id === S[campo].id);
 if (aberto && item) {
  const [nome, k, min, pad] = CONTROLES[campo][ctl] || CONTROLES[campo][0], p = pad ?? PADRAO[campo](item)[k];
  return [deslizante(nome, S[campo][k] ?? p, min, 100, v => S[campo][k] = v, p)];
 }
 aberto = false;
 const favs = le('favoritos', []), meus = campo === 'filtro' ? le('presets', []) : [];
 const abas = [...GRUPOS[campo], ['Favoritos', todos.filter(f => favs.includes(f.id))], ...(campo === 'filtro' ? [['Meus', []]] : [])];
 const itens = tira(), linha = fileira();
 linha.classList.add('selecionado');
 if (item) {
  linha.append(acao('⌫ Pincel', () => { pincelando = campo; painel(); }));
  if (campo === 'filtro') linha.append(...[0, 1, 2].map(v => marcado(el('button', { className: 'var', ariaLabel: 'Variação ' + (v + 1), onclick: () => { muda(() => S.filtro.v = v); aviso(`${item.nome} ${v + 1}`); } }, miniatura('var' + item.id + v, { ...vazio, filtro: { ...PADRAO.filtro(item), v } })), S.filtro.v === v)));
  const fav = favs.includes(item.id), b = chip(fav ? '★' : '☆', fav, () => favorita(item.id));
  b.ariaLabel = 'Favoritar';
  linha.append(b);
 }
 if (termo !== null) {
  const q = el('input', { type: 'search', value: termo, placeholder: 'Buscar', ariaLabel: 'Buscar' });
  // só a tira é refeita, para o teclado não fechar
  q.oninput = () => { termo = q.value; fila = []; const r = busca(termo)[campo + 's']; itens.replaceChildren(...(r.length || !termo ? r.map(f => cartaoItem(campo, f, vazio)) : [nota('Nada encontrado.')])); esvazia(); };
  setTimeout(q.oninput);
  return [linha, fileira(q, acao('Fechar', () => { termo = null; painel(); })), itens];
 }
 const [tabs, i] = categorias(abas.map(a => a[0]));
 const lupa = el('button', { className: 'lupa', textContent: '⌕', ariaLabel: 'Buscar', onclick: () => { termo = ''; painel(); $('painel').querySelector('[type=search]').focus(); } });
 itens.append(cartao('Nenhum', miniatura('nada', vazio), !S[campo], () => muda(() => S[campo] = null)));
 if (abas[i][0] === 'Meus') {
  meus.forEach((p, n) => {
   const c = cartao(p.nome, miniatura('meu' + JSON.stringify(p.r), { ...vazio, ...p.r, bel: {}, cabelo: { i: 0, f: 0 } }), false, () => muda(() => Object.assign(S, clone(p.r))));
   const x = el('button', { className: 'apaga', textContent: '✕', ariaLabel: 'Apagar ' + p.nome, onclick: () => { if (confirm(`Apagar "${p.nome}"?`)) { meus.splice(n, 1); grava('presets', meus); painel(); } } });
   itens.append(el('span', { className: 'preset' }, c, x));
  });
  if (!meus.length) itens.append(nota('Salve sua receita no botão ＋ sobre a foto.'));
 }
 itens.append(...abas[i][1].map(f => cartaoItem(campo, f, vazio)));
 return [linha, el('div', { className: 'abas' }, tabs, lupa), itens];
}
function guardaPreset() {
 const nome = prompt('Nome do filtro', 'Meu filtro'); if (!nome) return;
 grava('presets', [...le('presets', []), { nome, r: receita() }]); aviso('Guardado em Filtros > Meus.'); painel();
}

// ---------- camadas ----------
function novaCamada(c) { S.camadas.push({ x: .5, y: .5, s: 1, rot: 0, alfa: 1, ...c }); sel = S.camadas.length - 1; }
function controlesCamada() {
 const k = S.camadas[sel];
 if (!k) return [];
 return [deslizante('Tamanho', k.s * 100, 15, 400, v => k.s = v / 100, 100), deslizante('Giro', k.rot, -180, 180, v => k.rot = v), deslizante('Opacidade', (k.alfa ?? 1) * 100, 5, 100, v => k.alfa = v / 100, 100),
  fileira(acao('Duplicar', () => muda(() => novaCamada({ ...clone(k), x: k.x + .05, y: k.y + .05 }))), acao('Excluir', () => muda(() => { S.camadas.splice(sel, 1); sel = -1; })), acao('Pronto', () => { sel = -1; painel(); pinta(); }))];
}
function corDoTexto(k) {
 const cor = el('input', { type: 'color', value: k.cor, ariaLabel: 'Cor do texto' });
 cor.oninput = () => { k.cor = cor.value; pinta(); }; cor.onchange = () => marca();
 return fileira(cor, ...['#ffffff', '#000000', '#ffd45c', '#ff6b6b', '#8ec5ff', '#b8f26a', '#ff9ad5'].map(c => { const b = el('button', { className: 'cor', ariaLabel: c, onclick: () => muda(() => k.cor = c) }); b.style.background = c; return marcado(b, k.cor === c); }));
}

// ---------- painéis ----------
// subabas que tomam o lugar das ferramentas na barra inferior
const SUBABAS = {
 ajustes: () => AJUSTES.map(a => a[0]),
 beleza: () => M.video ? null : [...BELEZA.map(a => a[0]), 'Tom', 'Cabelo'],
 recorte: () => ['Proporção', 'Girar'],
 texto: () => S.camadas[sel]?.tipo === 'texto' ? ['Estilo', 'Cor', 'Formato', 'Ajuste'] : null,
 colagem: () => ['Modelo', 'Proporção', 'Borda', 'Foto'],
 carrossel: () => ['Slides', 'Proporção', 'Fundo', 'Posição'],
 textura: () => aberto && S.textura ? ['Opacidade', 'Escala', 'Giro', 'Espelho', 'Cor'] : null,
 filtros: () => aberto && S.filtro ? CONTROLES.filtro.map(c => c[0]) : null,
 efeitos: () => aberto && S.efeito ? CONTROLES.efeito.map(c => c[0]) : null,
};
function cartaoForma(nome, legenda, r, on, fn) {
 const forma = el('i'); forma.style.aspectRatio = r;
 return marcado(el('button', { className: 'forma', onclick: fn }, forma, el('span', { textContent: nome }), el('small', { textContent: legenda })), on);
}
const proporcoes = (atual, fn) => tira(...FORMATOS.filter(f => f[2]).map(([id, n, r]) => cartaoForma(id, n === id ? '' : n, r, atual === id, () => fn(id))));
let quadrosDe = null, quadrosProntos = null;
const PAINEIS = {
 filtros: () => listaComMiniaturas('filtro'),
 efeitos: () => listaComMiniaturas('efeito'),
 ajustes() {
  const [grupo, itens] = AJUSTES[ctl] || AJUSTES[0];
  if (grupo === 'HSL') return [amostras(HSL_CORES.map(c => `hsl(${c[1] * 360} 70% 55%)`), corHSL, i => { corHSL = i; painel(); }), lista(...['Matiz', 'Saturação', 'Luz'].map((n, j) => deslizante(n, S.hsl[corHSL][j], -100, 100, v => S.hsl[corHSL][j] = v)))];
  return [lista(...itens.map(([id, n, min]) => deslizante(n, S.aj[id] || 0, min, 100, v => S.aj[id] = v)))];
 },
 beleza() {
  if (M.video) return [nota('Beleza funciona em fotos.')];
  const nome = SUBABAS.beleza()[ctl] || 'Pele';
  if (nome === 'Cabelo') return [amostras(CORES_CABELO, S.cabelo.i, i => muda(() => S.cabelo.i = i)), deslizante('Intensidade', S.cabelo.f, 0, 100, v => S.cabelo.f = v, 60)];
  if (nome === 'Tom') return [amostras(TONS_PELE, S.tomPele.i, i => muda(() => S.tomPele.i = i)), deslizante('Intensidade', S.tomPele.f, 0, 100, v => S.tomPele.f = v, 75)];
  const itens = BELEZA.find(b => b[0] === nome)[1].map(([id, n, min]) => deslizante(n, S.bel[id] || 0, min, 100, v => S.bel[id] = v));
  if (nome !== 'Olhos') return [lista(...itens)];
  return [lista(nota('Cor dos olhos'), amostras(CORES_OLHO, S.olhoCor.i, i => muda(() => S.olhoCor.i = i)), deslizante('Força da cor', S.olhoCor.f, 0, 100, v => S.olhoCor.f = v, 60), ...itens)];
 },
 recorte() {
  const G = S.geo, { RW, RH, CW, CH } = medidas(G, M.W, M.H);
  if (ctl === 1) return [fileira(acao('↻ Girar 90°', () => muda(() => G.rot = (G.rot + 1) % 4)), acao('⇋ Espelhar', () => muda(() => G.espelho = !G.espelho)), acao('Restaurar', () => muda(() => S.geo = NOVO().geo))), deslizante('Ângulo', G.angulo, -45, 45, v => G.angulo = v)];
  return [tira(...FORMATOS.map(([id, n, r]) => cartaoForma(id === 'livre' ? n : id, id === 'livre' || n === id ? '' : n, r || M.W / M.H, G.formato === id, () => muda(() => { G.formato = id; G.cx = G.cy = 0; })))),
   nota(RW - CW > 1 || RH - CH > 1 ? 'Arraste a foto para reposicionar o corte.' : '')];
 },
 texto() {
  const cats = [...new Set(TEXTOS.map(t => t.cat || 'Básico'))], [tabs, i] = categorias(cats), k = S.camadas[sel];
  const estilos = fileira(acao('+ Texto', () => muda(() => novaCamada({ tipo: 'texto', texto: 'Seu texto', estilo: 'titulo', cor: '#ffffff' }))),
   ...TEXTOS.filter(t => (t.cat || 'Básico') === cats[i]).map(e => { const b = chip(e.nome, k?.estilo === e.id, () => muda(() => { if (k?.tipo === 'texto') k.estilo = e.id; else novaCamada({ tipo: 'texto', texto: 'Seu texto', estilo: e.id, cor: '#ffffff' }); })); b.classList.add('estilo'); b.style.fontFamily = e.fonte; return b; }));
  if (k?.tipo !== 'texto') return [tabs, estilos];
  if (ctl === 1) return [corDoTexto(k)];
  if (ctl === 2) return [fileira(...[['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']].map(([v, n]) => chip(n, (k.alinha || 'center') === v, () => muda(() => k.alinha = v)))),
   deslizante('Letras', k.espaco || 0, -5, 60, v => k.espaco = v), deslizante('Linhas', (k.entre || 1.15) * 100, 80, 220, v => k.entre = v / 100, 115)];
  if (ctl === 3) return [lista(...controlesCamada())];
  const t = el('textarea', { value: k.texto, rows: 2, ariaLabel: 'Texto' });
  t.oninput = () => { k.texto = t.value; pinta(); }; t.onchange = () => marca();
  return [t, tabs, estilos];
 },
 adesivo() {
  const p = [fileira(acao('+ Minha imagem', () => imagemNova())), el('div', { className: 'emojis' }, ...EMOJIS.map(e => el('button', { textContent: e, onclick: () => muda(() => novaCamada({ tipo: 'emoji', texto: e })) })))];
  if (S.camadas[sel] && S.camadas[sel].tipo !== 'texto') p.unshift(lista(...controlesCamada()));
  return p;
 },
 camada() {
  return [fileira(acao('+ Foto por cima', () => imagemNova())), S.camadas[sel]?.tipo === 'img' ? lista(...controlesCamada()) : nota('Arraste para mover. Use dois dedos para redimensionar e girar.')];
 },
 textura() {
  const T = S.textura;
  if (aberto && T) return [[
   () => deslizante('Opacidade', T.f, 0, 100, v => T.f = v, 70),
   () => deslizante('Escala', T.esc || 100, 50, 300, v => T.esc = v, 100),
   () => deslizante('Giro', T.rot || 0, -180, 180, v => T.rot = v),
   () => fileira(chip('Espelhar', T.esp, () => muda(() => T.esp = !T.esp))),
   () => amostras(['', '#ff6b6b', '#ffd45c', '#b8f26a', '#8ec5ff', '#c59bff', '#ff9ad5'], T.cor || '', (i, c) => muda(() => T.cor = c)),
  ][ctl]()];
  aberto = false;
  const cats = [...new Set(TEXTURAS.map(t => t[2]))], [tabs, i] = categorias(cats), vazio = { ...NOVO(), geo: S.geo };
  return [tabs, tira(cartao('Nenhuma', miniatura('nada', vazio), !T, () => muda(() => S.textura = null)),
   ...TEXTURAS.filter(t => t[2] === cats[i]).map(([id, n]) => {
    const on = T?.id === id, c = cartao(n, miniatura('tx' + id, { ...vazio, textura: { id, f: 80 } }), on, () => { if (on) { aberto = true; ctl = 0; painel(); } else { muda(() => S.textura = { id, f: 70 }); aviso(n); } });
    if (on) c.classList.add('ajustavel');
    return c;
   }))];
 },
 remover: () => M.video ? [nota('Remover funciona em fotos.')] : [
  nota('Pinte sobre o que quer apagar. Funciona melhor em manchas e objetos pequenos.'),
  deslizante('Pincel', pincelTam, 8, 120, v => pincelTam = v, 40)],
 pincel: () => [
  fileira(chip('Apagar', brocha.apaga, () => { brocha.apaga = true; painel(); }), chip('Restaurar', !brocha.apaga, () => { brocha.apaga = false; painel(); }), acao('Limpar', () => muda(() => S.mascara = { ...S.mascara, [pincelando]: [] }))),
  lista(deslizante('Tamanho', brocha.tam, 10, 160, v => brocha.tam = v, 60), deslizante('Dureza', brocha.dureza, 0, 100, v => brocha.dureza = v, 50), deslizante('Força', brocha.forca, 5, 100, v => brocha.forca = v, 100))],
 video() {
  const q = S.video, dur = M.dur;
  const info = nota(''), tiraQ = el('div', { className: 'quadros' }), faixa = el('div', { className: 'corte' }, tiraQ);
  const marcaFaixa = () => { faixa.style.setProperty('--a', q.ini * 100 + '%'); faixa.style.setProperty('--b', q.fim * 100 + '%'); info.textContent = `De ${(q.ini * dur).toFixed(1)} s a ${(q.fim * dur).toFixed(1)} s · final ${((q.fim - q.ini) * dur / q.vel).toFixed(1)} s`; };
  for (const [lado, n] of [['ini', 'Início'], ['fim', 'Fim']]) {
   const i = el('input', { type: 'range', min: 0, max: 1, step: .001, value: q[lado], ariaLabel: n });
   i.oninput = () => { q[lado] = lado === 'ini' ? Math.min(+i.value, q.fim - .02) : Math.max(+i.value, q.ini + .02); i.value = q[lado]; M.el.currentTime = q[lado] * dur; marcaFaixa(); };
   i.onchange = () => marca(); faixa.append(i);
  }
  marcaFaixa();
  if (quadrosDe !== M.el.src) { quadrosDe = M.el.src; quadrosProntos = quadros(8); }
  quadrosProntos.then(l => tiraQ.append(...l));
  return [info, faixa, fileira(...[.5, .75, 1, 1.5, 2].map(v => chip(v + 'x', q.vel === v, () => muda(() => { q.vel = v; M.el.playbackRate = v; }))))];
 },
 volume: () => [deslizante('Volume', S.video.vol, 0, 100, v => S.video.vol = v, 100)],
 intro() {
  const cats = [...new Set(INTROS.slice(1).map(i => i[2]))], [tabs, i] = categorias(cats);
  const usa = id => () => { muda(() => S.intro = id); if (M.video) { M.el.currentTime = S.video.ini * M.dur; toca(true); } else tocaIntro(); };
  return [tabs, fileira(chip('Nenhuma', !S.intro, usa('')), ...INTROS.filter(n => n[2] === cats[i]).map(([id, n]) => chip(n, S.intro === id, usa(id)))), nota(!M.video && S.intro ? 'Com intro, a foto é salva como vídeo.' : '')];
 },
 colagem() {
  const C = S.colagem;
  if (ctl === 0) return [tira(...COLAGENS[C.celulas.length].map((m, n) => {
   const d = el('i', { className: 'modelo' }, ...m.map(([x, y, w, h]) => { const c = el('b'); c.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`; return c; }));
   return marcado(el('button', { className: 'forma', ariaLabel: 'Modelo ' + (n + 1), onclick: () => muda(() => C.modelo = n) }, d), C.modelo === n);
  }))];
  if (ctl === 1) return [proporcoes(C.prop, id => muda(() => C.prop = id))];
  if (ctl === 2) return [amostras(FUNDOS, C.cor, (i, c) => muda(() => C.cor = c)), deslizante('Largura', C.borda, 0, 100, v => C.borda = v, 24)];
  const c = C.celulas[cel];
  if (!c) return [nota('Toque numa foto da colagem. Arraste para mover e use dois dedos para dar zoom.')];
  return [fileira(acao('Trocar foto', () => escolhe('image/*', false, async ([f]) => { if (f) { await trocaCelula(cel, f); painel(); } }))), deslizante('Zoom', c.z * 100, 100, 400, v => c.z = v / 100, 100)];
 },
 carrossel() {
  const K = S.carrossel, poe = op => { modoCarrossel(op); painel(); };
  if (ctl === 1) return [proporcoes(K.prop, id => poe({ prop: id }))];
  if (ctl === 2) return [amostras(FUNDOS, K.fundo, (i, c) => poe({ fundo: c })), deslizante('Margem', K.margem, 0, 200, v => K.margem = v), fileira(chip('Foto inteira', K.inteira, () => poe({ inteira: !K.inteira })))];
  if (ctl === 3) return [deslizante('Zoom', K.z * 100, 100, 400, v => K.z = v / 100, 100), nota('Arraste a foto para reposicionar.')];
  return [fileira(...[2, 3, 4, 5, 6].map(n => chip(n + ' slides', K.n === n, () => poe({ n })))), fileira(acao('Desligar carrossel', () => { modoCarrossel(null); ferramenta = null; painel(); }))];
 },
 mais: () => [
  fileira(acao('Guardar como filtro', guardaPreset)),
  fileira(acao('Aplicar em várias fotos', () => escolhe('image/*', true, lote))),
  ...(M.video || S.carrossel ? [] : [fileira(acao('Modo carrossel', () => abreFerramenta('carrossel', () => modoCarrossel({ n: 3 }))))]),
  fileira(acao('Recomeçar', () => muda(recomeca)), acao('Trocar arquivo', troca)),
 ],
};
function imagemNova() {
 escolhe('image/*', false, async ([f]) => {
  if (!f) return;
  const id = await novaImagem(f);
  muda(() => novaCamada({ tipo: 'img', img: id }));
 });
}
const troca = () => escolhe('image/*,video/*', false, f => abre(f[0]));

function abreFerramenta(id, antes) { antes?.(); ferramenta = id; subaba = ctl = 0; aberto = false; pincelando = null; termo = null; cel = -1; painel(); }
function voltaNivel() {
 if (pincelando) pincelando = null;
 else if (aberto) aberto = false;
 else { ferramenta = null; sel = -1; subaba = 0; termo = null; }
 ctl = 0; painel();
}
const botaoBarra = (nome, on, fn, ic) => marcado(el('button', { className: 'ferr', onclick: fn }, ic ? icone(ic) : null, el('span', { textContent: nome })), on);
function painel() {
 if (!M) return;
 fila = [];
 const barra = $('barra'), p = $('painel'), rolaveis = () => [...p.querySelectorAll('.fileira,.tira,.lista')];
 if (!ferramenta) { aberto = false; pincelando = null; termo = null; }
 if (pincelando && !S[pincelando]) pincelando = null;
 // ao redesenhar a mesma tela, mantém a rolagem das fileiras
 const tela_ = [ferramenta, ctl, aberto, pincelando].join(), antes = p.dataset.tela === tela_ ? rolaveis().map(e => [e.scrollLeft, e.scrollTop]) : [];
 p.dataset.tela = tela_;
 p.replaceChildren(...(ferramenta ? PAINEIS[pincelando ? 'pincel' : ferramenta]() : []));
 rolaveis().forEach((e, i) => { if (antes[i]) [e.scrollLeft, e.scrollTop] = antes[i]; });
 const subs = ferramenta && !pincelando ? SUBABAS[ferramenta]?.() : null;
 const volta_ = el('button', { className: 'volta', textContent: '‹', ariaLabel: 'Voltar', onclick: voltaNivel });
 // cada nível da barra tem a própria rolagem: subaba nova começa do início, sob o voltar nada fica escondido
 const nivel = ferramenta ? [ferramenta, aberto, pincelando].join() : '', rola = barra.dataset.nivel === nivel ? barra.scrollLeft : nivel ? 0 : rolaFerramentas;
 if (!barra.dataset.nivel) rolaFerramentas = barra.scrollLeft;
 barra.dataset.nivel = nivel;
 barra.replaceChildren(...(ferramenta ? [volta_] : []), ...(pincelando ? [el('strong', { textContent: 'Pincel' })]
  : subs ? subs.map((n, i) => botaoBarra(n, i === ctl, () => { ctl = i; painel(); }))
  : FERRAMENTAS.filter(f => !f[2] || f[2]()).map(([id, n]) => botaoBarra(n, id === ferramenta, () => abreFerramenta(id), id))));
 barra.scrollLeft = rola;
 document.body.classList.toggle('com-painel', !!ferramenta);
 document.body.classList.toggle('controles', aberto);
 document.body.classList.remove('limpo');
 $('guarda').hidden = !(S.filtro || S.efeito || S.textura || Object.values(S.aj).some(Boolean));
 if (!le('dica', 0)) { grava('dica', 1); setTimeout(() => aviso('Segure a foto para ver o original. Um toque esconde os botões.'), 200); }
 esvazia();
 pinta();
}

// ---------- gestos na prévia ----------
const previa = $('previa'), dedos = new Map();
let gesto = null, segura, toque = null;
const uv = e => { const r = previa.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function acha([x, y]) {
 const w = previa.width, h = previa.height;
 for (let i = S.camadas.length - 1; i >= 0; i--) {
  const k = S.camadas[i], m = medeCamada(k, w, h), a = -k.rot * Math.PI / 180, dx = (x - k.x) * w, dy = (y - k.y) * h;
  if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= m.larg / 2 + 16 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= m.alt / 2 + 16) return i;
 }
 return -1;
}
const naBase = p => mapeia(S.geo, M.W, M.H, 1, 1)(...p); // uv da prévia -> px da imagem de origem
const dois = () => { const [a, b] = [...dedos.values()]; return [Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX)]; };
const limita = v => Math.max(-1, Math.min(1, v));
// foto dentro de uma caixa (colagem ou carrossel): arrastar move x/y de -1 a 1, dois dedos dão zoom
function arrastaFoto(foto, img, [, , dw, dh], cheia, p) {
 const k = (cheia ? Math.max : Math.min)(dw / img.width, dh / img.height) * foto.z;
 return { foto, p0: naBase(p), x: foto.x, y: foto.y, sx: (dw - img.width * k) / 2, sy: (dh - img.height * k) / 2 };
}
previa.onpointerdown = e => {
 previa.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e);
 const p = uv(e), r = previa.getBoundingClientRect();
 if (dedos.size === 2) {
  clearTimeout(segura); pincel = null; toque = null;
  const [d, a] = dois(), k = S.camadas[sel];
  if (gesto?.foto) gesto = { foto: gesto.foto, d, z: gesto.foto.z }; else if (k) gesto = { d, a, s: k.s, rot: k.rot };
  return pinta();
 }
 toque = [e.clientX, e.clientY]; gesto = null;
 if (pincelando) { pincel = { pontos: [p], raio: brocha.tam / 2 / r.width, seletivo: pincelando }; return pinta(); }
 if (ferramenta === 'remover' && !M.video && !S.carrossel) { pincel = { pontos: [p], raio: pincelTam / 2 / r.width }; return pinta(); }
 const i = acha(p);
 if (i >= 0) {
  sel = i; const k = S.camadas[i]; gesto = { dx: k.x - p[0], dy: k.y - p[1] }; toque = null;
  const alvoF = { texto: 'texto', emoji: 'adesivo', img: 'camada' }[k.tipo];
  if (ferramenta !== alvoF) { ferramenta = alvoF; aberto = false; ctl = subaba = 0; }
  return painel();
 }
 if (sel >= 0) { sel = -1; toque = null; painel(); }
 const c = celulaEm(...p);
 if (c >= 0) {
  if (ferramenta !== 'colagem' || cel !== c || ctl !== 3) { ferramenta = 'colagem'; aberto = false; cel = c; ctl = 3; painel(); }
  gesto = arrastaFoto(S.colagem.celulas[c], imagens.get(S.colagem.celulas[c].img), caixas(S.colagem, M.W, M.H)[c], true, p);
 } else if (ferramenta === 'carrossel') {
  const K = S.carrossel, m = K.margem || 0, img = S.base ? imagens.get(S.base) : S.colagem ? telas.colagem : M.original;
  gesto = arrastaFoto(K, img, [m, m, M.W - 2 * m, M.H - 2 * m], !K.inteira, p);
 } else if (ferramenta === 'recorte') gesto = { corte: p, cx: S.geo.cx, cy: S.geo.cy };
 segura = setTimeout(() => { segurando = true; document.body.classList.add('segurando'); pinta(); }, 280);
};
previa.onpointermove = e => {
 if (!dedos.has(e.pointerId)) return;
 dedos.set(e.pointerId, e);
 if (toque && Math.hypot(e.clientX - toque[0], e.clientY - toque[1]) > 8) { toque = null; clearTimeout(segura); }
 if (pincel) { pincel.pontos.push(uv(e)); return pinta(); }
 if (!gesto || toque || segurando) return;
 const k = S.camadas[sel];
 if (gesto.foto) {
  const f = gesto.foto;
  if (dedos.size === 2 && gesto.d) f.z = Math.max(1, Math.min(4, gesto.z * dois()[0] / gesto.d));
  else if (gesto.p0) { const q = naBase(uv(e)); if (Math.abs(gesto.sx) > .5) f.x = limita(gesto.x + (q[0] - gesto.p0[0]) / gesto.sx); if (Math.abs(gesto.sy) > .5) f.y = limita(gesto.y + (q[1] - gesto.p0[1]) / gesto.sy); }
 } else if (gesto.corte) {
  const { RW, RH, CW, CH } = medidas(S.geo, M.W, M.H), p = uv(e);
  if (RW - CW > 1) S.geo.cx = limita(gesto.cx - (p[0] - gesto.corte[0]) * CW / ((RW - CW) / 2));
  if (RH - CH > 1) S.geo.cy = limita(gesto.cy - (p[1] - gesto.corte[1]) * CH / ((RH - CH) / 2));
 } else if (!k) return;
 else if (dedos.size === 2 && gesto.d) { const [d, a] = dois(); k.s = Math.max(.15, Math.min(4, gesto.s * d / gesto.d)); k.rot = gesto.rot + (a - gesto.a) * 180 / Math.PI; }
 else if (gesto.dx != null) { const p = uv(e); k.x = p[0] + gesto.dx; k.y = p[1] + gesto.dy; }
 pinta();
};
previa.onpointerup = previa.onpointercancel = e => {
 dedos.delete(e.pointerId); clearTimeout(segura);
 const clicou = toque && e.type === 'pointerup';
 toque = null;
 if (segurando) { segurando = false; document.body.classList.remove('segurando'); pinta(); }
 else if (pincel?.seletivo) { traco(pincel.seletivo, pincel.pontos, { raio: pincel.raio, apaga: brocha.apaga, dureza: brocha.dureza / 100, forca: brocha.forca / 100 }); pincel = null; }
 else if (pincel) {
  const [w, h] = saida(LADO_PREVIA), f = mapeia(S.geo, M.W, M.H, w, h), o = f(0, 0), u = f(1, 0), escala = Math.hypot(u[0] - o[0], u[1] - o[1]);
  S.remendos.push({ pontos: pincel.pontos.map(p => f(p[0] * w, p[1] * h).map(Math.round)), raio: Math.round(pincel.raio * w * escala) });
  pincel = null; aviso('Apagando…');
  setTimeout(() => { aplicaBase(); marca(); aviso(''); pinta(); }, 30);
 }
 else if (clicou) { if (M.video) toca(); else if (!S.colagem) document.body.classList.toggle('limpo'); }
 if (!dedos.size) { if (gesto && !clicou) { marca(); painel(); } gesto = null; }
};
previa.oncontextmenu = e => e.preventDefault();

// grade de terços no recorte e contorno da foto escolhida na colagem
const pintaPrevia = pintaJa;
pintaJa = () => {
 pintaPrevia();
 if (!M || ocupado || segurando) return;
 const x = previa.getContext('2d'), w = previa.width, h = previa.height;
 x.save(); x.strokeStyle = '#ffffffaa'; x.lineWidth = Math.max(1, w / 700);
 if (ferramenta === 'recorte') { x.beginPath(); for (const i of [1, 2]) { x.moveTo(w * i / 3, 0); x.lineTo(w * i / 3, h); x.moveTo(0, h * i / 3); x.lineTo(w, h * i / 3); } x.stroke(); }
 const q = ferramenta === 'colagem' && cel >= 0 && S.colagem && caixas(S.colagem, M.W, M.H)[cel];
 if (q) { const f = mapeia(S.geo, M.W, M.H, w, h), o = f(0, 0), a = f(1, 0), b = f(0, 1); x.setTransform(new DOMMatrix([a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]]).inverse()); x.strokeStyle = '#c6f36b'; x.lineWidth = M.W / 200; x.strokeRect(...q); }
 x.restore();
};

function toca(forca) {
 const v = M.el;
 if (forca || v.paused) { if (v.currentTime >= S.video.fim * M.dur - .05) v.currentTime = S.video.ini * M.dur; v.playbackRate = S.video.vel; v.play(); }
 else v.pause();
 $('tocar').textContent = v.paused ? '▶' : '❚❚';
}

// ---------- folha de exportação ----------
let medida = 0;
function folhaExporta() {
 const video = M.video || (S.intro && !S.carrossel), info = $('estimativa');
 const grupo = (titulo, chave, ops) => [el('h3', { textContent: titulo }), el('div', { className: 'grupo' }, ...ops.map(([v, n]) => chip(n, OPCOES[chave] === v, () => { OPCOES[chave] = v; folhaExporta(); })))];
 $('opcoes').replaceChildren(...(video ? [...grupo('Resolução', 'videoLado', [[1920, 'Full HD'], [1280, 'HD'], [854, '480p']]), ...grupo('Qualidade', 'mbps', [[12, 'Alta'], [8, 'Média'], [4, 'Leve']])]
  : [...(S.carrossel ? [] : grupo('Resolução', 'lado', [[0, 'Original'], [3072, '3K'], [1920, 'Full HD'], [1280, 'HD']])),
   ...grupo('Formato', 'formato', [['jpg', 'JPEG'], ['png', 'PNG sem perda']]),
   ...(OPCOES.formato === 'jpg' ? grupo('Qualidade', 'qualidade', [[1, 'Máxima'], [.92, 'Alta'], [.8, 'Leve']]) : []),
   ...(S.carrossel ? [] : grupo('Metadados', 'exif', [['semLocal', 'Sem local'], ['manter', 'Com local'], ['remover', 'Remover']]))]));
 info.textContent = 'Calculando…';
 const n = ++medida;
 estima().then(t => { if (n === medida) info.textContent = `${S.carrossel ? S.carrossel.n + ' slides' : t.w + ' × ' + t.h} · cerca de ${t.bytes > 1e6 ? (t.bytes / 1e6).toFixed(1) + ' MB' : Math.round(t.bytes / 1e3) + ' KB'}`; }).catch(e => { console.warn(e); info.textContent = ''; });
 if (!$('exporta').open) $('exporta').showModal();
}
async function salvaEMostra() {
 document.body.classList.remove('limpo');
 await salva();
 // no celular salva() já abre a folha "Pronto"; no computador o arquivo baixou e a folha oferece os próximos passos
 if (celular || !M || $('msg').className === 'erro' || $('msg').textContent === 'Cancelado.') return;
 $('pronta').querySelector('h2').textContent = 'Salvo'; $('pronta').querySelector('p').textContent = 'O arquivo está em Downloads.'; $('partilha').hidden = true; $('pronta').showModal();
}

// ---------- botões fixos ----------
$('abreFoto').onclick = () => escolhe('image/*', false, f => abre(f[0]));
$('abreVideo').onclick = () => escolhe('video/*', false, f => abre(f[0]));
$('abreColagem').onclick = () => escolhe('image/*', true, async f => { const antes = M; await colagem(f); if (M !== antes) abreFerramenta('colagem'); });
$('abreCarrossel').onclick = () => escolhe('image/*', false, async ([f]) => { if (!f) return; const antes = M; await abre(f); if (M !== antes) abreFerramenta('carrossel', () => modoCarrossel({ n: 3 })); });
function sai() { if (M?.video) M.el.pause(); M = null; ferramenta = null; document.body.classList.add('inicio'); document.body.classList.remove('com-painel', 'controles', 'limpo'); aviso(''); oferece(); }
async function apagaESai() {
 if (!confirm('Apagar a edição guardada neste aparelho? Não dá para desfazer.')) return;
 clearTimeout(esperaGuarda);
 try { await disco('readwrite', s => s.delete('atual')); } catch (e) { console.warn(e); return aviso('Não consegui apagar a edição.', true); }
 sai();
}
$('fechar').onclick = () => { if (!ocupado) $('saida').showModal(); };
for (const [id, fn] of [['sai', sai], ['apagaSai', apagaESai], ['recomecar', () => muda(recomeca)], ['trocar', troca], ['ficar', () => {}]]) $(id).onclick = () => { $('saida').close(); fn(); };
$('desfaz').onclick = () => volta(hist, refaz);
$('refaz').onclick = () => volta(refaz, hist);
$('mescla').onclick = () => { if (M.video || S.carrossel) return aviso('Mesclar funciona em fotos fora do carrossel.'); $('junta').showModal(); };
$('juntaSim').onclick = async () => { $('junta').close(); await mescla(); painel(); };
$('juntaNao').onclick = () => $('junta').close();
// nos controles finos: volta o item ao padrão
$('reverte').onclick = () => muda(() => {
 const campo = { filtros: 'filtro', efeitos: 'efeito' }[ferramenta];
 if (campo) S[campo] = { ...PADRAO[campo](achata(GRUPOS[campo]).find(x => x.id === S[campo].id)), ...(campo === 'filtro' ? { v: S.filtro.v } : {}) };
 else if (S.textura) S.textura = { id: S.textura.id, f: 70 };
});
$('guarda').onclick = guardaPreset;
$('salvar').onclick = salvaEMostra;
$('qualidade').onclick = () => { $('pronta').close(); folhaExporta(); };
$('nova').onclick = () => { $('pronta').close(); sai(); };
$('exportaSalvar').onclick = () => { $('exporta').close(); salvaEMostra(); };
$('exportaFecha').onclick = () => $('exporta').close();
$('tocar').onclick = () => toca();
$('tempo').oninput = e => { M.el.currentTime = e.target.value * M.dur; };
$('prontaFecha').onclick = () => $('pronta').close();
document.addEventListener('revela:ocupado', e => document.body.classList.toggle('ocupado', e.detail));
addEventListener('paste', e => abre(e.clipboardData.files[0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); abre(e.dataTransfer.files[0]); });
async function oferece() {
 try {
  const p = await disco('readonly', s => s.get('atual'));
  $('continua').hidden = !p;
  if (p) $('continua').onclick = () => abre(p.file, p.S, p);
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
 // sem edição o PNG sai idêntico ao arquivo, e o JPEG praticamente
 const pixels = async blob => { const i = await createImageBitmap(blob), k = tela(i.width, i.height); c2d(k).drawImage(i, 0, 0); return c2d(k).getImageData(0, 0, i.width, i.height).data; };
 const orig = await pixels(M.file);
 OPCOES.formato = 'png'; const png = await fotoFinal(); OPCOES.formato = 'jpg';
 if (png.blob.type !== 'image/png' || dif(await pixels(png.blob), orig)[1] > 0) falhas.push('identidade PNG ' + dif(await pixels(png.blob), orig));
 const jpg = dif(await pixels(final.blob), orig); if (jpg[0] > 1.5) falhas.push('identidade JPEG ' + jpg);
 // intensidade 70, desfoque 20 e grão 50 ao abrir; intensidade 0 não apaga o grão
 const p0 = filtroPadrao(TODOS_F.find(f => f.grao && f.borrao)); if (p0.f !== 70 || p0.borrao !== 20 || p0.grao !== 50) falhas.push('padrão do filtro');
 if (dif(px({ ...NOVO(), filtro: { ...p0, f: 0 } }), base)[1] < 6) falhas.push('grão depende da intensidade');
 const fx = { id: 'cam', f: 100 };
 for (const [n, extra] of [['opacidade', { op: 30 }], ['matiz', { matiz: 60 }], ['desfoque', { desfoque: 100 }], ['grao', { grao: 100 }]]) if (dif(px({ ...NOVO(), efeito: { ...fx, ...extra } }), px({ ...NOVO(), efeito: fx }))[1] < 6) falhas.push('efeito: ' + n);
 const tx = { id: 'riscos', f: 100 };
 for (const [n, extra] of [['escala', { esc: 200 }], ['giro', { rot: 90 }], ['espelho', { esp: true }], ['cor', { cor: '#ff0000' }]]) if (dif(px({ ...NOVO(), textura: { ...tx, ...extra } }), px({ ...NOVO(), textura: tx }))[1] < 6) falhas.push('textura: ' + n);
 // pincel apagando a imagem toda volta ao original
 for (const [campo, v] of [['filtro', { id: 'infra', v: 0, f: 100, borrao: 0, grao: 0 }], ['efeito', { id: 'negativo', f: 100 }]]) {
  const m = { filtro: [], efeito: [], [campo]: [{ p: [[.5, .5]], r: 2, apaga: true, dureza: 1, forca: 1 }] };
  if (dif(px({ ...NOVO(), [campo]: v, mascara: m }), base)[0] > 1) falhas.push('pincel ' + campo);
 }
 for (const [id] of INTROS.slice(1)) { const k = tela(300, 400); c2d(k).drawImage(renderiza({ ...NOVO(), intro: id }, 300, 400, { intro: .6, tempo: .5, detectar: false }), 0, 0); if (dif(c2d(k).getImageData(0, 0, 300, 400).data, base)[1] < 6) falhas.push('intro ' + id); }
 if (!busca('cine').filtros.length || !busca('retro').filtros.length || busca('').filtros.length) falhas.push('busca');
 OPCOES.lado = 300; const menor = await fotoFinal(); OPCOES.lado = 0; if (Math.max(menor.w, menor.h) !== 300) falhas.push('resolução');
 const tam = await estima(); if (!(tam.bytes > 1000 && tam.w === 600)) falhas.push('estimativa');
 modoCarrossel({ n: 3 }); const slides = await fatia(canvasDe(await renderFinal(MAX)), 3); soltaCheia(); if (slides.length !== 3 || slides[0].w !== 1080 || slides[0].h !== 1350) falhas.push('carrossel ' + slides[0].w + 'x' + slides[0].h);
 modoCarrossel(null); if (M.W !== 600) falhas.push('sair do carrossel');
 await mescla(); if (!S.base) falhas.push('mesclar'); volta(hist, refaz); if (S.base) falhas.push('desfazer mesclar');
 const foto = await (await fetch(c.toDataURL())).blob(), arq = n => new File([foto], n, { type: 'image/png' });
 await colagem([arq('a.png'), arq('b.png'), arq('c.png')]);
 if (!M.colagem || M.W !== 3240 || M.H !== 4050) falhas.push(`colagem ${M.W}x${M.H}`);
 for (const n of [2, 3, 4]) for (const q of COLAGENS[n]) if (q.length !== n) falhas.push('modelo ' + n);
 if (celulaEm(.5, .2) !== 0 || celulaEm(.8, .8) !== 2) falhas.push('célula da colagem');
 S.colagem.cor = '#000000'; S.colagem.modelo = 1; aplicaBase(); if (c2d(M.el).getImageData(1, 1, 1, 1).data[0] !== 0) falhas.push('borda da colagem');
 return falhas.length ? falhas : 'ok';
};
