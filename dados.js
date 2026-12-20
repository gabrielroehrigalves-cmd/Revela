// Tudo que se edita para mudar o "gosto" do app: filtros, efeitos, ajustes, estilos.
'use strict';

// Ajustes: [id, nome, mínimo] (máximo sempre 100, padrão 0)
const AJUSTES = [
 ['Luz', [['expo','Exposição',-100],['brilho','Brilho',-100],['contraste','Contraste',-100],['altas','Altas luzes',-100],['sombras','Sombras',-100],['preto','Ponto preto',-100],['fade','Fade',0],['brilhante','Brilhância',-100],['pushpull','Push-pull',-100],['limpeza','Limpeza',0]]],
 ['Cor', [['satur','Saturação',-100],['vibra','Vibração',-100],['densidade','Densidade',0],['temp','Temperatura',-100],['tint','Matiz',-100],['pele','Tom de pele',-100],['hdr','HDR',0]]],
 ['HSL', []],
 ['Detalhe', [['nitidez','Nitidez',0],['ultra','Ultranitidez',0],['claridade','Claridade',0],['neblina','Remover névoa',-100],['meios','Meios-tons',-100]]],
 ['Estilo', [['grao','Grão',0],['poeira','Poeira',-100],['vinheta','Vinheta',-100],['vintage','Vintage',0]]],
 ['Ótica', [['fisheye','Olho de peixe',-100],['rgb','RGB',0],['aberra','Aberração',0]]],
 ['Desfoque', [['mist','Névoa',0],['glow','Glow',0],['gauss','Gaussiano',0],['bordas','Bordas',0],['zoom','Zoom',0],['radial','Radial',0],['direcional','Direcional',0],['fundo','Fundo (pessoa)',0]]],
];
const HSL_CORES = [['Vermelho',0],['Laranja',.083],['Amarelo',.166],['Verde',.333],['Azul',.61],['Roxo',.8]];

const BELEZA = [
 ['Pele', [['suave','Suavizar',0],['tom','Tom da pele',-100]]],
 ['Rosto', [['largura','Afinar rosto',-100],['bochecha','Bochechas',-100],['queixo','Queixo',-100]]],
 ['Olhos', [['olhos','Tamanho',-100],['olhosDet','Detalhe',0],['olhosDist','Distância',-100]]],
 ['Nariz', [['nariz','Largura',-100],['narizAlto','Levantar',-100]]],
 ['Boca', [['dentes','Clarear dentes',0],['labios','Volume',-100],['bocaLarg','Largura',-100]]],
];
const CORES_CABELO = ['', '#2a1a12', '#6b3a1f', '#c58a4a', '#e8d5a8', '#8c2f24', '#b0407a', '#4a5bb5', '#2f7a63'];

