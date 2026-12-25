// GLSL for the scene. World space: metres, x east, y up, z south, origin at the bridge at sea level.
const GL = {};

// ---------- shared: atmosphere constants and lookups ----------
GL.atmo = `
precision highp float; precision highp sampler2D; precision highp sampler3D;
#define PI 3.14159265
const float RG=6360000., RT=6460000.;
const vec3 B_R=vec3(5.802e-6,13.558e-6,33.1e-6);
const vec3 B_O=vec3(.650e-6,1.881e-6,.085e-6);
uniform float uDisc;                       // 0 when no sun or moon is up to be seen
uniform float uDim;                        // direct sunlight left under cloud
uniform float uHaze;                       // Mie multiplier
void medium(float h,out vec3 sR,out float sM,out vec3 ext){
  float r=exp(-h/8000.), m=exp(-h/1200.), o=max(0.,1.-abs(h-25000.)/15000.);
  sR=B_R*r; sM=3.996e-6*uHaze*m; ext=sR+vec3(4.44e-6*uHaze*m)+B_O*o;
}
float hitSphere(vec3 o,vec3 d,float R){ float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c; if(q<0.)return -1.; q=sqrt(q); if(-b-q>0.)return -b-q; return -b+q>0.?-b+q:-1.; }
vec2 tUV(float h,float mu){ return vec2(.5+.5*sign(mu)*sqrt(abs(mu)), sqrt(clamp(h/100000.,0.,1.))); }
`;
GL.lookups = `
uniform sampler2D tTrans, tSky; uniform vec3 uSun; uniform float uE;
vec3 sunT(float h,float mu){ return texture(tTrans,tUV(h,mu)).rgb; }
// Sunlight reaching a point: the local horizon drops away with height and tilts with distance.
vec3 sunAt(vec3 p){
  vec3 up=normalize(vec3(p.x,RG+p.y,p.z)); return sunT(max(p.y,0.),dot(up,uSun))*uE*uDim;
}
vec3 skyL(vec3 d){
  float el=asin(clamp(d.y,-1.,1.)); float v=.5+.5*sign(el)*sqrt(abs(el)/(PI*.5));
  vec2 a=normalize(d.xz+1e-6), s=normalize(uSun.xz+1e-6);
  float az=acos(clamp(dot(a,s),-1.,1.))/PI;
  vec3 c=texture(tSky,vec2(sqrt(az),v)).rgb*uE; float ov=(1.-uDim)/.9; return ov>0.?mix(c,vec3(dot(c,vec3(.22,.42,.36)))*vec3(.98,1.,1.04)*1.12,ov*.9):c; // thick cloud turns the whole sky grey
}
vec3 haze(vec3 d){ return skyL(normalize(vec3(d.x,max(d.y,.004),d.z))); }
vec3 airT(float t){ return exp(-(B_R*1.0+vec3(4.44e-6*uHaze))*t*.85); }
`;

GL.fsq = `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

GL.transmittance = GL.atmo + `
in vec2 vUv; out vec4 o;
void main(){
  float u=vUv.x*2.-1., mu=sign(u)*u*u, h=vUv.y*vUv.y*100000.;
  vec3 p=vec3(0.,RG+h,0.), d=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.);
  float g=hitSphere(p,d,RG), t=hitSphere(p,d,RT);
  // Soft terminator: the solar disc is half a degree wide.
  float dip=-sqrt(max(0.,1.-(RG/(RG+h))*(RG/(RG+h))));
  float vis=smoothstep(-.0055,.0055,mu-dip+.009);
  if(vis<=0.){o=vec4(0.);return;}
  if(mu<dip+.0005) { mu=dip+.0005; d=vec3(sqrt(1.-mu*mu),mu,0.); t=hitSphere(p,d,RT); }
  vec3 od=vec3(0.); float pr=0.;
  for(int i=0;i<64;i++){ float f=(float(i)+1.)/64.; float x=t*f*f, s=(x+pr)*.5; vec3 a,e; float m;
    medium(max(0.,length(p+d*s)-RG),a,m,e); od+=e*(x-pr); pr=x; }
  o=vec4(exp(-od)*vis,1.);
}`;

GL.multi = GL.atmo + `
in vec2 vUv; out vec4 o; uniform sampler2D tTrans;
vec3 sunT(float h,float mu){ return texture(tTrans,tUV(h,mu)).rgb; }
void main(){
  float mu=vUv.x*2.-1., h=vUv.y*vUv.y*99000.+50.; vec3 sun=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.), p0=vec3(0.,RG+h,0.);
  vec3 L=vec3(0.), F=vec3(0.);
  for(int i=0;i<8;i++)for(int j=0;j<8;j++){
    float c=1.-(float(i)+.5)/4., ph=(float(j)+.5)/8.*2.*PI, s=sqrt(max(0.,1.-c*c)); vec3 d=vec3(s*cos(ph),c,s*sin(ph));
    float g=hitSphere(p0,d,RG), t=g>0.?g:hitSphere(p0,d,RT), dt=t/20.; vec3 T=vec3(1.),l=vec3(0.),f=vec3(0.);
    for(int k=0;k<20;k++){ vec3 p=p0+d*(float(k)+.5)*dt; float r=length(p); vec3 a,e; float m; medium(r-RG,a,m,e);
      vec3 sc=a+m, st=exp(-e*dt), I=(1.-st)/max(e,1e-9)*T; l+=I*sc*sunT(r-RG,dot(p,sun)/r)/(4.*PI); f+=I*sc; T*=st; }
    if(g>0.){ vec3 n=normalize(p0+d*g); l+=T*sunT(0.,dot(n,sun))*max(0.,dot(n,sun))*.08/PI; }
    L+=l/64.; F+=f/64.;
  }
  o=vec4(L/(1.-F),1.);
}`;

GL.skyview = GL.atmo + `
in vec2 vUv; out vec4 o; uniform sampler2D tTrans,tMulti; uniform float uSunEl;
vec3 sunT(float h,float mu){ return texture(tTrans,tUV(h,mu)).rgb; }
void main(){
  float az=vUv.x*vUv.x*PI, v=vUv.y*2.-1., el=sign(v)*v*v*PI*.5;
  vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)), sun=vec3(cos(uSunEl),sin(uSunEl),0.), p0=vec3(0.,RG+660.,0.);
  float g=hitSphere(p0,d,RG), t=g>0.?g:hitSphere(p0,d,RT), c=dot(d,sun);
  float pr=3./(16.*PI)*(1.+c*c), k=.78, pm=3./(8.*PI)*(1.-k*k)*(1.+c*c)/((2.+k*k)*pow(1.+k*k-2.*k*c,1.5));
  vec3 T=vec3(1.),L=vec3(0.); float pv=0.;
  for(int i=0;i<48;i++){ float f=(float(i)+1.)/48., x=t*f*f, dt=x-pv; vec3 p=p0+d*(pv+x)*.5; pv=x; float r=length(p),h=max(r-RG,0.),mu=dot(p,sun)/r;
    vec3 a,e; float m; medium(h,a,m,e); vec3 st=exp(-e*dt), I=(1.-st)/max(e,1e-9)*T;
    vec3 ms=texture(tMulti,vec2(mu*.5+.5,sqrt(clamp(h/99000.,0.,1.)))).rgb;
    L+=I*((a*pr+m*pm)*sunT(h,mu)+(a+m)*ms); T*=st; }
  o=vec4(L,1.);
}`;

// ---------- tiling 3D noise: r perlin-worley, g worley fbm, b fine worley, a perlin ----------
GL.noise3d = `precision highp float; in vec2 vUv; out vec4 o; uniform float uZ;
vec3 h3(vec3 p){ uvec3 q=uvec3(ivec3(p))*uvec3(1597334673u,3812015801u,2798796415u); uint n=(q.x^q.y^q.z); uvec3 r=n*uvec3(1597334673u,3812015801u,2798796415u); r^=r>>15; r*=2246822519u; r^=r>>13; return vec3(r)/4294967295.; }
float per(vec3 x,float f){ vec3 p=x*f,i=floor(p),w=p-i; vec3 u=w*w*w*(w*(w*6.-15.)+10.); float r=0.;
  for(int k=0;k<8;k++){ vec3 c=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 g=h3(mod(i+c,f)+f*7.)*2.-1.; vec3 m=mix(1.-u,u,c); r+=m.x*m.y*m.z*dot(g,w-c); } return r; }
float wor(vec3 x,float f){ vec3 p=x*f,i=floor(p),w=p-i; float d=9.; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){ vec3 e=vec3(a,b,c),q=e+h3(mod(i+e+f,f)+f*3.)-w; d=min(d,dot(q,q)); } return 1.-sqrt(min(d,1.)); }
void main(){ vec3 p=vec3(vUv,uZ);
  float pf=0.,a=1.; for(float f=4.;f<40.;f*=2.){pf+=per(p,f)*a;a*=.5;} pf=clamp(pf*.75+.5,0.,1.);
  float w1=wor(p,4.)*.625+wor(p,8.)*.25+wor(p,16.)*.125, w2=wor(p,8.)*.625+wor(p,16.)*.25+wor(p,32.)*.125;
  o=vec4(clamp((pf-(1.-w1)*.55)/(1.-(1.-w1)*.55)+.12,0.,1.), w1, w2, pf); }`;

// ---------- terrain self shadow: height below which a column is in the mountain's shade ----------
GL.shade = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tH; uniform vec3 uSun;
void main(){ vec2 d=normalize(uSun.xz); float tn=uSun.y/length(uSun.xz); float m=-500.; float s=20.;
  for(int i=0;i<90;i++){ vec2 q=vUv+d*s/10240.; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break; m=max(m,texture(tH,q).r-s*tn); s+=14.+s*.035; } o=vec4(m,0.,0.,1.); }`;

