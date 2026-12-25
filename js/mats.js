// 재질: 바닥, 건물 외벽(창 안쪽 방까지 보이는), 노면 표시, 간판
import * as T from '../vendor/three.js';
export const U = { uEye: { value: new T.Vector3(0, -1e4, 0) }, uNight: { value: 0 }, uTime: { value: 0 }, uSkyH: { value: new T.Color(.72, .80, .88) }, uSkyZ: { value: new T.Color(.25, .45, .75) }, uLight: { value: null }, uLightC: { value: new T.Vector3(0, 0, 256) }, uLiveA: { value: [] }, uLiveB: { value: [] }, uTA: { value: null }, uTB: { value: null }, uGreen: { value: null }, uSun: { value: new T.Vector3(0, 1, 0) }, uWet: { value: 0 } };
for (let i = 0; i < 14; i++) { U.uLiveA.value.push(new T.Vector4(1e6, 1e6, 1, 0)); U.uLiveB.value.push(new T.Vector4()); }
const NOISE = `
float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.71);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`;
export const LAMP = `uniform sampler2D uLight;uniform vec3 uLightC;uniform float uNight;
vec3 lampAt(vec3 w){vec2 q=(w.xz-uLightC.xy)/uLightC.z+.5;vec3 am=vec3(.2,.169,.133);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return am;vec2 e=smoothstep(0.,.06,q)*smoothstep(1.,.94,q);return mix(am,texture2D(uLight,q).rgb,e.x*e.y);}`;
const WV = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{vec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;}'); };
// 밤 가로등 빛을 받는 일반 재질
export function lit(m, k = 1) { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old && old.call(m, s, r); Object.assign(s.uniforms, { uLight: U.uLight, uLightC: U.uLightC, uNight: U.uNight }); if (!s.vertexShader.includes('varying vec3 vWp')) { if (s.vertexShader.includes('#include <begin_vertex>')) WV(s); else s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;}'); } s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + LAMP).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*lampAt(vWp)*uNight*${k.toFixed(2)};`); }; const ck = m.customProgramCacheKey?.bind(m); const o = ck ? ck() : ''; m.customProgramCacheKey = () => o + 'lit' + k; return m; }

export function groundMat() {
  const m = new T.MeshStandardMaterial({ roughness: .9, side: T.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cls;varying float vC;varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=cls;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;uniform sampler2DArray uTA,uTB;uniform sampler2D uGreen;uniform float uWet;varying float vC;varying vec3 vWp;vec4 gB;float gd;${NOISE}${LAMP}`)
      .replace('#include <map_fragment>', `float c=floor(vC+.5);gd=distance(cameraPosition,vWp);vec2 w=vWp.xz;vec2 rw=mat2(.9336,.3584,-.3584,.9336)*w;
float L=0.,sc=4.;vec3 tn=vec3(1.);vec2 p=w;
if(c<.5){}else if(c<1.5){L=2.;sc=3.5;p=rw;}else if(c<2.5){L=1.;sc=2.;p=rw;}else if(c<3.5){L=3.;sc=3.;p=rw;}else if(c<4.5){L=4.;sc=3.;p=rw;}else if(c<5.5){L=5.;sc=2.6;}else if(c<6.5){L=6.;sc=3.6;}else if(c<8.5){L=8.;sc=3.;}else if(c<9.5){L=8.;tn=vec3(.35,.4,.36);}else if(c<10.5){L=5.;sc=1.6;tn=vec3(.8,1.15,.8);}else if(c<11.5){L=7.;sc=2.;tn=vec3(1.1,.75,.7);}else if(c<12.5){L=7.;sc=2.;tn=mix(vec3(.8,1.1,1.5),vec3(1.4,1.2,.7),step(.5,vn(w*.12)));}else if(c<13.5){L=8.;tn=vec3(.95,.9,.86);}else if(c<14.5){L=6.;sc=3.;tn=vec3(1.3,1.1,.9);}else if(c<16.5){L=11.;sc=2.4;p=vec2(dot(w,vec2(.7,.71)),w.y);tn=vec3(.84,.84,.82);}else{L=13.;tn=vec3(.66,.66,.65);}
vec2 uvg=p/sc;vec4 ta=texture(uTA,vec3(uvg,L));gB=texture(uTB,vec3(uvg,L));
if(L==5.||L==6.||L==0.||L==2.){vec4 t2=texture(uTA,vec3(p.yx/(sc*2.7)+.37,L));ta=mix(ta,t2,.4);}
vec3 alb=ta.rgb*tn;
if(c>2.5&&c<3.5){float gr=texture2D(uGreen,w/6144.+.5).r+(vn(w*.35)-.5)*.22;float k=smoothstep(.50,.58,gr);if(k>0.){vec4 q=texture(uTA,vec3(w/2.6,5.));alb=mix(alb,q.rgb*mix(.85,1.2,vn(w*.3)),k);gB=mix(gB,texture(uTB,vec3(w/2.6,5.)),k);}else{float t=hh(floor(w/64.)+3.);if(t<.38){vec4 q=texture(uTA,vec3(rw/1.7,1.));alb=mix(alb,q.rgb*vec3(1.03,.98,.92),.85);gB=mix(gB,texture(uTB,vec3(rw/1.7,1.)),.85);}vec2 bs=abs(fract(rw/vec2(7.2,9.6))-.5)*vec2(7.2,9.6);float bw_=fwidth(rw.x)+fwidth(rw.y),st=smoothstep(.14+bw_,.14,3.6-bs.x)+smoothstep(.14+bw_,.14,4.8-bs.y);alb*=mix(vec3(1.02,1.01,.99),vec3(.83,.82,.81),min(st,1.));}}
if(c>4.5&&c<5.5){float l=dot(alb,vec3(.3,.6,.1));alb=mix(vec3(l),alb,.80)*mix(vec3(.90,.94,.92),vec3(1.08,.99,.86),vn(w*.09+31.));}
alb*=.90+.20*vn(w*.08)+.10*(vn(w*.9)-.5);
if(c<1.5){ // 맨홀과 빗물받이, 바퀴 자국, 기름때
vec2 g=floor(w/19.),o=(vec2(hh(g),hh(g+7.3))*.7+.15)*19.;vec2 q=w-g*19.-o;float r=length(q);if(hh(g+3.1)<.55&&r<.36){float e=smoothstep(.36,.345,r),ri=step(.3,r);float tr=step(.5,fract(q.x*11.))*step(.5,fract(q.y*11.));alb=mix(alb,vec3(.20,.19,.18)*(1.-.35*tr*(1.-ri))*(1.-.4*step(.305,r)*step(r,.325)),e);gB.b=mix(gB.b,.45,e);}
float oil=vn(w*.3)*vn(w*1.3);alb*=1.10-.10*smoothstep(.35,.7,oil);
// 굴착 뒤 다시 깐 네모난 포장 자국
vec2 pg=floor(rw/vec2(31.,13.)),pq=rw-pg*vec2(31.,13.);float ph=hh(pg+5.);if(ph<.34){vec2 a=vec2(2.+ph*20.,2.),b=a+vec2(5.+hh(pg)*16.,1.3+hh(pg+2.)*2.4);vec2 e=min(pq-a,b-pq);float in_=min(e.x,e.y);float ins=smoothstep(-.02,.02,in_);alb*=1.-ins*(.10+.12*hh(pg+9.));alb*=1.-.30*ins*(1.-smoothstep(.03,.07,in_));}}
if(c>9.5&&c<10.5)alb*=.92+.10*step(.5,fract(rw.x/8.));
if(c<1.5)alb*=vec3(1.04,1.0,.95);diffuseColor.rgb=alb*alb*1.12;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gB.b;{float pd=smoothstep(.55,.62,vn(vWp.xz*.21))*uWet*step(vC,4.5);roughnessFactor=mix(roughnessFactor,.08,max(pd,uWet*.35));diffuseColor.rgb*=1.-.45*uWet;}')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec2 n2=(gB.rg*2.-1.)*(1.-smoothstep(12.,60.,gd));normal=normalize(normal+(viewMatrix*vec4(n2.x,0.,n2.y,0.)).xyz*(1.-uWet*.6));}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*lampAt(vWp)*uNight*1.05;'); };
  m.customProgramCacheKey = () => 'ground'; return m;
}
export function markMat() { const m = new T.MeshStandardMaterial({ roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, transparent: true, depthWrite: false }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float c;varying float vC;varying vec2 vV;varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=c;vV=uv;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vC;varying vec2 vV;varying vec3 vWp;${NOISE}${LAMP}`).replace('#include <map_fragment>', `vec3 k=vC<.5?vec3(.80,.80,.78):vC<1.5?vec3(.82,.52,.06):vec3(.06,.22,.62);float solid=step(2.5,vC);if(vC>2.5&&vC<3.5){float a=clamp(fwidth(vV.y)*5.,0.,1.);k=vec3(.56,.40,.11)*mix(.72+.42*smoothstep(.25,.5,abs(fract(vV.y*4.)-.5)),.9,a);}else if(vC>4.9)k=vec3(.105,.075,.05)*(.6+.8*vn(vWp.xz*19.));else if(vC>3.5)k=vec3(.44,.43,.41);float wr=vn(vWp.xz*7.)*.6+vn(vWp.xz*31.)*.4;diffuseColor=vec4(k*(.82+.2*vn(vWp.xz*1.3)),smoothstep(.16,.36,wr+vn(vWp.xz*.3)*.25)*.94);diffuseColor.a=max(diffuseColor.a,solid);`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*lampAt(vWp)*uNight*1.3;'); }; m.customProgramCacheKey = () => 'mark'; return m; }
export function signMat(map) { const m = new T.MeshStandardMaterial({ map, roughness: .45, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .12, alphaTest: .35, side: T.FrontSide }); return m; }
export function waterMat() { const m = new T.MeshStandardMaterial({ color: 0x1c2f30, roughness: .12, metalness: .1, transparent: true, opacity: .82 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); WV(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;uniform float uTime;${NOISE}`).replace('#include <normal_fragment_maps>', `vec2 q=vWp.xz*1.4;vec2 r=vec2(vn(q+uTime*vec2(.9,.3))-vn(q.yx*1.3-uTime*.7),vn(q*1.2-uTime*.8)-vn(q.yx+uTime*.6))*.22;normal=normalize(normal+(viewMatrix*vec4(r.x,0.,r.y,0.)).xyz);`); }; return m; }