// Filtros. Cada linha só diz o que muda. Curvas próprias, não as do app estudado.
// temp/tint -1..1 · sat (1 = igual) · con · expo · fade · preto · sh/hi: cor somada a sombras/luzes
// gam: curva por canal · pb: peso dos canais no preto e branco · grao · vin · borrao
const F = (id, nome, p) => ({ id, nome, ...p });
const FILTROS = [
 ['Em alta', [
  F('mel','Mel',{temp:.18,con:.18,sat:1.05,sh:[.02,.04,.03],hi:[.05,.02,-.04],grao:.35,borrao:.12}),
  F('rua','Rua',{con:.3,sat:.92,sh:[-.03,.0,.07],hi:[.04,.02,-.03]}),
  F('mar','Mar',{con:.22,sat:1.02,fade:.02,sh:[-.01,.03,.02],gam:[1.04,.96,1.08]}),
  F('tensao','Tensão',{temp:-.22,con:.26,sat:.82,expo:-.08,sh:[-.02,0,.05],grao:.3}),
  F('visao','Visão',{con:.2,sat:.96,sh:[-.05,.02,.06],hi:[.07,0,.01],grao:.12})]],
 ['Cinema', [
  F('estreia','Estreia',{con:.34,sat:1.06,expo:-.06,sh:[-.06,.015,.07],hi:[.07,.02,-.06],vin:.25,grao:.1}),
  F('matine','Matinê',{temp:.25,con:.12,sat:.9,fade:.12,hi:[.04,.02,-.04],grao:.3,vin:.2}),
  F('noturno','Noturno',{temp:-.3,expo:-.2,con:.2,sat:.9,sh:[-.02,.01,.09],vin:.3}),
  F('deserto','Deserto',{temp:.45,con:.24,sat:.85,sh:[.03,0,-.03],hi:[.05,.02,-.05]}),
  F('anos90','Anos 90',{con:-.04,sat:1.1,fade:.1,sh:[0,.05,.03],hi:[.04,.03,-.05],grao:.45,borrao:.08})]],
 ['Retrô', [
  F('revista','Revista',{temp:.2,sat:1.12,con:.14,fade:.14,sh:[.04,.0,.03],grao:.3}),
  F('lomo','Lomo',{con:.42,sat:1.25,vin:.6,sh:[0,.02,.05],hi:[.04,.02,-.04],grao:.2}),
  F('cromo','Cromo',{con:.28,sat:1.18,gam:[.96,1,1.06],grao:.15,vin:.1}),
  F('polar','Polar',{fade:.2,con:-.1,sat:.82,expo:.08,sh:[.02,.04,.05],hi:[.03,.02,-.02],vin:.2}),
  F('ferrugem','Ferrugem',{temp:.4,tint:.08,con:.18,sat:.95,fade:.08,sh:[.05,.01,-.02],grao:.35})]],
 ['P&B', [
  F('grafite','Grafite',{pb:[.3,.6,.1],con:.4,grao:.4,vin:.2}),
  F('prata','Prata',{pb:[.33,.5,.17],con:.08,fade:.1,expo:.06,grao:.25}),
  F('carvao','Carvão',{pb:[.25,.65,.1],con:.6,expo:-.1,preto:.08,grao:.55,vin:.35}),
  F('sepia','Sépia',{pb:[.3,.59,.11],con:.1,sh:[.07,.03,-.02],hi:[.06,.03,-.04],fade:.08,grao:.25})]],
 ['Suave', [
  F('creme','Creme',{expo:.1,con:-.14,sat:.92,temp:.14,fade:.1,sh:[.04,.03,.01],borrao:.06}),
  F('algodao','Algodão',{expo:.16,con:-.22,sat:.88,fade:.12,sh:[.02,.03,.05]}),
  F('pessego','Pêssego',{expo:.08,temp:.2,tint:.14,con:-.08,sat:1.04,hi:[.05,0,.0],borrao:.05}),
  F('latte','Latte',{temp:.3,sat:.72,con:.04,fade:.14,sh:[.04,.02,0],grao:.15})]],
 ['Viagem', [
  F('litoral','Litoral',{sat:1.22,con:.14,expo:.08,sh:[-.03,.03,.05],hi:[.04,.02,-.02]}),
  F('floresta','Floresta',{con:.22,sat:.9,gam:[1.08,.96,1.05],sh:[-.02,.03,0]}),
  F('roma','Roma',{temp:.32,con:.2,sat:1.08,hi:[.05,.02,-.05],vin:.15}),
  F('neve','Neve',{temp:-.28,expo:.14,con:.06,sat:.9,hi:[-.01,.01,.04]}),
  F('tropical','Tropical',{sat:1.38,con:.22,tint:-.06,hi:[.03,.02,-.03]})]],
 ['Retrato', [
  F('pele','Pele boa',{expo:.07,temp:.1,con:.06,sat:1.02,fade:.04}),
  F('boemia','Boêmia',{temp:.22,con:.14,sat:.86,sh:[.04,.02,-.01],fade:.1,grao:.2}),
  F('porcelana','Porcelana',{expo:.14,temp:-.08,con:.1,sat:.84,hi:[.01,.01,.03]}),
  F('ambar','Âmbar',{temp:.5,expo:-.04,con:.24,sat:1.06,vin:.3})]],
 ['Criativo', [
  F('infra','Infravermelho',{troca:1,con:.2,sat:1.15}),
  F('acido','Ácido',{sat:1.5,con:.35,gam:[.85,1.15,.9],sh:[.06,-.02,.1]}),
  F('algodaodoce','Algodão-doce',{sat:1.1,fade:.14,sh:[.05,0,.1],hi:[.06,-.02,.05]}),
  F('toxico','Tóxico',{con:.3,sat:1.1,sh:[-.02,.08,-.03],hi:[0,.05,-.06],vin:.3}),
  F('pesadelo','Pesadelo',{expo:-.18,con:.55,sat:.6,sh:[.05,-.02,0],preto:.1,vin:.55,grao:.5})]],
];
// Três variações por filtro: original, mais quente, mais lavada.
const VARIACOES = [{}, { temp: .18, sh: [.02, 0, -.02] }, { fade: .12, sat: .85, con: -.08 }];