// ---------- cloud panorama: lighting-independent, so it can refresh a strip at a time ----------
GL.clouds = GL.atmo + `
uniform float uCN;
in vec2 vUv; out vec4 o; uniform sampler3D tN; uniform float uT, uCover, uFrame; uniform vec3 uSun;
float rm(float x,float a,float b,float c,float d){ return c+(clamp(x,a,b)-a)/(b-a)*(d-c); }
float dCu(vec3 p,float h,float t){ // low cumulus, base 1100 m
  float y=(h-1100.)/1900.; if(y<0.||y>1.)return 0.;
  float c=texture(tN,vec3(p.xz/52000.,.37)+vec3(uT*.00007,0,0)).a; c=smoothstep(.62-uCover*.25,.86-uCover*.2,c); if(c<.01)return 0.;
  float tall=mix(.35,1.,texture(tN,vec3(p.xz/90000.,.81)).a);
  float sh=smoothstep(0.,.1,y)*(1.-smoothstep(tall*.45,tall,y));
  float n=texture(tN,vec3(p.x,h,p.z)/9000.+vec3(uT*.0003,0.,0.)).r; float d=rm(n*sh,1.-c*.85,1.,0.,1.);
  if(d<=0.)return 0.; float e=mix(texture(tN,vec3(p.x,h,p.z)/2600.).g,.42,smoothstep(6000.,30000.,t)); return max(0.,d-(1.-e)*.28); }
float dAc(vec3 p,float h){ // altocumulus, rippled, 5200 m
  float y=(h-5000.)/800.; if(y<0.||y>1.)return 0.; vec2 q=p.xz;
  float big=texture(tN,vec3(q/78000.,.13)+vec3(uT*.00009,0,0)).a; big=smoothstep(.55-uCover*.24,.80-uCover*.12,big);
  float n=texture(tN,vec3(q.x*.9+q.y*.3,h*1.5,q.y*.62-q.x*.2)/7400.+vec3(uT*.0004,0,0)).r;
  float d=n*big-.36; if(d<=0.)return 0.; float e=texture(tN,vec3(q.x,h,q.y)/1500.).g; return max(0.,d-(1.-e)*.2)*smoothstep(0.,.25,y)*(1.-smoothstep(.5,1.,y))*.8; }
float dens(vec3 p,int L){ float h=length(p+vec3(0,RG,0))-RG; return L==0?dCu(p,h,length(p.xz)):dAc(p,h); }
void main(){
  float az=vUv.x*2.*PI, v=vUv.y, el=v*v*PI*.5-.012; vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)), ro=vec3(0.,660.,0.), rc=ro+vec3(0,RG,0);
  float T=1.,S=0.,A=0.,D=0.,W=0.; float gh=hitSphere(rc,d,RG); float j=fract(sin(dot(gl_FragCoord.xy+mod(uFrame,61.)*17.31,vec2(12.9898,78.233)))*43758.5453);
  for(int L=0;L<2;L++){
    float a=hitSphere(rc,d,RG+(L==0?1100.:5000.)), b=hitSphere(rc,d,RG+(L==0?3000.:5800.)); if(gh>0.&&a>gh)continue; if(a>170000.)continue;
    float N=L==0?uCN:floor(uCN*.31); b=min(b,a+(L==0?26000.:14000.)); float dt=(b-a)/N; float k=L==0?.011:.0075;
    for(float i=0.;i<N;i++){ if(T<.02)break; float t=a+(i+j)*dt; vec3 p=ro+d*t; float c=dens(p,L); if(c<=0.)continue;
      float od=0.,st=L==0?70.:60.; vec3 sd=normalize(uSun+vec3(0.,.05,0.)); for(int q=0;q<5;q++){ od+=dens(p+sd*st,L)*st; st*=1.9; }
      float x=od*k*.9, lit=exp(-x)*.62+exp(-x*.25)*.28+exp(-x*.06)*.10; lit*=1.-.55*exp(-c*k*260.);
      float h=length(p+vec3(0,RG,0))-RG, am=L==0?mix(.45,1.,clamp((h-1100.)/1500.,0.,1.)):.9;
      float tr=exp(-c*k*dt*(L==0?.35:.9)), w=T*(1.-tr); S+=w*lit; A+=w*am; D+=w*t; W+=w; T*=tr; }
  }
  // cirrus sheet, 9500 m
  { float t=hitSphere(rc,d,RG+9500.); if(!(gh>0.)&&t<260000.){ vec2 q=(ro+d*t).xz; vec2 r=vec2(q.x*.35+q.y*.94,q.y*.35-q.x*.94);
      float w=texture(tN,vec3(q/60000.,.61)).a-.5; r+=w*7000.; float s=texture(tN,vec3(r.x/140000.,r.y/17000.,.5+uT*.00005)).a*.6+texture(tN,vec3(r.x/42000.,r.y/5200.,.2)).a*.4;
      float m=smoothstep(.40,.72,texture(tN,vec3(q/170000.,.29)).a+uCover*.1); float c=smoothstep(.46,.86,s)*m*.55; float ww=T*c; S+=ww*.8; A+=ww; D+=ww*t; W+=ww; T*=1.-c; } }
  o=vec4(1.-T, S, A, D/1000.);
}`;

// ---------- lit surfaces ----------
GL.lit = GL.atmo + GL.lookups + `
uniform sampler2D tShade, tSM; uniform mat4 uSMat; uniform sampler3D tN; uniform float uT; uniform float uFogAmt;
float shadowMap(vec3 p,vec3 n){ vec4 q=uSMat*vec4(p+n*.06,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998))))return 1.;
  float s=0.; vec2 px=1./vec2(textureSize(tSM,0)); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) s+=step(c.z-.0009,texture(tSM,c.xy+vec2(i,j)*px).r); return s/9.; }
float hillShade(vec3 p){ vec2 u=p.xz/10240.+.5; if(any(lessThan(u,vec2(.01)))||any(greaterThan(u,vec2(.99))))return 1.; float h=texture(tShade,u).r; return smoothstep(-14.,14.,p.y-h); }
vec3 ambient(vec3 n){ // sky dome above, glowing fog below
  vec3 z=skyL(vec3(0.,1.,0.)), h=skyL(normalize(vec3(n.x,.12,n.z))), s=skyL(normalize(vec3(uSun.x,.10,uSun.z)));
  float u=n.y*.5+.5; vec3 up=z*.75+h*.45, lo=(s*.18+z*.35)*(.45+.7*uFogAmt); return PI*mix(lo,up,smoothstep(.1,.9,u))*1.0; }
// What polished steel sees: sky above, glowing fog below, with a soft horizon as wide as the surface is rough.
vec3 mirror(vec3 r,float rough){ float w=.10+rough*.55; vec3 h=normalize(vec3(r.x,.001,r.z)+1e-5); float e=max(r.y,0.);
  vec3 up=vec3(0.); for(int i=0;i<4;i++){ float y=e+w*(float(i)+.35)*.30; up+=skyL(normalize(vec3(h.x*sqrt(max(0.,1.-min(y*y,.98))),min(y,.99),h.z*sqrt(max(0.,1.-min(y*y,.98)))))); } up*=.25;
  vec3 lo=(skyL(normalize(vec3(h.x,.09,h.z)))*.55+skyL(vec3(0.,1.,0.))*.35)*mix(.30,.95,uFogAmt); return mix(lo,up,smoothstep(-w,w*.9,r.y)); }
vec3 shadeLit(vec3 p,vec3 n,vec3 v,vec3 alb,float rough,float spec,float trans,float ao,float sh){
  vec3 S=sunAt(p)*hillShade(p)*sh; float nl=max(dot(n,uSun),0.); vec3 h=normalize(uSun-v); float nh=max(dot(n,h),0.);
  float a=rough*rough,a2=a*a, D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); float F=spec+(1.-spec)*pow(1.-clamp(dot(h,-v),0.,1.),5.);
  vec3 c=alb/PI*S*nl + S*nl*min(D*F*.25/max(.15,max(dot(n,-v),nl)),9.);
  c+=alb/PI*S*trans*(.25+.75*pow(max(dot(v,uSun),0.),3.));         // light through leaves
  c+=alb/PI*ambient(n)*ao; vec3 r=reflect(v,n); float fr=spec+(1.-spec)*pow(1.-clamp(dot(n,-v),0.,1.),5.)*(1.-rough)*(1.-rough); if(fr>.012)c+=mirror(r,rough)*fr*(1.-rough*.55)*ao*mix(.8,1.,sh);
  return c; }
`;
GL.curve = `const float R2=2.*6371000.*1.16; vec3 bend(vec3 p){ p.y-=dot(p.xz,p.xz)/R2; return p; }`;

