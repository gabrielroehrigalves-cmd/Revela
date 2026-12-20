// Motor de imagem em WebGL2. Cada passe lê uma textura e escreve em outra.
// Ordem: recorte, beleza, ajustes, desfoques, filtro, efeito, textura, camadas, acabamento.
'use strict';

const Motor = (() => {
const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const glc = tela(1, 1);
const gl = glc.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
if (!gl) throw Error('Este navegador não tem WebGL2.');
// Display P3 (cor das fotos do iPhone) quando o navegador suporta
const P3 = 'unpackColorSpace' in gl && 'drawingBufferColorSpace' in gl &&
 tela(1, 1).getContext('2d', { colorSpace: 'display-p3' }).getContextAttributes?.().colorSpace === 'display-p3';
const espaco = P3 ? 'display-p3' : 'srgb';
if (P3) gl.unpackColorSpace = gl.drawingBufferColorSpace = espaco;
const c2d = (c, o) => c.getContext('2d', { colorSpace: espaco, ...o });
const MAX = gl.getParameter(gl.MAX_TEXTURE_SIZE);

const CABECA = `#version 300 es
precision highp float;
in vec2 v; out vec4 O;
uniform sampler2D uT, uB, uM;
uniform vec2 uR;      // tamanho do alvo em px
uniform float uS;     // min(largura, altura) / 1080: mantém prévia e exportação iguais
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
vec3 T(vec2 p){return texture(uT,p).rgb;}
vec3 rgb2hsl(vec3 c){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),l=(mx+mn)*.5,d=mx-mn,h=0.,s=0.;
 if(d>0.){s=d/(1.-abs(2.*l-1.));
  h=mx==c.r?mod((c.g-c.b)/d,6.):mx==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;h/=6.;}
 return vec3(h,s,l);}
vec3 hsl2rgb(vec3 h){vec3 r=clamp(abs(mod(h.x*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.);return h.z+h.y*(r-.5)*(1.-abs(2.*h.z-1.));}
`;
const VERT = `#version 300 es
out vec2 v; uniform float uFlip;
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=p*.5+.5;if(uFlip>0.)v.y=1.-v.y;gl_Position=vec4(p,0,1);}`;

const SHADERS = {
copia: `void main(){O=texture(uT,v);}`,

// recorte, giro, espelho e ângulo. uMat leva px da saída para px da origem
geo: `uniform mat3 uMat; uniform vec2 uSrc;
void main(){vec2 s=(uMat*vec3(v*uR,1)).xy/uSrc;
 vec4 c=texture(uT,s);O=vec4(mix(vec3(1),c.rgb,c.a),1);}`,

// deformação do rosto: centro (xy), raio, escala; deslocamento (xy)
deforma: `uniform vec4 uD[14]; uniform vec2 uE[14]; uniform int uN;
void main(){vec2 p=v*uR;
 for(int i=0;i<uN;i++){vec2 d=p-uD[i].xy;float r=uD[i].z,q=dot(d,d)/(r*r);if(q<1.){float f=(1.-q)*(1.-q);p=uD[i].xy+d*(1.-uD[i].w*f)-uE[i]*f;}}
 O=texture(uT,p/uR);}`,

// pele, dentes, olhos e cabelo. uM: r=pele, g=olhos, b=dentes. uB = foto desfocada
beleza: `uniform float suave,tom,dentes,olhosDet,retoque,retoqueDet; uniform vec4 cabelo,tomPele,olhoCor; uniform sampler2D uH,uI;
void main(){vec3 c=T(v),b=texture(uB,v).rgb;vec3 m=texture(uM,v).rgb;
 // preserva bordas: só alisa onde a diferença para o desfoque é pequena
 float dif=length(c-b),k=m.r*suave*(1.-smoothstep(.06,.2,dif));
 c=mix(c,b+(c-b)*.18,k);
 c+=m.r*tom*vec3(.07,.02,-.05);
 // retoque: iguala manchas (limiar maior que o do Suavizar) e devolve a textura fina
 if(retoque>0.){vec2 e=1.2/uR;vec3 a=(T(v+vec2(e.x,0))+T(v-vec2(e.x,0))+T(v+vec2(0,e.y))+T(v-vec2(0,e.y)))*.25;
  c=mix(c,b,m.r*retoque*(1.-smoothstep(.12,.34,dif)));c+=m.r*retoque*retoqueDet*(T(v)-a);}
 if(tomPele.a>0.){vec3 t=rgb2hsl(tomPele.rgb),o=rgb2hsl(clamp(c,0.,1.));c=mix(c,hsl2rgb(vec3(t.x,mix(o.y,t.y,.7),mix(o.z,t.z,.3))),m.r*tomPele.a);}
 float y=lum(c);
 c=mix(c,vec3(y)*1.12+.03,m.b*dentes*smoothstep(.25,.55,y));
 if(olhosDet>0.){vec2 e=1.5/uR;vec3 a=(T(v+vec2(e.x,0))+T(v-vec2(e.x,0))+T(v+vec2(0,e.y))+T(v-vec2(0,e.y)))*.25;
  c+=m.g*olhosDet*((T(v)-a)*1.6+.03);}
 if(olhoCor.a>0.){vec3 t=rgb2hsl(olhoCor.rgb),o=rgb2hsl(clamp(c,0.,1.));float k=texture(uI,v).r*olhoCor.a*smoothstep(.04,.18,o.z)*(1.-smoothstep(.6,.85,o.z));
  c=mix(c,hsl2rgb(vec3(t.x,t.y,clamp(o.z*.8+t.z*.3,0.,1.))),k);}
 if(cabelo.a>0.){float h=texture(uH,v).r*cabelo.a;vec3 t=rgb2hsl(cabelo.rgb),o=rgb2hsl(c);
  c=mix(c,hsl2rgb(vec3(t.x,t.y,clamp(o.z*.65+t.z*.45,0.,1.))),h);}
 O=vec4(c,1);}`,

// cor por pixel dos filtros
cor: `uniform float expo,brilho,contraste,altas,sombras,preto,fade,satur,vibra,densidade,temp,tint,pele,brilhante,pushpull,limpeza,troca,temPB,mistura;
uniform vec3 sh,hi,gam,pb; uniform vec3 hsl[6]; uniform float centro[6]; uniform float temHSL;
void main(){vec3 o=T(v),c=o;
 if(troca>0.)c=vec3(c.g*1.25,c.r*.72,c.b);
 c*=exp2(expo*1.2);
 c=pow(clamp(c,0.,1.),gam);
 c=brilho>=0.?1.-pow(1.-clamp(c,0.,1.),vec3(1.+brilho*1.4)):pow(clamp(c,0.,1.),vec3(1.-brilho*1.4));
 float y=lum(c);
 c+=altas*.35*smoothstep(.35,.95,y)*(1.-c*.5);
 c+=sombras*.35*(1.-smoothstep(.05,.6,y));
 c=(c-preto*.18)/(1.-abs(preto)*.18);
 c=contraste>=0.?mix(c,c*c*(3.-2.*c),contraste):mix(c,vec3(.5),-contraste*.6);
 c+=brilhante*.3*(1.-c)*c*2.;
 c=mix(c,pow(clamp(c,0.,1.),vec3(pushpull>0.?.72:1.4)),abs(pushpull));
 c=mix(c,clamp((c-.02)*1.05,0.,1.),limpeza);
 c=c*(1.-fade*.38)+fade*.2;
 c*=1.+temp*vec3(.14,.02,-.16);
 c*=1.+tint*vec3(.07,-.1,.09);
 y=lum(c);
 c=mix(vec3(y),c,satur);
 float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
 c=mix(c,mix(vec3(y),c,1.+vibra*1.3),1.-(mx-mn));
 c=mix(c,c*c*1.15+c*(1.-c)*.2,densidade*.7);
 if(pele!=0.){vec3 k=rgb2hsl(clamp(c,0.,1.));float w=smoothstep(.13,.07,abs(k.x-.06))*smoothstep(.1,.3,k.y);
  c=mix(c,hsl2rgb(vec3(k.x+pele*.025,k.y,k.z+pele*.04)),w);}
 if(temHSL>0.){vec3 k=rgb2hsl(clamp(c,0.,1.));vec3 a=vec3(0);
  for(int i=0;i<6;i++){float d=abs(k.x-centro[i]);d=min(d,1.-d);a+=hsl[i]*max(0.,1.-d/.11)*smoothstep(.04,.25,k.y);}
  c=hsl2rgb(vec3(fract(k.x+a.x*.09),clamp(k.y*(1.+a.y),0.,1.),clamp(k.z+a.z*.22*(1.-abs(2.*k.z-1.)*.5),0.,1.)));}
 if(temPB>0.)c=vec3(dot(c,pb));
 y=clamp(lum(c),0.,1.);
 c+=sh*(1.-y)*(1.-y)+hi*y*y;
 O=vec4(mix(o,clamp(c,0.,1.),mistura),1);}`,

blur: `uniform vec2 uDir;
void main(){vec3 a=T(v)*.227;
 a+=(T(v+uDir*1.385)+T(v-uDir*1.385))*.316;a+=(T(v+uDir*3.23)+T(v-uDir*3.23))*.070;O=vec4(a,1);}`,

// desfoques direcionais, de zoom, radial, das bordas e do fundo
optica: `uniform float gauss,bordas,zoom,radial,direcional,fundo,fisheye;
void main(){vec2 p=v;
 if(fisheye!=0.){vec2 d=p-.5;float r2=dot(d,d),k=fisheye>0.?1.-.5*fisheye+fisheye*r2*2.:1./(1.+.25*fisheye-fisheye*r2);p=.5+d*k;}
 vec3 c=T(p);vec3 b=texture(uB,p).rgb;
 if(gauss>0.)c=mix(c,b,gauss);
 if(bordas>0.)c=mix(c,b,bordas*smoothstep(.15,.6,length(p-.5)));
 if(fundo>0.)c=mix(c,b,fundo*(1.-smoothstep(.35,.75,texture(uM,p).r)));
 if(zoom>0.||radial>0.||direcional>0.){vec3 a=vec3(0);vec2 d=p-.5;float j=hs(v*uR)-.5;
  for(int i=0;i<24;i++){float t=(float(i)+j)/23.-.5;vec2 q=p;
   q-=d*zoom*.25*(t+.5);float an=t*radial;vec2 e=q-.5;e.x*=uR.x/uR.y;e=mat2(cos(an),sin(an),-sin(an),cos(an))*e;e.x/=uR.x/uR.y;q=e+.5;
   q.x+=t*direcional*.0194;a+=T(q);}
  c=a/24.;}
 O=vec4(c,1);}`,

efeito: `uniform float tipo,mistura,tempo,dose,matiz;
float estrela(vec2 p,float r){vec2 a=abs(p);return max(0.,1.-length(p)/r)*.6+max(0.,1.-(a.x*a.y*40./(r*r)+length(p)/(r*3.)));}
float coracao(vec2 p){p.y=-p.y;p.y+=.25;p.x=abs(p.x);if(p.y+p.x>1.)return sqrt(dot(p-vec2(.25,.75),p-vec2(.25,.75)))-.3536;
 return sqrt(min(dot(p-vec2(0,1),p-vec2(0,1)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y);}
// partículas em grade: devolve cor somada
vec3 chuva(vec2 q,float cel,float queda,int forma){vec3 a=vec3(0);vec2 g=q/cel;g.y-=tempo*queda;vec2 i=floor(g),f=fract(g)-.5;
 float r=hs(i);if(r>.62)return a;vec2 o=vec2(hs(i+7.),hs(i+13.))-.5;vec2 p=(f-o*.55);
 if(forma==0){float t=.55+.45*sin(tempo*3.+r*40.);a=vec3(1.,.95,.82)*estrela(p,.08+.16*hs(i+3.))*t;}
 if(forma==1){a=vec3(1)*smoothstep(.09+.07*r,.02,length(p));}
 if(forma==2){float an=r*6.28+tempo*2.;p=mat2(cos(an),sin(an),-sin(an),cos(an))*p;
  a=step(abs(p.x),.12)*step(abs(p.y),.05)*hsl2rgb(vec3(hs(i+5.),.85,.6));}
 if(forma==3){a=smoothstep(.04,-.02,coracao(p*4.))*vec3(1.,.35,.5);}
 return a;}
void main(){vec2 p=v,q=v*uR/uS;vec3 o=T(v),c=o;int t=int(tipo+.5);float d=dose;
 vec2 px=vec2(uS)/uR; // 1 px de referência em uv
 if(t==1){c=vec3(T(p+vec2(5,0)*px).r,T(p).g,T(p-vec2(5,0)*px).b);c=mix(c,(T(p+vec2(9,0)*px)+T(p-vec2(9,0)*px))*.5,.35*d);
  c=c*1.06+.02;c+=(nz(q/2.+tempo*60.)-.5)*.1*d;c*=1.-.07*d*step(.5,fract(q.y/6.));}
 else if(t==2){c=texture(uB,p).rgb*.0+c;c+=(c-T(p+px*2.))*.8*d;c=mix(c,c*c*(3.-2.*c),.4*d);c*=vec3(.97,1.,1.08);c+=max(texture(uB,p).rgb-.62,0.)*.9*d;}
 else if(t==3){c=mix(c,c*vec3(1.04,1.,.9)+vec3(0,.01,.05)*(1.-lum(c)),d);float l=step(.9975,nz(vec2(q.x/1.5,floor(tempo*12.))))+step(.985,nz(q/3.+floor(tempo*12.)*7.))*step(.72,nz(q/40.));c+=l*.45*d;c+=(nz(q/2.2+tempo*31.)-.5)*.16*d;}
 else if(t==4){vec2 e=(p-.5)*.045*d;c=vec3(T(p-e).r,c.g,T(p+e).b);c=1.-(1.-c)*(1.-T(.5+(p-.5)*.86+vec2(.06,0)*d)*.28*d*smoothstep(.15,.55,abs(p.x-.5)));
  c+=hsl2rgb(vec3(fract(p.x*.8+p.y*.5),1.,.5))*.13*d*smoothstep(.1,.0,abs(p.x+p.y*.4-.95));}
 else if(t==5){vec3 b=texture(uB,p).rgb;c=mix(c,1.-(1.-c)*(1.-b),.55*d);c=mix(c,b,.18*d);c*=vec3(1.04,1.,.98);}
 else if(t==6){float l=nz(vec2(floor(q.y/3.),floor(tempo*20.)));p.x+=(l-.5)*.006*d+step(.985,nz(vec2(floor(q.y/24.),floor(tempo*7.))))*.025*d;
  vec3 a=vec3(0);for(int i=-4;i<=4;i++)a+=T(p+vec2(float(i)*3.+8.,0)*px);a/=9.;c=a-lum(a)+lum(T(p));c=mix(c,vec3(lum(c)),-.2)*.93+.05;
  c+=(nz(q/vec2(3,1.5)+tempo*47.)-.5)*.14*d;c*=1.-.09*d*step(.5,fract(q.y/5.));}
 else if(t==7){float l=step(.5,fract(q.y/5.));p.x+=(l*2.-1.)*.004*d;c=T(p)*(1.-.22*d*l);}
 else if(t==8){float b=floor(q.y/42.),k=floor(tempo*9.);float s=step(.74,hs(vec2(b,k)))*(hs(vec2(b+3.,k))-.5)*.16*d;p.x+=s;
  c=vec3(T(p+vec2(.012*d+s*.3,0)).r,T(p).g,T(p-vec2(.012*d,0)).b);}
 else if(t==9){float f=nz(q/2.5+tempo*80.);c=mix(vec3(lum(c)),c,1.-.5*d);c=mix(c,vec3(f),.28*d);c*=1.-.3*d*smoothstep(.06,.0,abs(fract(p.y-tempo*.25)-.5));}
 else if(t==10){c=mix(c,c*c*(3.-2.*c),.4*d);vec2 a=abs(p-.5);float m=step(.43,max(a.x,a.y))*step(max(a.x,a.y),.436)*step(.33,min(a.x,a.y));c=mix(c,vec3(1),m*d);}
 else if(t==11){vec2 e=vec2(.018*d,0);c=vec3(T(p+e).r,T(p+vec2(-e.x*.5,e.x*.87)).g,T(p-vec2(e.x*.5,e.x*.87)).b);}
 else if(t==12){vec3 a=vec3(0);for(int i=0;i<14;i++)a+=T(p+vec2(float(i)/13.*.07*d,0));c=mix(c,max(c,a/14.),.9);c=mix(c,a/14.,.45*d);}
 else if(t==13){vec3 a=vec3(0);for(int i=0;i<16;i++)a+=T(.5+(p-.5)*(1.-float(i)/15.*.14*d));c=a/16.;}
 else if(t==14){p.x=p.x<.5?p.x:1.-p.x;c=mix(o,T(p),d);}
 else if(t==15){vec2 e=p-.5;e.x*=uR.x/uR.y;float a=atan(e.y,e.x),r=length(e),s=6.2832/6.;a=abs(mod(a,s)-s*.5);vec2 k=vec2(cos(a),sin(a))*r;k.x/=uR.x/uR.y;c=mix(o,T(abs(fract((k+.5)*.5)*2.-1.)),d);}
 else if(t==16){vec2 e=p-.5;float r2=dot(e,e);c=T(.5+e*(1.-.35*d+1.4*d*r2))*(1.-smoothstep(.42,.6,length(e))*d);}
 else if(t==17){vec3 b=texture(uB,p).rgb;float h=smoothstep(.62,.95,lum(b));c=1.-(1.-c)*(1.-vec3(1.,.28,.08)*h*.75*d);c+=max(b-.7,0.)*.4*d;}
 else if(t==18){float w=nz(vec2(p.y*3.+tempo*.3,1.7))*.2+.12;vec3 l=vec3(1.,.36,.05)*exp(-(1.-p.x)/w*1.8)+vec3(.95,.1,.2)*.6*exp(-p.x/(w*.7)*2.4);c=1.-(1.-c)*(1.-clamp(l*d,0.,1.));}
 else if(t==19){float k=floor(tempo*18.);p+=vec2(hs(vec2(k,1))-.5,hs(vec2(k,2))-.5)*.006*d;c=T(p)*vec3(1.1,1.,.82);c=c*(1.-.1*d)+.06*d;
  c*=1.-.6*d*smoothstep(.3,.75,length(p-.5));c*=1.-.08*d*hs(vec2(k,3));c+=(nz(q/2.5+k*17.)-.5)*.2*d;}
 else if(t==20){c=mix(c,c*vec3(1.04,1.,.94)*.9+.07,d);c*=1.-.25*d*smoothstep(.35,.8,length(p-.5));}
 else if(t==21)c+=(chuva(q,210.,0.,0)+chuva(q+91.,330.,0.,0))*d;
 else if(t==22)c=1.-(1.-c)*(1.-(chuva(q,120.,.55,1)+chuva(q+57.,210.,.35,1)*.8)*d);
 else if(t==23){vec3 a=chuva(q,110.,.5,2)+chuva(q+71.,170.,.34,2);c=mix(c,a,step(.01,a.r+a.g+a.b)*d);}
 else if(t==24){vec3 a=chuva(q,190.,.22,3);c=mix(c,a,min(1.,a.r)*d);}
 else if(t==25){vec3 b=texture(uB,p).rgb;vec2 g=floor(q/46.),f=fract(q/46.)-.5;float l=lum(T((g+.5)*46.*uS/uR));
  if(l>.68&&hs(g)>.55)c+=estrela(f,.3)*(.5+.5*sin(tempo*5.+hs(g)*30.))*d*1.3;c+=max(b-.75,0.)*.6*d;}
 else if(t==26){float s=11.;vec2 g=mat2(.707,-.707,.707,.707)*q;vec2 f=fract(g/s)-.5;float l=lum(c);float pt=smoothstep(-.08,.08,(1.-l)*.72-length(f));c=mix(o,mix(vec3(.96,.94,.9),o*.5,pt),d);}
 else if(t==27){vec2 e=1.6*px;float gx=lum(T(p+vec2(e.x,0)))-lum(T(p-vec2(e.x,0))),gy=lum(T(p+vec2(0,e.y)))-lum(T(p-vec2(0,e.y)));
  vec3 a=floor(texture(uB,p).rgb*.4*6.+c*.6*6.+.5)/6.;a*=1.-smoothstep(.07,.22,length(vec2(gx,gy)));c=mix(o,a,d);}
 else if(t==28){float s=1.+7.*d;vec2 g=floor(q/s)*s*uS/uR;c=T(g+.5*s*px);c=floor(c*24.)/24.;c+=(hs(floor(q/s)+tempo)-.5)*.07*d;}
 else if(t==29){c=mix(o,mix(vec3(.13,.04,.35),vec3(1.,.82,.45),smoothstep(.05,.95,lum(o))),d);}
 else if(t==30){vec2 e=1.6*px;float g=length(vec2(lum(T(p+vec2(e.x,0)))-lum(T(p-vec2(e.x,0))),lum(T(p+vec2(0,e.y)))-lum(T(p-vec2(0,e.y)))));
  c=mix(o,o*.22+hsl2rgb(vec3(fract(p.x*.5+p.y*.5+.6+tempo*.05),1.,.6))*smoothstep(.03,.25,g)*1.5,d);}
 else if(t==31){vec3 k=rgb2hsl(o);k.z=floor(k.z*4.+.5)/4.;k.y=min(1.,k.y*1.5);c=mix(o,hsl2rgb(k),d);}
 else if(t==32){c=1.-(1.-o)*(1.-T(.5+(p-.5)*.9+vec2(.07,.02))*.55*d);}
 else if(t==33){vec2 g=vec2((q.x+q.y*.18)/9.,q.y/90.-tempo*9.);float h=hs(vec2(floor(g.x),3.)),f=fract(g.y+h);
  c=o*(1.-.12*d)+step(.8,hs(vec2(floor(g.x),floor(g.y+h))))*smoothstep(.5,.15,abs(fract(g.x)-.5))*f*.6*d;}
 else if(t==34){vec3 a=vec3(0);vec2 g=q/150.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 i=floor(g)+vec2(x,y);float r=hs(i);if(r<.5){float l=length(g-i-vec2(hs(i+3.),hs(i+9.)));
  a+=smoothstep(.55,.4,l)*mix(vec3(1.,.7,.35),vec3(.55,.75,1.),hs(i+21.))*(.25+.3*hs(i+5.));}}c=1.-(1.-o)*(1.-clamp(a*d,0.,1.));}
 else if(t==35){vec2 e=p-vec2(.75,-.05);float an=atan(e.y,e.x);float r=pow(nz(vec2(an*14.+tempo*.4,2.)),2.)*(1.-smoothstep(.2,1.4,length(e)));c=1.-(1.-o)*(1.-vec3(1.,.86,.6)*r*d);}
 else if(t==36){vec2 e=vec2(.012*d,0);vec3 a=T(p+e),b=T(p-e);c=vec3(lum(a),b.g,b.b);}
 else if(t==37){c=mix(o,hsl2rgb(vec3(fract(.72-lum(o)*.75),1.,.5)),d);}
 else if(t==38){c=mix(o,1.-o,d);}
 else if(t==39){float l=lum(o);float a=step(.5,fract((q.x+q.y)/7.)),b=step(.5,fract((q.x-q.y)/7.));float k=1.;if(l<.72)k=a;if(l<.42)k*=b;if(l<.18)k*=.25;c=mix(o,mix(vec3(.12,.1,.1),vec3(.95,.92,.85),k),d);}
 else if(t==40){vec2 s=vec2(1.,1.732)*(4.+16.*d);vec2 a=mod(q,s)-s*.5,b=mod(q-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;c=T(p-g*uS/uR);}
 else if(t==41){p+=vec2(sin(p.y*28.+tempo*3.),sin(p.x*22.+tempo*2.3))*.012*d;c=T(p);}
 else if(t==42){vec2 g=floor(p*2.),f=fract(p*2.);float h=fract((g.x+g.y*2.)*.27+.04);c=mix(o,mix(hsl2rgb(vec3(h,.75,.22)),hsl2rgb(vec3(fract(h+.45),.95,.72)),smoothstep(.2,.8,lum(T(f)))),d);}
 else if(t==43){c=mix(o,texture(uB,p).rgb,smoothstep(.1,.32,abs(p.y-.52))*d);c=mix(vec3(lum(c)),c,1.+.35*d);}
 else if(t==44){c=mix(o,T(vec2(p.x,p.y<.5?p.y:1.-p.y)),d);}
 else if(t==45){c=o*vec3(.97,1.,1.04)*step(abs(p.y-.5),.5-.11*d);}
 else if(t==46){vec3 a=vec3(0);for(int i=0;i<12;i++){float an=float(i)*2.4,r=sqrt(float(i)/12.)*16.*d;a+=max(T(p+vec2(cos(an),sin(an))*r*px)-.6,0.);}c=o+a/12.*2.2*d;c=mix(c,vec3(lum(c))*vec3(1.,.96,1.08),.15*d);}
 if(matiz!=0.){vec3 k=rgb2hsl(clamp(c,0.,1.));c=hsl2rgb(vec3(fract(k.x+matiz*.5),k.y,k.z));}
 O=vec4(mix(o,clamp(c,0.,1.),mistura),1);}`,

// textura (uM): modo 0 = clarear (screen), 1 = multiplicar
textura: `uniform float mistura,modo,escala,angulo,espelho; uniform vec4 tinta;
void main(){vec3 c=T(v);vec2 d=(v-.5)*uR;float s=sin(angulo),k=cos(angulo);d=mat2(k,-s,s,k)*d/uR/escala;if(espelho>0.)d.x=-d.x;
 vec3 x=texture(uM,1.-abs(mod(d+.5,2.)-1.)).rgb;
 if(tinta.a>0.)x=modo>0.?mix(vec3(1),tinta.rgb,clamp((1.-lum(x))*3.,0.,1.)):clamp(lum(x)*1.6*tinta.rgb,0.,1.);
 O=vec4(mix(c,modo>0.?c*x:1.-(1.-c)*(1.-x),mistura),1);}`,

// Ajustes, na ordem e com as fórmulas de 02-filtros.md (seções 2 e 5). Curvas próprias, desenhadas em 5 pontos.
ajuste: `uniform float expo,brilho,contraste,altas,sombras,preto,fade,satur,vibra,densidade,temp,tint,pele,temHSL; uniform vec3 hsl[6];
vec3 curva(vec3 c,vec4 a,float e){vec3 r=mix(vec3(a.x),vec3(a.y),clamp(c*4.,0.,1.));r=mix(r,vec3(a.z),clamp(c*4.-1.,0.,1.));r=mix(r,vec3(a.w),clamp(c*4.-2.,0.,1.));return mix(r,vec3(e),clamp(c*4.-3.,0.,1.));}
// faixa de matiz: platô [a,b] e rampas ea, eb
float faixa(float h,float d,float a,float b,float ea,float eb){h=fract(h-d);return clamp((h-a+ea)/ea,0.,1.)*clamp((b+eb-h)/eb,0.,1.);}
vec3 bi(vec3 c,float x,vec4 p,float pe,vec4 n,float ne){return x==0.?c:mix(c,x>0.?curva(c,p,pe):curva(c,n,ne),abs(x));}
void main(){vec3 c=T(v);
 if(temHSL>0.){vec3 k=rgb2hsl(c);float w[6];
  w[0]=faixa(k.x,-.095,.058,.167,.017,.083);w[1]=faixa(k.x,0.,.065,.133,.05,.067);w[2]=faixa(k.x,0.,.11,.25,.05,.05);
  w[3]=faixa(k.x,0.,.292,.417,.083,.083);w[4]=faixa(k.x,0.,.433,.733,.067,.067);w[5]=faixa(k.x,0.,.742,.917,.083,.083);
  vec3 a=vec3(0);float t=0.;for(int i=0;i<6;i++){a+=hsl[i]*w[i];t+=w[i];}a*=smoothstep(.02,.15,k.y)/max(1.,t);
  c=hsl2rgb(vec3(fract(k.x+a.x*.0637),clamp(k.y*(1.+a.y),0.,1.),k.z));
  c=mix(c,pow(c,vec3(a.z>0.?.65:1.6)),abs(a.z));}
 c=clamp(c*exp2(expo*.5),0.,1.);
 c=bi(c,brilho,vec4(.047,.58,.843,.933),1.,vec4(0.,.098,.212,.373),.957);
 c=clamp(c*(1.+.5*contraste)-.25*contraste,0.,1.);
 c=bi(c,altas,vec4(0.,.25,.596,.835),1.,vec4(0.,.25,.478,.627),.96);
 c=bi(c,sombras,vec4(0.,.357,.55,.76),1.,vec4(0.,.196,.45,.745),1.);
 c=bi(c,preto,vec4(0.,.039,.42,.73),1.,vec4(.224,.39,.57,.78),1.);
 if(fade>0.){float n=fade<.5?fade*.384:.192+(fade-.5)*.22;c=n+c*(1.-n);}
 c=clamp(mix(vec3(dot(c,vec3(.2125,.7154,.0721))),c,1.+satur),0.,1.);
 if(pele!=0.){vec3 k=rgb2hsl(c);float w=smoothstep(.13,.07,abs(k.x-.06))*smoothstep(.1,.3,k.y);c=mix(c,hsl2rgb(vec3(k.x+pele*.025,k.y,k.z+pele*.04)),w);}
 if(vibra!=0.){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));float w=clamp((1.-(mx-mn))*(1.-mx)*dot(c,vec3(.2125,.7154,.0721))*4.,0.,1.);
  c=clamp(mix(c,mix(c,vec3((mx+mn)*.5),-vibra),w),0.,1.);}
 c=mix(c,c*c*1.15+c*(1.-c)*.2,densidade*.7);
 if(temp!=0.)c=mix(c,pow(c,temp>0.?vec3(.372,.62,1.11):vec3(1.336,.834,.308)),abs(temp));
 if(tint!=0.)c=mix(c,pow(c,tint>0.?vec3(.834,1.056,.72):vec3(1.02,.747,1.06)),abs(tint));
 O=vec4(clamp(c,0.,1.),1);}`,

// nitidez (1 px) e ultranitidez (uB = desfoque curto)
nitido: `uniform float nitidez,ultra;
void main(){vec3 c=T(v);vec2 e=max(1.,uS)/uR;vec3 a=(T(v+vec2(e.x,0))+T(v-vec2(e.x,0))+T(v+vec2(0,e.y))+T(v-vec2(0,e.y)))*.25;
 float u=1.-(1.-ultra)*(1.-ultra);
 O=vec4(clamp(c+(c-a)*(nitidez*1.6+u*.75)+(c-texture(uB,v).rgb)*u*1.8,0.,1.),1);}`,

// contraste local: claridade (sino=0) e meios-tons (sino=1)
local: `uniform float k,sino;
void main(){vec3 c=T(v);float y=lum(c),w=sino>0.?pow(max(0.,1.-pow(2.*y-1.,2.)),2.):1.;
 O=vec4(clamp(c+(c-texture(uB,v).rgb)*k*w,0.,1.),1);}`,

neblina: `uniform float neblina;
void main(){vec3 c=T(v),g=texture(uB,v).rgb;
 if(neblina>0.){float t=1.-.9*neblina*min(g.r,min(g.g,g.b));c=(c-(1.-t)*.85)/max(t,.25);c=mix(vec3(lum(c)),c,1.+neblina*.2);}
 else c=mix(c,g*.5+.42,-neblina*.6);
 O=vec4(clamp(c,0.,1.),1);}`,

// fim dos ajustes: push-pull, brilhância, HDR e limpeza (uB = desfoque curto, uM = largo)
tom: `uniform float pushpull,brilhante,hdr,limpeza;
void main(){vec3 c=T(v);
 c=mix(c,pow(c,vec3(pushpull>0.?.72:1.4)),abs(pushpull));
 if(brilhante!=0.){vec3 b=texture(uB,v).rgb;float w=smoothstep(.1,.5,lum(b));
  c=mix(c,brilhante>0.?c+(c-b)*w+.3*(1.-c)*c*2.:mix(c,b,w)-.3*(1.-c)*c,abs(brilhante));}
 if(hdr>0.){vec3 g=texture(uM,v).rgb;float y=lum(g);c+=hdr*((1.-smoothstep(0.,.7,y))*.22-smoothstep(.4,1.,y)*.14+(c-g)*.35);}
 c=mix(c,clamp((c-.02)*1.05,0.,1.),limpeza);
 O=vec4(clamp(c,0.,1.),1);}`,

// grão e vinheta que pertencem ao filtro ou ao efeito
granula: `uniform float grao,vinheta,tempo;
void main(){vec3 c=T(v);vec2 q=v*uR/uS;
 if(vinheta!=0.){float m=smoothstep(.28,.82,length(v-.5));c=vinheta>0.?c*(1.-m*vinheta*.85):mix(c,vec3(1),-m*vinheta*.8);}
 // .24: grão 50 dá desvio ~6,6 no céu, o medido na prévia do original (prévia e arquivo iguais)
 if(grao>0.){vec2 g=q/1.7+floor(tempo*24.)*17.3;float n=nz(g)+nz(g*1.8+31.)-1.;c+=n*grao*.24*(1.-abs(2.*lum(c)-1.)*.6);}
 O=vec4(clamp(c,0.,1.),1);}`,

// edição seletiva: onde a máscara é preta volta a imagem de antes (uB)
mascara: `void main(){O=vec4(mix(texture(uB,v).rgb,T(v),texture(uM,v).r),1);}`,

// camada de texto, adesivos e imagens (uM com alfa)
camada: `void main(){vec3 c=T(v);vec4 x=texture(uM,v);O=vec4(mix(c,x.rgb,x.a),1);}`,

acaba: `uniform float vinheta,mist,glow,aberra,rgb,grao,poeira,tempo,intro,tintro,pontilha;
uniform int tipoIntro;
void main(){vec2 p=v;
 if(tipoIntro==2)p=.5+(p-.5)/(1.+.35*intro);
 if(tipoIntro==5){float b=floor(p.y*18.);p.x+=(hs(vec2(b,floor(tintro*14.)))-.5)*.25*intro;}
 if(tipoIntro==6)p.x+=intro*intro;
 if(tipoIntro==7){vec2 d=(p-.5)*uR;float a=intro*.7,s=sin(a),k=cos(a);p=.5+mat2(k,-s,s,k)*d/uR/(1.+intro*.8);}
 if(tipoIntro==8){float s=1.+70.*intro*uS;p=(floor(p*uR/s)+.5)*s/uR;}
 vec3 c=T(p);vec3 b=texture(uB,p).rgb;vec2 q=p*uR/uS;
 // aberração radial e RGB em três direções: a força segue a largura/720
 if(aberra>0.){vec2 d=(p-.5)*uR;float l=length(d);vec2 e=d/max(l,1.)*(10.*aberra*uR.x/720.)*clamp(l/length(uR*.5),0.,1.)/uR;float r=0.,z=0.;
  for(int i=1;i<=8;i++){r+=T(p+e*float(i)/8.).r;z+=T(p-e*float(i)/8.).b;}c.r=r/8.;c.b=z/8.;}
 if(rgb>0.){vec2 r=10.*rgb*uR.x/720./uR;c=vec3(T(p+vec2(0,1)*r).r,T(p+vec2(.866,-.5)*r).g,T(p+vec2(-.866,-.5)*r).b);}
 if(mist>0.)c=mix(c,1.-(1.-c)*(1.-b*b*vec3(1.,.98,.95)),mist*.8)*(1.-.04*mist)+.03*mist;
 if(glow>0.)c+=b*glow;
 if(vinheta!=0.){float m=smoothstep(.28,.82,length(p-.5));c=vinheta>0.?c*(1.-m*vinheta*.85):mix(c,vec3(1),-m*vinheta*.8);}
 if(grao>0.){vec2 g=q/1.7+floor(tempo*24.)*17.3;float n=nz(g)+nz(g*1.8+31.)-1.;c+=n*grao*.3*(1.-abs(2.*lum(c)-1.)*.6);}
 if(poeira!=0.){vec2 k=q/10.+floor(tempo*12.)*9.;float n=nz(k)*.55+nz(k*2.3)*.3+nz(k*5.1)*.15;float m=smoothstep(.8-abs(poeira)*.08,.9,n)*.7;c=mix(c,vec3(step(0.,poeira)),m);}
 if(tipoIntro==1)c*=1.-intro;
 if(tipoIntro==3)c=mix(c,vec3(1),intro);
 if(tipoIntro==4)c=mix(c,b,intro);
 if(tipoIntro==6&&p.x>1.)c=vec3(0);
 if(tipoIntro==9&&abs(v.x-.5)<.5*intro)c=vec3(0);
 if(tipoIntro==10)c=mix(c,vec3(lum(c)),min(1.,intro*1.6));
 O=vec4(clamp(c+pontilha*(hs(p*uR)-.5)/255.,0.,1.),1);}`,
};

const compila = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
 if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
const vs = compila(gl.VERTEX_SHADER, VERT);
const progs = {};
function prog(nome) {
 if (progs[nome]) return progs[nome];
 const p = gl.createProgram();
 gl.attachShader(p, vs); gl.attachShader(p, compila(gl.FRAGMENT_SHADER, CABECA + SHADERS[nome]));
 gl.linkProgram(p);
 if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(nome + ': ' + gl.getProgramInfoLog(p));
 const U = {};
 for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
  const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', '');
  U[k] = { loc: gl.getUniformLocation(p, a.name), tipo: a.type };
 }
 return progs[nome] = { p, U };
}

function textura(img) {
 const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
 for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
 if (img) sobe(t, img);
 return t;
}
function sobe(t, img) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); return t; }