// Efeitos. "tipo" é o número do ramo no shader de efeito (motor.js).
const E = (id, nome, tipo, extra = {}) => ({ id, nome, tipo, ...extra });
const EFEITOS = [
 ['Em alta', [E('cam','Camcorder',1,{carimbo:'rec'}), E('digicam','Digicam',2,{carimbo:'data'}), E('lomofx','Filme riscado',3), E('prisma','Prisma',4), E('glow','Sonho',5)]],
 ['TV', [E('vhs','VHS',6,{carimbo:'vhs'}), E('interlace','Entrelaçado',7), E('glitch','Glitch',8), E('tvsinal','Sem sinal',9), E('rec','REC',10,{carimbo:'rec'})]],
 ['Ótica', [E('rgbfx','RGB',11), E('movimento','Movimento',12), E('tunel','Zoom',13), E('espelho','Espelho',14), E('calei','Caleidoscópio',15), E('peixe','Fisheye',16)]],
 ['Filme', [E('halacao','Halação',17), E('vazamento','Luz vazada',18), E('super8','Super 8',19), E('instant','Instantâneo',20,{moldura:1})]],
 ['Brilhos', [E('estrelas','Estrelas',21), E('neve','Neve',22), E('confete','Confete',23), E('coracoes','Corações',24), E('cintila','Cintilante',25)]],
 ['Arte', [E('reticula','Retícula',26), E('desenho','Desenho',27), E('pixel','0.3 MP',28), E('duotom','Duotom',29), E('neon','Neon',30), E('poster','Pôster',31)]],
];

const TEXTURAS = [['poeira','Poeira'],['riscos','Riscos'],['papel','Papel'],['flare','Flare'],['luz','Luz vazada'],['chuvisco','Chuvisco'],['dobras','Dobras']];

// Estilos de texto. fonte = família CSS
const TEXTOS = [
 {id:'titulo',nome:'TÍTULO',fonte:"'Bebas Neue', Impact, sans-serif",peso:400,cx:1},
 {id:'classico',nome:'Clássico',fonte:"'Playfair Display', Georgia, serif",peso:700},
 {id:'manuscrito',nome:'Manuscrito',fonte:"'Caveat', cursive",peso:700},
 {id:'retro',nome:'Retrô',fonte:"'Pacifico', cursive",peso:400,sombra:1},
 {id:'maquina',nome:'Máquina',fonte:"'Special Elite', 'Courier New', monospace",peso:400},
 {id:'limpo',nome:'Limpo',fonte:"-apple-system, 'Segoe UI', system-ui, sans-serif",peso:800},
 {id:'contorno',nome:'Contorno',fonte:"'Bebas Neue', Impact, sans-serif",peso:400,cx:1,contorno:1},
 {id:'legenda',nome:'Legenda',fonte:"-apple-system, 'Segoe UI', system-ui, sans-serif",peso:700,caixa:1},
];
const EMOJIS = '✨ ⭐ 🌟 💫 ❤️ 🩷 🖤 🤍 🔥 🌸 🌼 🌷 🍒 🍓 🦋 🌙 ☀️ ☁️ 🌈 ⚡ 🎀 👑 💎 🕶️ 📸 🎞️ 🎬 🎧 ✈️ 🌴 🌊 ❄️ 🎉 💋 😎 🥹 ➰ ✔️ ➡️ 💬'.split(' ');
const FORMATOS = [['livre','Original',0],['1:1','Quadrado',1],['4:5','Feed',4/5],['9:16','Story',9/16],['16:9','Wide',16/9],['5:4','5:4',5/4],['3:4','3:4',3/4],['4:3','4:3',4/3],['2:3','Retrato',2/3],['3:2','Paisagem',3/2]];
const INTROS = [['','Nenhuma'],['fade','Fade'],['zoom','Zoom'],['flash','Flash'],['foco','Desfoque'],['glitch','Glitch']];
