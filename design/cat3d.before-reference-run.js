/* 3D black-and-white cat. No libraries: one WebGL canvas, the cat is raymarched from joint positions.
   Usage: var cat = createCat3D(containerDiv, { mode: 'roam' | 'wait', scale: 1 });
          cat.pause(true|false); cat.stop();
   The canvas walks along the bottom edge of the container and never leaves its width. */
function createCat3D(box, opts) {
  opts = opts || {};
  var roam = opts.mode !== 'wait', scale = opts.scale || 1;
  var W = 190, H = 140, GROUND = 12, TAU = Math.PI * 2, DEG = Math.PI / 180;

  var cv = document.createElement('canvas');
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Black and white cat with a red collar. Click to pet.');
  cv.style.cssText = 'position:absolute;left:0;bottom:' + (-GROUND * scale) + 'px;width:' + W * scale + 'px;height:' + H * scale + 'px;pointer-events:none';
  var hit = document.createElement('div');
  hit.style.cssText = 'position:absolute;left:0;bottom:0;width:' + 100 * scale + 'px;height:' + 80 * scale + 'px;pointer-events:auto;cursor:pointer';
  box.style.overflowX = "clip"; box.appendChild(cv); if (roam) box.appendChild(hit);
  /* the sleeping cat's z's: three letters that drift up from its head in turn, in the page's own text color */
  var zs = [];
  if (roam) for (var zi = 0; zi < 3; zi++) {
    var zn = document.createElement('span'); zn.textContent = zi === 1 ? 'Z' : 'z'; zn.setAttribute('aria-hidden', 'true');
    zn.style.cssText = 'position:absolute;left:0;bottom:0;pointer-events:none;opacity:0;font-weight:700;line-height:1;font-size:' + 15 * scale + 'px;font-family:inherit;color:inherit;will-change:transform,opacity';
    box.appendChild(zn); zs.push(zn);
  }
  var dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
  cv.width = Math.round(W * scale * dpr); cv.height = Math.round(H * scale * dpr);
  var gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) { cv.remove(); hit.remove(); zs.forEach(function (zn) { zn.remove(); }); return { pause: function () {}, stop: function () {}, failed: true }; }

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 res; uniform float yaw, eye, happy, rh, rc, beans, yawn, arch, waist;',
    'uniform vec3 J[24];',           /* 0 hip 1 chest 2 head | 3..14 four legs (root,knee,paw) | 15..19 tail */
    'uniform mat3 headM;',
    'vec3 view; float bare, pawk;',
    'float hs(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
    'float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);',
    '  return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),',
    '             mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}',
    /* strands: noise stretched along the lie of the coat (along the back, down the legs, back from the nose) */
    'float strand(vec3 p){',
    '  vec3 q=headM*(p-J[2]);',
    '  vec3 k=length(q*.74)<18.? q*vec3(.45,1.25,1.25) : p.y<J[0].y*.6? p*vec3(1.5,.5,1.5) : (p-J[1])*vec3(.42,1.45,1.45);',
    '  return vn(k)*.65+vn(k*2.1+7.)*.35;}',
    'float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}',
    'float smax(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}',
    'float cone(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 ab=b-a;float t=clamp(dot(p-a,ab)/max(dot(ab,ab),.001),0.,1.);return length(p-a-ab*t)-mix(ra,rb,t);}',
    'float ell(vec3 p,vec3 r){float k0=length(p/r);float k1=length(p/(r*r));return k0*(k0-1.)/max(k1,.0001);}',
    'float earS(vec3 s,float x,float ra,float rb){',
    '  vec3 k=vec3((s.x-x+(s.y-12.)*.08)*2.1,s.y,s.z);',
    '  return cone(k,vec3(0.,11.,12.5),vec3(0.,27.,18.5),ra,rb);}',
    'float headD(vec3 q){',
    '  float d=ell(q,vec3(20.,18.5,18.4));',
    '  d=smin(d,ell(q-vec3(6.,-6.5,0.),vec3(13.,9.2,15.8)),3.5);',
    '  vec3 s=vec3(q.x,q.y,abs(q.z));',
    '  float ear=max(earS(s,0.,11.5,1.5)/2.1, -earS(s,4.2,8.,.4)/2.1);',
    '  d=smin(d,ear,2.);',
    '  d=smin(d,ell(q-vec3(18.,-8.,0.),vec3(8.,6.2,9.)),3.5);',
    '  d=smin(d,ell(q-vec3(24.6,-5.6,0.),vec3(2.3,2.1,3.2)),1.6);',
    '  return d;}',
    /* the lower jaw: a long tapered jaw hinged at the cheek, swinging down and back as the mouth opens */
    'vec3 jawP(vec3 q){float a=yawn*.7,c=cos(a),s=sin(a);vec3 d=q-vec3(2.,-9.,0.);return vec3(2.+d.x*c-d.y*s,-9.+d.x*s+d.y*c,q.z);}',
    /* a narrow tapering jaw that stops short of the nose, with a tongue lying in it (its tip curled up) and two small lower fangs */
    'float tongueD(vec3 q){vec3 j=jawP(q);float k=smoothstep(.1,.5,yawn);',
    '  return smin(ell(j-vec3(10.,-11.3,0.),vec3(8.,1.8,3.1)*k+.01),ell(j-vec3(17.5,-10.6,0.),vec3(2.7,1.9,2.5)*k+.01),1.5);}',
    'float ufangD(vec3 q){float k=smoothstep(.4,1.,yawn);vec3 s=vec3(q.x,q.y,abs(q.z));',
    '  return cone(s,vec3(24.1,-6.3,3.9),vec3(24.4,-6.3-3.3*k-.01,3.9),.62*k+.02,.07*k+.01);}',
    'float lfangD(vec3 q){vec3 j=jawP(q);float k=smoothstep(.3,1.,yawn);',
    '  return ell(vec3(j.x,j.y,abs(j.z))-vec3(18.2,-11.4,2.9),vec3(.6,1.7,.6)*k+.01);}',
    'float jawD(vec3 q){vec3 j=jawP(q);float k=smoothstep(0.,.15,yawn);',
    '  float d=smin(ell(j-vec3(11.,-13.6,0.),vec3(10.,3.2,5.)*k+.01),ell(j-vec3(18.5,-13.2,0.),vec3(3.6,2.7,3.)*k+.01),2.5);',
    '  return min(smin(d,tongueD(q),1.2),lfangD(q));}',
    /* the bow sits on the collar: at the throat, a little way down the neck from the head, whichever way the neck leans */
    'vec3 bowOff(){vec3 n=normalize(headM*(J[1]-J[2]));vec3 f=vec3(1.,0.,0.)-n*n.x;f=normalize(f+vec3(0.,0.,1e-4));',
    '  return n*16.+f*13.-vec3(14.,-18.5,0.);}',
    'float bowD(vec3 q){q-=bowOff(); vec3 s=vec3(q.x,q.y,abs(q.z));',
    '  return min(ell(s-vec3(14.,-18.5,5.2),vec3(2.6,3.9,5.)),ell(q-vec3(14.8,-18.5,0.),vec3(3.,2.4,2.4)));}',
    'float paw(vec3 k){',
    '  float d=ell(k,vec3(6.2,4.,5.6));',
    '  vec3 s=vec3(k.x,k.y,abs(k.z));',
    '  float t=min(length(s-vec3(5.6,-1.3,1.45))-1.75,length(s-vec3(4.5,-1.5,4.1))-1.65);',
    '  return smin(d,t,.45);}',
    'float leg(vec3 p,int i){',
    '  vec3 a,b,c; float r,m;',
    '  if(i==0){a=J[3];b=J[4];c=J[5];r=10.5;m=3.9;} else if(i==1){a=J[6];b=J[7];c=J[8];r=10.5;m=3.9;}',
    '  else if(i==2){a=J[9];b=J[10];c=J[11];r=7.2;m=3.7;} else {a=J[12];b=J[13];c=J[14];r=7.2;m=3.7;}',
    '  float d=smin(cone(p,a,b,r,m),cone(p,b,c,m,3.1),.5);',
    '  return smin(d,paw((p-c-vec3(1.6,-.5,0.))/.84)*.84,1.6);}',
    'float tailD(vec3 p){',
    '  float d=1e3;',
    '  for(int i=0;i<8;i++){float k=float(i);',
    '    d=min(d,cone(p,J[15+i],J[16+i],6.6-k*.2,6.4-k*.2));}',
    '  return d;}',
    'float whisk(vec3 q){vec3 s=vec3(q.x,q.y,abs(q.z));',
    '  return min(cone(s,vec3(18.,-7.,8.),vec3(17.,-5.,31.),.45,.25),cone(s,vec3(18.,-10.,8.),vec3(16.,-12.,30.),.45,.25));}',
    'float torso(vec3 p){vec3 m=mix(J[0],J[1],.45)+vec3(0.,6.2+arch,0.);',
    '  float rh2=rh*.84, rw=rc*.62*(1.+waist), rc2=rc*.82;',
    '  float d=smin(cone(p,J[0],m,rh2,rw),cone(p,m,J[1],rw,rc2),7.);',
    '  d=smin(d,ell(p-J[1]-vec3(-2.,-0.6,0.),vec3(rc*.76,rc*.78,rc*.56)),6.);',
    '  d=smin(d,ell(p-mix(J[3],J[4],.22),vec3(9.5,11.,5.6)),6.);',
    '  d=smin(d,ell(p-mix(J[6],J[7],.22),vec3(9.5,11.,5.6)),6.);',
    '  d=smin(d,ell(p-mix(J[9],J[10],.12),vec3(6.5,10.,4.8)),5.);',
    '  return smin(d,ell(p-mix(J[12],J[13],.12),vec3(6.5,10.,4.8)),5.);}',
    'float map(vec3 p){',
    '  float d=torso(p);',
    '  d=smin(d,cone(p,J[1],J[2],rc*.62,9.),5.);',
    '  d=smin(d,leg(p,0),6.5);d=smin(d,leg(p,1),6.5);d=smin(d,leg(p,2),5.5);d=smin(d,leg(p,3),5.5);',
    '  d=smin(d,tailD(p),3.);',
    '  vec3 q=headM*(p-J[2]);',
    '  d=smin(d,headD(q)*.74,2.4);',
    /* a yawn: a mouth cut into the muzzle, and a lower jaw that drops away from it */
    '  if(yawn>.01){',
    '    d=smax(d,-ell(q-vec3(20.5,-13.8,0.),vec3(12.,7.2,7.4)*yawn+.01)*.74,2.2);',
    '    d=smin(d,jawD(q)*.74,3.);',
    '    d=min(d,ufangD(q)*.74);}',
    '  return min(min(d,bowD(q)*.74),whisk(q)*.74);}',
    'vec3 albedo(vec3 p){',
    '  vec3 black=vec3(.085,.075,.095), white=vec3(.97,.95,.94), pink=vec3(.92,.62,.66), purple=vec3(.78,.09,.11);',
    '  vec3 q=headM*(p-J[2]); float hd=headD(q)*.74;',
    '  if(yawn>.02){',
    '    float cv=ell(q-vec3(20.5,-13.8,0.),vec3(12.,7.2,7.4)*yawn+.01)*.74;',
    '    float jw=jawD(q)*.74;',
    '    float fg=ufangD(q)*.74;',
    '    if(fg<.5){bare=1.; return vec3(.98,.97,.93);}',
    '    if(jw<1.){',
    '      vec3 jq=jawP(q);',
    '      if(lfangD(q)*.74<.5){bare=1.; return vec3(.98,.97,.93);}',
    '      if(tongueD(q)*.74<.7){bare=1.; return mix(vec3(.84,.36,.45),vec3(.95,.58,.63),smoothstep(-12.6,-9.4,jq.y));}',
    '      if(cv<.5 && jq.y>-12.3){bare=1.; return vec3(.8,.34,.4);}}',
    '    if(jw<1.){bare=cv<.5?1.:0.; return cv<.5 ? mix(vec3(.9,.5,.54),vec3(.8,.34,.4),smoothstep(-.5,-3.,-cv)) : vec3(.97,.95,.94);}',
    '    if(cv<.9){bare=1.; return mix(vec3(.46,.14,.18),vec3(.68,.27,.32),smoothstep(0.,.9,cv));}}',
    '  if(whisk(q)<.25){bare=1.;return vec3(.9,.89,.92);}',
    '  if(bowD(q)<.5){float g=mod(floor(q.y/1.7),2.)+mod(floor(q.z/1.7),2.);return mix(vec3(.86,.83,.8),vec3(.42,.35,.4),g*.5);}',
    '  float bd=min(torso(p),cone(p,J[1],J[2],rc*.62,9.));',
    '  if(abs(hd-bd)<1.7 && hd<2. && (q.y<-5.||q.x<-6.)) return purple;',
    '  float wob=sin(p.x*.23+p.z*.17)*1.2+sin(p.y*.31-p.z*.21)*.9+(strand(p)-.5)*5.+(vn(p*.11)-.5)*9.;',
    '  if(hd<1.2 && hd<bd+1.){',
    '    vec3 s=vec3(q.x,q.y,abs(q.z));',
    '    if(q.y>15. && q.x>-1.6+(12.-q.y)*.08 && cone(vec3(0.,s.y,s.z),vec3(0.,12.,13.),vec3(0.,26.5,18.3),8.,.8)<0.) return mix(vec3(.72,.47,.47),vec3(.36,.22,.23),smoothstep(17.,28.,q.y));',
    '    if(q.x>8.){',
    '      vec2 e=vec2(s.z-9.4,q.y-.6-(s.z-9.4)*.14);',
    '      float r=length(e/vec2(5.5,4.1));',
    '      if(r<1.){',
    '        bare=1.;',
    '        if(happy>.5 || eye<.5){',
    '          float cy=happy>.5? 1.4-e.x*e.x*.13 : -1.2+e.x*e.x*.08;',
    '          return abs(e.y-cy)<.8 && abs(e.x)<5.4 ? vec3(.55,.48,.45) : black;}',
    '        if(r>.8||e.y>mix(-1.6,2.7,clamp((eye-.5)*2.,0.,1.))) return vec3(.04,.03,.04);',
    '        vec2 h=vec2((q.z>0.?q.z-9.4:q.z+9.4),q.y-.6);',
    '        if(length(h-vec2(1.7,1.4))<1.) return vec3(1.);',
    '        if(length(e/vec2(1.35,3.3))<1.) return vec3(.05,.04,.05);',
    '        return mix(vec3(.38,.44,.17),vec3(.7,.65,.27),smoothstep(.25,.85,r))*(.9+.2*vn(q*1.4));}',
    '      float nt=(q.y+7.6)/4.4;',
    '      if(q.x>21. && nt>0. && nt<1. && s.z<.5+3.3*sqrt(nt)){bare=1.;',
    '        vec3 nc=mix(vec3(.17,.1,.11),vec3(.72,.45,.47),smoothstep(.5,.82,nt+(vn(q*1.6)-.5)*.35));',
    '        if(length((vec2(s.z,q.y)-vec2(2.2,-4.9))*vec2(1.,1.5))<1.) nc=vec3(.07,.04,.05);',
    '        return nc;}',
        '      if(q.x>19.&&q.y<-7.&&q.y>-13.){',
    '        float m=abs(q.y-(-9.6-sin(clamp(s.z/4.6,0.,1.)*3.1416)*.7));',
    '        if((m<.45&&s.z<4.6)||(s.z<.5&&q.y>-9.8&&q.y<-7.)) return vec3(.35,.2,.24);}',
    '    }',
    '    float wide=mix(15.,2.3,smoothstep(-9.,7.,q.y))-smoothstep(9.,19.,q.y)*1.1;',
    '    bool wht=(q.x>5. && s.z<wide+wob*.5 && q.y<17.) || q.y<-12.+wob;',
    '    vec3 col=wht?white:black;',
    '    if(wht && q.x>15.) col=mix(col,vec3(.93,.7,.72),.8*(1.-smoothstep(.45,1.,length(vec2(q.z/4.,(q.y+.5)/8.)))));',
    '    if(q.x>17. && s.z>4. && s.z<11. && q.y<-6.6 && q.y>-11.4 && length(fract(vec2(s.z+q.y*.35,q.y)/vec2(2.1,1.9))-.5)<.2) col*=.62;',
    '    return col;}',
    '  for(int i=0;i<4;i++){',
    '    vec3 c=i==0?J[5]:i==1?J[8]:i==2?J[11]:J[14];',
    '    vec3 k=(p-c-vec3(1.6,-.5,0.))/.84;',
    '    if(length(k)<7.4){',
    '      if(i==0 && beans>.5){',
    '        vec3 rt=normalize(cross(vec3(0.,1.,0.),view)), up=cross(view,rt);',
    '        vec2 b=vec2(dot(k,rt),dot(k,up))*1.3;',
    '        if(length((b-vec2(0.,-1.4))/vec2(3.2,2.5))<1.) return vec3(.45,.3,.32);',
    '        if(length(b-vec2(-4.,1.2))<1.35||length(b-vec2(-1.5,2.7))<1.35||length(b-vec2(1.5,2.7))<1.35||length(b-vec2(4.,1.2))<1.35) return pink;}',
    '      vec3 s=vec3(k.x,k.y,abs(k.z));',
    '      if(k.x>3.6 && k.y<1.6 && (s.z<.38 || abs(s.z-2.9)<.38)){bare=1.;return vec3(.62,.54,.57);}',
    '      pawk=1.; return white;}}',
    '  float td=tailD(p);',
    '  if(td<1.2 && td<bd) return black;',
    '  vec3 ab=J[1]-J[0]; float u=dot(p-J[0],ab)/max(dot(ab,ab),.001);',
    '  float hgt=p.y-mix(J[0].y,J[1].y,clamp(u,0.,1.))+wob*1.8; float uu=u+wob*.035;',
    '  float fa=min(cone(p,J[9],J[10],7.2,3.7),cone(p,J[12],J[13],7.2,3.7));',
    '  if(length(p-mix(J[9],J[10],.18))+wob*.8+(strand(p*1.2)-.5)*4.<10.5 && p.z>J[9].z-1.5+wob*.9+(strand(p)-.5)*3.) return black;',
    '  if(fa<1. && fa<bd) return white;',
    '  float ha=min(cone(p,J[3],J[4],10.5,3.9),cone(p,J[6],J[7],10.5,3.9));',
    '  if(ha<1. && ha<bd+wob*.7-1.5) return (uu<.16 && hgt>-2.)?black:white;',
    '  if(uu<.84 && hgt>-3.){',
    '    if(vn(p*.085+3.)+(strand(p)-.5)*.45>.76 && hgt<11.) return white;',
    '    return mix(black,vec3(.42,.4,.41),smoothstep(.58,.82,vn(p*.16))*smoothstep(.35,.7,strand(p*1.5)));}',
    '  if(uu<.2 && hgt>-9.) return black;',
    '  return white;}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/res*vec2(190.,140.)-vec2(95.,12.);',
    '  float tilt=.13;',
    '  vec3 rd=vec3(0.,-sin(tilt),-cos(tilt));',
    '  vec3 ro=vec3(uv.x, uv.y*cos(tilt), -uv.y*sin(tilt))-rd*200.;',
    '  float cs=cos(yaw), sn=sin(yaw);',
    '  mat3 R=mat3(cs,0.,-sn, 0.,1.,0., sn,0.,cs);',
    '  vec3 o=R*ro, d=R*rd;',
    '  float t=110., best=1e3, bt=0.; bool hitf=false;',
    '  for(int i=0;i<64;i++){',
    '    float h=map(o+d*t);',
    '    if(h<best){best=h;bt=t;}',
    '    if(h<.12){hitf=true;break;}',
    '    t+=h*.85; if(t>300.) break;}',
    '  float aa=190./res.x;',
    '  float cover=hitf?1.:1.-smoothstep(0.,aa*1.2,best);',
    '  float fz=!hitf && best<4. && tailD(o+d*bt)<4.5 ? 3. : 1.1;',
    '  if(!hitf && best<fz){',
    '    vec3 pf=o+d*bt;',
    '    if(min(min(length(pf-J[5]),length(pf-J[8])),min(length(pf-J[11]),length(pf-J[14])))<11.) fz=.8;',
    '    if(whisk(headM*(pf-J[2]))*.74>2.) cover=max(cover,(1.-best/fz)*smoothstep(.3,.75,strand(pf*1.7))*.6);}',
    '  float gt=-ro.y/rd.y; vec3 g=ro+rd*gt; vec3 gw=R*g;',
    '  float sh=.3*exp(-dot(gw.xz/vec2(38.,24.),gw.xz/vec2(38.,24.))*1.6);',
    '  vec4 outc=vec4(vec3(.13,.1,.2)*sh,sh);',
    '  if(cover>0.){',
    '    vec3 p=o+d*(hitf?t:bt); vec2 e=vec2(.35,-.35);',
    '    vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));',
    '    view=-d; bare=0.; pawk=0.; vec3 off=vec3(.28,.22,.24); vec3 base=(albedo(p+off*.6)+albedo(p-off*.6))*.5;',
    '    float st=(strand(p)-.5)*(1.-.6*min(pawk,1.));',
    '    vec3 wn=vec3(cs*n.x-sn*n.z,n.y,sn*n.x+cs*n.z);',
    '    float dif=clamp(dot(wn,normalize(vec3(-.45,.75,.55))),0.,1.);',
    '    float amb=.55+.25*wn.y;',
    '    float ao=clamp(.35+map(p+n*6.)/6.*.65,0.,1.);',
    '    float rim=pow(1.-clamp(dot(n,-d),0.,1.),2.6);',
        '    vec3 col=base*(amb*ao+dif*.62)+vec3(.5,.46,.62)*rim*.4;',
    '    if(bare<.5){ col*=1.+st*.34; col+=vec3(.075,.068,.07)*st*(.6+dif)+vec3(.09,.085,.1)*pow(rim,.8)*smoothstep(-.1,.4,st); }',
    '    vec3 hv=normalize(vec3(-.45,.75,.55)-rd);',
    '    col+=pow(clamp(dot(wn,hv),0.,1.),22.)*(.05+bare*.12);',
    '    if(!hitf && best>aa) col=base*(amb+dif*.5)*.7;',
    '    outc=vec4(col,1.)*cover+outc*(1.-cover);}',
    '  gl_FragColor=outc;}'
  ].join('\n');

  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  var U = {}; ['res', 'yaw', 'eye', 'happy', 'rh', 'rc', 'beans', 'yawn', 'arch', 'waist', 'J', 'headM'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });

  /* ---------- poses (x forward, y up, z side; ground y = 0) ---------- */
  function leg(a, b, c) { return [a, b, c]; }
  function smooth(pts) {
    if (pts.length === 9) return pts;
    var out = [], n = pts.length - 1;
    for (var i = 0; i < 9; i++) {
      var u = i / 8 * n, k = Math.min(n - 1, Math.floor(u)), t = u - k;
      var a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(n, k + 2)];
      out.push([0, 1, 2].map(function (j) {
        return 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      }));
    }
    return out;
  }
  /* short crooked tail: hangs from the rump and kinks at the end */
  function crook(x, y, sway) {
    return [[0, 0, 0], [-5.5, 1.5, 1], [-10, -1, 2], [-12.5, -6, 3], [-12, -12, 3], [-9, -16, 1], [-8, -20, -1], [-10.5, -23, 0], [-14, -22.5, 1]]
      .map(function (p, i) { return [x + p[0], y + p[1], p[2] + sway * i * i / 64]; });
  }
  function crookUp(x, y) {
    return [[0, 0], [-4, 4], [-7.5, 8.5], [-8.5, 14], [-7, 19], [-4, 22], [-4.5, 26], [-8.5, 27.5], [-11.5, 25]]
      .map(function (p) { return [x + p[0], y + p[1], 1]; });
  }
  function mirror(p) { return [p[0], p[1], -p[2]]; }
  function pose(hip, rh, chest, rc, head, legs, tail, more) {
    var o = { hip: hip, rh: rh, chest: chest, rc: rc, head: head, legs: legs, tail: smooth(tail), pitch: 0, roll: 0, eye: 1, beans: 0, yawn: 0 };
    for (var k in more) o[k] = more[k];
    return o;
  }
  /* lengthen the back: move the hips, hind legs and tail rearward. wrap = tail or paw curls to the front */
  function longer(o, len, wrap) {
    function mv(p, k) { return [p[0] - len * k + len * 0.4, p[1], p[2]]; }
    o.hip = mv(o.hip, 1); o.chest = mv(o.chest, 0); o.head = mv(o.head, 0);
    o.legs = o.legs.map(function (l, i) { return l.map(function (p, j) { return mv(p, i < 2 ? (wrap && i === 0 ? 1 - j / 2 : 1) : 0); }); });
    o.tail = o.tail.map(function (p, i) { return mv(p, wrap ? 1 - i / 4 : 1); });
    o.rh *= 0.94; o.rc *= 0.95; return o;
  }
  /* Walk: a four-beat lateral gait (hind left, fore left, hind right, fore right). Each paw is on the
     ground for 3/4 of the cycle, so exactly one is in the air at a time and three always carry the cat.
     The legs are driven by distance travelled, not by time: a planted paw moves back under the body at
     exactly the speed the body moves forward, so it never slides, at any speed. At phase 0 (and every
     whole cycle) all four paws are down, which is where every walk starts and stops. */
  var SPEED = 44, CYCLE = 1.5, DUTY = 0.75, STRIDE = SPEED * CYCLE * DUTY, LIFT = 9;
  /* two bones of equal length from a hip to a paw; bend = -1 puts the middle joint behind the line */
  function reach(hip, paw, len, bend, k) {
    var dx = paw[0] - hip[0], dy = paw[1] - hip[1], d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy)), m = Math.min(d, len * 1.99);
    var h = Math.sqrt(Math.max(0, len * len - m * m / 4)) * k * bend;
    return [hip[0] + dx / 2 - dy / d * h, hip[1] + dy / 2 + dx / d * h, (hip[2] + paw[2]) / 2];
  }
  function poses_walk(t) {
    var ph = (t / CYCLE) % 1, a = ph * TAU;
    var bob = Math.sin(a * 2 + 0.5) * 0.9, sw = Math.sin(a - 0.3);
    function step(off, base, z) {
      var p = (ph + off) % 1;
      if (p < DUTY) return [base + STRIDE / 2 - STRIDE * p / DUTY, 3.6, z];
      var u = (p - DUTY) / (1 - DUTY), e = u * u * (3 - 2 * u);
      /* the paw leaves the ground fast, travels forward, and settles on the way down */
      return [base - STRIDE / 2 + STRIDE * e, 3.6 + LIFT * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 1.3), z];
    }
    function hind(off, z) { var hip = [-22, 45 + bob, z * 0.9], p = step(off, -24, z); return leg(hip, reach(hip, p, 25, -1, 0.5), p); }
    function fore(off, z) { var hip = [23, 45 - bob * 0.5, z * 0.9], p = step(off, 26, z); return leg(hip, reach(hip, p, 25, -1, 0.3), p); }
    return pose([-22, 50 + bob, sw * 1.5], 18.5, [19, 49 - bob * 0.5, -sw * 1.2], 19.5, [46, 67 + bob * 0.5, -sw * 0.4],
      [hind(0, 8), hind(0.5, -8), fore(0.25, 7.5), fore(0.75, -7.5)],
      crook(-38, 59 + bob, Math.sin(a - 1.3) * 5), {});
  }
  function pair(h, f) { return [h, [mirror(h[0]), mirror(h[1]), mirror(h[2])], f, [mirror(f[0]), mirror(f[1]), mirror(f[2])]]; }
  /* Run: a rotary gallop, like a real cat's. Each stride has two moments in the air: stretched out (the hind
     legs trailing behind after the push-off, the fore legs reaching ahead, the back at its longest) and gathered
     (the back arched, the hind legs swung up under the body to land ahead of the fore paws). The hind paws are on
     the ground for 30% of the stride and the fore paws for 24%, and the two paws of a pair land about a fifth
     of a stride apart, so left and right alternate. As in the walk, a paw on the ground moves back at
     exactly the speed the body moves forward, so nothing slides. */
  var SPEED_R = 235, CYCLE_R = 0.42, DUTY_H = 0.19, DUTY_F = 0.19;
  function poses_run(t) {
    var ph = (t / CYCLE_R) % 1, a = ph * TAU;
    function bump(c, w) { var d = Math.abs(((ph - c + 1.5) % 1) - 0.5); return d < w ? 0.5 + 0.5 * Math.cos(Math.PI * d / w) : 0; }
    /* extended suspension: all four paws in the air, the fore legs straight ahead, the hind legs kicked straight
       back, the spine flat and as long as it gets, the body at its highest. Gathered: the back arched, the legs under it. */
    var ext = bump(0.34, 0.1), air = bump(0.34, 0.09), gath = bump(0.84, 0.12), gair = bump(0.84, 0.07);
    /* the body bobs smoothly twice a stride on legs that start bent (a crouch) and straighten as it rises, so the bounce
       has room and no planted leg is ever pulled straight */
    /* the bounce is one smooth wave at twice the stride rate: it peaks in the extended suspension (higher) and again in the
       gathered one (lower) and comes right down between them, so the body is always rising or falling, never hanging
       flat and then hopping */
    function bounce(q) { return 9 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (q - 0.34))) + 2.5 * Math.cos(TAU * (q - 0.34)); }
    var BASE = 40, lift = bounce(ph), SH = SPEED_R * CYCLE_R * DUTY_H, SF = SPEED_R * CYCLE_R * DUTY_F;
    function foot(off, duty, S, base, L, z, early, hindLeg) {
      var p = (ph + off) % 1;
      if (p < duty) return [base + S / 2 - S * p / duty, 3.6, z];
      /* the paw leaves the ground still moving back at the speed of the ground and lands moving back at that speed again
         (the cubic term), so it never jerks or slaps down */
      var u = (p - duty) / (1 - duty), e = u * u * (3 - 2 * u), x = base - S / 2 + S * e - SPEED_R * CYCLE_R * (1 - duty) * u * (1 - u) * (1 - 2 * u), y = 3.6 + L * Math.pow(Math.sin(Math.PI * u), 2);
      /* a hind paw kicks back and up as it leaves the ground; a fore paw reaches forward and up before it lands (both fade to nothing at the ends, so there is no jump) */
      if (hindLeg && u < 0.3) { var k = Math.pow(Math.sin(Math.PI * u / 0.3), 2); x -= 30 * k; y += 10 * k; }
      if (!hindLeg && u > 0.7) { var k2 = Math.pow(Math.sin(Math.PI * (u - 0.7) / 0.3), 2); x += 14 * k2; y += 10 * k2; }
      /* at the extended moment every paw is clear of the ground (the stance paws have left it or not yet reached it) */
      /* these in-the-air lifts fade to nothing at the moment a paw leaves or meets the ground, so nothing jumps */
      var env = clamp(u / 0.12, 0, 1) * clamp((1 - u) / 0.12, 0, 1); env = env * env * (3 - 2 * env);
      y += 9 * air * env;
      /* and the hind legs are thrown out straight behind it, level with the hips */
      if (hindLeg) { x -= 22 * air * env; y += 20 * air * env; }
      /* and in the gathered moment the paws are clear of the ground again, tucked in under the body */
      y += 11 * gair * env; x += (hindLeg ? 7 : -5) * gair * env;
      return [x, y, z];
    }
    var hy = BASE + lift + 2 * gath, cy = BASE + lift - 2 * gath;
    var hx = -22 - 6 * ext + 5 * gath, cx = 23 + 4 * ext - 3 * gath;
    /* how hard each paw is bearing down (0 in the air, 1 mid-stance) */
    function stance(off, duty) { var q = (ph + off) % 1; return q < duty ? Math.sin(Math.PI * q / duty) : 0; }
    var sA = stance(0.135, DUTY_H), sB = stance(0.885, DUTY_H), fA = stance(0.635, DUTY_F), fB = stance(0.385, DUTY_F);
    /* see-saw: the chest dips as the fore paws catch the ground and lifts as the hind paws drive */
    cy += 1.5 * Math.max(sA, sB) - 3.5 * Math.max(fA, fB);
    /* the pelvis twists with the two hind landings, which are a beat apart: one hip is pushed forward and down, the other back and up */
    var twist = sB - sA;
    /* a leg can only reach as far as its two bones: a target beyond about 45 units is brought in gently (no hard stop, so
       nothing snaps) and never past 49, so the leg is never drawn pulled longer than it is */
    function fit(hip, p) {
      var dx = p[0] - hip[0], dy = p[1] - hip[1], d = Math.sqrt(dx * dx + dy * dy), L0 = 45;
      if (d <= L0) return p;
      var d2 = L0 + 4 * (1 - Math.exp(-(d - L0) / 4)), k = d2 / d;
      return [hip[0] + dx * k, hip[1] + dy * k, p[2]];
    }
    function hind(off, z) { var k = z > 0 ? 1 : -1, hip = [hx + 1.6 * twist * k, hy - 0.8 * twist * k, z * 0.9], p = fit(hip, foot(off, DUTY_H, SH, -22, 10, z, 1, true)); return leg(hip, reach(hip, p, 25, -1, 0.95 * (1 - 0.9 * ext)), p); }
    /* floating shoulder blade: the shoulder is not fixed to the ribcage, it slides forward and up along it as its leg reaches forward */
    function fore(off, z) {
      var p = foot(off, DUTY_F, SF, 35, 11, z, 0.7, false), fwd = clamp((p[0] - (cx + 10)) / 22, -1, 1);
      var hip = [cx + 3.5 * fwd, cy + 2.5 * Math.max(0, fwd), z * 0.9];
      return leg(hip, reach(hip, p, 25, -1, 0.7 * (1 - 0.85 * ext)), p);
    }
    var tail = [[0, 0, 0], [-6, 1.5, 0], [-12, 2.5, 0.5], [-18, 3.5 + gath * 2, 1], [-24, 4.5 + gath * 3.5, 1.5], [-29, 5 + gath * 5, 1 + Math.sin(a - 0.9) * 2]]
      .map(function (q) { return [hx - 14 + q[0], hy + 6 + q[1] * (1 - 0.6 * ext), q[2]]; });
    /* the body follows the gait: stretched out in the extended moment it is long, slim and slightly hollow-backed; gathered,
       the back arches into a hump and the trunk is shorter and fuller (the ribs and flanks bunch up) */
    var bE = bump(0.34, 0.2), bG = bump(0.84, 0.2), full = 1 + 0.07 * bG - 0.065 * bE;
    return pose([hx, hy, 0], 17.5 * full, [cx - 4, cy, 0], 18.5 * full, [51 + 5 * ext, BASE + 12 + lift - 2 * ext - 1.5 * gath, 0],
      [hind(0.135, 8), hind(0.885, -8), fore(0.635, 7.5), fore(0.385, -7.5)], tail, { arch: 10 * bG - 2 * bE, waist: 0.1 * bG - 0.11 * bE });
  }
  /* braking: the weight goes back onto the haunches, the front legs reach forward and are planted straight to take the
     speed, the hind legs are tucked under, the head comes up and the tail drops */
  function poses_brake(t) {
    var hip = [-20, 37, 0], ch = [25, 47, 0];
    function fl(z) { var h = [ch[0] - 2, ch[1] - 2, z * 0.9], p = [ch[0] + 15, 3.6, z]; return leg(h, reach(h, p, 25, -1, 0.25), p); }
    function hl(z) { var h = [hip[0] + 2, hip[1] - 2, z * 0.9], p = [hip[0] + 10, 3.6, z]; return leg(h, reach(h, p, 25, -1, 0.95), p); }
    var tail = [[0, 0, 0], [-6, -0.5, 0], [-12, -3, 0.5], [-17, -7, 1], [-21, -12, 1.5], [-24, -17, 1 + Math.sin(t * 6) * 0.6]]
      .map(function (q) { return [hip[0] - 14 + q[0], hip[1] + 4 + q[1], q[2]]; });
    return pose(hip, 17.5, ch, 18.5, [52, 63, 0], [hl(8), hl(-8), fl(7.5), fl(-7.5)], tail, {});
  }
  var poses = {
    /* it runs with the walk's machinery (distance-driven, turns first, whole strides) but a gallop gait */
    walk: function (t) {
      if (!running) return poses_walk(t);
      function ss(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
      /* the gallop fades in over the first half stride and out over the last, from and to standing on all four paws */
      /* it comes out of the walking-pace turn (the paws stepped round, frozen where the turn ended) into the gallop, and
         settles from the gallop to standing on all four paws */
      var rem = walkN - walkPh;   /* strides still to go */
      var p = mix(poses_walk(turnG * CYCLE), poses_run(t), ss(walkPh / 0.5));
      /* the last stride and a half: it brakes (leaning back, front legs planted), then rocks forward onto all four paws */
      p = mix(p, poses_brake(t), ss((1.3 - rem) / 1.0));
      return mix(p, poses_walk(0), ss((0.3 - rem) / 0.3));
    },
    sit: function (t) {
      var br = Math.sin(t * 2.1) * 0.6, w = Math.sin(t * 2.4), w2 = Math.sin(t * 2.4 - 1);
      return pose([-18, 17, 0], 19, [6, 47.5 + br, 0], 16.5, [18, 74 + br, 0],
        pair(leg([-17, 22, 12], [6, 17, 15], [6, 3.6, 14]), leg([11, 40.5, 7.5], [14, 21, 7.5], [15, 3.6, 7.5])),
        [[-32, 12, 3], [-38, 8, 9], [-38, 6.5, 16], [-33, 6.5 + Math.max(0, w) * 3, 20], [-28 + w2 * 2, 6.5 + Math.max(0, w2) * 6, 17]],
        { roll: Math.sin(t * 0.6) * 0.05, eye: (t % 3.6) > 3.45 ? 0 : 1 });
    },
    scratch: function (t) {
      var p = poses.sit(t), k = Math.sin(t * TAU * 5);
      p.head = [17, 70 + k * 0.9, 4]; p.roll = 0.42 + k * 0.05; p.eye = 0; p.happy = 1;
      p.legs[0] = leg([-15, 27, 13], [10 + k, 36 + k, 27], [14 + k * 2.5, 63 + k * 5, 18]);
      p.tail = smooth([[-32, 12, 3], [-38, 8, 8], [-40, 6.5, 15], [-37, 6.5, 20], [-42, 7 + k, 23]]);
      return p;
    },
    stretch: function (t) {
      var u = Math.sin(Math.min(1, t / 2.2) * Math.PI);
      return pose([-26, 50, 0], 16, [15, 29 - u * 4, 0], 17, [42, 44 - u * 2, 0],
        pair(leg([-26, 45, 9], [-35, 22, 9], [-27, 3.6, 9]), leg([19, 24, 8], [34, 8, 8], [54, 3.6, 8])),
        crookUp(-38, 57), { eye: 0, pitch: -0.18 * u });
    },
    /* lying on its front, it opens its mouth wide with the eyes squeezed shut and its head tipped back, then
       closes up again with heavy eyelids, ready to drop off */
    yawn: function (t) {
      /* smootherstep: no jerk at either end, so the mouth opens and closes in one long easy motion */
      function ss(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); }
      var p = poses.lie(t), g = ss(0.1, 2.1, t) * (1 - ss(3.3, 5.0, t));
      p.yawn = g; p.pitch = 0.55 * g; p.head = [p.head[0] - 2 * g, p.head[1] + 4 * g + Math.sin(t * 17) * 0.2 * g * g * g, p.head[2]];
      p.eye = t < 3.4 ? 1 - ss(0.1, 0.9, t) : 0.62 * ss(3.4, 5.0, t);
      return p;
    },
    sleep: function (t) {
      var b = Math.sin(t * 1.6);
      var h = leg([-18, 16, 12], [4, 16, 24], [30, 11 + b * 0.3, 23]), h2 = leg([-18, 13, -12], [-2, 8, -17], [3, 3.6, -13]);
      var f = leg([12, 12, 9], [23, 6, 8], [31, 3.6, 2]);
      return pose([-18, 16 + b * 0.7, 0], 19 + b * 0.9, [11, 16 + b * 0.5, 0], 17.5 + b * 0.6, [32, 21 + b * 0.4, 5],
        [h, h2, f, [mirror(f[0]), mirror(f[1]), mirror(f[2])]],
        [[-33, 12, 4], [-39, 8, 11], [-38, 6.5, 19], [-32, 6.5, 23], [-28, 6.5 + Math.max(0, Math.sin(t * 0.8)) * 2, 20]],
        { eye: 0, pitch: -0.22, roll: 0.34, beans: 1 });
    },
    lie: function (t) {
      var br = Math.sin(t * 2) * 0.5, tw = Math.sin(t * 1.7);
      return pose([-27, 16.5, 0], 18 + br * 0.4, [11, 18.5 + br, 0], 18, [30.5, 44.5 + br, 0],
        pair(leg([-24, 16, 12], [-3, 10, 19], [-5, 3.6, 15]), leg([14, 15, 8], [29, 6, 10], [49, 3.6, 8])),
        [[-42, 12, 3], [-48, 8, 8], [-49, 6.5, 15], [-44, 6.5, 19], [-39 + tw, 6.5 + Math.max(0, tw) * 4, 17]],
        { eye: (t % 4.4) > 4.1 ? 0 : 1 });
    }
  };
  /* lying down the back is as long as when walking: `longer` moves the hips, hind legs and tail back */
  var lie0 = poses.lie;
  poses.lie = function (t) { return longer(lie0(t), 7, false); };
  function mix(a, b, k) {
    if (typeof a === 'number') return a + (b - a) * k;
    if (Array.isArray(a)) return a.map(function (v, i) { return mix(v, b[i], k); });
    /* every setting of either pose is blended, a missing one counting as 0 (so a setting only one of them has, such as the
       back arch of a run, fades in and out and is never lost when it is blended with a pose that doesn't have it) */
    var o = {}; for (var n in b) o[n] = mix(a[n] === undefined ? 0 : a[n], b[n], k);
    for (var m in a) if (b[m] === undefined) o[m] = mix(a[m], 0, k);
    return o;
  }

  /* ---------- behaviour ---------- */
  var script = ['lie', 'sit', 'scratch', 'sit', 'walk', 'lie', 'run', 'sit', 'stretch', 'yawn', 'sleep'];
  var length = { lie: 8, sit: 4, scratch: 2.6, stretch: 2.4, yawn: 5.6, sleep: 40 };
  var first = roam ? 'lie' : 'sit', state = first, step = 0, since = 0, clock = 0, from = null, current = null;
  var x = 0, target = 0, dir = -1, yaw = (roam ? 163 : 68) * DEG, hyaw = 90 * DEG, hpitch = 0, pet = 0, paused = false, last = 0, raf = 0;
  var mouse = null, mouseAt = -9, walkPh = 0, walkN = 0, moved = 0, zA = 0, running = false, keepYaw = null, blend = 0.7, yawV = 0, yawStart = 0, turn0 = 1, turnCyc = 0, gait = 0, turnG = 0, arrivedAt = -1;
  function half() { return 74 * scale; }
  function width() { return box.clientWidth || W; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function spd() { return running ? SPEED_R : SPEED; }
  function cyc() { return running ? CYCLE_R : CYCLE; }
  function go(name) {
    running = name === 'run'; if (running) name = 'walk';   /* a run is a walk with a gallop gait */
    state = name; since = 0; from = current; keepYaw = null; blend = name === 'sleep' ? 2.6 : 0.7;   /* it drifts off slowly */
    if (name === 'walk') {
      var lo = half(), hi = Math.max(lo, width() - half()), cd = spd() * cyc() * scale;
      /* it sets off the way it is already facing, so it just stands up; it only turns round (after it is
         on its feet) when there is not room for a couple of strides that way */
      var facing = yaw > Math.PI / 2 ? -1 : 1, roomFacing = (facing < 0 ? x - lo : hi - x) / cd;
      dir = roomFacing >= 2 ? facing : -facing;
      var left = dir < 0;
      /* a whole number of strides, so the walk ends with all four paws down */
      var room = (left ? x - lo : hi - x) / cd; yawStart = yaw;
      walkN = Math.max(0, Math.floor(room * (0.6 + 0.4 * Math.random())));
      target = x + dir * walkN * cd; walkPh = 0; moved = 0; gait = 0; arrivedAt = -1;
      /* a big turn is made with steps (one whole stride cycle), a small one just with a shift of weight */
      turn0 = Math.max(0.01, Math.abs((dir > 0 ? 5 : 175) * DEG - yaw)); turnCyc = turn0 > 0.7 ? 1 : 0;
    }
  }
  function next() { step = (step + 1) % script.length; go(script[step]); }
  var rest = { sit: 68, scratch: 58, stretch: 22, yawn: 22, sleep: 34, lie: 163 };
  function tick(dt) {
    clock += dt; since += dt; pet = Math.max(0, pet - dt);
    zA += ((state === 'sleep' && since > 1.2 ? 1 : 0) - zA) * Math.min(1, dt * 2.5);
    var p = poses[state](state === 'walk' ? gait * cyc() : state === 'sit' || state === 'lie' || state === 'sleep' || state === 'scratch' ? clock : since);
    if (p.happy === undefined) p.happy = 0;
    if (from && since < blend) { var k = since / blend; p = mix(from, p, k * k * (3 - 2 * k)); }
    current = p;
    var want = (state === 'walk' ? (dir > 0 ? 5 : 175) : rest[state]) * DEG;
    /* a big turn waits until it has finished standing up */
    var holding = state === 'walk' && turnCyc && since < (running ? 0.4 : 0.8);
    if (holding) want = yawStart;
    if (keepYaw !== null) want = keepYaw;
    /* turning speeds up and slows down smoothly, like a spring, instead of at one fixed rate */
    var turnK = running ? 36 : 22, turnMax = running ? 5.5 : 3.2;   /* a runner turns round faster */
    yawV = clamp(yawV + ((want - yaw) * turnK - yawV * 2 * Math.sqrt(turnK) * 0.98) * dt, -turnMax, turnMax); yaw += yawV * dt;
    if (state === 'walk') {
      /* it turns on the spot first (paws still), then sets off */
      var turning = Math.abs(want - yaw) >= (running ? 0.6 : 0.05);   /* a runner sets off while it is still coming round, as a cat does in a curve */
      if (turning || since <= 0.3) { gait = turnCyc * clamp(1 - Math.abs(want - yaw) / turn0, 0, 1); turnG = gait; }   /* the paws step round with the body */
      if (!turning && !holding && since > 0.3) {
        moved += dt;
        var cd = spd() * cyc() * scale, left = Math.abs(target - x);
        var ease = function (u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
        /* eases in over the first stride and slows down over the last, never quite stopping before it arrives */
        var v = spd() * scale * clamp(Math.min(ease(moved / 0.8), 0.15 + left / ((running ? 1.5 : 0.45) * cd)), 0.12, 1);
        var d = Math.min(left, v * dt);
        x += dir * d; walkPh += d / cd; gait = (running ? 0 : turnCyc) + walkPh;
        if (left - d < 0.01) {
          x = target; walkPh = walkN; gait = (running ? 0 : turnCyc) + walkN;
          if (running) { if (arrivedAt < 0) arrivedAt = since; if (since - arrivedAt > 0.5) next(); }   /* a runner stands a moment to get its breath */
          else next();
        }
      }
    } else if (roam && since > length[state] && !pet) next();
    var hw = (state === 'lie' ? 114 + Math.sin(clock * 0.5) * 16 : 90) * DEG, hp = 0;
    if (state === 'walk') hw = want + (90 * DEG - want) * 0.12;
    if (state === 'sleep') { hw = yaw + 8 * DEG; }
    else if (state === 'yawn') { hw = yaw + 16 * DEG; }
    else if (mouse && clock - mouseAt < 4 && state !== 'scratch' && state !== 'walk') {
      var r = cv.getBoundingClientRect();
      hw = (90 - clamp((mouse[0] - (r.left + r.width / 2)) / 7, -60, 60)) * DEG;
      hp = clamp((r.top + r.height * 0.4 - mouse[1]) / 260, -0.35, 0.4);
    }
    if (keepYaw !== null) hw = yaw + 8 * DEG;
    if (state === 'walk') hp = running ? -0.04 + Math.sin(walkPh * TAU * 2 + 0.4) * 0.015 : -0.03 + Math.sin(walkPh * TAU * 2 + 0.9) * 0.03;
    hw = yaw + clamp(hw - yaw, -72 * DEG, 72 * DEG);
    hyaw += (hw - hyaw) * Math.min(1, dt * (blend > 1 && since < blend ? 2.2 : 7)); hpitch += (hp - hpitch) * Math.min(1, dt * 7);
  }
  function render() {
    var p = current, J = [p.hip, p.chest, p.head];
    p.legs.forEach(function (l) { J.push(l[0], l[1], l[2]); });
    J = J.concat(p.tail); while (J.length < 24) J.push([0, 0, 0]);
    var rel = hyaw - yaw, pt = p.pitch + (state === 'sleep' ? 0 : hpitch), rl = p.roll + (pet ? Math.sin(clock * 5) * 0.14 : 0);
    var cy = Math.cos(rel), sy = Math.sin(rel), cp = Math.cos(pt), sp = Math.sin(pt), cr = Math.cos(rl), sr = Math.sin(rl);
    /* world-to-head: rows are the head's forward, up and side axes */
    var f = [cy * cp, sp, sy * cp], u0 = [-cy * sp, cp, -sy * sp], s0 = [-sy, 0, cy];
    var u = [0, 1, 2].map(function (i) { return u0[i] * cr + s0[i] * sr; }), s = [0, 1, 2].map(function (i) { return s0[i] * cr - u0[i] * sr; });
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.res, cv.width, cv.height); gl.uniform1f(U.yaw, yaw);
    gl.uniform1f(U.eye, p.eye); gl.uniform1f(U.happy, pet ? 1 : p.happy);
    gl.uniform1f(U.beans, p.beans); gl.uniform1f(U.yawn, p.yawn || 0); gl.uniform1f(U.arch, p.arch || 0); gl.uniform1f(U.waist, p.waist || 0); gl.uniform1f(U.rh, p.rh); gl.uniform1f(U.rc, p.rc);
    gl.uniform3fv(U.J, new Float32Array([].concat.apply([], J)));
    gl.uniformMatrix3fv(U.headM, false, new Float32Array([f[0], u[0], s[0], f[1], u[1], s[1], f[2], u[2], s[2]].map(function (v) { return v / 0.74; })));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    var left = x - W * scale / 2;
    cv.style.transform = 'translateX(' + left + 'px)';
    hit.style.transform = 'translateX(' + (x - 50 * scale) + 'px)';
    if (zs.length) {
      /* where the head is on screen: the pose is turned by yaw, the camera looks along the side */
      var hx = x + (Math.cos(yaw) * p.head[0] - Math.sin(yaw) * p.head[2]) * scale, hy = p.head[1] * scale;
      zs.forEach(function (zn, i) {
        var u = (clock * 0.3 + i / 3) % 1, sz = 0.55 + u * 0.75;
        zn.style.opacity = (zA * Math.min(1, u * 6) * (1 - u) * 0.85).toFixed(3);
        zn.style.transform = 'translate(' + (hx + (6 + u * 24 + Math.sin(u * 9 + i) * 3) * scale).toFixed(1) + 'px,' + (-(hy + (8 + u * 36) * scale)).toFixed(1) + 'px) scale(' + sz.toFixed(3) + ')';
      });
    }
  }
  function frame(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    if (!paused) { tick(dt); render(); }
    raf = requestAnimationFrame(frame);
  }
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function place() { x = roam ? clamp(x || width() - half() - 40, half(), Math.max(half(), width() - half())) : width() / 2; }
  function start() {
    cancelAnimationFrame(raf); last = 0; place(); state = first; step = 0; since = 0; from = null; current = poses[first](0); current.happy = 0; render();
    if (!rm.matches && !opts.manual) raf = requestAnimationFrame(frame);
  }
  function onMove(e) { mouse = [e.clientX, e.clientY]; mouseAt = clock; }
  hit.addEventListener('click', function () {
    if (paused || rm.matches) return;
    /* a tap on a sleeping cat wakes it casually: the eyes open and it lifts its head where it lies, still facing the way it slept: no turning, no looking round */
    if (state === 'sleep') { step = 0; go('lie'); blend = 2.2; keepYaw = yaw; return; }
    pet = 2.2; if (state === 'walk') { step = 0; go('lie'); }
  });
  window.addEventListener('pointermove', onMove);
  var ro = window.ResizeObserver ? new ResizeObserver(function () { place(); if (current) render(); }) : null;
  if (ro) ro.observe(box);
  rm.addEventListener('change', start);
  start();
  return {
    pause: function (v) { paused = v; },
    /* for testing: go straight to a behaviour (lie, sit, scratch, walk, run, stretch, yawn, sleep), and carry on from there */
    play: function (name) {
      var at = script.indexOf(name); if (at < 0 || rm.matches) return;
      step = at; zA = state === 'sleep' ? zA : 0; go(name); if (name === 'sleep') blend = 1.2;
    },
    stop: function () { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); rm.removeEventListener('change', start); if (ro) ro.disconnect(); cv.remove(); hit.remove(); zs.forEach(function (zn) { zn.remove(); }); },
    show: function (name, t, face) { running = name === 'run'; if (running) { name = 'walk'; walkN = 1e3; walkPh = 500; } state = name; from = null; current = poses[name](t); if (current.happy === undefined) current.happy = 0;
      yaw = (face === undefined ? (name === 'walk' ? 5 : rest[name]) : face) * DEG; hyaw = yaw + clamp((name === 'sleep' ? yaw / DEG + 8 : name === 'lie' ? 112 : name === 'walk' ? yaw / DEG + (90 - yaw / DEG) * 0.12 : 90) * DEG - yaw, -72 * DEG, 72 * DEG); render(); },
    advance: function (secs) { for (var i = 0; i < secs * 30; i++) tick(1 / 30); render(); return { x: x, state: state }; }
  };
}

export { createCat3D };