GL.terrainV = GL.curve + `
out vec3 vP; out vec3 vN; void main(){ vP=position; vN=normal; vec4 w=vec4(bend(position),1.); gl_Position=projectionMatrix*viewMatrix*w; }`;
GL.terrainF = GL.lit + `
in vec3 vP; in vec3 vN; out vec4 o; uniform vec4 uHole; uniform float uKind;
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 cell(vec2 x){ vec2 i=floor(x),f=x-i; float d=9.; vec2 b=vec2(0.),id=vec2(0.); for(int a=-1;a<2;a++)for(int c=-1;c<2;c++){ vec2 e=vec2(a,c),q=e+h2(i+e)*.8+.1-f; float r=dot(q,q); if(r<d){d=r;b=q;id=i+e;} } return vec3(b,h2(id+7.).x); }
void main(){
  if(vP.y<.6)discard; if(abs(vP.x)<uHole.x&&abs(vP.z)<uHole.x)discard;
  vec3 n=normalize(vN), v=normalize(vP-cameraPosition); float dist=distance(vP,cameraPosition);
  float steep=1.-n.y; float nz=texture(tN,vP/vec3(230.,120.,230.)).a, nf=texture(tN,vP/vec3(23.,9.,23.)).a;
  float rock=smoothstep(.40,.54,steep+(nz-.5)*.7); rock=max(rock,smoothstep(.52,.62,steep)*smoothstep(.25,.45,nf)); if(uKind>1.5)rock=0.;
  // crowns: cellular domes, fading with distance
  float s=uKind<.5?6.5:9.; vec3 c=cell(vP.xz/s), c2=cell(vP.xz/(s*.43)+3.); float fade=exp(-dist/2600.);
  vec3 cn=normalize(n+vec3(-c.x,0.,-c.y)*1.5*fade+vec3(-c2.x,0.,-c2.y)*.7*fade); float ao=mix(1.,clamp(1.25-dot(c.xy,c.xy)*2.3,.25,1.),fade);
  float big=texture(tN,vec3(vP.xz/900.,.4)).a; vec3 leaf=mix(vec3(.030,.058,.018),vec3(.085,.115,.030),clamp(c.z*.75+big*.6-.25,0.,1.));
  leaf=mix(leaf,vec3(.15,.085,.030),step(.96,c.z)*.25*fade);
  float st1=texture(tN,vec3(vP.x/90.,vP.y/26.,vP.z/90.)).a, crack=texture(tN,vec3(vP.x/31.,vP.y/70.,vP.z/31.)).g; vec3 stone=mix(vec3(.17,.15,.125),vec3(.30,.26,.21),smoothstep(.35,.65,st1)); stone*=.62+.55*smoothstep(.15,.6,crack);
  stone=mix(stone,vec3(.07,.085,.035),smoothstep(.44,.80,texture(tN,vP/47.).a)*.6);
  vec3 rn=normalize(n+(vec3(nf,texture(tN,vP.zxy/21.).a,texture(tN,vP.yzx/19.).a)-.5)*1.1+vec3(st1-.5,0.,crack-.5)*.8);
  // close to: bedded sandstone, open joints, lichen and ferns in the seams
  float cl=uKind<.5?exp(-dist/330.):0.; if(cl>.02&&rock>.01){ vec3 b=vP+(vec3(nf,st1,crack)-.5)*3.; vec4 g1=texture(tN,b/vec3(11.,3.1,11.)), g2=texture(tN,b/vec3(3.7,1.6,3.7)), g3=texture(tN,b/vec3(1.15,.8,1.15));
    float bed=abs(fract((b.y+b.x*.13+g1.a*1.6)/2.7)-.5)*2., joint=abs(fract((b.x*.72+b.z*.69+g1.g*2.4)/5.3)-.5)*2.; float gap=min(smoothstep(.0,.13,bed+(g2.a-.5)*.25),smoothstep(.0,.07,joint+(g2.g-.5)*.2));
    float rel=g1.a*.5+g2.a*.33+g3.a*.17; stone*=mix(1.,(.50+1.05*rel)*(.42+.58*gap),cl); stone=mix(stone,vec3(.36,.35,.29),smoothstep(.60,.70,g2.g*.6+g1.g*.4)*.35*cl); stone=mix(stone,vec3(.045,.075,.022)*(.6+g3.a),smoothstep(.55,.66,(1.-gap)*.35+g1.a*.75)*.8*cl);
    rn=normalize(rn+(vec3(g1.a,g2.a,g3.a)+vec3(g2.g,g3.g,g1.g)-1.)*vec3(1.5,1.1,1.5)*cl+vec3(0.,(bed-.5)*.35*cl,0.)); nf=mix(nf,gap*.55*rel*2.,cl*.7); }
  // undergrowth between the trunks: ferns and saplings, in clumps
  float ug=exp(-dist/650.)*(1.-rock); if(ug>.02&&uKind<1.5){ vec4 u1=texture(tN,vP/vec3(6.3,5.,6.3)), u2=texture(tN,vP/2.1), u3=texture(tN,vP/.77); float m=u1.g*.45+u2.b*.35+u3.g*.2; leaf*=mix(1.,.28+1.35*m*m*1.6,ug); leaf=mix(leaf,leaf*vec3(1.5,1.25,.8),smoothstep(.5,.75,u1.a)*.5*ug); cn=normalize(cn+(vec3(u1.a,u2.a,u3.a)+vec3(u2.g,u1.g,u2.b)-1.)*2.1*ug); ao*=mix(1.,.30+.95*smoothstep(.2,.7,m),ug); }
  float gd=smoothstep(170.,45.,dist)*smoothstep(150.,90.,vP.y)*(1.-rock); if(gd>.01&&uKind<1.5){ vec4 k1=texture(tN,vP/vec3(41.,30.,41.)), k2=texture(tN,vP/vec3(5.1,4.,5.1)), k3=texture(tN,vP/.63); float m=k2.a*.6+k3.g*.4; vec3 gr=mix(vec3(.050,.082,.022),vec3(.105,.120,.040),k1.a)*(.45+1.1*m*m*1.7); gr=mix(gr,vec3(.12,.085,.05)*(.5+m),smoothstep(.60,.72,k1.g)*.7); leaf=mix(leaf,gr,gd); cn=normalize(mix(cn,n+(vec3(k2.a,k3.a,k2.g)-.5)*.9,gd)); ao=mix(ao,.55+.6*m,gd); }
  float beach=smoothstep(7.,2.,vP.y)*step(steep,.12);
  vec3 alb=mix(mix(leaf,stone,rock),vec3(.42,.36,.26),beach); vec3 N=normalize(mix(cn,rn,rock)); ao=mix(ao,.45+nf*.8,rock); if(uKind<.5&&rock<.5) alb*=.7;
  o=vec4(min(shadeLit(vP,N,v,alb,.85,.02,mix(.16,0.,rock),ao,1.),vec3(6.)),1.);
}`;

// Tree crowns: instanced lumps with leaf cards nearer the deck.
GL.treeV = GL.curve + `
in vec4 aPos; in vec4 aVar; in float aK; out vec3 vP; out vec3 vN; out vec4 vC; out vec3 vU; out vec3 vL; uniform float uT; uniform vec3 uSun;
void main(){ float a=aVar.x*6.283, c=cos(a), s=sin(a); mat3 R=mat3(c,0,s,0,1,0,-s,0,c); vec3 q=R*(position*vec3(1.,aVar.y,1.))*aPos.w;
  // gusts travel across the canopy; limbs lean with them and leaves flutter
  float gust=.5+.5*sin(uT*.55-aPos.x*.045-aPos.z*.021+sin(aPos.z*.03+uT*.17)*1.7); float lean=(sin(uT*1.1+aVar.x*6.3)*.022+gust*gust*.055)*aPos.w*max(0.,position.y+.5); q.x+=lean; q.z+=lean*.35*sin(aPos.x);
  q+=normal*sin(uT*3.7+dot(position,vec3(19.,23.,17.))+aVar.x*9.)*.010*aPos.w*gust*(1.-aK); vP=aPos.xyz+q; vN=R*normal; vC=vec4(aVar.zw,position.y,length(position)); vU=vec3(uv,aK);
  // how much foliage lies between this point and the sun
  vec3 s0=normalize(uSun+vec3(0.,.04,0.)); s0=vec3(c*s0.x-s*s0.z,s0.y,s*s0.x+c*s0.z); vec3 pl=position*vec3(1.,1.25,1.); float b=dot(pl,s0); vL=vec3(max(0.,-b+sqrt(max(0.,b*b-dot(pl,pl)+1.02))),gust,0.); gl_Position=projectionMatrix*viewMatrix*vec4(bend(vP),1.); }`;