const alvos = new Map();
function alvo(nome, w, h) {
 let a = alvos.get(nome);
 if (!a) { a = { t: textura(), f: gl.createFramebuffer(), w: 0, h: 0 }; alvos.set(nome, a); }
 if (a.w !== w || a.h !== h) {
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.t, 0);
  a.w = w; a.h = h;
 }
 return a;
}

// roda um shader. tex = {uT, uB, uM, uH}; uni = uniforms; destino null = canvas
function passe(nome, destino, w, h, tex, uni = {}) {
 const { p, U } = prog(nome); gl.useProgram(p);
 gl.bindFramebuffer(gl.FRAMEBUFFER, destino ? destino.f : null);
 gl.viewport(0, 0, w, h);
 let unidade = 0;
 for (const [k, t] of Object.entries(tex)) {
  if (!U[k]) continue;
  gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U[k].loc, unidade++);
 }
 const todos = { uR: [w, h], uS: Math.min(w, h) / 1080, uFlip: destino ? 0 : 1, ...uni };
 for (const [k, v] of Object.entries(todos)) {
  const u = U[k]; if (!u) continue;
  if (u.tipo === gl.INT) gl.uniform1i(u.loc, v);
  else if (u.tipo === gl.FLOAT) typeof v === 'number' ? gl.uniform1f(u.loc, v) : gl.uniform1fv(u.loc, v);
  else if (u.tipo === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, v);
  else if (u.tipo === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, v);
  else if (u.tipo === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, v);
  else if (u.tipo === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.loc, false, v);
 }
 gl.drawArrays(gl.TRIANGLES, 0, 3);
 return destino;
}