export function facadeMat() {
  const m = new T.MeshStandardMaterial({ roughness: .8, vertexColors: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU;attribute vec4 aI;attribute vec2 aX;flat varying float vS;varying vec2 vU;varying vec4 vI;varying vec2 vX;varying vec3 vWp;varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=aU;vI=aI;vS=aI.w;vX=aX;vWp=(modelMatrix*vec4(position,1.)).xyz;vWn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;uniform sampler2DArray uTA,uTB;uniform vec3 uSkyH,uSkyZ,uSun;uniform vec4 uLiveA[14],uLiveB[14];flat varying float vS;varying vec2 vU;varying vec4 vI;varying vec2 vX;varying vec3 vWp;varying vec3 vWn;
${NOISE}${LAMP}
float fR=.85,fM=0.;vec3 fE=vec3(0.);vec2 fN=vec2(0.);vec3 fT=vec3(1,0,0);
float bx(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
vec3 hue(float h){return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);}
vec4 wallT(float L,vec2 u,float sc){vec3 q=vec3(u/sc,L);fN=(texture(uTB,q).rg*2.-1.);fR=texture(uTB,q).b;return texture(uTA,q);}
vec3 reflC(vec3 R){float az=atan(R.x,R.z)*5.;float hz=.10+.22*hh(vec2(floor(az),3.))+.16*hh(vec2(floor(az*2.7),9.));vec3 sky=mix(uSkyH,uSkyZ,smoothstep(0.,.75,R.y));vec3 b=mix(uSkyH*.34,uSkyH*.18,hh(vec2(floor(az),7.)));b*=.8+.35*step(.4,fract(R.y*26.));return R.y<0.?uSkyH*.16:mix(b,sky,smoothstep(hz-.012,hz+.012,R.y));}
// 창 안쪽 방: 상자에 부딪히는 자리를 찾아 칠한다
vec3 roomC(vec3 p,vec3 d,vec3 sz,float r,float on,float day,float shop,float cat){vec3 iv=1./max(abs(d),vec3(1e-4));vec3 t3=vec3((d.x>0.?sz.x-p.x:p.x)*iv.x,(d.y>0.?sz.y-p.y:p.y)*iv.y,(sz.z-p.z)*iv.z);float t=min(t3.x,min(t3.y,t3.z));vec3 q=p+d*t;vec3 c;float L=mix(day,1.,on);
vec3 wl=mix(vec3(.70,.67,.60),vec3(.55,.60,.64),fract(r*7.));if(shop>.5)wl=cat<1.5&&cat>.5||cat>12.5&&cat<13.5?vec3(.50,.36,.24):cat<.5?vec3(.62,.46,.32):cat>11.5&&cat<12.5?vec3(.22,.14,.12):vec3(.78,.78,.76);
if(t==t3.y){if(d.y>0.){vec2 g=fract(q.xz/vec2(1.5,1.8));float pn=bx(g.x,.3,.7,.02)*bx(g.y,.15,.85,.02);c=vec3(.62)+pn*1.6*max(on,day*.8);}else c=mix(vec3(.34,.29,.24),vec3(.45),fract(r*3.))*(shop>.5?1.15:.8);}
else{float s=t==t3.z?q.x:q.z;c=wl*(t==t3.z?1.:.82);
if(shop>.5&&(cat>1.5&&cat<4.5||cat>6.5&&cat<7.5||cat>10.5&&cat<11.5||cat>13.5&&cat<14.5||cat>15.5)){vec2 e=vec2(s/.16,q.y/.38);vec2 ei=floor(e),ef=fract(e);float k=step(.12,ef.y)*step(ef.y,.35+.6*hh(ei))*step(.08,ef.x)*step(q.y,2.2);c=mix(c*.75,mix(vec3(.60,.57,.52),hue(hh(vec2(floor(ei.x/5.),ei.y)+r*9.))*.7+.2,.20)*(.82+.3*hh(ei)),k*.85);}
else{float dk=smoothstep(1.05,1.,q.y);c=mix(c,c*vec3(.42,.36,.32)*(.7+.6*hh(vec2(floor(s/.55),r))),dk*(shop>.5?.85:.7));float pi_=floor(s/1.9),ph=hh(vec2(pi_,r*17.));vec2 pq=vec2(fract(s/1.9)*1.9-.95,q.y-1.72),pz=vec2(.16+.2*ph,.18+.16*fract(ph*7.));float out_=step(abs(pq.x),pz.x)*step(abs(pq.y),pz.y)*step(.42,fract(ph*13.)),in_=step(abs(pq.x),pz.x-.05)*step(abs(pq.y),pz.y-.05);vec3 art=mix(vec3(.34,.38,.40),vec3(.66,.58,.46),smoothstep(-.1,.12,pq.y+.08*sin(pq.x*19.+ph*40.)));art=mix(art,art*(hue(ph)*.5+.6),.45);c=mix(c,mix(mix(vec3(.16),vec3(.82,.80,.76),step(.5,fract(ph*29.))),art,in_),out_*.9);}}
// 안쪽 중간에 놓인 탁자, 진열대, 화분
if(t>0.&&d.z>.02){float tp=(min(1.9,sz.z*.4)-p.z)*iv.z;if(tp<t&&tp>0.){vec3 m=p+d*tp;float ci=floor(m.x/1.35),h=hh(vec2(ci,r*31.+2.)),x=fract(m.x/1.35)*1.35-.67;float top_=shop>.5?.72+.5*step(.6,h):.74;float body=step(.35,h)*step(abs(x),.36+.2*fract(h*7.))*step(m.y,top_);float leg=shop>.5?1.:max(step(top_-.05,m.y),step(.30,abs(x)));vec3 fc=h<.55?vec3(.46,.34,.22):h<.8?vec3(.72,.70,.66):vec3(.20,.21,.22);fc*=.62+.38*smoothstep(0.,top_,m.y)+.35*step(top_-.04,m.y);float pl=step(.80,fract(h*19.))*step(length((m.xy-vec2(m.x-x,top_+.28))*vec2(1.,.8)+.05*sin(m.yx*41.)),.23);if(body*leg>.5){c=fc;q=m;}else if(pl*step(.35,h)>.5){c=vec3(.13,.24,.09)*(.8+.6*fract(sin(dot(floor(m.xy*22.),vec2(12.9,78.2)))*43.));q=m;}}}
float ao=.45+.55*smoothstep(0.,.8,min(min(q.x,sz.x-q.x)+.25,min(q.y,sz.y-q.y)+.25));
return c*ao*L*mix(1.,.55,q.z/sz.z*(1.-on));}
void facade(inout vec3 col){float raw=floor(vI.x+.5),ty=mod(raw,32.),lay=floor(raw/32.);vec2 u=vU;float wid=vI.y,hei=vI.z,sd=vS;vec3 N=normalize(vWn);vec3 V=normalize(cameraPosition-vWp);float dist=distance(cameraPosition,vWp);bool wall=abs(N.y)<.5;fT=wall?normalize(vec3(-N.z,0.,N.x)):vec3(1,0,0);vec3 d=vec3(-dot(V,fT),-V.y,dot(V,N));vec2 fw=max(fwidth(u),vec2(1e-4));float nD=1.-uNight;float r0=fract(sd*7.31),r1=fract(sd*3.17),r2=fract(sd*11.7);
if(ty<20.&&wall){
 float sc=lay==10.?1.6:lay==12.?1.2:lay==11.?2.4:lay==13.?4.:2.;vec4 tx=wallT(lay,u+sd,sc);vec3 wc=col*tx.rgb;if(lay==10.)wc=mix(wc*1.06,vec3(.56,.54,.50)*(.8+.3*col.g),(1.-smoothstep(.35,.62,tx.a))*.8);wc*=.93+.14*vn(u*vec2(.35,.12)+sd);
 // 빗물 자국, 아래쪽 때
 float st=vn(vec2(u.x*2.3,u.y*.12+sd*3.));wc*=1.-.20*smoothstep(.55,.95,st)*smoothstep(0.,6.,hei-u.y+3.)*step(ty,11.);wc*=.68+.32*smoothstep(-.4,3.4,u.y);
 float bw=3.2,fh=3.1;vec4 rc=vec4(.24,.76,.30,.80);float dep=.14,mu=2.,win=1.,glT=0.;vec3 frm=vec3(.16),gt=vec3(.55,.62,.62);float vy=u.y;
 if(ty==0.){bw=2.9+r0;fh=3.1;rc=r1<.4?vec4(.18,.82,.28,.80):r1<.7?vec4(.30,.70,.32,.82):vec4(.12,.88,.36,.80);frm=r2<.5?vec3(.62):vec3(.20,.17,.15);dep=.16;}
 else if(ty==1.){fh=2.9;bw=wid>17.?4.0:3.4;rc=wid>17.?vec4(.05,.95,.12,.90):vec4(.36,.64,.34,.74);mu=wid>17.?4.:2.;frm=vec3(.78);dep=wid>17.?.55:.12;}
 else if(ty==2.){fh=3.9;float k=floor(r0*5.);bw=k<1.?2.4:k<2.?wid:k<3.?1.6:k<4.?3.:4.5;rc=k<1.?vec4(.08,.92,.26,.86):k<2.?vec4(.0,1.,.28,.80):k<3.?vec4(.10,.90,.08,.92):k<4.?vec4(.15,.85,.24,.84):vec4(.04,.96,.20,.88);mu=k==1.?floor(wid/1.3+.5):k==4.?4.:2.;frm=r1<.6?vec3(.14):vec3(.55);gt=r2<.4?vec3(.36,.50,.46):vec3(.40,.46,.52);}
 else if(ty==3.){fh=3.5;bw=3.4;rc=vec4(.06,.94,.28,.86);mu=3.;frm=vec3(.82);}
 else if(ty==4.){float k=floor(r0*5.);fh=4.;gt=mix(vec3(.34,.46,.52),col,.5);if(k<2.){bw=1.5;rc=vec4(.02,.98,.0,.80);dep=.05;}else if(k<3.){bw=3.;rc=vec4(.01,.99,.24,.98);dep=.10;mu=2.;}else if(k<4.){bw=1.6;rc=vec4(.16,.84,.06,.94);dep=.35;mu=1.;}else{bw=2.7;rc=vec4(.12,.88,.16,.86);dep=.26;mu=2.;}frm=k<3.?vec3(.32,.35,.37):vec3(.15);if(k<3.)wc=mix(gt*.42,vec3(.40,.43,.45),step(.6,r1));}
 else if(ty==5.){win=0.;}
 else if(ty==6.){fh=6.;bw=2.6;rc=vec4(.36,.64,.2,.85);mu=1.;gt=hue(hh(floor(u/.35)))*.5+.1;}
 else if(ty==13.){fh=3.9;float cx=abs(u.x-wid*.5);bw=wid>25.?wid/14.:wid/6.;bool md=cx<wid*.09;if(md){rc=vec4(.03,.97,.06,.94);wc=vec3(.2);}else rc=vec4(.40,.60,.12,.88);wc*=.86+.22*step(.5,fract(u.y/1.3));dep=.3;}
 else if(ty==14.){vec2 g=vec2(u.x/1.75,u.y/1.55);g.x+=.5*mod(floor(g.y),2.);vec2 gf=(fract(g)-.5)*vec2(1.75,1.55);float R=.55,e=length(gf);float in_=step(e,R)*step(.0,u.y)*step(u.y,hei-.8);if(in_>0.){vec2 q=gf+d.xy/max(d.z,.05)*.5;if(length(q)>R){wc*=.42;}else{vec3 Rv=reflect(-V,N);wc=mix(vec3(.05,.07,.08),reflC(Rv),.35)*nD+vec3(1.,.8,.5)*uNight*step(.4,hh(floor(g/3.)))*.5;fR=.15;fE+=vec3(1.,.78,.5)*uNight*.35*step(.4,hh(floor(g/3.)));}}else wc*=1.-.3*smoothstep(R+.06,R,e);col=wc;return;}
 else if(ty==15.){fh=3.6;bw=2.4;rc=vec4(.06,.94,.10,.92);vec2 g=floor(vec2(u.x/7.2,u.y/10.8));if(hh(g+sd)<.16&&u.y>8.){wc=vec3(.36,.25,.17);rc=vec4(.02,.98,.3,.98);dep=1.2;}}
 else if(ty==16.){float f=fract(u.x/1.2);wc*=.62+.38*smoothstep(.0,.12,f)*smoothstep(1.,.88,f);win=step(.5,fract(u.x/6.))*step(1.,u.y);fh=12.;bw=3.;rc=vec4(.1,.9,.06,.8);}
 if(ty==10.||ty==11.){ // 1층 상점 앞
  if(vX.y>-.5)for(int i=0;i<14;i++){vec2 q=vWp.xz-uLiveA[i].xy;float a=dot(q,uLiveA[i].zw);if(a>-.4&&a<uLiveB[i].x+.4&&abs(q.x*uLiveA[i].w-q.y*uLiveA[i].z)<.6&&abs(vWp.y-uLiveB[i].y-2.)<3.4)discard;}
  if(ty==11.){float k=floor(r0*4.);if(k<1.5){vec3 sh=mix(vec3(.62,.63,.64),vec3(.50,.55,.60),r1);float rb=fract(u.y*11.);col=sh*(.72+.28*smoothstep(0.,.5,rb))*(.9+.2*vn(u*2.));fR=.5;fM=.3;fN=vec2(0.);if(u.y>1.&&u.y<1.8&&abs(u.x-wid*.5)<.7&&r2>.5)col=mix(col,vec3(.9,.88,.8),.8);}else if(k<2.5){vec4 q=wallT(12.,u,1.2);col=mix(vec3(.75,.72,.68),vec3(.4,.42,.45),r1)*q.rgb;}else{vec4 q=wallT(11.,u,2.4);float dr=step(abs(u.x-wid*.5),.55)*step(u.y,2.15);col=mix(vec3(.6,.58,.55)*q.rgb,vec3(.22,.24,.27),dr);if(abs(u.x-wid*.5-.42)<.03&&abs(u.y-1.05)<.18)col=vec3(.75);}return;}
  float cat=vX.x;float dc=abs(u.x-wid*.5);float hd=2.35;float ew=max(.028,fw.x*.5);float f=0.;f=max(f,1.-bx(u.x,.05,wid-.05,ew));f=max(f,1.-bx(u.y,.12,hei-.05,ew));f=max(f,bx(dc,.93,.99,ew)*step(u.y,hd));f=max(f,bx(u.y,hd-.03,hd+.04,ew));f=max(f,bx(dc,-.02,.018,ew)*step(u.y,hd));float md=wid*.5-.96;f=max(f,bx(fract((dc-.96)/max(1.2,md/max(1.,floor(md/1.7+.5)))),.985,1.02,ew)*step(1.,dc));
  float on=max(uNight>.4?step(.12,r1):1.,0.);vec3 g=roomC(vec3(u.x,u.y,.02),d,vec3(wid,hei+.35,6.5),r0,on*mix(.55,1.,uNight),.34,1.,cat);vec3 Rv=reflect(-V,N);float fz=.05+.95*pow(1.-clamp(dot(V,N),0.,1.),5.);
  vec3 em=g*(cat>.5&&cat<1.5||cat<.5||cat>11.5&&cat<13.5?vec3(1.12,.94,.74):vec3(1.));vec3 sheet=mix(vec3(.62),hue(r1)*.4+.3,.18);float sh=step(u.y,1.05)*step(.9,u.y)*step(.35,r2)*step(1.,dc);em=mix(em,sheet*.6,sh*.8);
  col=mix(vec3(.02),frm*1.0,f);fE+=(1.-f)*(em*mix(.62,.74,uNight)*(1.-fz)+reflC(Rv)*nD*(fz*.9+.035));fR=mix(.12,.45,f);fM=f*.5;fN=vec2(0.);return;}
 if(ty==12.||win<.5){col=wc;return;}
 float nb=max(1.,floor(wid/bw+.35));bw=wid/nb;vec2 q=vec2(u.x/bw,vy/fh),id=floor(q),f=fract(q);vec2 aw=vec2(fw.x/bw,fw.y/fh);float r=hh(id+floor(sd*7.)+vec2(0.,31.));float lod=clamp(1.25-max(aw.x,aw.y)*2.4,0.,1.);
 float ok=step(u.y,floor((hei+.2)/fh)*fh)*step(0.,u.y);if(ty==0.)ok*=step(.10,r)*(vX.x>.5?1.:.55);if(ty==2.||ty==3.)ok*=vX.x>.5?1.:step(.6,r2);if(ty==1.&&wid<=17.)ok*=wid<7.?0.:1.;if(hei<2.2)ok=0.;
 vec2 lo=rc.xz,hi=rc.yw;float inw=bx(f.x,lo.x,hi.x,aw.x)*bx(f.y,lo.y,hi.y,aw.y)*ok;vec3 Rv=reflect(-V,N);float fz=.06+.94*pow(1.-clamp(dot(V,N),0.,1.),5.);float litW=step(ty==4.?.52:ty==2.?.58:.56,fract(r*13.7))*(.45+.75*fract(r*61.3));vec3 lamp=mix(vec3(1.12,.80,.50),vec3(.86,.97,1.06),step(ty==4.||ty==2.?.35:.78,fract(r*37.9)));
 vec3 avgG=mix(gt*.16,reflC(Rv)*gt*1.5,.55)*nD;vec3 glass=avgG;vec3 em=lamp*.9*litW*uNight*.45;float rough=.12;
 if(lod>.02&&inw>0.){vec2 m=(f-lo)/(hi-lo);vec2 ws=(hi-lo)*vec2(bw,fh);vec2 pm=m*ws;vec2 pg=pm+d.xy/max(d.z,.04)*dep;bool rev=pg.x<0.||pg.x>ws.x||pg.y<0.||pg.y>ws.y;vec3 g;
  if(rev){float sideS=pg.y>ws.y?.38:pg.y<0.?1.05:.62;g=wc*sideS;rough=.9;em=vec3(0.);
   glass=g;}
  else{vec2 pf=fract(vec2(pg.x/ws.x*mu,0.));float e=.035;float bar=1.-bx(pg.x,e,ws.x-e,fw.x)*bx(pg.y,e,ws.y-e,fw.y);bar=max(bar,1.-bx(pf.x*ws.x/mu,.022,ws.x/mu-.022,fw.x));if(ty==4.&&rc.w>.95||ty==2.&&mu<3.)bar=max(bar,bx(pg.y,ws.y*.72-.02,ws.y*.72+.02,fw.y));
   float rz=ty==4.?7.:4.2;vec3 rm=roomC(vec3(pg+vec2(bw,fh)*lo,.05),d,vec3(bw,fh-.3,rz),r,litW*uNight,.30*nD,0.,0.);
   float cv=fract(r*29.3);if(ty!=4.){float ct=step(.45,cv)*(1.-step(.30+.5*fract(r*5.7),abs(pg.x/ws.x-.5)*2.)*0.)*step(mix(.0,.8,fract(r*3.3)),abs(pg.x/ws.x-.5)*2.);vec3 cc=mix(vec3(.75,.72,.66),mix(vec3(.55,.50,.44),vec3(.42,.47,.54),fract(r*17.)),step(.5,fract(r*8.)));rm=mix(rm,cc*(.7+.3*sin(pg.x*48.))*(.34*nD+litW*uNight*.7),ct);}
   else{float bl=step(ws.y*(1.-.75*fract(r*9.)),pg.y)*step(.4,cv);rm=mix(rm,vec3(.62,.62,.58)*(.75+.25*step(.3,fract(pg.y*16.)))*(.40*nD+litW*uNight*.6),bl);}
   if(ty==2.&&r<.13&&dist<140.){float sh=step(.12,pg.y/ws.y)*step(pg.y/ws.y,.55);rm=mix(rm,mix(mix(vec3(.45),hue(fract(r*41.)),.35)*.6+.1,vec3(.80,.80,.78),step(.4,fract(r*77.)))*(.42*nD+uNight*.25)*(1.-.4*step(.45,fract(pg.y*5.))*step(.2,m.x)*step(m.x,.8)),sh*.7);}
   vec3 rf=reflC(Rv)*nD;g=rm*gt*1.55*(1.-fz)+rf*(fz+(ty==4.?.34:.13));em=rm*lamp*litW*uNight;glass=mix(g,frm*(.35*nD+.1),bar);em*=1.-bar;fE+=glass*(1.-bar)*nD*.85*inw*lod;col=mix(frm,vec3(.015),1.-bar);glass=mix(vec3(.02),frm,bar);rough=mix(.1,.5,bar);avgG=glass;}
  avgG=glass;}
 else if(inw>0.){fE+=avgG*.85*inw;avgG=vec3(.02);}
 // 창틀 받침, 층 띠, 발코니 난간
 float sill=bx(f.y,lo.y-.03,lo.y,aw.y)*bx(f.x,lo.x-.02,hi.x+.02,aw.x)*ok*lod;wc=mix(wc,wc*1.18+.03,sill*(1.-inw));float shd=bx(f.y,lo.y-.10,lo.y-.03,aw.y)*bx(f.x,lo.x,hi.x,aw.x)*ok*lod;wc*=1.-.16*shd*(1.-inw);
 if(ty==1.&&wid>17.){float sl=bx(f.y,.0,.10,aw.y);wc=mix(wc,wc*1.05,sl);}
 if(ty==1.&&wid<=17.){float s1=bx(u.x/wid,.0,.12,fw.x/wid);wc=mix(wc,hue(r0)*.35+.32,s1*.7);}
 if(ty==4.&&floor(r0*5.)<2.){float fin=bx(f.x,.0,.03,aw.x)+bx(f.x,.97,1.,aw.x);wc=mix(wc,vec3(.55),min(fin,1.)*lod);}
 col=mix(wc,avgG,inw);fR=mix(fR,rough,inw);fM=mix(0.,ty==4.?.1:0.,inw);fE+=em*inw;fN*=1.-inw;
 if(ty==1.&&wid>17.&&lod>.02){float rail=bx(f.y,.12,.42,aw.y)*step(.5,fract(sd));col=mix(col,vec3(.75),rail*step(.5,fract(u.x*7.))*.0);}
 return;}
if(ty==22.){vec3 Rv=reflect(-V,N);float fz=.08+.92*pow(1.-clamp(abs(dot(V,N)),0.,1.),5.);vec2 g=fract(u/vec2(1.8,2.4));float fr=1.-bx(g.x,.03,.97,fw.x/1.8)*bx(g.y,.025,.975,fw.y/2.4);col=mix(vec3(.03),vec3(.55),fr);fE+=(1.-fr)*(reflC(Rv)*nD*(fz+.12)+vec3(1.,.86,.62)*mix(.14,.55,uNight)*(.6+.4*vn(u*.7)));fR=.1;return;}
if(ty==23.){float s=step(.5,fract(u.x/.5));col=mix(col,vec3(.90,.87,.80),s*step(.5,fract(col.r*31.)));return;}
if(ty==24.){fR=.5;if(wall){vec2 q=fract(u/vec2(max(.5,.84),.62));float e=length((fract(vec2(vWp.x+vWp.z,vWp.y)*1.4)-.5));col*=.55+.45*step(.42,e)+.12*step(.5,fract(e*18.));}return;}
if(ty==25.){fE+=vec3(1.,.08,.05)*mix(.15,2.2,uNight);return;}
if(ty==26.&&wall){float n=max(1.,floor(wid/2.7+.5));float x=fract(u.x/(wid/n)),b=wid/n;float p=bx(x,.07,.93,.004);vec2 g=vec2(fract(x*b*6.),fract(u.y*5.));float lt=max(step(g.x,.18),step(g.y,.14));vec3 dr=mix(vec3(.86,.80,.66),vec3(.14,.34,.27),lt);dr=mix(vec3(.45,.20,.12),dr,bx(fract(x*b/.9),.06,.94,.01));float lo=step(.5,u.y);col=mix(vec3(.42,.15,.10),mix(vec3(.45,.20,.12),dr,lo),p);fE+=dr*p*lo*uNight*.5*(1.-lt);return;}
if(ty==27.&&wall){float s=fract((vWp.x+vWp.z)*1.1);vec3 a=vec3(.12,.36,.30),b=vec3(.62,.16,.12),c2=vec3(.16,.26,.52),k=vec3(.85,.68,.30);float y=fract(vWp.y*2.2);col=s<.3?a:s<.42?b:s<.5?k:s<.62?c2:s<.7?vec3(.85):s<.85?b:a;col=mix(col,vec3(.9,.86,.75),step(.88,y));return;}
if(ty==28.){float s=abs(fract(u.x*3.2)-.5);col*=.55+.9*smoothstep(.1,.45,s);float rr=fract(vWp.y*3.4);col*=.86+.14*step(.15,rr);col*=.85+.3*vn(vWp.xz*1.5);fR=.75;return;}
if(ty==29.){col*=.90+.10*step(.06,fract(u.x*.999+.5));fR=.6;return;}
if(ty==30.){vec4 q=texture(uTA,vec3(vWp.xz/5.,2.));col*=.75+.6*q.r+.35*(vn(vWp.xz*.35)-.5)+.2*(vn(vWp.xz*1.7)-.5);fR=.8;return;}
}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfacade(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fM;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{float k=1.-smoothstep(10.,45.,distance(cameraPosition,vWp));normal=normalize(normal+(viewMatrix*vec4(fT*fN.x+vec3(0.,1.,0.)*fN.y,0.)).xyz*k*.9);}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fE+diffuseColor.rgb*lampAt(vWp)*uNight*max(0.,1.-max(0.,vU.y-3.)*.12);'); };
  m.customProgramCacheKey = () => 'facade'; return m;
}