GL.treeF = GL.lit + `
in vec3 vP; in vec3 vN; in vec4 vC; in vec3 vU; in vec3 vL; out vec4 o; uniform sampler2D tLeaf; uniform float uCards;
void main(){ vec3 v=normalize(vP-cameraPosition); vec3 n=normalize(vN); float ao=smoothstep(-.8,.75,vC.z)*.85+.15;
  float dist=distance(vP,cameraPosition), tone=.5, rough=.88, spec=.02, tr=.26; bool bark=vU.z>.5;
  if(uCards>.5&&!bark){ vec3 L=texture(tLeaf,vU.xy).rgb; if(L.r<mix(.46,.27,smoothstep(30.,220.,dist)))discard; tone=L.b; ao*=smoothstep(.25,1.05,vC.w)*.62+.30; ao*=.55+.75*L.g; if(dot(n,v)>.25)n=-n; n=normalize(n+(vec3(L.g,L.b,.5)-.5)*.55*exp(-dist/120.)); rough=.50; spec=.035; tr=.62; }
  else if(bark){ ao*=.7; }
  else { float lf=texture(tN,vP/2.3).b, l2=texture(tN,vP/.9).g; if(-dot(n,v)+(lf-.5)*1.1<.16)discard; float k=texture(tN,vP/7.).g, k2=texture(tN,vP/2.6).a; n=normalize(n+(vec3(k,k2,texture(tN,vP.zxy/3.).a)-.5)*1.5); ao*=(.35+k*.9)*mix(1.,.45+1.1*lf*(.5+l2),exp(-distance(vP,cameraPosition)/420.)); }
  // each tree has its own green; young leaves at the crown's edge are paler, and a few trees flush red as they do here
  vec3 alb=mix(vec3(.020,.046,.014),vec3(.080,.112,.026),vC.x); alb=mix(alb,vec3(.13,.085,.030),smoothstep(.93,.97,vC.y)*.7); float young=smoothstep(.55,1.1,vC.w)*smoothstep(.45,.9,tone); alb*=.70+.75*tone; alb=mix(alb,mix(vec3(.15,.19,.035),vec3(.20,.075,.035),step(.90,vC.y)),young*.45); if(uCards<.5)alb*=.62;
  if(bark){ alb=vec3(.23,.20,.16)*(.6+.7*texture(tN,vP/vec3(.9,3.,.9)).a); rough=.85; spec=.02; tr=0.; }
  rough=mix(rough,.92,smoothstep(25.,170.,dist)); // many small leaves in one pixel average out to matte
  float lit=mix(.10,1.,exp(-max(vL.x,0.)*1.55));
  o=vec4(min(shadeLit(vP,n,v,alb,rough,spec,tr,ao,lit),vec3(5.)),1.); }`; // no single leaf outshines the scene