// desfoque: reduz até o raio caber em 2 passadas curtas
function desfoca(t, w, h, raio, nome) {
 const k = Math.max(2, Math.min(16, raio / 4));
 const bw = Math.max(4, Math.round(w / k)), bh = Math.max(4, Math.round(h / k));
 const meio = alvo(nome + 'm', Math.max(4, Math.round(w / Math.sqrt(k))), Math.max(4, Math.round(h / Math.sqrt(k))));
 passe('copia', meio, meio.w, meio.h, { uT: t });
 const a = alvo(nome + 'a', bw, bh), b = alvo(nome + 'b', bw, bh);
 passe('copia', a, bw, bh, { uT: meio.t });
 const passo = Math.max(.6, raio / k / 5);
 for (let i = 0; i < 2; i++) {
  passe('blur', b, bw, bh, { uT: a.t }, { uDir: [passo / bw, 0] });
  passe('blur', a, bw, bh, { uT: b.t }, { uDir: [0, passo / bh] });
 }
 return a.t;
}

function libera() { for (const [n, a] of alvos) if (Math.max(a.w, a.h) > 1800) { gl.deleteTexture(a.t); gl.deleteFramebuffer(a.f); alvos.delete(n); } }

return { libera, gl, glc, tela, c2d, P3, MAX, textura, sobe, alvo, passe, desfoca };
})();