// Bridge and structures. aM: r material, g along-length, b v
GL.bridgeV = `in vec3 aM; uniform float uPix; out vec3 vP; out vec3 vN; out vec3 vM; void main(){ vP=position; if(aM.z<0.){ float w=distance(position,cameraPosition)*uPix*.62; vP+=normal*max(0.,w+aM.z); } vN=normal; vM=aM; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
GL.bridgeF = GL.lit + `
uniform float uFrame,uClip,uWet; uniform sampler2D tRefl; uniform vec2 uScr;
in vec3 vP; in vec3 vN; in vec3 vM; out vec4 o;
void main(){ vec3 v=normalize(vP-cameraPosition), n=normalize(vN); if(!gl_FrontFacing&&vM.x>3.5)n=-n; if(dot(n,v)>.2&&vM.x>3.5)n=-n; if(vP.y<uClip)discard; float pud=0.; vec3 alb; float r=.5,s=.04,tr=0.,ao=1.; float m=floor(vM.x+.5); float dist=distance(vP,cameraPosition);
  float g=texture(tN,vP/1.7).a, damp=smoothstep(.42,.62,texture(tN,vP/9.).a);
  if(m<.5){ // exposed-aggregate deck, damp from the cloud
    float f=exp(-dist/7.); float a=texture(tN,vP/.21).g, b=texture(tN,vP/.083).a; alb=mix(vec3(.40,.34,.28),vec3(.58,.51,.42),mix(.5,a,f)); alb*=mix(1.,.86+b*.28,f);
    float joint=smoothstep(.012,.0,abs(fract(vM.y/2.6)-.5)*2.6-.008); alb*=1.-.5*joint; alb*=mix(1.,.62,damp); r=mix(.8,.30,damp); s=mix(.03,.05,damp); n=normalize(n+vec3(a-.5,0.,b-.5)*.09*f*(1.-damp*.7)); float film=uWet*(.55+.45*damp); alb*=1.-.45*film; r=mix(r,.24,film); pud=smoothstep(.50,.60,texture(tN,vec3(vP.xz/3.1,.2)).a+.10*(texture(tN,vec3(vP.xz/.9,.6)).a-.5)-.10*(1.-uWet)-joint*.05)*smoothstep(.05,.5,uWet)*step(.5,n.y); }
  else if(m<1.5){ alb=vec3(.40,.41,.41)*(.95+.1*g); r=.36; s=.40; }            // brushed stainless rail
  else if(m<2.5){ alb=vec3(.115,.165,.140)*(.8+.4*g); r=.5; s=.05; }          // dark green truss
  else if(m<3.5){ alb=vec3(.36,.46,.37)*(.82+.35*g); r=.45; s=.05; }          // pale green pylon
  else if(m<4.5){ // welded mesh infill: real wires close up, screen tint far away
    vec2 q=vM.yz/.045, fw=max(fwidth(q),vec2(1e-4)); vec2 w=.5-abs(fract(q)-.5); vec2 ln=clamp((.13-w)/fw+.5,0.,1.); ln=mix(ln,vec2(.24),smoothstep(.45,1.1,fw)); float wire=1.-(1.-ln.x)*(1.-ln.y);
    if(wire<fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFrame,64.),vec2(.06711056,.00583715))))*.96+.02)discard; alb=vec3(.27,.27,.25); r=.4; s=.2; }
  else if(m<5.5){ alb=vec3(.74,.73,.70)*(.9+.12*g); r=.6; s=.04; tr=.55; }    // tensile membrane
  else if(m<6.5){ alb=vec3(.060,.062,.066); r=.46; s=.05; }                              // cable sheath
  else { alb=vec3(.33,.32,.30)*(.8+.4*g); r=.8; }                             // concrete
  // widen highlights that are finer than a pixel, and keep slim round members from shadowing themselves
  vec3 nx=dFdx(n),ny=dFdy(n); float a2=r*r*r*r+min(.5*(dot(nx,nx)+dot(ny,ny)),.22); r=sqrt(sqrt(a2)); vec3 sp=vM.z<0.?vP+n*.10+uSun*.28:vP;
  o=vec4(shadeLit(vP,n,v,alb,r,s,tr,ao,shadowMap(sp,n)),1.);
  if(m<.5&&uWet>.02&&n.y>.5){ // water on the deck mirrors the rails, cables and pylon, then the sky
    vec3 wn=normalize(vec3((texture(tN,vec3(vP.xz/.7,uT*.05)).ab-.5)*mix(.09,.010,pud),1.).xzy); float c=clamp(dot(wn,-v),0.,1.),F=(.02+.98*pow(1.-c,5.))*mix(.80*uWet,1.,pud); vec3 rr=reflect(v,wn); vec4 q=texture(tRefl,gl_FragCoord.xy/uScr+wn.xz*vec2(.5,.9)*mix(.6,.25,pud)); vec3 sk=mirror(rr,mix(.35,.03,pud)); o.rgb=mix(o.rgb*(1.-.40*pud),sk*(1.-q.a)+q.rgb,clamp(F,0.,1.)); } }`;

// Harbour, lighthouse and runway: plain painted surfaces, some of them lamps after dark
GL.shoreV = GL.curve + `in vec4 aCol; out vec3 vP; out vec3 vN; out vec4 vC; void main(){ vP=position; vN=normal; vC=aCol; gl_Position=projectionMatrix*viewMatrix*vec4(bend(position),1.); }`;
GL.shoreF = GL.lit + `in vec3 vP; in vec3 vN; in vec4 vC; out vec4 o; uniform float uNight,uNX; void main(){ vec3 v=normalize(vP-cameraPosition),n=normalize(vN); if(dot(n,v)>.2)n=-n;
  if(vC.a<-.5){ if(n.y<0.)n=-n; float q=vC.r*2.-1., e=texture(tN,vP/vec3(31.,19.,31.)).a, e2=texture(tN,vP/vec3(9.,7.,9.)).a;
    if(vC.a<-1.5){ if(abs(q)>.55+(e-.5)*1.1+(e2-.5)*.5)discard; float st=texture(tN,vec3(vP.x/17.,vP.y/60.,vP.z/40.)).a, wet=smoothstep(.75,.1,abs(q+(e-.5)*.5)); vec3 c=mix(vec3(.17,.155,.135),vec3(.33,.30,.25),st)*(.6+.7*e2)*mix(1.,.55,wet);
      o=vec4(min(shadeLit(vP,normalize(n+(vec3(e,e2,st)-.5)*.9),v,c,mix(.8,.45,wet),.03,0.,1.,1.),vec3(6.)),1.); return; }
    float w=(texture(tN,vec3(.2,vC.g*1.7,.6)).a-.5)*1.1, d1=abs(q-w)-(.10+.10*vC.g+.16*(e-.4)), d2=abs(q-w*.4+.28-(e-.5)*.7)-.055*smoothstep(.2,.5,vC.g), d3=abs(q-w*.7-.26-(e2-.5)*.4)-.05*smoothstep(.45,.7,vC.g), d=min(d1,min(d2,d3));
    float f=texture(tN,vec3(vP.x*.21,vP.y*.030+uT*.32,vP.z*.05)).r, g=texture(tN,vec3(vP.x*.6,vP.y*.075+uT*.62,.3)).g; if(d+(f-.5)*.22+(g-.5)*.12>0.)discard;
    o=vec4(min(shadeLit(vP,normalize(n+vec3(f-.5,.5,g-.5)),v,vec3(.80,.84,.86)*(.45+.85*f*g+.25*g),.7,.04,.3,1.,1.),vec3(6.)),1.); return; }
  if(vC.a>.6&&vC.a<.62){ vec2 t=normalize(vec2(-n.z,n.x)+1e-5); float u=dot(vP.xz,t), k=fract(u/3.1), lit=step(.55,fract(sin(floor(u/3.1)*12.9+floor(vP.y/3.2)*78.2)*43758.5)), g=step(.2,k)*step(k,.8), m=step(abs(k-.5),.018); vec3 c=mix(vC.rgb,vec3(.022,.026,.03),g*(1.-m)); o=vec4(min(shadeLit(vP,n,v,c,mix(.8,.12,g),.04,0.,1.,1.),vec3(6.))+vec3(1.,.78,.46)*g*lit*uNight*uNX*.09,1.); return; }
  if(vC.a>.02&&vC.a<.022){ float fd=exp(-distance(vP,cameraPosition)/160.), r=fract(vP.y/.21), e=texture(tN,vP/vec3(7.,3.,7.)).a; o=vec4(min(shadeLit(vP,normalize(n+vec3(0.,(r-.5)*.5*fd,0.)),v,vC.rgb*mix(1.,(.62+.5*r),fd)*(.65+.7*e),.8,.04,0.,1.,1.),vec3(6.)),1.); return; }
  o=vec4(min(shadeLit(vP,n,v,vC.rgb,.75,.04,0.,1.,1.),vec3(6.))+vec3(1.,.80,.50)*max(0.,vC.a)*uNight*uNX*.10,1.); }`;

// Cabins and birds. iPos: place and heading, iAct: bank, wing angle, pitch, size
GL.moverV = `in vec3 aTop; in vec3 aBot; in vec2 aW; in vec4 iPos; in vec4 iAct; uniform float uSpan; out vec3 vP; out vec3 vN; out vec3 vA; out vec3 vB; out float vK;
void main(){ vec3 p=position,n=normal; float w=abs(aW.x);
  if(w>0.){ float e=sign(aW.x), x=w*uSpan, elbow=uSpan*.42, a=iAct.y, b=iAct.y*.55-.10-max(0.,-iAct.y)*.5, r=min(x,elbow), q=max(0.,x-elbow); // the hand lags behind the arm
    float t=x>elbow?a+b:a; vec2 h=vec2(cos(a),sin(a))*r+vec2(cos(a+b),sin(a+b))*q; float y=p.y; p.x=e*(h.x-sin(t)*y); p.y=h.y+cos(t)*y; n=normalize(vec3(-e*sin(t),cos(t),n.z)); p.z+=max(0.,-iAct.y)*q*.25; }
  p*=iAct.w; float cb=cos(iAct.x),sb=sin(iAct.x),cp=cos(iAct.z),sp=sin(iAct.z),cy=cos(iPos.w),sy=sin(iPos.w); mat3 B=mat3(cb,-sb,0.,sb,cb,0.,0.,0.,1.),Q=mat3(1.,0.,0.,0.,cp,sp,0.,-sp,cp),Y=mat3(cy,0.,sy,0.,1.,0.,-sy,0.,cy); mat3 M=Y*Q*B;
  vP=iPos.xyz+M*p; vN=M*n; vA=aTop; vB=aBot; vK=aW.y+(w>0.?2.:0.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
GL.moverF = GL.lit + `in vec3 vP; in vec3 vN; in vec3 vA; in vec3 vB; in float vK; out vec4 o; uniform float uClip;
void main(){ if(vP.y<uClip)discard; vec3 v=normalize(vP-cameraPosition),n=normalize(vN); vec3 alb=vA; float r=.62,s=.04,tr=0.; if(vK>1.5){ if(dot(n,v)>0.){ n=-n; alb=vB; } tr=.35; } else if(vK>.5){ alb=vA; r=.10; s=.07; } if(dot(n,v)>.2)n=-n; o=vec4(min(shadeLit(vP,n,v,alb,r,s,tr,1.,1.),vec3(5.)),1.); }`;

// ---------- volumetric fog, half resolution, four depth slices ----------
GL.fogFn = `
uniform sampler2D tHb; uniform float uFogTop, uWind;
float topo(vec2 p){ vec2 u=p/10240.+.5; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return 0.; return max(0.,textureLod(tHb,u,4.).r); }
// Density of the sea of cloud: a deck of stratus that rides up the ridges and pours over the gap.
float gTop;
float fogD(vec3 p,float fine){
  float r=length(p.xz); if(p.y>860.)return 0.;
  vec2 w=vec2(uT*uWind,uT*uWind*-.28); float hg=topo(p.xz);
  float big=texture(tN,vec3((p.xz-w*.55)/3900.,.21+uT*.0007)).a, mid=texture(tN,vec3((p.xz-w*.9)/1250.,.63+uT*.0012)).a;
  float near=exp(-pow(max(0.,r-1500.)/3300.,2.)); float cov=mix(-.42,.16,near)+uFogAmt*.62;
  float top=uFogTop+(big-.5)*300.+(mid-.5)*210.+hg*.20-60.*(1.-near);
  if(p.y<top+130.){ float e0=texture(tN,(p-vec3(w.x*1.1,-uT*.7,w.y*1.1))/520.).g; top+=(e0-.42)*190.*(.5+.5*near);
    if(fine>0.){ top+=(texture(tN,(p-vec3(w.x*1.25,-uT*.9,w.y*1.25))/175.).g-.45)*62.*fine+(texture(tN,(p-vec3(w.x*1.4,-uT*1.2,w.y*1.4))/52.).b-.45)*20.*fine*fine; } }
  gTop=top; float b=clamp((top-p.y)/44.,0.,1.); b*=smoothstep(40.,260.,p.y+hg*.2);
  float d=0.; vec3 q=p-vec3(w.x,-uT*.5,w.y);
  if(b>0.){ float n=texture(tN,q/vec3(860.,520.,860.)).r; d=b*(b*.35+.65)*clamp(n*1.15+cov*.62-.32+b*.25,0.,1.); }
  // torn wisps lifting past the deck
  float g=texture(tN,vec3((p.xz-w*1.5)/900.,.9+uT*.004)).a; float wz=smoothstep(840.,650.,p.y)*smoothstep(3200.,600.,r)*smoothstep(.68-uFogAmt*.24,.94-uFogAmt*.26,g);
  if(wz>0.){ float n=texture(tN,(p-vec3(w.x*1.6,-uT*1.1,w.y*1.6))/vec3(330.,105.,330.)).r; d+=wz*smoothstep(.42-uFogAmt*.1,1.,n)*.11; }
  if(fine>0.&&d>0.){ float e=texture(tN,(p-vec3(w.x*1.3,-uT*.9,w.y*1.3))/170.).g, e2=texture(tN,(p-vec3(w.x*1.5,-uT*1.3,w.y*1.5))/47.).b; d=max(0.,d-((1.-e)*.24*fine+(1.-e2)*.12*fine*fine)*(1.-d*.6)); }
  return d*uFogAmt*mix(1.,1.8,uFogAmt)*.052; }
`;
GL.fog = GL.atmo + GL.lookups + `
uniform sampler2D tDepth, tShade, tSM; uniform sampler3D tN; uniform mat4 uInv, uSMat; uniform vec3 uCam; uniform float uT,uFogAmt,uFrame,uSteps,uNear,uFar; uniform vec2 uRes; uniform vec3 uS;
` + GL.fogFn + GL.curve + `
in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
float lin(float z){ return uNear*uFar/(uFar-z*(uFar-uNear)); }
float hg(float c,float g){ return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5)); }
void main(){
  ivec2 b=ivec2((gl_FragCoord.xy-.5)*uRes+.01),st0=ivec2(uRes-.9); float z=0.; for(int i=0;i<4;i++) z=max(z,texelFetch(tDepth,b+ivec2(i&1,i>>1)*st0,0).r);
  vec4 q=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uCam); vec4 fw=uInv*vec4(0.,0.,1.,1.); vec3 f=normalize(fw.xyz/fw.w-uCam);
  float tz=z>=1.?1e6:lin(z)/dot(d,f); float tm=min(tz,15000.); if(d.y<-.0001)tm=min(tm,(uCam.y-30.)/-d.y); else if(d.y>.0001)tm=min(tm,max(0.,(860.-uCam.y)/d.y));
  float NR=uS.z, ln=max(tm,NR); float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFrame,64.),vec2(.06711056,.00583715))));
  float c=dot(d,uSun); float p1=hg(c,.84)*.55+hg(c,.35)*.35+hg(c,-.25)*.10, p2=hg(c,.45)*.6+.4/(4.*PI), p3=1./(4.*PI);
  vec3 up=skyL(vec3(0.,1.,0.)), hz=skyL(normalize(vec3(d.x,.10,d.z))), sg=skyL(normalize(vec3(uSun.x,.08,uSun.z)));
  vec3 amb=(up*.62+hz*.26+sg*.14);
  float N=uSteps, NA=floor(N*.32); vec3 S=vec3(0.); float T=1.; vec4 s1,s2,s3,full=vec4(0.,0.,0.,1.); s1=s2=s3=full; float pv=0.; bool done=false;
  for(float i=0.;i<N;i++){
    float a,e; if(i<NA){ a=NR*pow(i/NA,1.7); e=NR*pow((i+1.)/NA,1.7); } else { float M=N-NA; a=NR+(ln-NR)*pow((i-NA)/M,2.); e=NR+(ln-NR)*pow((i-NA+1.)/M,2.); if(ln<=NR+.5)break; }
    float dt=e-a, t=a+dt*jit; vec3 p=uCam+d*t; p.y+=dot(p.xz,p.xz)/R2;
    float den=0.,below=0.; if(T>.004){ den=fogD(p,exp(-t/2200.)+.001)*smoothstep(1.5,26.,t); below=gTop-p.y; }
    if(den>1e-6){
      float od=0.,st=26.; for(int k=0;k<4;k++){ od+=fogD(p+uSun*st+vec3(0.,st*.10,0.),0.)*st; st*=2.1; }
      vec2 u=p.xz/10240.+.5; float sh=1.; if(all(greaterThan(u,vec2(.01)))&&all(lessThan(u,vec2(.99)))) sh=smoothstep(-22.,22.,p.y-texture(tShade,u).r);
      if(t<140.){ vec4 m=uSMat*vec4(p,1.); vec3 mm=m.xyz*.5+.5; if(all(greaterThan(mm,vec3(.002)))&&all(lessThan(mm,vec3(.998)))) sh*=mix(.35,1.,step(mm.z-.001,texture(tSM,mm.xy).r)); }
      float x=od*.75; float ph=exp(-x)*p1+exp(-x*.28)*.40*p2+exp(-x*.07)*.13*p3; vec3 sun=sunAt(p)*sh*ph*4.2;
      float hgt=.20+.80*exp(-max(0.,below+20.)/75.); vec3 L=sun+amb*hgt*1.05;
      float tr=exp(-den*dt); vec3 At=airT(t); L=L*At+haze(d)*(1.-At); S+=T*(1.-tr)*L; T*=tr; }
    vec4 cur=vec4(S,T); if(e<=uS.x)s1=cur; if(e<=uS.y)s2=cur; if(e<=NR+.1)s3=cur; if(e<=tm+dt*.5)full=cur; else if(e>NR)break;
    if(T<.004){ if(e<=uS.x)s1=cur; if(e<=uS.y)s2=cur; if(e<=NR)s3=cur; break; } }
  o0=full; o1=s1; o2=s2; o3=s3;
}`;
GL.halfZ = `precision highp float; precision highp sampler2D; out vec4 o; uniform sampler2D tDepth; uniform float uNear,uFar; uniform vec2 uRes;
void main(){ ivec2 b=ivec2((gl_FragCoord.xy-.5)*uRes+.01),st0=ivec2(uRes-.9); float z=0.; for(int i=0;i<4;i++) z=max(z,texelFetch(tDepth,b+ivec2(i&1,i>>1)*st0,0).r); o=vec4(z>=1.?17.:log2(uNear*uFar/(uFar-z*(uFar-uNear)))); }`;
GL.fogTA = `precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D c0,c1,c2,c3,h0,h1,h2,h3; uniform mat4 uInv,uPrev; uniform vec3 uCam,uS; uniform float uBlend;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
vec2 rp(vec3 d,float t){ vec4 q=uPrev*vec4(uCam+d*t,1.); return q.w>0.?q.xy/q.w*.5+.5:vec2(-1.); }
vec4 res(sampler2D c,sampler2D h,vec2 u){ vec4 x=texture(c,vUv),lo=x,hi=x,av=x; vec2 px=1./vec2(textureSize(c,0)); for(int i=0;i<8;i++){ vec2 e=vec2(i<3?-1:i<5?0:1, i==0||i==3||i==5?-1:i==1||i==6?0:1); vec4 s=texture(c,vUv+e*px); lo=min(lo,s);hi=max(hi,s);av+=s; } av/=9.;
  if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return av; vec4 p=clamp(texture(h,u),lo-(hi-lo)*.35-.004,hi+(hi-lo)*.35+.004); return mix(p,mix(x,av,.88),uBlend); }
void main(){ vec4 q=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uCam); o0=res(c0,h0,rp(d,1500.)); o1=res(c1,h1,rp(d,uS.x*.7)); o2=res(c2,h2,rp(d,uS.y*.7)); o3=res(c3,h3,rp(d,uS.z*.7)); }`;

// ---------- composite: sky, sun, clouds, sea, stars, air, fog ----------
GL.comp = GL.atmo + GL.lookups + GL.curve + `
uniform sampler2D tHz,tColor,tDepth,tBr,tBz,tCloud,f0,f1,f2,f3; uniform vec3 uS; uniform sampler3D tN; uniform mat4 uInv; uniform vec3 uCam; uniform float uT,uNear,uFar,uNight,uNX,uFov,uGl; uniform vec2 uPx; uniform vec4 uBoats[7];
in vec2 vUv; out vec4 o;
float lin(float z){ return uNear*uFar/(uFar-z*(uFar-uNear)); }
vec3 cloudCol(vec4 c,vec3 d){ if(c.r<.002)return vec3(0.); c.gba/=c.r; float t=c.a*1000.; vec3 p=vec3(0.,660.,0.)+d*t; float h=length(p+vec3(0,RG,0))-RG; vec3 u=normalize(p+vec3(0,RG,0));
  float m=dot(d,uSun); float ph=.30+.62*pow(max(m,0.),5.)+1.7*pow(max(m,0.),48.); vec3 S=sunT(h,dot(u,uSun)+.002)*uE*ph*c.g*.40; vec3 A=(skyL(vec3(0,1,0))*.75+skyL(normalize(vec3(d.x,.12,d.z)))*.40)*c.b;
  vec3 T=exp(-(B_R*.55+4.44e-6*uHaze*.28)*t); return (S+A)*T+haze(d)*(1.-T); }
vec4 cubic(sampler2D s,vec2 uv){ // B-spline from four bilinear taps: hides the panorama's texels
  vec2 sz=vec2(textureSize(s,0)), p=uv*sz-.5, i=floor(p), f=p-i, f2=f*f, f3=f2*f; vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f2+3.*f3)/6., w2=(1.+3.*f+3.*f2-3.*f3)/6., w3=f3/6.; vec2 g0=w0+w1,g1=w2+w3, a=(i-.5+w1/g0)/sz, b=(i+1.5+w3/g1)/sz;
  return (texture(s,a)*g0.x+texture(s,vec2(b.x,a.y))*g1.x)*g0.y+(texture(s,vec2(a.x,b.y))*g0.x+texture(s,b)*g1.x)*g1.y; }
vec4 cloudAt(vec3 d,float lod){ float el=asin(clamp(d.y,-1.,1.))+.012; if(el<=0.)return vec4(0.); float az=atan(d.z,d.x); vec2 u=vec2(fract(az/(2.*PI)),min(sqrt(el/(PI*.5)),.997)); return lod<.5?cubic(tCloud,u):texture(tCloud,u); }
vec3 sunDisc(vec3 d){ // flattened by refraction as it nears the sea
  vec3 r=normalize(cross(vec3(0,1,0),uSun)), u=cross(uSun,r); float sq=mix(1.,.80,smoothstep(.05,-.012,uSun.y)); vec2 q=vec2(dot(d,r),dot(d,u)/sq); if(dot(d,uSun)<0.)return vec3(0.);
  float a=length(q)/.00465; float ed=max(fwidth(a),.02); float k=smoothstep(1.+ed,1.-ed,a); if(k<=0.)return vec3(0.); float mu=sqrt(max(0.,1.-min(a,1.)*min(a,1.)));
  vec3 T=sunT(660.,max(d.y,-.0135)); return T*(.42+.58*mu)*k*uE*900.*uDim*uDim*uDisc; }
float star(vec3 d){ vec3 p=d*190.,i=floor(p),f=p-i-.5; vec3 h=fract(sin(vec3(dot(i,vec3(127.1,311.7,74.7)),dot(i,vec3(269.5,183.3,246.1)),dot(i,vec3(113.5,271.9,124.6))))*43758.5453); float r=length(f-(h-.5)*.7); return step(.986,h.x)*smoothstep(.16,.0,r)*(.3+h.y*h.y*2.5); }
vec3 aur(vec3 d){ float a=acos(clamp(dot(d,uSun),-1.,1.))*57.2958; return sunT(660.,max(uSun.y,-.0135))*uE*(exp(-a/.55)*2.2+exp(-a/2.2)*.42+exp(-a/7.)*.06)*smoothstep(-.021,-.010,uSun.y)*uDim*uDisc; }
// faint stars between the bright ones, and the Milky Way with its dust lanes
vec3 night(vec3 d){ vec3 p=d*430.,i=floor(p),f=p-i-.5; vec3 h=fract(sin(vec3(dot(i,vec3(127.1,311.7,74.7)),dot(i,vec3(269.5,183.3,246.1)),dot(i,vec3(113.5,271.9,124.6))))*43758.5453); float b=dot(d,vec3(.564,.228,-.795)), g=exp(-b*b/.034), n=texture(tN,d*1.3).a*.45+texture(tN,d*4.1).a*.33+texture(tN,d*11.).a*.22, lane=smoothstep(.42,.62,texture(tN,d*2.1+.3).a)*exp(-b*b/.006);
  float s=step(.985-.02*g,h.x)*smoothstep(.42,.0,length(f-(h-.5)*.3))*(.25+h.y*.8); vec3 tint=mix(vec3(1.,.82,.66),vec3(.72,.84,1.),h.z);
  return star(d)*2.6*mix(vec3(1.),tint,.7)+s*tint+g*g*(.006+.027*smoothstep(.40,.72,n))*(1.-.8*lane)*mix(vec3(.80,.86,1.),vec3(1.,.86,.72),g*n); }
vec3 skyAll(vec3 d,bool full){ vec3 L=skyL(d); if(full){ L+=aur(d); L+=sunDisc(d); if(uNight>0.)L+=night(d)*uNight*uNight*uNX*.010*smoothstep(.0,.3,d.y); } vec4 c=cloudAt(d,0.); return L*(1.-c.r)+cloudCol(c,d)*c.r; }
uniform sampler2D tHb,tHf; uniform float uSeaN;
// Hills and islands mirrored in the water: walk the reflected ray over the elevation maps.
float landH(vec2 p){ vec2 u=p/10240.+.5; if(all(greaterThan(u,vec2(.004)))&&all(lessThan(u,vec2(.996))))return textureLod(tHb,u,1.).r; u=p/124000.+.5; return all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))?textureLod(tHf,u,0.).r:0.; }
vec4 landRefl(vec3 p,vec3 r,float soft){ float k=0.,T0=0.; vec3 q; float t=90.; for(float i=0.;i<uSeaN;i++){ q=p+r*t; float y=q.y+dot(q.xz,q.xz)/R2, h=landH(q.xz); float c=h>3.?smoothstep(-soft*.35,soft,(h-y)/t):0.; if(c>k){k=c;T0=t;} if(k>.98)break; t*=1.+5.6/uSeaN; if(t>5.2e4)break; }
  if(k<=0.)return vec4(0.); vec3 col=vec3(.030,.042,.020)*(skyL(vec3(0.,1.,0.))*.8+skyL(normalize(vec3(-r.x,.12,-r.z)))*.7); vec3 T=airT(T0); return vec4(col*T+haze(r)*(1.-T),k); }
vec3 sea(vec3 d,float t){
  vec3 p=uCam+d*t; float gz=clamp(-d.y,.004,1.); mat2 wd=mat2(.82,.57,-.57,.82); vec2 w=(wd*p.xz)*vec2(.62,1.55); vec2 sl=vec2(0.); // crests run across the wind
  float s1=130.,fd=t*.0011/gz; for(int i=0;i<4;i++){ float k=smoothstep(1.,.25,fd/s1); vec3 a=vec3(w/s1/4.,uT*.012*sqrt(130./s1)); float e=.004*1.; vec2 g=vec2(texture(tN,a+vec3(e,0,0)).a-texture(tN,a-vec3(e,0,0)).a,texture(tN,a+vec3(0,e,0)).a-texture(tN,a-vec3(0,e,0)).a); sl+=g*k*.55; s1*=.37; w=mat2(.8,.6,-.6,.8)*w; }
  sl=transpose(wd)*(sl*vec2(.62,1.55)); float gust=texture(tN,vec3(p.xz/5200.,uT*.002)).a*.7+texture(tN,vec3((wd*p.xz)*vec2(.25,1.)/2300.,uT*.004)).a*.3; float rough=mix(.055,.13,smoothstep(.35,.65,gust));
  vec3 n=normalize(vec3(-sl.x*rough*6.,1.,-sl.y*rough*6.)); vec3 r=reflect(d,n); r.y=abs(r.y); vec3 rr=normalize(r+vec3(0.,rough*.9,0.));
  float F=.02+.98*pow(1.-clamp(dot(n,-d),0.,1.),5.); F*=.82; float el=asin(rr.y); vec3 refl=skyL(rr); vec4 c=(cloudAt(rr,1.)+cloudAt(normalize(rr+vec3(0,.05,0)),1.)+cloudAt(normalize(rr+vec3(0,.13,0)),1.))/3.; refl=refl*(1.-c.r)+cloudCol(c,rr)*c.r; if(uSeaN>1.){ vec4 lr=landRefl(p,normalize(vec3(r.x,max(r.y,.002),r.z)),.035+rough*.45); refl=mix(refl,lr.rgb,lr.a*.92); }
  vec3 h=normalize(uSun-d); vec2 sp=h.xz/max(h.y,.02)+sl*rough*5.; float s2=rough*rough*1.25; float D=exp(-dot(sp,sp)/s2)/(PI*s2*pow(max(h.y,.05),4.)); float Fh=.02+.98*pow(1.-clamp(dot(h,-d),0.,1.),5.);
  float cl=cloudAt(normalize(vec3(uSun.x,max(uSun.y,.004),uSun.z)),0.).r; vec3 gl=sunT(1.,uSun.y+.010)*uE*D*Fh*.25/max(gz,.05)*(1.-cl*.75)*uGl;
  float tw=texture(tN,vec3(p.xz/46.,uT*.11)).b; gl*=mix(1.,.35+1.5*smoothstep(.45,.8,tw),smoothstep(9000.,1500.,t));
  vec3 lightDown=skyL(vec3(0,1,0))*2.4+sunT(1.,uSun.y)*uE*max(uSun.y,0.)*.4;
  // near a coast the bottom shows through, and swell breaks along the sand
  vec2 cu=p.xz/10240.+.5; float shal=0.,foam=0.; if(all(greaterThan(cu,vec2(.01)))&&all(lessThan(cu,vec2(.99)))){ shal=smoothstep(.0,9.,textureLod(tHb,cu,4.5).r); float e=textureLod(tHb,cu,1.8).r, br=texture(tN,vec3(p.xz/95.,uT*.03)).a; foam=smoothstep(.02,.5,e)*smoothstep(3.5,.6,e)*smoothstep(.40,.62,br+.10*sin(e*7.-uT*.8)); }
  float cap=smoothstep(.60,.70,gust)*smoothstep(.70,.80,texture(tN,vec3(w/160.,uT*.05)).b)*smoothstep(9000.,2500.,t); foam=max(foam,cap*.35);
  vec3 body=mix(vec3(.010,.052,.060),vec3(.050,.170,.150),shal*.8)*lightDown; body=mix(body,vec3(.55)*lightDown*.42,foam*.7);
  gl/=1.+max(gl.r,max(gl.g,gl.b))/7.; // bright enough to dazzle, dim enough for fog to veil
  return body*(1.-F)+refl*F+gl*(1.-foam*.6); }
vec4 fogAt(sampler2D s){ return texture(s,vUv); }
vec4 fogNear(float t){ vec4 a=vec4(0,0,0,1),b; float k; if(t<uS.x){b=fogAt(f1);k=t/uS.x;} else if(t<uS.y){a=fogAt(f1);b=fogAt(f2);k=(t-uS.x)/(uS.y-uS.x);} else {a=fogAt(f2);b=fogAt(f3);k=min(1.,(t-uS.y)/(uS.z-uS.y));} return mix(a,b,k); }
vec4 fogFar(float tz){ // keep ridge lines crisp: favour half-res fog that saw the same depth
  float l=tz>=1e5?17.:log2(tz); vec2 sz=vec2(textureSize(f0,0)), p=vUv*sz-.5, i=floor(p), f=p-i; vec4 a=vec4(0.); float w=0.;
  for(int k=0;k<4;k++){ vec2 e=vec2(k&1,k>>1); ivec2 q=clamp(ivec2(i+e),ivec2(0),ivec2(sz)-1); vec2 b=mix(1.-f,f,e); float g=(b.x*b.y+.002)/(.03+abs(texelFetch(tHz,q,0).r-l)); a+=texelFetch(f0,q,0)*g; w+=g; } return a/w; }
void main(){
  vec4 q=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uCam); vec4 fw=uInv*vec4(0.,0.,1.,1.); vec3 f=normalize(fw.xyz/fw.w-uCam); float cz=dot(d,f);
  vec4 g=texture(tColor,vUv); float z=texture(tDepth,vUv).r; if(g.a>.01&&z>=1.){ for(int i=0;i<4;i++) z=min(z,texture(tDepth,vUv+vec2(i<2?float(i*2-1):0.,i<2?0.:float(i*2-5))*uPx).r); }
  float tg=z>=1.?1e6:lin(z)/cz; vec3 back=vec3(0.);
  if(g.a<.999){ // sea or sky behind: solve ray against the curved sea
    float a=-dot(d.xz,d.xz)/R2, b=-d.y-2.*dot(uCam.xz,d.xz)/R2, c=-uCam.y-dot(uCam.xz,uCam.xz)/R2; // y_sea - y_ray = 0
    float qa=dot(d.xz,d.xz)/R2, qb=d.y+2.*dot(uCam.xz,d.xz)/R2, qc=uCam.y+dot(uCam.xz,uCam.xz)/R2, di=qb*qb-4.*qa*qc; float ts=-1.; if(qb<0.&&di>0.)ts=2.*qc/(-qb+sqrt(di));
    if(ts>0.){ vec3 s=sea(d,ts); for(int i=0;i<7;i++){ vec3 bp=vec3(uBoats[i].x,-dot(uBoats[i].xy,uBoats[i].xy)/R2+6.,uBoats[i].y); vec3 e=normalize(bp-uCam); float r=acos(clamp(dot(e,d),-1.,1.))/max(uFov*.0011,1e-5); s+=mix(vec3(1.,.82,.5),vec3(.35,1.,.62),uBoats[i].w)*exp(-r*r)*uBoats[i].z*uNight*uNX*.12; }
      vec3 T=airT(ts); back=s*T+haze(d)*(1.-T)+aur(d)*(1.-T.g)*.8*uGl; }
    else back=skyAll(d,true); }
  vec3 col=g.rgb; if(g.a>.001){ vec3 T=airT(min(tg,1e5)); col=g.rgb*T+haze(d)*(1.-T)*g.a; }
  vec4 F=tg>uS.z||g.a<.01?fogFar(z>=1.?1e6:lin(z)):fogNear(tg);
  vec4 B=g.a<.999?fogFar(1e6):F;
  vec3 L=col*F.a+F.rgb*g.a+(back*B.a+B.rgb)*(1.-g.a);
  // the bridge lies over that with its own coverage, so slender cables neither break up nor disturb the fog behind them
  vec4 h=texture(tBr,vUv); if(h.a>.004){ float zb=texture(tBz,vUv).r; if(zb>=1.)for(int i=0;i<9;i++) zb=min(zb,texture(tBz,vUv+vec2(i%3-1,i/3-1)*uPx).r);
    if(zb<1.&&(zb<=z||g.a<.01)){ float t=lin(zb)/cz; vec3 T=airT(t); vec4 N=fogNear(t); L=L*(1.-h.a)+(h.rgb*T+haze(d)*(1.-T)*h.a)*N.a+N.rgb*h.a; } }
  o=vec4(L,1.);
}`;

GL.down = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst;
void main(){ vec3 s=vec3(0.); vec2 e=uPx; vec3 a=texture(tA,vUv+e*vec2(-1,-1)).rgb,b=texture(tA,vUv+e*vec2(1,-1)).rgb,c=texture(tA,vUv+e*vec2(-1,1)).rgb,d=texture(tA,vUv+e*vec2(1,1)).rgb,m=texture(tA,vUv).rgb;
  if(uFirst>.5){ a=min(a,160.);b=min(b,160.);c=min(c,160.);d=min(d,160.);m=min(m,160.); } o=vec4((a+b+c+d)*.2+m*.2,1.); }`;
GL.up = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA,tB; uniform vec2 uPx; uniform float uK;
void main(){ vec3 s=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) s+=texture(tA,vUv+vec2(i,j)*uPx).rgb*(i==0?2.:1.)*(j==0?2.:1.); o=vec4(mix(texture(tB,vUv).rgb,s/16.,uK),1.); }`;
GL.taa = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tC,tDepth,tBz,tH; uniform mat4 uInvN,uPrev; uniform vec3 uCam; uniform float uNear,uFar,uReset,uX; uniform vec2 uJ; uniform mat4 uCab; uniform float uIn;
// Temporal anti-aliasing with upsampling: each frame is drawn with a sub-pixel shift and gathered into a full-size image.
vec3 enc(vec3 c){ c*=uX; c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
vec3 dec(vec3 c){ float t=c.x-c.z; vec3 r=max(vec3(t+c.y,c.x+c.z,t-c.y),0.); return r/max(1.-max(r.r,max(r.g,r.b)),2e-3)/uX; }
vec4 hist(vec2 uv){ vec2 sz=vec2(textureSize(tH,0)),p=uv*sz,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)/sz,b=(c+w2/w)/sz,d=(c+2.)/sz;
  vec4 r=texture(tH,vec2(b.x,a.y))*w.x*w0.y+texture(tH,vec2(a.x,b.y))*w0.x*w.y+texture(tH,b)*w.x*w.y+texture(tH,vec2(d.x,b.y))*w3.x*w.y+texture(tH,vec2(b.x,d.y))*w.x*w3.y; float k=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y; return max(r/k,0.); }
void main(){
  vec2 sz=vec2(textureSize(tC,0)),q=vUv*sz+uJ; ivec2 i=ivec2(floor(q)),mx=ivec2(sz)-1; vec2 dl=vec2(i)+.5-q; vec3 m=vec3(0.),s=vec3(0.),near=vec3(0.),lo=vec3(9.),hi=vec3(-9.); float z=1.;
  for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){ ivec2 e=clamp(i+ivec2(a,b),ivec2(0),mx); vec3 c=enc(min(texelFetch(tC,e,0).rgb,vec3(6e4))); m+=c; s+=c*c; lo=min(lo,c); hi=max(hi,c); if(a==0&&b==0)near=c; z=min(z,min(texelFetch(tDepth,e,0).r,texelFetch(tBz,e,0).r)); }
  m/=9.; s=sqrt(max(s/9.-m*m,0.));
  vec4 w=uInvN*vec4(vUv*2.-1.,1.,1.),fw=uInvN*vec4(0.,0.,1.,1.); vec3 d=normalize(w.xyz/w.w-uCam),f=normalize(fw.xyz/fw.w-uCam); float t=z>=1.?9e4:uNear*uFar/(uFar-z*(uFar-uNear))/dot(d,f);
  vec4 P=vec4(uCam+d*t,1.); if(uIn>.5&&t<2.7)P=uCab*P; vec4 pv=uPrev*P; vec2 u=pv.xy/pv.w*.5+.5; bool ok=uReset<.5&&pv.w>0.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)));
  vec3 blur=enc(min(texture(tC,q/sz).rgb,vec3(6e4))); if(!ok){ o=vec4(dec(blur),.25); return; }
  vec4 h=hist(u); vec3 H=enc(h.rgb); float mv=length((u-vUv)*sz); vec3 r=s*mix(1.6,1.05,clamp(mv*.5,0.,1.))+.0015; vec3 c0=clamp(H,max(lo-.001,m-r),min(hi+.001,m+r));
  // each sample counts by its distance from this full-size pixel, so detail finer than the drawn grid builds up
  float up=clamp(float(textureSize(tH,0).x)/sz.x,1.,2.3), W=min(texture(tH,u).a,mix(12.,4.,clamp(mv*.25,0.,1.))), young=clamp(1.-W*.5,0.,1.), k=mix(exp(-dot(dl,dl)*2.*up*up),1.,young); vec3 cur=mix(near,blur,young);
  o=vec4(dec(mix(c0,cur,k/(W+k))),W+k); }`;
GL.final = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA,tB; uniform float uExp,uFrame,uNight,uRain,uT;
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=M*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/16.5; vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
vec3 agxI(vec3 v){ const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return M*v; }
void main(){ vec2 px=1./vec2(textureSize(tA,0)); vec3 c0=texture(tA,vUv).rgb,n0=texture(tA,vUv+vec2(px.x,0.)).rgb,n1=texture(tA,vUv-vec2(px.x,0.)).rgb,n2=texture(tA,vUv+vec2(0.,px.y)).rgb,n3=texture(tA,vUv-vec2(0.,px.y)).rgb;
  vec3 lo=min(c0,min(min(n0,n1),min(n2,n3))),hi=max(c0,max(max(n0,n1),max(n2,n3))); c0=clamp(c0+(c0-(n0+n1+n2+n3)*.25)*.35,lo,hi); vec3 c=mix(c0,texture(tB,vUv).rgb,.085)*uExp*mix(vec3(1.),vec3(.60,1.0,1.30),smoothstep(0.,.75,uNight)); vec2 q=vUv-.5; c*=1.-.42*dot(q,q)*1.4;
  if(uRain>0.){ float asp=px.y/px.x,s=0.; for(int k=0;k<3;k++){ float f=float(k),n=mix(26.,74.,f*.5); vec2 g=vec2(vUv.x*asp+vUv.y*.07,vUv.y); float id=floor(g.x*n),h=fract(sin(id*91.7+f*47.3)*43758.5); float y=g.y*mix(1.5,3.2,f*.5)+uT*mix(1.9,1.3,f*.5)*(.85+.3*h)+h*17.; float h2=fract(sin((id+floor(y)*57.)*12.99+f*7.)*24634.6);
      float x=abs(fract(g.x*n)-.5-(h2-.5)*.6),v=fract(y); s+=step(h2,.25+.55*uRain)*smoothstep(.09+.04*f,.0,x)*smoothstep(.0,.08,v)*smoothstep(.42,.10,v)*mix(1.,.45,f*.5); } c=mix(c,c*.90+vec3(dot(c,vec3(.33)))*.06,uRain); c+=s*uRain*(.03+.22*dot(c,vec3(.33))); }
  c=agx(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.13)); c=l+(c-l)*1.34; c=agxI(c); c=clamp(c,0.,1.);
  float n=fract(sin(dot(gl_FragCoord.xy+mod(uFrame,97.)*1.7,vec2(12.9898,78.233)))*43758.5453); o=vec4(c+(n-.5)/255.,1.); }`;
