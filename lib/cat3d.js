/* 3D black-and-white cat. No libraries: one WebGL canvas, the cat is raymarched from joint positions.
   Usage: var cat = createCat3D(containerDiv, { mode: 'roam' | 'wait', scale: 1 });
          cat.pause(true|false); cat.stop();
   The canvas walks along the bottom edge of the container and never leaves its width. */
import { CAT_PHONE_ROUTINE, CAT_PHONE_ROUTINE_GROUPS, CAT_ROUTINE, CAT_ROUTINE_GROUPS, CAT_WORK_ROUTINE, CAT_WORK_ROUTINE_GROUPS, CAT_LOOK_DOWN_SECONDS, shuffleRoutine } from './cat-routine.js';

/* Where the roaming cat was when its page last took it away (the home screen gives way to the workspace, or the workspace has no room for it).
   The next roaming cat picks up from there, as if it had been paused: same behaviour, same moment of it, same place on the ledge. */
var MEMORY = null;
var STORE = 'minikit-cat';
/* the wait before the jump in is for the very first visit only (the page has a moment to settle and be seen first); after that the cat jumps in as soon as the page has loaded.
   Read once per page load, so the first visit keeps its wait right through it. */
var SEEN_KEY = 'minikit-cat-seen', SEEN = null;
function seenBefore() {
  if (SEEN === null) { try { SEEN = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { SEEN = false; } }
  return SEEN;
}
function markSeen() { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* the wait comes back each time then */ } }
/* the same, kept in this browser so that it survives a reload; storage can be turned off, and then it only lasts until the page is closed */
function recall() {
  if (MEMORY) return MEMORY;
  try {
    var m = JSON.parse(localStorage.getItem(STORE));
    var numbers = ['since', 'clock', 'at', 'yaw', 'hyaw', 'zA', 'step', 'qHold'];
    if (m && typeof m.state === 'string' && Array.isArray(m.bedtime) && typeof m.mirror === 'boolean' && numbers.every(function (k) { return isFinite(m[k]); })) MEMORY = m;
  } catch (e) { /* no memory then */ }
  return MEMORY;
}
function remember(m) {
  MEMORY = m;
  try { localStorage.setItem(STORE, JSON.stringify(m)); } catch (e) { /* only until the page is closed */ }
}
/* the behaviours that stay where they are; a walk or a look over the edge starts again from the routine's own step instead */
/* set once the entrance jump has played in this page load: a reload starts again, with the jump in, and a cat that is only mounted again (the home screen to the workspace) does not jump again */
var JUMPED_IN = false;
var STAYS = ['lie', 'sit', 'scratch', 'stretch', 'crouch', 'lick', 'yawn', 'sleep'];
/* Canvases of cats that have been taken away, to be drawn on again: a browser keeps only a few graphics contexts and drops the
   oldest when there are too many, which a new one for every cat (the loading box's too) would soon reach, above all on a phone */
var SPARES = [];

function createCat3D(box, opts) {
  opts = opts || {};
  var roam = opts.mode !== 'wait', scale = opts.scale || 1;
  var W = 190, H = 172, GROUND = 10.8, TAU = Math.PI * 2, DEG = Math.PI / 180;

  var cv = SPARES.pop();
  while (cv && cv.getContext('webgl').isContextLost()) cv = SPARES.pop();
  if (!cv) cv = document.createElement('canvas');
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Black and white cat with a red collar and two silver bells. Click to pet.');
  cv.style.cssText = 'position:absolute;left:0;bottom:' + (-GROUND * scale) + 'px;width:' + W * scale + 'px;height:' + H * scale + 'px;pointer-events:none;clip-path:inset(0 0 ' + GROUND * scale + 'px 0)';
  var hit = document.createElement('div');
  hit.setAttribute('data-cat-hit', '');
  hit.style.cssText = 'position:absolute;left:0;bottom:0;width:' + 100 * scale + 'px;height:' + 80 * scale + 'px;pointer-events:auto;cursor:pointer';
  box.style.overflowX = roam ? "visible" : "clip"; box.appendChild(cv); if (roam) box.appendChild(hit);
  /* the sleeping cat's z's: three letters that drift up from its head in turn, in the page's own text color */
  var zs = [];
  if (roam) for (var zi = 0; zi < 3; zi++) {
    var zn = document.createElement('span'); zn.textContent = zi === 1 ? 'Z' : 'z'; zn.setAttribute('aria-hidden', 'true');
    zn.style.cssText = 'position:absolute;left:0;bottom:0;pointer-events:none;opacity:0;font-weight:700;line-height:1;font-size:' + 15 * scale + 'px;font-family:inherit;color:inherit;will-change:transform,opacity';
    box.appendChild(zn); zs.push(zn);
  }
  /* drawn finer than the screen for smooth edges; less so on a phone or tablet, whose graphics chip would take the context away */
  var dpr = Math.min(window.matchMedia('(pointer: coarse)').matches ? 2 : 3, (window.devicePixelRatio || 1) * 1.5);
  cv.width = Math.round(W * scale * dpr); cv.height = Math.round(H * scale * dpr);
  var gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) { cv.remove(); hit.remove(); zs.forEach(function (zn) { zn.remove(); }); return { pause: function () {}, stop: function () {}, failed: true }; }

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 res; uniform float yaw, eye, happy, rh, rc, beans, yawn, arch, waist, neck, shade; uniform vec3 bellD, collarU;',
    'uniform vec3 J[26];',           /* 0 hip 1 chest 2 head | 3..14 four legs (root,knee or hock,paw) | 15..23 tail | 24,25 the stifles (knees) of the two hind legs */
    'uniform mat3 headM;',
    'vec3 view; float bare, pawk;',
    'float hs(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
    'float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);',
    '  return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),',
    '             mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}',
    /* strands: noise stretched along the lie of the coat (along the back, down the legs, back from the nose) */
    'float strand(vec3 p){',
    '  vec3 q=headM*(p-J[2]);',
    '  vec3 k=length(q*.68)<18.? q*vec3(.45,1.25,1.25) : p.y<J[0].y*.6? p*vec3(1.5,.5,1.5) : (p-J[1])*vec3(.42,1.45,1.45);',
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
    /* the back of the skull is flatter, not a ball: it is trimmed by a soft plane behind the ears */
    '  d=smax(d,-(q.x+11.),6.);',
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
    /* two small round bells hang from the collar: at the throat, a little way down the neck from the head, whichever way the neck leans */
    /* The collar is a real band round the neck, a little loose. Its frame, in the head's own axes: n is the neck's axis (from the head to the chest), f points forward,
       sd to the side. collarU is worked out on the CPU: how far it has slid down the neck, and how far it is tilted forward and to the side. R is the neck's radius there, plus some slack. */
    'void colF(out vec3 n,out vec3 f,out vec3 sd,out vec3 C,out float R){',
    '  vec3 n0=normalize(headM*(J[1]-J[2])); vec3 f0=normalize(vec3(1.,0.,0.)-n0*n0.x+vec3(0.,0.,1e-4)); vec3 s0=cross(n0,f0);',
    '  n=normalize(n0+collarU.y*f0+collarU.z*s0); f=normalize(f0-n*dot(f0,n)); sd=cross(n,f);',
    '  float dist=21.+collarU.x, L=length(J[1]-J[2])/.68, t=clamp(dist/L,0.,1.);',
    '  R=mix(7.6*neck,rc*.5*neck,t)/.68+1.2; C=n0*dist;}',
    'float collarD(vec3 q){vec3 n,f,sd,C; float R; colF(n,f,sd,C,R); vec3 d=q-C; float al=dot(d,n); float rd=length(d-n*al);',
    '  vec2 w=vec2(abs(rd-R+.5)-.2,abs(al)-1.6); return length(max(w,0.))+min(max(w.x,w.y),0.)-.25;}',
    /* each bell is a silver ball that hangs from a small ring on the collar. It hangs along bellD (down, plus the swing worked out on the CPU), from its own pivot on each side of the throat */
    'vec3 bellP(vec3 q,out vec3 D,out vec3 e2,out vec3 N){vec3 n,f,sd,C; float R; colF(n,f,sd,C,R); vec3 Pc=C+f*(R+.5); float sg=dot(q-Pc,sd)<0.?-1.:1.; D=normalize(bellD); e2=normalize(vec3(1.,0.,0.)-D*D.x+vec3(0.,0.,1e-4)); N=cross(D,e2); return q-(Pc+sd*(sg*3.1));}',
    'float bowD(vec3 q){vec3 D,e2,N; vec3 p=bellP(q,D,e2,N);',
    '  float u=(dot(p,D)-3.25)/2.7;',
    '  return min(length(p-D*8.9)-2.4,length(vec2(length(vec2(u,dot(p,e2)))-1.1,dot(p,N)))-.3);}',
    'float paw(vec3 k){',
    '  float d=ell(k,vec3(6.2,4.,5.6));',
    '  vec3 s=vec3(k.x,k.y,abs(k.z));',
    '  float t=min(length(s-vec3(5.6,-1.3,1.45))-1.75,length(s-vec3(4.5,-1.5,4.1))-1.65);',
    '  return smin(d,t,.45);}',
    'float leg(vec3 p,int i){',
    '  vec3 a,b,c; float r,m;',
    '  if(i==0){a=J[3];b=J[4];c=J[5];r=6.9;m=3.6;} else if(i==1){a=J[6];b=J[7];c=J[8];r=6.9;m=3.6;}',
    '  else if(i==2){a=J[9];b=J[10];c=J[11];r=5.8;m=3.2;} else {a=J[12];b=J[13];c=J[14];r=5.8;m=3.2;}',
    '  float d;',
    '  if(i<2){vec3 s=i==0?J[24]:J[25]; float rs=(r+m)*.5; d=smin(smin(cone(p,a,s,r,rs),cone(p,s,b,rs,m),3.4),cone(p,b,c,m,3.1),3.4);}',
    '  else d=smin(cone(p,a,b,r,m),cone(p,b,c,m,3.1),3.4);',
    '  return smin(d,paw((p-c-vec3(1.6,-.5,0.))/.84)*.84,1.6);}',
    /* the tail ends the way a real cat's does here: it rises, tapering a little, then folds over into a small, fluffy knot, and the tip comes out of the
       knot as a thick, rounded finger pointing up. Joints 15-19 are the stalk, 20 is the centre of the knot, 21-23 are the tip */
    'float tailD(vec3 p){',
    '  float d=1e3;',
    '  for(int i=0;i<4;i++){float k=float(i);d=min(d,cone(p,J[15+i],J[16+i],3.3-.18*k,3.3-.18*(k+1.)));}',
    '  d=smin(d,length(p-J[20])-4.2,2.4);',
    '  d=smin(d,cone(p,J[21],J[22],2.4,2.1),1.5);',
    '  d=smin(d,cone(p,J[22],J[23],2.1,.7),.9);',   /* the finger at the end tapers to a point */
    '  return d;}',
    'float whisk(vec3 q){vec3 s=vec3(q.x,q.y,abs(q.z));',
    '  return min(cone(s,vec3(18.,-7.,8.),vec3(17.,-5.,31.),.45,.25),cone(s,vec3(18.,-10.,8.),vec3(16.,-12.,30.),.45,.25));}',
    'float torso(vec3 p){float rh2=rh*.8, rw=rc*.56*(1.+waist)+.5*arch, rc2=rc*.72;',
    '  vec3 m=mix(J[0],J[1],.45)+vec3(0.,mix(rh2,rc*.68,.45)-rw-1.+.5*arch,0.);',
    '  float d=smin(cone(p,J[0],m,rh2,rw),cone(p,m,J[1],rw,rc2),7.);',
    '  d=smin(d,ell(p-J[1]-vec3(-2.,-0.6,0.),vec3(rc*.66,rc*.68,rc*.5)),6.);',
    '  d=smin(d,ell(p-mix(J[3],J[4],.22),vec3(5.9,9.5,3.8)),6.);',
    '  d=smin(d,ell(p-mix(J[6],J[7],.22),vec3(5.9,9.5,3.8)),6.);',
    '  d=smin(d,ell(p-mix(J[9],J[10],.12),vec3(5.2,9.,3.9)),5.);',
    '  return smin(d,ell(p-mix(J[12],J[13],.12),vec3(5.2,9.,3.9)),5.);}',
    'float map(vec3 p){',
    '  float d=torso(p);',
    '  d=smin(d,cone(p,J[1],J[2],rc*.5*neck,7.6*neck),5.);',
    '  d=smin(d,leg(p,0),6.5);d=smin(d,leg(p,1),6.5);d=smin(d,leg(p,2),5.5);d=smin(d,leg(p,3),5.5);',
    '  d=smin(d,tailD(p),3.);',
    '  vec3 q=headM*(p-J[2]);',
    '  d=smin(d,headD(q)*.68,2.4);',
    /* a yawn: a mouth cut into the muzzle, and a lower jaw that drops away from it */
    '  if(yawn>.01){',
    '    d=smax(d,-ell(q-vec3(20.5,-13.8,0.),vec3(12.,7.2,7.4)*yawn+.01)*.68,2.2);',
    '    d=smin(d,jawD(q)*.68,3.);',
    '    d=min(d,ufangD(q)*.68);}',
    '  return min(min(min(d,bowD(q)*.68),collarD(q)*.68),whisk(q)*.68);}',
    'vec3 albedo(vec3 p){',
    '  vec3 black=vec3(.085,.075,.095), white=vec3(.97,.95,.94), pink=vec3(.92,.62,.66), purple=vec3(.78,.09,.11);',
    '  vec3 q=headM*(p-J[2]); float hd=headD(q)*.68;',
    '  if(yawn>.02){',
    '    float cv=ell(q-vec3(20.5,-13.8,0.),vec3(12.,7.2,7.4)*yawn+.01)*.68;',
    '    float jw=jawD(q)*.68;',
    '    float fg=ufangD(q)*.68;',
    '    if(fg<.5){bare=1.; return vec3(.98,.97,.93);}',
    '    if(jw<1.){',
    '      vec3 jq=jawP(q);',
    '      if(lfangD(q)*.68<.5){bare=1.; return vec3(.98,.97,.93);}',
    '      if(tongueD(q)*.68<.7){bare=1.; return mix(vec3(.84,.36,.45),vec3(.95,.58,.63),smoothstep(-12.6,-9.4,jq.y));}',
    '      if(cv<.5 && jq.y>-12.3){bare=1.; return vec3(.8,.34,.4);}}',
    '    if(jw<1.){bare=cv<.5?1.:0.; return cv<.5 ? mix(vec3(.9,.5,.54),vec3(.8,.34,.4),smoothstep(-.5,-3.,-cv)) : vec3(.97,.95,.94);}',
    '    if(cv<.9){bare=1.; return mix(vec3(.46,.14,.18),vec3(.68,.27,.32),smoothstep(0.,.9,cv));}}',
    '  if(whisk(q)<.25){bare=1.;return vec3(.9,.89,.92);}',
    '  float cdd=collarD(q), bdd=bowD(q); if(cdd<.5 && cdd<=bdd) return mix(purple*.78,purple,smoothstep(-.7,.5,cdd));',   /* the collar band */
    '  if(bdd<.5){vec3 D,e2,N; vec3 bp=bellP(q,D,e2,N); if(dot(bp,D)<6.4) return vec3(.7,.72,.76);',   /* the ring the bell hangs from */
    '    vec3 pc=bp-D*8.9; vec3 c=vec3(dot(pc,e2),-dot(pc,D),dot(pc,N)); vec3 n=normalize(c+vec3(0.,0.,1e-4));',
    '    float yy=c.y; if(c.x>1.1){float w=.16+.2*smoothstep(-2.,.6,yy); if(yy>-2.1 && yy<.9 && abs(c.z)<w) return vec3(.08,.07,.09); if(length(vec2(c.z,yy-1.05))<.38) return vec3(.08,.07,.09);}',   /* the slit with a round hole above it, on the front */
    '    float sp=pow(max(dot(n,normalize(vec3(.45,.75,.5))),0.),10.);',
    '    return mix(vec3(.42,.44,.49),vec3(.86,.88,.92),n.y*.5+.5)+sp*.5;}',
    '  float bd=min(torso(p),cone(p,J[1],J[2],rc*.5*neck,7.6*neck));',
    '  vec3 ab=J[1]-J[0]; float u=dot(p-J[0],ab)/max(dot(ab,ab),.001);',
    '  vec3 pb=vec3(u*42.,p.y-mix(J[0].y,J[1].y,clamp(u,0.,1.)),p.z);',   /* the coat pattern is laid on the body (along it, above it, across it), not on the room: it stretches and arches with the back and does not swim when the cat moves */
    '  float wob=sin(pb.x*.23+pb.z*.17)*1.2+sin(pb.y*.31-pb.z*.21)*.9+(strand(pb)-.5)*5.+(vn(pb*.11)-.5)*9.;',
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
    '  if(td<1.2 && td<bd){',
    '    /* the tail is black to the very end; the white is two rings round the stalk, the edges a little ragged */',
    '    vec3 ax=J[19]-J[15]; float tl=length(ax); ax/=tl; float al=dot(p-J[15],ax)+wob*.9;',
    '    if(abs(al-.36*tl)<2.8 || abs(al-.72*tl)<2.8) return white;',
    '    return black;}',
    '  float hgt=p.y-mix(J[0].y,J[1].y,clamp(u,0.,1.))+wob*1.8; float uu=u+wob*.035;',
    '  float fa=min(cone(p,J[9],J[10],5.8,3.2),cone(p,J[12],J[13],5.8,3.2));',
    '  if(length(p-mix(J[9],J[10],.18))+wob*.8+(strand((p-J[9])*1.2)-.5)*4.<10.5 && p.z>J[9].z-1.5+wob*.9+(strand(p-J[9])-.5)*3.) return black;',
    '  if(fa<1. && fa<bd) return white;',
    '  float ha=min(min(cone(p,J[3],J[24],6.9,5.4),cone(p,J[24],J[4],5.4,3.6)),min(cone(p,J[6],J[25],6.9,5.4),cone(p,J[25],J[7],5.4,3.6)));',
    '  if(ha<1. && ha<bd+wob*.7-1.5) return (uu<.16 && hgt>-2.)?black:white;',
    '  if(uu<.84 && hgt>-3.){',
    '    if(vn(pb*.085+3.)+(strand(pb)-.5)*.45>.76 && hgt<11.) return white;',
    '    return mix(black,vec3(.42,.4,.41),smoothstep(.58,.82,vn(pb*.16))*smoothstep(.35,.7,strand(pb*1.5)));}',
    '  if(uu<.2 && hgt>-9.) return black;',
    '  return white;}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/res*vec2(190.,172.)-vec2(95.,12.);',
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
    '    if(whisk(headM*(pf-J[2]))*.68>2.) cover=max(cover,(1.-best/fz)*smoothstep(.3,.75,strand(pf*1.7))*.6);}',
    '  float gt=-ro.y/rd.y; vec3 g=ro+rd*gt; vec3 gw=R*g;',
    '  float sh=.3*shade*exp(-dot(gw.xz/vec2(38.,24.),gw.xz/vec2(38.,24.))*1.6);',
    '  vec4 outc=vec4(vec3(.13,.1,.2)*sh,sh);',
    '  if(cover>0.){',
    '    vec3 p=o+d*(hitf?t:bt); vec2 e=vec2(.35,-.35);',
    '    vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));',
    '    view=-d; bare=0.; pawk=0.; vec3 off=vec3(.28,.22,.24); vec3 base=(albedo(p+off*.6)+albedo(p-off*.6))*.5;',
    '    float st=(strand(p-J[0])-.5)*(1.-.6*min(pawk,1.));',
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
  var U = {};
  /* what the context holds: made when the cat is, and again if the browser takes the context away and gives it back */
  function setup() {
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['res', 'yaw', 'eye', 'happy', 'rh', 'rc', 'beans', 'yawn', 'arch', 'waist', 'neck', 'shade', 'bellD', 'collarU', 'J', 'headM'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
  }
  if (!cv.catU) { setup(); cv.catU = U; } else U = cv.catU;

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
  /* a tail carried up while walking: it leaves the rump rising, leans back a little and sways; the curled end is added at the draw step */
  function raised(x, y, sway, swing) {
    return [[0, 0, 0], [-2.5, 5, 0.5], [-4.5, 10.5, 1], [-5.5, 16.5, 1.2], [-5.8, 22.5, 1], [-5.2, 28, 0.6], [-4.5, 33, 0.3], [-4, 37.5, 0], [-4, 41.5, 0]]
        .map(function (p, i) { return [x + p[0] + swing * i * i / 64, y + p[1], p[2] + sway * i * i / 64]; });
  }
  function crookUp(x, y) {
    return [[0, 0], [-4, 4], [-7.5, 8.5], [-8.5, 14], [-7, 19], [-4, 22], [-4.5, 26], [-8.5, 27.5], [-11.5, 25]]
      .map(function (p) { return [x + p[0], y + p[1], 1]; });
  }
  function mirror(p) { return [p[0], p[1], -p[2]]; }
  var ADULT = 9;
  /* the end of the tail is always curled like the number 6, in every pose: the first five points of the tail are the pose's own (a cat's tail moves as it likes),
     and the last four are rebuilt as a curl that starts along the tail's own direction and turns up and round, a little more with each segment. */
  function curlEnd(t) {
    var d = [t[4][0] - t[3][0], t[4][1] - t[3][1], t[4][2] - t[3][2]], len = Math.hypot(d[0], d[1], d[2]) || 1;
    d = d.map(function (v) { return v / len; });
    /* the knot is on one fixed side (the back, and up), so it never swaps sides when the tail swings through the upright */
    var rf = [-1, 0.3, 0], rd = rf[0] * d[0] + rf[1] * d[1] + rf[2] * d[2];
    var up = [rf[0] - rd * d[0], rf[1] - rd * d[1], rf[2] - rd * d[2]], ul = Math.hypot(up[0], up[1], up[2]) || 1;
    up = up.map(function (v) { return v / ul; });
    var side = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
    /* [along the tail, towards the knot's side, towards the viewer]: the knot sits beside and just above the end of the stalk; the tip starts inside it,
       passes in front of it and goes on up and away */
    function at(a, b, c) { return [0, 1, 2].map(function (k) { return t[4][k] + a * d[k] + b * up[k] + c * side[k]; }); }
    return t.slice(0, 5).concat([at(4.2, 4.8, 0), at(2.6, -2.2, 3.4), at(6.6, -3.4, 3.4), at(10.6, -5.6, 3.2)]);
  }
  /* a longer tail: every point moves further from the root of the tail */
  function longTail(t) {
    return t.map(function (p) { return [t[0][0] + (p[0] - t[0][0]) * 1.4, t[0][1] + (p[1] - t[0][1]) * 1.4, t[0][2] + (p[2] - t[0][2]) * 1.4]; });
  }
  function pose(hip, rh, chest, rc, head, legs, tail, more) {
    var o = { hip: hip, rh: rh, chest: chest, rc: rc, head: head, legs: legs, tail: longTail(smooth(tail)), pitch: 0, roll: 0, eye: 1, beans: 0, yawn: 0, neck: 1 };
    for (var k in more) o[k] = more[k];
    /* an adult's body is longer than a kitten's: the hips, hind legs and tail sit further back, the front stays where it is */
    var back = function (q) { return [q[0] - ADULT, q[1], q[2]]; };
    o.hip = back(o.hip); o.legs = o.legs.map(function (l, i) { return i < 2 ? l.map(back) : l; }); o.tail = o.tail.map(back);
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
    /* the thigh is the longer bone and the shin the shorter: the top of the thigh is buried in the body, so this is what makes the two look alike */
    var L1 = len * THIGH, L2 = len * (2 - THIGH);
    var dx = paw[0] - hip[0], dy = paw[1] - hip[1], d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy)), m = Math.min(d, (L1 + L2) * 0.995);
    var a = (m * m + L1 * L1 - L2 * L2) / (2 * m) * (d / m), h = Math.sqrt(Math.max(0, L1 * L1 - a * a * m * m / (d * d))) * k * bend;
    return [hip[0] + dx / d * a - dy / d * h, hip[1] + dy / d * a + dx / d * h, (hip[2] + paw[2]) / 2];
  }
  var THIGH = 1.2;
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
    return pose([-22, 50 + bob, sw * 1.5], 18.5, [19, 49 - bob * 0.5, -sw * 1.2], 19.5, [41, 75 + bob * 0.5, -sw * 0.4],   /* the head is carried high, well above the line of the back, the neck rising at about 50 degrees, as a walking cat holds it */
      [hind(0, 8), hind(0.5, -8), fore(0.25, 7.5), fore(0.75, -7.5)],
      raised(-38, 56 + bob, Math.sin(a - 1.3) * 12, Math.sin(a - 0.5) * 11), {});
  }
  function pair(h, f) { return [h, [mirror(h[0]), mirror(h[1]), mirror(h[2])], f, [mirror(f[0]), mirror(f[1]), mirror(f[2])]]; }
  /* Run: it follows a reference animation of a running cat. One bound per stride, in six poses:
       1  stretched out in the air: fore legs straight ahead, hind legs straight back, the spine flat and long, body highest
       2  coming down: the fore legs reach for the ground, the hind legs swing forward
       3  the fore paws land; the back starts to curl, the head dips, the hind legs tuck under the belly
       4  gathered: the back is a tight hump, the trunk is short, the paws are all under the body, body lowest
       5  the hind legs drive, the fore legs fold up, the chest rises and the back uncurls
       6  push-off: the hind legs are long behind it, the fore legs are folded up by the chin, the spine is nearly flat again
     the two fore legs and the two hind legs work almost together (a bound, not four separate beats). The tail follows the
     body a little later, streaming up and back when stretched out and dropping when gathered. As in the walk, a paw on the
     ground moves back at exactly the speed the body moves forward, so nothing slides. */
  var SPEED_R = 310, CYCLE_R = 0.46, PH0 = 0.42;   /* a run starts and ends gathered (pose 4), as the hind paws land */
  /* a smooth periodic curve through the six poses (they are 1/6 of a stride apart) */
  function loop6(v, ph) {
    var n = v.length, x = ph * n, i = Math.floor(x) % n, f = x - Math.floor(x);
    var p0 = v[(i + n - 1) % n], p1 = v[i], p2 = v[(i + 1) % n], p3 = v[(i + 2) % n];
    return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
  }
  /* a paw's path while it is in the air: a smooth curve through waypoints [s, x, y] (s = 0 at lift-off, 1 at landing),
     leaving and arriving moving backwards at the speed of the ground, so it never jerks or slaps down */
  function swingPath(w, s, vx) {
    var i = 0; while (i < w.length - 2 && s > w[i + 1][0]) i++;
    var a = w[i], b = w[i + 1], h = b[0] - a[0], u = (s - a[0]) / h, u2 = u * u, u3 = u2 * u;
    function tan(k, c) {
      if (k === 0) return c === 1 ? vx : 0;
      if (k === w.length - 1) return c === 1 ? vx : 0;
      return (w[k + 1][c] - w[k - 1][c]) / (w[k + 1][0] - w[k - 1][0]);
    }
    function herm(c) { return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * tan(i, c) + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * h * tan(i + 1, c); }
    return [herm(1), herm(2)];
  }
  var FORE_SWING = [[0, 3, 3.6], [0.17, 8, 22], [0.38, 24, 32], [0.60, 62, 38], [0.82, 58, 20], [1, 36, 3.6]];
  var HIND_SWING = [[0, -36, 3.6], [0.14, -48, 14], [0.32, -68, 32], [0.59, -50, 30], [0.85, -12, 16], [1, 6, 3.6]];
  /* a swing starts exactly where the paw's stance ended, so there is no jump at lift-off */
  FORE_SWING[0][1] = 36 - SPEED_R * CYCLE_R * 0.25; HIND_SWING[0][1] = 6 - SPEED_R * CYCLE_R * 0.32;
  function poses_run(t) {
    var ph = (t / CYCLE_R + PH0) % 1, a = ph * TAU, stride = SPEED_R * CYCLE_R;
    /* the body, pose by pose (the numbers are heights and lengths in the cat's own units) */
    var hy = loop6([52, 47, 43, 38, 42, 48], ph), cy = loop6([52, 45, 39, 40, 46, 51], ph), len = loop6([54, 50, 42, 36, 44, 52], ph);
    var arch = loop6([0, 0, 0, 0, 0, 0], ph), waist = loop6([-0.03, -0.01, 0, 0.01, 0, -0.02], ph), headDy = loop6([12, 10, 6, 5, 9, 12], ph);
    var tl = loop6([1, 0.6, -0.2, -0.8, -0.3, 0.5], (ph + 0.88) % 1);   /* the tail lags the body by about an eighth of a stride */
    var hx = -len * 0.49, cx = len * 0.51;
    var e = clamp((len - 38) / 16, 0, 1);   /* 0 gathered .. 1 stretched out: the legs are bent when gathered and straight when stretched */
    function foot(off, touch, duty, wps, x0, z) {
      var q = (ph + off - touch + 2) % 1;
      if (q < duty) return [x0 - stride * q, 3.6, z];
      var s = (q - duty) / (1 - duty), xy = swingPath(wps, s, -stride * (1 - duty));
      return [xy[0], xy[1], z];
    }
    /* a leg can only reach as far as its two bones: a target beyond about 45 units is brought in gently, never past 49 */
    function fit(hip, p) {
      var dx = p[0] - hip[0], dy = p[1] - hip[1], d = Math.sqrt(dx * dx + dy * dy), L0 = 45;
      if (d <= L0) return p;
      var d2 = L0 + 4 * (1 - Math.exp(-(d - L0) / 4)), k = d2 / d;
      return [hip[0] + dx * k, hip[1] + dy * k, p[2]];
    }
    function hind(off, z) {
      var hip = [hx, hy, z * 0.9], p = fit(hip, foot(off, 0.42, 0.32, HIND_SWING, 6, z));
      return leg(hip, reach(hip, p, 25, -1, 0.95 * (1 - 0.9 * e)), p);
    }
    /* floating shoulder blade: the shoulder slides forward and up along the ribcage as its leg reaches forward */
    function fore(off, z) {
      var p = foot(off, 0.30, 0.25, FORE_SWING, 36, z), fwd = clamp((p[0] - (cx + 12)) / 22, -1, 1);
      var hip = [cx + 3.5 * fwd, cy + 2.5 * Math.max(0, fwd), z * 0.9];
      return leg(hip, reach(hip, p, 25, -1, 0.7 * (1 - 0.85 * e)), p);
    }
    var tail = [[0, 0, 0], [-6, 1.5, 0], [-12, 2.5, 0.5], [-18, 3.5, 1], [-24, 4.5, 1.5], [-29, 5, 1 + Math.sin(a - 0.9) * 2]]
      .map(function (q, i) { return [hx - 14 + q[0], hy + 6 + q[1] * 0.6 + tl * [0, 0.8, 2, 3.8, 6, 8.5][i], q[2]]; });
    var full = 1.07 - 0.135 * e;   /* fuller when gathered, slimmer when stretched */
    return pose([hx, hy, 0], 17.5 * full, [cx - 4, cy, 0], 18.5 * full, [cx + 28, cy + headDy, 0],
      [hind(0, 8), hind(-0.04, -8), fore(0, 7.5), fore(-0.04, -7.5)], tail, { arch: arch, waist: waist });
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
  /* a curious cat at the end of a wall: it stands with its front paws at the very edge, leans its chest down and stretches its head
     and neck out over the drop to look at the ground far below; now and then one paw feels out over the edge */
  /* the jump in from the top right corner of the screen: it crouches, shifts its weight forward and pushes off with its hind legs; in the air its body
     stretches down in a smooth arc, front legs reaching, tail out behind for balance; it lands on its front paws, then its hind legs, sinks into a brief
     crouch and stands up */
  var jumpF = 1, jumpH = 0, jumpT0 = 0.95, jumpG = 900, jumpV0 = 200, jumpVi = 400;
  /* the entrance is seen from the front and lands steeply (a drop); a hop between ledges is side-on and lands nearly level */
  var jumpYaw = 90, jumpSteep = 1.1, finishX = null, hopTo = null, hopWalk = false, hopAfter = -1, hopSide = false, hopSrc = null, hopLand = 0, jumpDY0 = 0, runAfter = false, hopHome = false, dropAbove = false, blendT0 = 0, chainDir = 0, tourDir = 0, tourLaps = 0, tourRun = false, home = box;   /* chainDir: after landing on the block marked to go to first, it keeps hopping on to the next block the same way */
  function poses_jump(t) {
    function ss(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
    var c = ss(0, 0.55, t) * (1 - ss(0.62, 0.95, t));   /* crouch, then pushing off */
    var push = ss(0.62, 0.95, t);
    var a = clamp((t - jumpT0) / jumpF, 0, 1), tl = Math.max(0, t - jumpT0 - jumpF);   /* tl: seconds since the front paws touched down */
    /* the landing is a mass on a damped spring: the legs take the impact (the body keeps sinking after the paws touch, slows, rebounds a little and settles) */
    var om = 8.5, ze = 0.6, od = om * Math.sqrt(1 - ze * ze), amp = clamp(0.5 * jumpVi / od, 7, 19);
    var comp = tl > 0 ? amp * Math.exp(-ze * om * tl) * Math.sin(od * tl) : 0;
    var sb = ss(0.12, 1.35, tl);   /* from the stretched flight posture to a natural stand */
    var hipY = (46 - 15 * c + 8 * push - 2 * a) * (1 - sb) + 46 * sb - comp;
    var hip = [(-22 + 4 * c + 6 * push + 4 * a) * (1 - sb) - 9 * sb, hipY, 0], ch;
    var chY = (49 - 19 * c + 4 * push - 13 * a) * (1 - sb) + 49 * sb - 0.85 * comp;
    ch = [(20 + 6 * c + 4 * push + 4 * a) * (1 - sb) + 33 * sb, chY, 0];
    /* The stances of a cat dropping from a ledge (from a film study): it launches from a crouch, in the air the body pitches nose-down more and more along its
       arc with the hind legs trailing and the tail up, the FRONT STANCE is the moment the fore paws touch, with the body still steep and the hips high, and
       it then pivots over the fore paws into the DOUBLE STANCE: the hind paws come down, the chest sinks and the back is hunched, before it stands. */
    var wf = ss(0.7, 0.95, t), tau = a * jumpF;
    var vyp = -jumpV0 + jumpG * tau, vxp = (hopSide ? Math.abs(jumpDX) : jumpDX) / jumpF;   /* the body is drawn facing forward, so a leap to the left pitches the same way as one to the right */
    var phi0 = clamp((hopSide ? 1 : 0.5) * Math.atan2(vyp, vxp), hopSide ? -0.95 : -0.4, 0.65)   /* a leap pushes off with the front end lifting first, the body well nose-up */, steep = ss(0.3, 1, a);
    var phi = phi0 * (1 - steep) + jumpSteep * steep;   /* nose-down angle of the body, 63 degrees at touchdown */
    var gather = ss(0.08, 0.35, a) * (1 - ss(0.45, 0.72, a)), Lb = hopSide ? 44 - 4 * gather : 52 - 9 * gather;   /* a leap keeps the body about as long as it stands: only a little stretch and tuck, not a rubber band */
    var hipO = hip, chO = ch;
    var cx = (hip[0] + ch[0]) / 2, cy = (hip[1] + ch[1]) / 2, dxr = Math.cos(phi) * Lb / 2, dyr = -Math.sin(phi) * Lb / 2;
    var kp = ss(0.3, 0.9, a);   /* turning about the middle of the body early on, about the chest (the part that lands first) later */
    var hipF = [(cx - dxr) * (1 - kp) + (chO[0] - Math.cos(phi) * Lb) * kp, (cy - dyr) * (1 - kp) + (chO[1] + Math.sin(phi) * Lb) * kp];
    var chF = [(cx + dxr) * (1 - kp) + chO[0] * kp, (cy + dyr) * (1 - kp) + chO[1] * kp];
    hip = [hipO[0] + (hipF[0] - hipO[0]) * wf, hipO[1] + (hipF[1] - hipO[1]) * wf, 0];
    ch = [chO[0] + (chF[0] - chO[0]) * wf, chO[1] + (chF[1] - chO[1]) * wf, 0];
    var phiL = phi, pl = 0;
    if (tl > 0) {
      /* front stance to double stance: the body pivots down over the planted fore paws while the chest sinks */
      pl = hopSide ? ss(0.02, 0.3, tl) : ss(0.05, 0.6, tl); phiL = jumpSteep * (1 - pl) + 0.22 * pl;
      var LbL = hopSide ? 44 - 3 * pl : 52 - 15 * pl, wl = ss(0.85, 1.7, tl);
      var chL = [28 + 14 * pl, 40 - 13 * pl - 0.3 * comp]   /* the planted fore paws stay where they are and the chest comes forward over them, so they end up under it */, hipL = [chL[0] - Math.cos(phiL) * LbL, chL[1] + Math.sin(phiL) * LbL];
      hip = [hipL[0] * (1 - wl) + hipO[0] * wl, hipL[1] * (1 - wl) + hipO[1] * wl, 0];
      ch = [chL[0] * (1 - wl) + chO[0] * wl, chL[1] * (1 - wl) + chO[1] * wl, 0];
    }
    var wfT = wf * (1 - ss(0.1, 0.9, tl)), phiT = Math.min(phiL, 0.65);
    var sh = ss(0, 0.35, tl);   /* the head comes up quickly as the front paws touch, as a cat's does, so it never goes near the ledge */
    var nk = ((20 - 28 * c - 6 * push - 32 * a - 8 * steep) * (1 - sh) + 30 * sh) * Math.PI / 180, head = [ch[0] + 30 * Math.cos(nk), Math.max(ch[1] + 30 * Math.sin(nk), 30), 0];   /* the head is held up, level with the body or a little above it, and never nearer than 30 to the ledge */
    /* feet: planted while it crouches; the hind legs kick off last; the front paws reach for the ledge and land first and stay planted; the hind legs
       gather forward under it, land a moment later and then take a short step in under the body */
    var air = ss(0.7, 0.95, t);
    /* a leap across a gap: the fore paws are drawn up and forward under the chin as it leaves, tucked at the top, then reach out and down for the far ledge */
    var fpy = hopSide ? 3.6 + Math.max(0, ch[1] - 17) * (1 - ss(0.5, 1, a)) * air : 3.6 + 30 * (1 - ss(0.5, 1, a)) * air;
    var land = a >= 1;
    function fl(z, ex) { var h = [ch[0] - 1, ch[1] - 3, z * 0.9], px = 33 * (1 - air) + (land ? 48 + ex : ch[0] + 20 + ex) * air, pp = [px, fpy, z]; return leg(h, reach(h, pp, 25, -1, 0.3), pp); }
    var hk = [0.7, 0.7];
    function hl(z, ex) {
      var h = [hip[0] + 2, hip[1] - 2, z * 0.9];
      /* The hind legs of the cat in the diagram: they leave the ledge last, then in the air (second stance) and at the front stance (first, when only the fore
         paws are down and the hips are still high) they simply hang, folded under the rump, with the feet below the hips, not trailing up the back or out
         behind. Then, as the body pivots down over the fore paws, they drop straight down under the hips and plant for the double stance, strongly bent.
         The second leg follows a moment after the first. */
      var tl2 = tl - (ex < 0 ? 0.04 : 0), gt = hopSide ? ss(0.0, 0.16, tl2) : ss(0.3, 0.58, tl2);   /* landing level, the hind paws follow the fore paws almost at once */
      var hx = hip[0] - 4 + ex * 0.5, hy = Math.max(3.6, hip[1] - 26);   /* hanging folded under the rump */
      if (hopSide) {
        /* a leap: the hind legs drive off extended back and down, fold up under the belly at the top of the arc, then swing forward to land */
        var w1 = ss(0, 0.4, a), w2 = ss(0.55, 1, a);
        var k0x = hip[0] - 26, k0y = Math.max(3.6, hip[1] - 34), k1x = hip[0] + 5, k1y = hip[1] - 13, k2x = hip[0] + 2, k2y = Math.max(3.6, hip[1] - 27);
        var m1x = k0x * (1 - w1) + k1x * w1, m1y = k0y * (1 - w1) + k1y * w1;
        hx = (m1x * (1 - w2) + k2x * w2) + ex * 0.5; hy = m1y * (1 - w2) + k2y * w2;
      }
      var gx = hip[0] - 4 + ex * 0.5, px = hx * (1 - gt) + gx * gt, py = hy * (1 - gt) + 3.6 * gt;
      var pp = [-23 * (1 - air) + px * air, 3.6 * (1 - air) + py * air, z], bk = 0.7 + 0.3 * (1 - gt) * air; hk[ex < 0 ? 1 : 0] = bk; return leg(h, reach(h, pp, 25, -1, bk), pp);
    }
    var sw = Math.sin(t * 8) * 1.5 * (1 - ss(0, 0.6, tl));
    var tq = 1 - c;   /* low and tucked while it crouches, out behind for balance in the air, and swinging down a little as it lands */
    /* in a leap the tail is not a straight rod: it trails and curves, its tip lagging down as the cat rises and streaming up as it falls */
    var bend = hopSide ? (0.3 + 0.25 * (2 * a - 1)) * ss(0.62, 0.9, t) * (1 - sb) : 0;   /* always a curl, a question mark's, at the tip */
    /* the follow-through: the tip trails behind the root, so it is dragged down and back as the cat pushes off and flung down and forward as the paws land, then it eases back; one lobe each, not a ringing */
    var ue = t - jumpT0, te = ue < jumpF ? ue : ue - jumpF, lobe = hopSide && ue >= 0 ? (ue < jumpF ? 1.6 : 2.4) * (te * 6) * Math.exp(-te * 3.4) : 0;
    function springY(i) { return -lobe * Math.pow(i / 4, 1.6); }
    var tail = [0, 1, 2, 3, 4].map(function (i) { return [hip[0] - 8 - 11 * i + (hopSide ? 0.9 * bend * i * i : 0) * -0.35, hip[1] + bend * i * i * 0.95 + (hopSide ? springY(i) : 0) + (2 + 2.4 * i) * tq - 6 * c * (i > 1 ? 1 : 0.4) + sw * i * 0.3 - 1.2 * i * sb + (8 + 11 * i) * 0.75 * phiT * wfT + 2.5 * gather * i * wfT, 1.5 * Math.sin(i + t * 5) * (1 - sb)]; });
    return pose(hip, 18.5, ch, 19.5, head, [hl(8, 0), hl(-8, -4), fl(7.5, 0), fl(-7.5, 5)], tail, { eye: 1, hk: hk, arch: 5 * gather * wf + 9 * pl * (1 - ss(0.9, 1.6, tl)) });
  }
  function poses_ledge(t) {
    function ss(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
    var lean = ss(0, 1.1, t), sway = Math.sin(t * 1.3) * 0.5;
    var dab = ss(1.6, 2.3, t) * (1 - ss(3.6, 4.4, t)), dabW = Math.sin(t * 5) * 3 * dab;
    var hip = [-22, 46 - 1 * lean, 0], ch = [22 + 4 * lean, 49 - 8 * lean, 0];
    function hl(z) { var h = [hip[0] + 2, hip[1] - 2, z * 0.9], p = [hip[0] - 1, 3.6, z]; return leg(h, reach(h, p, 25, -1, 0.7), p); }
    function fl(z, reachNear) {
      var h = [ch[0] - 1, ch[1] - 3, z * 0.9], p = [ch[0] + 13 + 3 * lean, 3.6, z];
      if (reachNear) { p = [ch[0] + 15 + 3 * dab + dabW * 0.4, 3.6 + 13 * dab - dabW * 0.3, z]; }
      return leg(h, reach(h, p, 25, -1, 0.3), p);
    }
    /* the neck keeps its walking length (about 32 units from the chest to the head) and just swings down: the head is placed on a circle round the chest, not pulled in towards it */
    var nk = (33 - 64 * lean + sway * 1.5) * Math.PI / 180, head = [ch[0] + 32 * Math.cos(nk), ch[1] + 32 * Math.sin(nk), 0];
    return pose(hip, 18.5, ch, 19.5, head, [hl(8), hl(-8), fl(7.5, false), fl(-7.5, true)],
      raised(-38, 50 + 2 * lean, Math.sin(t * 1.6) * 9, Math.sin(t * 1.1 + 1) * 6), {});
  }
  /* cleaning, as a cat does it: it sits and leans back with both hind legs up in the air and washes its hind paws (spreading the toes to lick
     between them); it then shifts its weight and lowers its hind legs, lifts a front leg and licks it from the shoulder down to the paw.
     [how far the head is on the hind paws, how far it is on the front leg] over time */
  function gs(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function groomTum(t) { return gs(4.3, 5.3, t); }   /* from the raised paw to the tummy */
  function groomW(t) { return [gs(1.5, 2.6, t) * (1 - gs(7.0, 8.0, t)), gs(9.7, 10.7, t) * (1 - gs(15.2, 16.2, t))]; }
  /* the stalking crouch from a standing pose q (e: how far down, 0 to 1): the paws stay planted where they are, the body sinks on its haunches,
     the chest and the head are low and stretched forward, the tail trails low with the tip twitching; wig: a wiggle of the rump; lift: how much of the paws' lift is kept */
  function lowered(q, e, t, wig, lift) {
    var tw = Math.sin(t * 5.5) + Math.sin(t * 8.3) * 0.5, o = mix(q, q, 0);
    o.hip = [q.hip[0] - 3 * e, q.hip[1] - 17 * e, q.hip[2] + 1.4 * wig];
    o.chest = [q.chest[0] + 4 * e, q.chest[1] - 24 * e, q.chest[2]];
    o.head = [q.head[0] + 9 * e, q.head[1] - 33 * e, q.head[2]];
    o.pitch = (q.pitch || 0) - 0.34 * e;
    o.eye = 1;
    o.legs = q.legs.map(function (l, i) {
      var hind = i < 2, h = [l[0][0] - (hind ? 3 : -4) * e, l[0][1] - (hind ? 17 : 23) * e, l[0][2]];
      var paw = [l[2][0], 3.6 + (l[2][1] - 3.6) * (1 - e + e * lift), l[2][2]];
      return [h, reach(h, paw, 25, -1, hind ? 0.5 + 0.4 * e : 0.3 + 0.3 * e), paw];
    });
    var lowY = [o.hip[1] - 6, 15, 10, 8, 9];
    o.tail = q.tail.map(function (t0, i) { return [t0[0] - 3 * e * i / 4, t0[1] + (lowY[i] - t0[1]) * e, t0[2] + (tw * 2.4 * i / 4 + wig * 1.5) * e]; });
    return o;
  }
  var poses = {
    ledge: poses_ledge,
    jump: poses_jump,
    /* it runs with the walk's machinery (distance-driven, turns first, whole strides) but a gallop gait */
    walk: function (t) {
      if (crawling) {   /* the creep: a walk with shorter steps and the paws kept low, in the stalking crouch */
        var S0 = STRIDE; STRIDE = S0 * 0.45; var qw = poses_walk(t); STRIDE = S0;
        return lowered(qw, 1, t, 0, 0.5);
      }
      if (!running) return poses_walk(t);
      function ss(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
      /* the gallop fades in over the first half stride and out over the last, from and to standing on all four paws */
      /* it comes out of the walking-pace turn (the paws stepped round, frozen where the turn ended) into the gallop, and
         settles from the gallop to standing on all four paws */
      /* the paws never slide: the gallop itself is driven by the distance travelled, so every planted paw moves back as fast as the body
         moves forward. The change from standing to the gallop, and back, is made with the body still, the paws stepping (lifting) into place. */
      var stand0 = poses_walk(turnG * CYCLE), gal = poses_run(t);
      /* before a sprint the cat gets ready: it sinks down onto its haunches with its head stretched forward on the way it is going,
         holding still (no wiggling), then bursts away */
      var pre = runPre * 1.1, p;
      function crouched(q, e) {
        var o = mix(q, q, 0);
        o.hip = [q.hip[0] - 2 * e, q.hip[1] - 7 * e, q.hip[2]];
        o.chest = [q.chest[0] + 2 * e, q.chest[1] - 5 * e, q.chest[2]];
        o.head = [q.head[0] + 4 * e, q.head[1] - 6 * e, q.head[2]];
        o.pitch = (q.pitch || 0) - 0.12 * e;
        /* every paw stays on the ground the whole time. While it gets down, each paw in turn (one at a time, the other three planted) steps to
           where it will push off from, which is where the gallop starts, so nothing slides or lifts when the sprint begins */
        var order = [0.04, 0.30, 0.17, 0.43];   /* hind left, hind right, front left, front right */
        o.legs = q.legs.map(function (l, i) {
          var kk = clamp((pre - order[i]) / 0.12, 0, 1), sw = ss(kk), g = gal.legs[i][2];
          var paw = [l[2][0] + (g[0] - l[2][0]) * sw, 3.6 + 5 * Math.sin(Math.PI * kk), l[2][2] + (g[2] - l[2][2]) * sw];
          var h = [l[0][0] - (i < 2 ? 2 * e : -2 * e), l[0][1] - (i < 2 ? 7 : 5) * e, l[0][2]];
          return [h, reach(h, paw, 25, -1, i < 2 ? 0.55 + 0.35 * sw : 0.35 + 0.31 * sw), paw];
        });
        o.tail = q.tail.map(function (t0, i) { return [t0[0] - 1.5 * e * i / 8, t0[1] - 7 * e * Math.min(1, i / 3), t0[2]]; });
        return o;
      }
      if (runPost > 0) p = mix(gal, poses_walk(0), ss(runPost));
      else if (runPre >= 1) p = gal;
      else p = mix(crouched(stand0, ss(pre / 0.5)), gal, ss((pre - 0.85) / 0.25));
      var k = runPost > 0 ? runPost : 0;
      if (k > 0 && k < 1) {
        p.legs = p.legs.map(function (l, i) {
          var kk = clamp(k * 1.7 - (i % 2 === 0 ? 0 : 0.35) - (i > 1 ? 0.15 : 0), 0, 1), lf = 8 * Math.sin(Math.PI * kk);
          return [l[0], [l[1][0], l[1][1] + lf * 0.5, l[1][2]], [l[2][0], l[2][1] + lf, l[2][2]]];
        });
      }
      return p;
    },
    sit: function (t) {
      var br = Math.sin(t * 2.1) * 0.6, w = Math.sin(t * 2.4), w2 = Math.sin(t * 2.4 - 1);
      return pose([-18, 17, 0], 19, [6, 47.5 + br, 0], 16.5, [18, 74 + br, 0],
        pair(leg([-17, 22, 12], [6, 17, 15], [6, 3.6, 14]), leg([11, 40.5, 7.5], [14, 21, 7.5], [15, 3.6, 7.5])),
        [[-32, 12, 3], [-38, 8, 9], [-38, 6.5, 16], [-33, 6.5 + Math.max(0, w) * 3, 20], [-28 + w2 * 2, 6.5 + Math.max(0, w2) * 6, 17]],
        { roll: Math.sin(t * 0.6) * 0.05, eye: (t % 3.6) > 3.45 ? 0 : 1 });
    },
    /* cleaning: see groomW above */
    lick: function (t) {
      var p = poses.sit(t), sit0 = p.legs;
      var lean = gs(0, 1.6, t) * (1 - gs(7.6, 9.4, t)), up = gs(0.3, 1.8, t) * (1 - gs(7.6, 9.2, t)), fl = gs(9.4, 10.6, t) * (1 - gs(15.3, 16.4, t));
      var w = groomW(t), hB = w[0], hE = w[1];
      var k = Math.sin(t * TAU * 1.4), st = Math.sin(t * TAU * 2.8) * 0.5 + 0.5, wig = Math.sin(t * 9);
      function lp(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
      /* it sits back on its rump and leans back (and a little to one side, as it is seen at an angle) */
      var cz = -8 * lean - 3 * fl;
      p.hip = [-18 - 3 * lean, 15 - 1 * lean, 3 * lean]; p.chest = [6 - 7 * lean + 1 * fl, 46 - 8 * lean, cz];
      /* one hind leg up in the air in front of it, the toes wiggling a little as they are spread to be licked */
      var act = up > 0.5 ? 1 : 0, spread = wig * 1.6 * act;
      var pw = [[5 + 3 * k * hB, 56 + spread, 19], [15 - 2 * k * hB, 48 - spread, -8]];
      var hind = [0, 1].map(function (i) {
        var g = sit0[i];
        if (i === 1) {   /* the other hind leg stays on the ground, stretched out forward and to the side to keep it balanced */
          var h1 = [p.hip[0] + 1, p.hip[1] + 4, -10], w1 = [g[2][0] + 24 * lean, 3.6, g[2][2] - 8 * lean], k1 = reach(h1, w1, 25, -1, 0.3);
          return [lp(g[0], h1, lean), lp(g[1], k1, lean), lp(g[2], w1, lean)];
        }
        var h0 = [p.hip[0] + 1, p.hip[1] + 5, 11];
        var h = lp(g[0], h0, up), pawR = pw[0], knR = reach(h0, pawR, 25, 1, 0.3);
        return [h, lp(g[1], knR, up), lp(g[2], pawR, up)];
      });
      /* then a front leg comes up in front of the chest, bent, to be licked from the shoulder to the paw */
      var front = [2, 3].map(function (i) {
        var g = sit0[i], fh = [p.chest[0] - 1 - 2 * lean, p.chest[1] - 3, g[0][2] + cz * 0.7], pw2 = i === 3 ? [p.chest[0] + 15, p.chest[1] - 6 + 1.5 * wig * fl, g[2][2] + cz * 0.5] : [g[2][0] + 5 * lean, g[2][1], g[2][2] + cz * 0.9];
        var pawF = i === 3 ? lp(g[2], pw2, fl) : pw2, hh = lp(g[0], fh, 1);
        return [hh, reach(hh, pawF, 25, -1, 0.3), pawF];
      });
      p.legs = [hind[0], hind[1], front[0], front[1]];
      /* the head: on the hind paws (one, then the other), then back to you, then down the raised front leg again and again */
      var tum = groomTum(t), tp = [pw[0][0] + 3 + 2 * k, pw[0][1] + 7 - (1 - st) * 1.5, pw[0][2] + 2];
      /* the tummy: low down between the hips and the chest, on the side it is leaning towards */
      var tm = [(p.hip[0] + p.chest[0]) / 2 + 6 + 2.5 * k, (p.hip[1] + p.chest[1]) / 2 + 1 - (1 - st) * 1.5, 9 + cz * 0.4];
      var tB = lp(tp, tm, tum);
      var cyc = ((t - 10.7) / 1.7) % 1, ca = cyc < 0, u = ca ? 0 : (cyc < 0.75 ? gs(0, 0.75, cyc) : 1 - gs(0.75, 1, cyc));
      var sh = [p.chest[0] + 8, p.chest[1] + 9, p.chest[2] - 2], pe = [front[1][2][0] + 4, front[1][2][1] + 7, front[1][2][2] + 4];
      var tE = lp(sh, pe, u);
      var hd = lp(p.head, tB, hB); hd = lp(hd, tE, hE);
      /* the neck never stretches out longer than a cat's does (the paw is brought to the mouth, not the mouth stretched to the paw) and is a little slimmer while it is bent */
      var nd = [hd[0] - p.chest[0], hd[1] - p.chest[1], hd[2] - p.chest[2]], nl = Math.sqrt(nd[0] * nd[0] + nd[1] * nd[1] + nd[2] * nd[2]), mx = 29;
      if (nl > mx) hd = [p.chest[0] + nd[0] * mx / nl, p.chest[1] + nd[1] * mx / nl, p.chest[2] + nd[2] * mx / nl];
      p.head = hd; p.neck = 1 - 0.22 * Math.max(hB, hE);
      p.roll = 0.3 * Math.max(hB, hE); p.eye = Math.max(hB, hE) > 0.4 ? 0 : 1; p.happy = Math.max(hB, hE);
      p.yawn = 0.2 * Math.max(hB, hE) * st;
      p.beans = up > 0.6 && t < 4.6 ? 1 : 0;   /* the pads show as the toes spread */
      p.tail = smooth([[-32, 12, 3], [-38, 8, 10], [-39, 6.5, 19], [-34, 6.5, 26], [-27, 6.5, 30]]);
      return p;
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
    /* crouch: the stalking crouch. It sinks down on its haunches with the paws planted where they were, the chest and the head low and
       stretched forward, the eyes wide and fixed, the tail low and the tip twitching; then the rump wiggles a little, ready to pounce */
    crouch: function (t) {
      function ss(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
      return lowered(poses_walk(0), ss(t / 0.9), t, ss((t - 1.3) / 0.5) * Math.sin(t * 15), 1);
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
    curled: function (t) {
      var b = Math.sin(t * 1.6);
      var h = leg([-18, 16, 12], [-8, 8, 17], [-2, 3.6, 14]), h2 = leg([-18, 13, -12], [-8, 8, -16], [-1, 3.6, -13]);   /* both hind legs folded under the body, as a cat's are when it sleeps */
      var f = leg([12, 12, 9], [23, 6, 8], [31, 3.6, 2]);
      return pose([-18, 16 + b * 0.7, 0], 19 + b * 0.9, [11, 16 + b * 0.5, 0], 17.5 + b * 0.6, [32, 21 + b * 0.4, 5],
        [h, h2, f, [mirror(f[0]), mirror(f[1]), mirror(f[2])]],
        [[-33, 12, 4], [-39, 8, 11], [-38, 6.5, 19], [-32, 6.5, 23], [-28, 6.5 + Math.max(0, Math.sin(t * 0.8)) * 2, 20]],
        { eye: 0, pitch: -0.22, roll: 0.34, beans: 0 });
    },
    /* dozing off: it lies first and its head drops onto its paws, eyes closing; only then does the body settle and curl in, and some seconds later
       it sinks and shrinks a little more as it relaxes */
    sleep: function (t) {
      function ss(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); }
      function l3(u, v, k) { return [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k, u[2] + (v[2] - u[2]) * k]; }
      var L = poses.lie(t), C = poses.curled(t);
      var kS = ss(3.2, 5.8, t), kd = ss(0.8, 2.7, t), kz = ss(9.5, 12.5, t);
      var o = {};
      for (var n in C) o[n] = C[n];
      /* the body settles onto its side, staying side-on to the viewer, legs and tail folding in as it goes */
      o.hip = l3(L.hip, C.hip, kS); o.chest = l3(L.chest, C.chest, kS);
      o.rh = L.rh + (C.rh - L.rh) * kS; o.rc = L.rc + (C.rc - L.rc) * kS;
      o.legs = [0, 1, 2, 3].map(function (i) { return L.legs[i].map(function (q, j) { return l3(q, C.legs[i][j], ss(3.4 + (i < 2 ? 0.5 : 0), 5.9 + (i < 2 ? 0.5 : 0), t)); }); });
      o.tail = L.tail.map(function (q, i) { return l3(q, C.tail[i], ss(3.8, 6.4, t)); });
      /* the head drops first */
      o.head = l3(L.head, C.head, kd);
      o.eye = (L.eye === undefined ? 1 : L.eye) * (1 - ss(0.8, 3.2, t));
      o.pitch = (L.pitch || 0) + (C.pitch - (L.pitch || 0)) * kd; o.roll = (L.roll || 0) + (C.roll - (L.roll || 0)) * kS;
      o.beans = C.beans * kd; o.neck = 1;
      /* then, after some seconds, the body sinks and shrinks a little */
      o.rh *= 1 - 0.07 * kz; o.rc *= 1 - 0.08 * kz;
      o.hip = [o.hip[0] + 1.2 * kz, o.hip[1] - 1.4 * kz, o.hip[2]]; o.chest = [o.chest[0] - 1.2 * kz, o.chest[1] - 1.4 * kz, o.chest[2]];
      o.head = [o.head[0] - 1.2 * kz, o.head[1] - 1.2 * kz, o.head[2]];
      return o;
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
  /* the same pose as a mirror image (the other side of the cat towards you) */
  function mirrorPose(p) {
    var fz = function (q) { return [q[0], q[1], -q[2]]; }, o = {};
    for (var n in p) o[n] = p[n];
    o.hip = fz(p.hip); o.chest = fz(p.chest); o.head = fz(p.head); o.tail = p.tail.map(fz); o.roll = -p.roll;
    o.legs = p.legs.map(function (l) { return l.map(fz); });
    return o;
  }
  function mix(a, b, k) {
    /* a setting that only one of the poses has, and that is a list or a group of settings (the bend of the hind knees, say), cannot fade in or out as a number
       can: it is taken as it is. Blended as numbers it came out as NaN, which blanked the body for a moment at the start of a leap */
    if (typeof a === 'number') return typeof b === 'number' ? a + (b - a) * k : b;
    if (Array.isArray(a)) return Array.isArray(b) ? a.map(function (v, i) { return mix(v, b[i], k); }) : a;
    if (!b || typeof b !== 'object') return a;
    /* every setting of either pose is blended, a missing one counting as 0 (so a setting only one of them has, such as the
       back arch of a run, fades in and out and is never lost when it is blended with a pose that doesn't have it) */
    var o = {}; for (var n in b) o[n] = mix(a[n] === undefined ? 0 : a[n], b[n], k);
    for (var m in a) if (b[m] === undefined) o[m] = mix(a[m], 0, k);
    return o;
  }

  /* ---------- behaviour ---------- */
  /* the routine comes from lib/cat-routine.js: the order of the behaviours and how long each lasts */
  var KNOWN = { hop: 'hop', lie: 'lie', sit: 'sit', scratch: 'scratch', stretch: 'stretch', crouch: 'crouch', creep: 'creep', cleaning: 'lick', lick: 'lick', yawn: 'yawn', sleep: 'sleep', walk: 'walk', run: 'run', edge: 'edge' };
  var DEFAULT_SECONDS = { lie: 8, sit: 4, scratch: 2.6, stretch: 2.4, lick: 16.5, yawn: 5.6, sleep: 40 };
  var script = [], seconds = [];
  /* both cats do their groups of behaviours in a random order, with random times (the landing page's groups, or the workspace's) */
  var GROUPS = opts.routine === 'work' ? CAT_WORK_ROUTINE_GROUPS : opts.routine === 'phone' ? CAT_PHONE_ROUTINE_GROUPS : CAT_ROUTINE_GROUPS;
  var shuffled = roam && opts.mode !== 'wait' && GROUPS.length > 0, lastGroup = null, keepRound = false;
  /* hibernating: the cat is asleep and stays asleep until it is woken (wantSleep: it is to go to sleep as soon as it can, after its entrance) */
  /* a cat that is hibernating when it is made (a reload, or the move to the other page) is simply asleep already: no entrance jump, no lying down and yawning first */
  var startAsleep = !!opts.hibernate && roam && opts.mode !== 'wait';
  var hibernating = startAsleep, wantSleep = false;
  function loadRoutine(lines) {
    script = []; seconds = [];
    (lines || []).forEach(function (line) {
      var name = KNOWN[Array.isArray(line) ? line[0] : line];
      if (!name) return;
      var sec = Array.isArray(line) ? +line[1] : NaN;
      script.push(name); seconds.push(sec > 0 ? sec : DEFAULT_SECONDS[name]);
    });
    if (!script.length) { script = ['lie', 'sit', 'walk']; seconds = [8, 4, undefined]; }
  }
  /* a new round: the groups in a new order, never starting with the one that has just ended */
  function reshuffle(opening, sleepLast) {
    var r = shuffleRoutine(GROUPS, lastGroup, opening, Math.random, sleepLast, opts.routine !== 'work');   /* the home screen's cat never runs one way and straight back */
    lastGroup = r.last; loadRoutine(r.lines);
  }
  if (shuffled) reshuffle(true); else loadRoutine(opts.routine === 'work' ? CAT_WORK_ROUTINE : opts.routine === 'phone' ? CAT_PHONE_ROUTINE : CAT_ROUTINE);
  /* the next step of the routine; at the end of a round a shuffled routine is dealt again */
  function advanceStep() { step++; if (step >= script.length) { step = 0; if (shuffled && !keepRound) reshuffle(false); keepRound = false; } }

  /* how long the cat holds the behaviour it is in; the walks and runs last until the cat gets there */
  function holdFor(name) {
    if (name === 'jump') return 99;
    if (qHold > 0 && bedtime.length) return qHold;   /* a step of a bedtime */
    if (name === 'ledge') return CAT_LOOK_DOWN_SECONDS > 0 ? CAT_LOOK_DOWN_SECONDS : 6;
    if (script[step] === name && seconds[step]) return seconds[step];
    return DEFAULT_SECONDS[name];
  }
  /* it starts in the first behaviour of the routine (if that is a walk or run it sits first and then sets off) */
  var first = startAsleep ? 'sleep' : !roam ? 'sit' : (script[0] === 'walk' || script[0] === 'run' || script[0] === 'edge') ? 'sit' : script[0];
  var startStep = script[0] === first ? 0 : script.length - 1;
  var state = first, step = startStep, since = 0, clock = 0, from = null, current = null;
  var shade = 1, jx = 0, jy = 0, jumpGo = false, jumpDX = 0, jumpDY = 0, readyAt = -1, introDone = opts.intro === false || (opts.mode !== 'wait' && JUMPED_IN) || startAsleep;   /* opts.intro === false: no entrance jump, the cat is simply there (the workspace) */
  var forceFace = false, x = 0, target = 0, dir = -1, yaw = (roam ? 163 : 68) * DEG, hyaw = 90 * DEG, hpitch = 0, lookIn = 0, lookOff = 0, lookPit = 0, peekT = 0, peekMax = 0, toEdge = false, lickMirror = false, strideMul = 1, runPre = 0, runPost = 0, pet = 0, paused = false, last = 0, raf = 0;
  var menuOpen = false;   /* the page's action wheel is open round the cat: it sits and waits for a choice */
  var crawling = false, under = 0, mouse = null, mouseAt = -9, walkPh = 0, walkN = 0, moved = 0, zA = 0, running = false, keepYaw = null, blend = 0.7, yawV = 0, yawStart = 0, turn0 = 1, turnCyc = 0, gait = 0, turnG = 0, arrivedAt = -1;
  function half() { return 74 * scale; }
  function width() { return box.clientWidth || W; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function spd() { return running ? SPEED_R : crawling ? SPEED * 0.45 : SPEED; }
  function cyc() { return running ? CYCLE_R : CYCLE; }
  /* true when the pose `name` has to be flipped to face the way the cat is facing now (left of the screen when its yaw is past 90 degrees) */
  var FACES_EITHER = { lick: 1, lie: 1, yawn: 1, sleep: 1, stretch: 1, sit: 1, scratch: 1 };   /* the poses that are done on whichever side the cat is facing */
  function faceMirror(name) { return (yaw > Math.PI / 2) !== (rest[name] > 90); }
  /* the other ledge the cat can hop to, if the page has one in reach: { el, dir } with dir 1 for one to the right */
  /* the farthest left the cat goes on its own ledge when the page has a finish line for it: the end of the Select all link, or of the clear (x) icon once pages are chosen.
     Its nose reaches the end of that text and no further. It is in the ledge's own coordinates (the text lies to the left of the ledge, so it can be below zero); null with no such mark */
  function limitX() {
    if (!opts.ledges || box !== home || !home.isConnected) return null;
    var mark = (opts.ledges() || []).filter(function (e) { return e && e.isConnected && e.hasAttribute('data-cat-run'); })[0];
    if (!mark) return null;
    var mr = mark.getBoundingClientRect(), hr = home.getBoundingClientRect();
    var v = mr.right + half() - hr.left;
    return mr.width && v <= Math.max(half(), width() - half()) ? v : null;   /* a text beside the ledge, not over all of it */
  }
  var homing = false;   /* walking back to the limit, after the page changed while it stood past it */
  function otherLedge(dirPref) {
    if (!roam || !opts.ledges || !introDone || rm.matches) return null;
    var list = [home].concat(opts.ledges() || []), br = box.getBoundingClientRect();
    var found = [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!el || el === box || !el.isConnected || el.hasAttribute('data-cat-run')) continue;   /* the finish line of a run is not a ledge to leap onto */
      var r = el.getBoundingClientRect(), right = r.left > br.left;
      var gap = right ? r.left - br.right : br.left - r.right;
      if (r.width < 56 * scale || gap > (el === home || el.hasAttribute('data-cat-run') ? 760 : 460 * scale) || Math.abs(r.bottom - br.bottom) > 320) continue;   /* it can leap about three of its own lengths */
      found.push({ el: el, dir: right ? 1 : -1 });
    }
    /* with several ledges about (the blocks of the toolbar, the panel) it picks one of them at random */
    if (dirPref) {
      /* on a chain of hops it takes the next block in the page's own order that way (the toolbar's order: it never skips back and forth between rows), and nothing else */
      var here = box.getAttribute('data-cat-order');
      if (here !== null) {
        var ord = function (f) { var o = f.el.getAttribute('data-cat-order'); return o === null ? NaN : +o; };
        var homeC = found.filter(function (f) { return f.el === home; })[0];
        found = found.filter(function (f) { return isFinite(ord(f)) && (dirPref < 0 ? ord(f) < +here : ord(f) > +here); })
          .sort(function (p, q) { return dirPref < 0 ? ord(q) - ord(p) : ord(p) - ord(q); });
        return found[0] || (tourDir && dirPref > 0 && homeC) || null;   /* the way back ends on the cat's own ledge */
      }
      found = found.filter(function (f) { return f.dir === dirPref; }).sort(function (p, q) {
        var pr = p.el.getBoundingClientRect(), qr = q.el.getBoundingClientRect();
        return Math.abs(pr.left - br.left) - Math.abs(qr.left - br.left);
      });
      return found[0] || null;
    }
    return found.length ? found[Math.floor(Math.random() * found.length)] : null;
  }
  /* the leap: the cat is put on the other ledge, shown back at the end it left from, and the jump of the entrance carries it over */
  function launchHop(fromRun) {
    var to = hopTo; hopWalk = false; hopTo = null;
    if (tourDir) chainDir = tourDir;   /* a tour: on to the next block every time, the same way */
    var r = to && to.el.isConnected ? to.el.getBoundingClientRect() : null;
    if (!r || !r.width || menuOpen) return next();
    var br = box.getBoundingClientRect(), startX = br.left + x, rise = br.bottom - r.bottom;
    var land = clamp(to.dir > 0 ? half() + 8 * scale : r.width - half() - 8 * scale, half(), Math.max(half(), r.width - half()));
    /* on a single hop onto a block of the toolbar it lands in the middle of it, not at the end next to the text; a tour lands at the near end, to run along it */
    if (!tourDir && to.el.hasAttribute('data-cat-run')) land = r.width / 2;
    hopSrc = { el: box, x: x }; hopLand = land;   /* where it started from, to keep the take-off on the ground it stands on if the page moves meanwhile */
    box = to.el; box.style.overflowX = 'visible'; forgetMotion();
    box.appendChild(cv); box.appendChild(hit); zs.forEach(function (zn) { box.appendChild(zn); });
    if (ro) ro.observe(box);
    x = land;
    jumpDX = startX - (r.left + land); jumpDY = -rise;
    jumpDY0 = jumpDY;
    jx = jumpDX; jy = -jumpDY;   /* drawn where it stands now from the very first frame, not for one frame at the landing spot */
    /* a cat's leap is brisk and not very high: the arc clears the higher ledge by a little, more for a longer gap, and takes about half a second */
    jumpH = Math.max(0, rise) + clamp(Math.abs(jumpDX) * 0.2, 24 * scale, 56 * scale);   /* a leap across a gap rises at about 40 degrees: the longer the gap, the higher it arcs above the ledge it lands on */
    jumpF = clamp(0.36 + Math.abs(jumpDX) / 1400 + Math.sqrt(jumpH / scale) / 60, 0.55, 0.78);   /* about two thirds of a second */
    var sg = (Math.sqrt(2 * jumpH) + Math.sqrt(2 * jumpH + 2 * jumpDY)) / jumpF;
    jumpG = sg * sg; jumpV0 = Math.sqrt(2 * jumpH) * sg; jumpVi = Math.max(60, (jumpG * jumpF - jumpV0) / scale);
    jumpYaw = to.dir > 0 ? 5 : 175; jumpSteep = 0.3; yaw = jumpYaw * DEG; yawV = 0; keepYaw = null;
    hopAfter = step; hopSide = true; state = 'jump'; since = 0.5 - PEEK_SECONDS + (fromRun ? 0.85 : 0); from = current; blend = fromRun ? 0.2 : 0.45; blendT0 = since; jumpGo = true; shade = 1;   /* out of a run it starts at the push-off, not from a crouch */
    cv.style.visibility = 'visible'; inFront(true); hit.style.display = 'none';
    /* `current` stays the walking pose for this frame: the next tick eases from it into the crouch (drawing the crouch pose here would show one odd frame) */
  }
  /* a control with little room under it (the theme switch): how far the cat is under it, 0 (clear of it) to 1 (right under it, crouching as low as it needs to be).
     Only when its standing height (about 100 units, to the tips of the ears with the head up, as when running) is very close to the control; then at least a good half crouch */
  /* in the air the cat passes in front of everything. On the home page its whole box is raised too, or the header (the logo, the theme switch) would cover it */
  function inFront(on) {
    cv.style.zIndex = on ? '40' : '';
    if (roam && opts.routine !== 'work') home.style.zIndex = on ? '40' : '';
  }
  function ceilingDepth() {
    if (!roam || !opts.ceiling) return 0;
    var ce = opts.ceiling(), cr = ce && ce.isConnected ? ce.getBoundingClientRect() : null, cb = box.getBoundingClientRect();
    var need = cr ? 100 * scale - (cb.bottom - cr.bottom) : 0;
    if (!cr || !cr.width || need <= 0 || cb.bottom <= cr.bottom) return 0;
    /* the part of the cat that is under the control: the body, and the head on the side it is facing (the crouch starts as that reaches the control, and not before) */
    var cx = cb.left + x, hh = half(), fl = yaw > Math.PI / 2 ? 1 : 0, lo = cx - hh * (0.5 + 0.5 * fl), hi = cx + hh * (0.5 + 0.5 * (1 - fl));
    var out = Math.max(cr.left - hi, lo - cr.right);
    var d = 1 - clamp(out / (20 * scale), 0, 1);
    return d * d * (3 - 2 * d) * clamp(need / (16 * scale), 0.65, 1);
  }
  /* the look down over the edge, crouched: the head stays where it is (it is already hanging over the drop, and lower would put it below the ledge),
     the body sinks onto its haunches and the shoulders drop, the paws stay planted at the edge and the tail trails low */
  function lowerLedge(q, e) {
    var o = mix(q, q, 0);
    o.hip = [q.hip[0], q.hip[1] - 14 * e, q.hip[2]];
    o.chest = [q.chest[0], q.chest[1] - 9 * e, q.chest[2]];
    o.legs = q.legs.map(function (l, i) {
      var hind = i < 2, h = [l[0][0], l[0][1] - (hind ? 14 : 9) * e, l[0][2]], paw = l[2];
      return [h, reach(h, paw, 25, -1, hind ? 0.5 + 0.4 * e : 0.3 + 0.3 * e), paw];
    });
    /* the root of the tail sinks with the rump (it stays on it), and the rest trails low behind */
    o.tail = q.tail.map(function (t0, i) { return [t0[0], Math.max(i ? 8 : 0, t0[1] - (14 + 6 * Math.min(1, i / 2.5)) * e), t0[2]]; });
    return o;
  }
  /* while it is under the control the cat only crouches (it creeps), and looks down over the edge when it reaches one: no sitting, lying, grooming, sleeping or leaping there */
  var ZONE_BLOCKED = ['sit', 'lie', 'scratch', 'stretch', 'lick', 'yawn', 'sleep', 'hop'], zoneCreep = false, zoneStop = false;
  function go(name) {
    zoneCreep = false;
    if (ZONE_BLOCKED.indexOf(name) >= 0 && ceilingDepth() > 0.02) { name = 'creep'; zoneCreep = true; chainDir = 0; hopWalk = false; }
    /* 'hop': walk to the end of the ledge that is next to the other one, then leap; with no other ledge in reach it is skipped */
    if (name === 'hop') {
      /* from its own ledge, with toolbar blocks about, the routine's hop is a tour of them: there and back */
      var tgt = otherLedge(chainDir);
      if (!tgt) chainDir = 0;
      if (hopHome) {
        /* asked to run while on a block too short to run on: it goes back to its own ledge first */
        hopHome = false;
        var hb0 = box.getBoundingClientRect(), hr0 = home.getBoundingClientRect();
        tgt = home.isConnected && hr0.width ? { el: home, dir: hr0.left > hb0.left ? 1 : -1 } : null;
        if (!tgt) runAfter = false;
      }
      if (!tgt) { qHold = 0; advanceStep(); return script[step] === 'hop' ? go('sit') : go(script[step]); }
      hopTo = tgt; hopWalk = true; name = 'walk';
    } else hopWalk = false;
    crawling = name === 'creep'; if (crawling) name = 'walk';   /* the creep is a slow, low walk */
    running = name === 'run' || name === 'dash' || hopWalk; if (running) name = name === 'dash' ? 'edge' : 'walk';   /* a run is a walk with a gallop gait; a hop is taken at a run */
    var toE = name === 'edge', far = toE && running; if (toE) name = 'walk';   /* 'edge' is a walk to the nearer end of the ledge, then a look down over it; a run there ('dash') goes to the far end */
    toEdge = toE; strideMul = 1; runPre = 0; runPost = 0; zoneStop = false;
    /* cleaning, lying, yawning and sleeping are done on whichever side the cat is facing: it never turns round to do them
       (each pose has a side of its own, so which way to flip it is worked out from where the cat faces now) */
    if (FACES_EITHER[name]) lickMirror = faceMirror(name);
    blendT0 = 0; var prevS = state; state = name; since = 0; from = current; keepYaw = null; blend = name === 'sleep' ? (prevS === 'yawn' || prevS === 'lie' ? 0.4 : 1.4) : 0.7;   /* it drifts off slowly: the pose itself settles into the curl */
    if (name === 'walk') {
      var lo = half(), hi = Math.max(lo, width() - half()), cd = spd() * cyc() * scale;
      var lim = limitX();
      homing = finishX === null && !hopWalk && lim !== null && x < lim - 8 * scale;   /* the page changed under it: it stands past the end of the text */
      if (lim !== null && !homing && lim > lo) lo = Math.min(hi, lim);   /* a walk never goes to the left of the text */
      if (finishX === null && x < lo && !homing) lo = x;   /* back from the finish line: it walks home from where it is */
      /* a block narrower than the cat, or a block of the toolbar when it is not on its way to leap: it stays in the middle of it, away from the text beside it */
      if (width() < 2 * half() || (!hopWalk && box !== home && box.hasAttribute('data-cat-run'))) lo = hi = width() / 2;
      /* it sets off the way it is already facing, so it just stands up; it only turns round (after it is
         on its feet) when there is not room for a couple of strides that way */
      var facing = yaw > Math.PI / 2 ? -1 : 1, roomFacing = (facing < 0 ? x - lo : hi - x) / cd;
      dir = roomFacing >= 2 ? facing : -facing;
      if (homing) dir = 1;
      if (toE) dir = (x < (lo + hi) / 2) === far ? 1 : -1;
      /* the run button: it runs the way it is facing, to that end of the ledge; only if it is already at that end does it run to the other one */
      if (toE && forceFace) { dir = facing; if ((dir < 0 ? x - lo : hi - x) / cd < 0.6) dir = -dir; }
      if (finishX !== null && toE) dir = -1;   /* the finish line is to the left */
      forceFace = false;
      if (hopWalk) dir = hopTo.dir;
      var left = dir < 0;
      /* a whole number of strides, so the walk ends with all four paws down */
      var room = (left ? x - lo : hi - x) / cd; yawStart = yaw;
      /* a sprint needs room for a few bounds: with less than that the cat just walks the distance */
      if (running && !toE && room < 2.2) { running = false; cd = spd() * cyc() * scale; room = (left ? x - lo : hi - x) / cd; }
      walkN = Math.max(0, Math.floor(hopWalk || zoneCreep || Math.random() < 0.65 ? room : room * (0.35 + 0.65 * Math.random())));   /* most walks go right to the end of the ledge, and the next one then turns and goes right to the other end, so it reaches both ends */
      target = x + dir * walkN * cd;
      /* back from past the text: it walks on to a little inside the limit, and no further */
      if (homing) { walkN = Math.max(1, Math.ceil((lim + 30 * scale - x) / cd)); target = x + walkN * cd; strideMul = 1; running = target - x > 160 * scale; }   /* a long way back is run */
      /* a creep under the control goes on to the end of the ledge under it (and looks down there), or, going the other way, stops as it comes out from under it: the routine goes on from there with normal walking */
      if (zoneCreep && dir < 0 && opts.ceiling) {
        var zc = opts.ceiling(), zr = zc && zc.isConnected ? zc.getBoundingClientRect() : null, zb = box.getBoundingClientRect();
        if (zr) { var exitX = zr.left - half() * 0.5 - 20 * scale - zb.left; if (x > exitX && target < exitX) { walkN = Math.max(1, Math.round((x - exitX) / cd)); target = x - walkN * cd; } }
      }
      if (toE) {
        /* it walks right up to the end and goes a little past it: the front paws at the very edge and the head out over the drop.
           The overhang is limited by the room the page has beside the container, so the cat's box never makes the page scroll sideways. */
        var br = box.getBoundingClientRect(), side = left ? br.left : (window.innerWidth || br.right) - br.right;
        /* the cat goes past the end by about 28 units: the front paws are then just inside the edge (never over it) and the head is out over the drop;
           the head always stays on the page, and going right the cat's box never reaches past the page's right edge (the page margin is the limit) */
        var ov = left ? clamp(side - 6 + 62 * scale, 0, 28 * scale) : Math.min(20 * scale, side - 21 * scale - 1), edgeX = finishX !== null ? finishX : left ? lo - ov : hi + ov;
        if (running && Math.abs(x - edgeX) / cd < 2.2) { running = false; cd = spd() * cyc() * scale; }
        var roomE = Math.abs(x - edgeX) / cd * ((left ? x > edgeX : x < edgeX) ? 1 : 0);
        walkN = roomE < 0.35 ? 0 : Math.max(1, Math.round(roomE)); strideMul = walkN ? roomE / walkN : 1;
        target = walkN ? edgeX : x;
      }
      /* a run toward the control does not go in at a gallop: it brakes before the control, comes down to a walk, and goes in crouched */
      zoneStop = false;
      if (running && !hopWalk && dir > 0 && opts.ceiling) {
        var sc = opts.ceiling(), sr = sc && sc.isConnected ? sc.getBoundingClientRect() : null, sb = box.getBoundingClientRect();
        if (sr && sr.width && 100 * scale - (sb.bottom - sr.bottom) > 0 && sb.bottom > sr.bottom) {
          var entry = sr.left - half() - 20 * scale - 14 * scale - sb.left;   /* where the crouch would begin, and a little short of it */
          if (x < entry && target > entry) { strideMul = 1; walkN = Math.max(0, Math.floor((entry - x) / cd)); target = x + walkN * cd; toE = false; toEdge = false; zoneStop = true; }
        }
      } walkPh = 0; moved = 0; gait = 0; arrivedAt = -1;
      /* a big turn is made with steps (one whole stride cycle), a small one just with a shift of weight */
      turn0 = Math.max(0.01, Math.abs((dir > 0 ? 5 : 175) * DEG - yaw)); turnCyc = turn0 > 0.7 ? 1 : 0;
    }
  }
  /* bedtime (the wheel's sleep): lie, yawn, then sleep; each [behaviour, seconds] is done in turn (no seconds: its own length), then the routine goes on after the sleep */
  var BEDTIME = [['lie', 3.5], ['yawn', 0], ['sleep', 0]], bedtime = [], qHold = 0;
  function cancelBedtime() { bedtime = []; qHold = 0; }
  function next() {
    if (bedtime.length) { var b = bedtime.shift(); qHold = b[1]; go(b[0]); if (b[0] === 'sleep') blend = 1.2; return; }
    qHold = 0; advanceStep(); go(script[step]);
  }
  var PEEK_SECONDS = 0.5;   /* no peek: the cat is already crouched, off the top of the page, when the intro starts */
  var peekTop = 0, peekGy = 0, baseClip = 'inset(0 0 ' + GROUND * scale + 'px 0)';
  /* the ledge a cat stands on has changed: what the bells and the tail remember of where they were is in the old ledge's coordinates, and
     would show as a leap of the whole body in one frame, which the springs of the tail and the rump cannot take (they blow up, and the body vanishes) */
  function forgetMotion() { bellW = null; bellV = null; bellT = -1; bellAcc = [0, 0, 0]; tailW = null; tailV = null; tailT = -1; tailAcc = [0, 0, 0]; rpO = [0, 0, 0]; rpU = [0, 0, 0]; pwO = [[0, 0, 0], [0, 0, 0]]; pwU = [[0, 0, 0], [0, 0, 0]]; }
  var JUMP_YAW = 90;   /* the intro jump is seen from the front: 90 is straight at the viewer, 175 is side-on facing left */
  var rest = { lick: 50, ledge: 5, sit: 68, scratch: 58, stretch: 22, crouch: 170, yawn: 22, sleep: 34, lie: 175 };
  /* bedtime: stretch, sit, lie, yawn, then sleep (the page's sleep button and the routine's own); hibernating is the same, and then it stays asleep */
  function startBedtime() {
    if (rm.matches || state === 'sleep' || state === 'jump') return;
    var rest0 = BEDTIME.slice(1); bedtime = rest0; qHold = BEDTIME[0][1];
    var sl = script.indexOf('sleep'); step = sl < 0 ? script.length - 1 : sl; zA = 0; go(BEDTIME[0][0]);
  }
  function hibernate() {
    hibernating = true;
    if (state === 'jump') { wantSleep = true; return; }   /* still on its way in: it goes to sleep once it has landed */
    startBedtime();
  }
  /* waking: a yawn and a stretch, then the routine from the top of a new round, calm to begin with, and the sleeping scenes held back to its end (not left out) */
  function wake() {
    var asleep = state === 'sleep';
    hibernating = false; wantSleep = false; cancelBedtime();
    if (state === 'jump') return;
    if (shuffled) reshuffle(true, true);
    step = script.length - 1; keepRound = true;
    zA = state === 'sleep' ? zA : 0; keepYaw = null;
    if (asleep) { bedtime = [['stretch', 2.6]]; qHold = 0; blend = 1.2; go('yawn'); } else go('sit');
  }
  function tick(dt) {
    clock += dt; since += dt; pet = Math.max(0, pet - dt);
    if (wantSleep && roam && state !== 'jump' && introDone) { wantSleep = false; hibernating = true; startBedtime(); }
    /* the ledge it stands on has gone (a block of the toolbar that is no longer there): it is back on its own ledge */
    if (box !== home && state !== 'jump' && (!box.isConnected || !box.getBoundingClientRect().width) && home.isConnected) {
      box = home; box.appendChild(cv); box.appendChild(hit); zs.forEach(function (zn) { box.appendChild(zn); });
      if (ro) ro.observe(box); hopSrc = null; place(); forgetMotion();
    }
    /* the page changed under it (pages chosen or cleared, so the Select all link and the clear icon trade places; or the window was resized):
       if it now stands past the end of that text it turns and walks back to it, and the routine goes on from there */
    if (roam && introDone && opts.ledges && state !== 'jump' && state !== 'sleep' && !hopWalk && !crawling && !menuOpen && !(state === 'walk' && homing)) {
      var lim1 = limitX();
      if (lim1 !== null && x < lim1 - 8 * scale && finishX === null) { cancelBedtime(); forceFace = false; zA = 0; running = false; go('walk'); }
    }
    if (state === 'jump') {
      /* the page loads first; then, a moment later, the cat drops in from the top right corner of the screen */
      if (!jumpGo) {
        since = 0;
        /* a first visit waits for the page to be completely loaded and its fonts in; after that the cat jumps in at once, the first frame it is there */
        if (readyAt < 0 && (seenBefore() || (document.readyState === 'complete' && (!document.fonts || document.fonts.status !== 'loading')))) readyAt = clock;
        if (readyAt >= 0 && clock - readyAt > (seenBefore() ? 0 : 0.7)) {
          var jr = box.getBoundingClientRect();
          var gy = jr.bottom + GROUND * scale;   /* the ledge, in screen pixels from the top */
          /* it jumps straight down from outside the page: just above its top edge, to the left of the theme dropdown */
          var sel = document.querySelector('header select'), sr = sel ? sel.getBoundingClientRect() : null;
          peekTop = 0; peekGy = gy;
          jumpDY = Math.max(42 * scale, jr.bottom + 6 * scale);   /* the paws start just above the top edge of the page, so none of the cat shows */
          jumpDX = 0;   /* every jump in is straight down onto the spot where it lands: from just above the top of the page */
          dropAbove = false;
          jumpF = clamp(0.55 + jumpDY / 1700, 0.75, 1.05);   /* the fall takes about two thirds of the time it did */ jumpH = 28 * scale;
          var sg = (Math.sqrt(2 * jumpH) + Math.sqrt(2 * jumpH + 2 * jumpDY)) / jumpF;   /* real ballistics: constant gravity, the arc is a parabola */
          jumpG = sg * sg; jumpV0 = Math.sqrt(2 * jumpH) * sg; jumpVi = Math.max(60, (jumpG * jumpF - jumpV0) / scale);
          jumpGo = true; since = 0.5 - PEEK_SECONDS; cv.style.visibility = 'visible'; inFront(true);
        }
      } else if (since > jumpT0 + jumpF + (tourDir && hopSide ? 0.45 : 1.75)) {   /* on a tour it is off again as soon as its paws are down, with no sitting in between */
        jumpGo = false; introDone = true; JUMPED_IN = true; markSeen(); jx = 0; jy = 0; shade = 1; inFront(false); hit.style.display = '';
        if (hopAfter < 0 && shuffled) { step = script.length - 1; keepRound = true; } else step = hopAfter >= 0 ? hopAfter : script.indexOf('sit') >= 0 ? script.indexOf('sit') : script.length - 1;   /* the first landing of a shuffled routine goes on from its opening group, not from a sit in the middle of one */
        hopAfter = -1; hopSide = false; hopSrc = null; jumpYaw = JUMP_YAW; jumpSteep = 1.1; go('sit');
        var more = chainDir && !runAfter && !(tourDir && box === home && chainDir > 0) ? otherLedge(chainDir) : null;
        if (!more && tourDir && tourLaps > 1 && !runAfter) { tourLaps--; chainDir = tourDir = -tourDir; more = otherLedge(chainDir); }   /* the end of a pass (four of them, two laps: there and back, twice): back the other way, along the whole ledge */
        /* the second lap ends on its own ledge, and goes on to the panel on the right: it runs along it to the far end, under the theme switch */
        if (!more && tourDir > 0 && box === home && !runAfter) { more = otherLedge(1); if (more) { chainDir = 1; tourRun = true; } }
        if (more) { step = Math.max(0, script.indexOf('hop')); go('hop'); } else chainDir = tourDir = tourLaps = 0;
        if (runAfter) { runAfter = false; cancelBedtime(); forceFace = true; step = Math.max(0, script.indexOf('edge')); go('dash'); }
        if (tourRun && box !== home) { tourRun = false; cancelBedtime(); forceFace = true; step = Math.max(0, script.indexOf('edge')); go('dash'); }   /* on the panel: it runs along to the far end, under the theme switch */
      }
      if (state === 'jump') {
        var uj = jumpGo ? clamp((since - jumpT0) / jumpF, 0, 1) : 0;
        if (hopSrc && jumpGo) {
          /* the page can move while the cat crouches or flies (a toolbar that wraps, a panel that opens): the start is followed on the ledge it left, the landing on the ledge it lands on, so it never stands on air */
          if (hopSrc.el.isConnected && box.isConnected) {
            var sr0 = hopSrc.el.getBoundingClientRect(), tr0 = box.getBoundingClientRect();
            jumpDX = sr0.left + hopSrc.x - (tr0.left + hopLand); jumpDY = sr0.bottom - tr0.bottom ? -(sr0.bottom - tr0.bottom) : 0;
          }
        }
        jx = jumpGo ? jumpDX * (1 - uj) : 0; jy = jumpGo ? (hopSrc ? -jumpDY * (1 - uj) - jumpV0 * (uj * jumpF) + 0.5 * jumpG * (uj * jumpF) * (uj * jumpF) - jumpDY0 * uj : -jumpDY - jumpV0 * (uj * jumpF) + 0.5 * jumpG * (uj * jumpF) * (uj * jumpF)) + peekDip() : -9999;   /* a parabola: it leaps up and out first, peaks, then falls under gravity */ shade = jumpGo ? (hopSide ? Math.max(1 - gs(-0.12, 0, since - jumpT0), gs(0, 0.3, (since - jumpT0) - jumpF)) : gs(0, 0.3, (since - jumpT0) - jumpF)) : 0;   /* no shadow while it is in the air: it appears under the cat only once the front paws have touched the ledge, fading in over 0.3 s */
      }
    }
    zA += ((state === 'sleep' && since > 4.7 ? 1 : 0) - zA) * Math.min(1, dt * 2.5);
    under = state === 'walk' || state === 'ledge' ? ceilingDepth() : 0;   /* the look down over the edge is crouched too, when it is under the control */
    var p = poses[state](state === 'walk' ? gait * cyc() : state === 'sit' || state === 'lie' || state === 'scratch' ? clock : since);
    if (p.happy === undefined) p.happy = 0;
    if (under > 0.02 && !crawling) { var hp = p.happy; p = state === 'ledge' ? lowerLedge(p, under) : lowered(p, under, since, 0, 1 - 0.4 * under); p.happy = hp; }
    var ms = lickMirror && FACES_EITHER[state] ? -1 : 1;   /* these are done on either side */
    if (ms < 0) p = mirrorPose(p);
    if (from && since - blendT0 < blend) { var k = (since - blendT0) / blend; p = mix(from, p, k * k * (3 - 2 * k)); }
    current = p;
    var want = (state === 'jump' ? jumpYaw : state === 'ledge' ? (dir > 0 ? 30 : 150) : state === 'walk' ? (dir > 0 ? 5 : 175) :  ms < 0 ? 180 - rest[state] : rest[state]) * DEG;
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
      if (running && !turning && !holding && since > 0.3 && runPre < 1) { runPre = Math.min(1, runPre + dt / 1.1); gait = 0; }   /* it gets set while still */
      else if (!turning && !holding && since > 0.3) {
        moved += dt;
        var cd = spd() * cyc() * scale * strideMul, left = Math.abs(target - x);
        var ease = function (u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
        /* a walk eases in over the first stride and slows down over the last, never quite stopping before it arrives.
           A sprint does not: the legs of a gallop are driven by the distance travelled, so a slow gallop is a slow-motion gallop.
           It bursts away, runs at full speed, and brakes hard over the last half stride, as a cat does. */
        var v = spd() * scale * (running
          ? (hopWalk ? clamp(0.35 + 0.65 * ease(moved / 0.3), 0.35, 1) : clamp(Math.min(0.35 + 0.65 * ease(moved / 0.3), 0.3 + left / (0.5 * cd)), 0.3, 1))   /* a run-up to a leap does not brake */
          : clamp(Math.min(ease(moved / 0.8), 0.15 + left / (0.45 * cd)), 0.12, 1));
        var d = Math.min(left, v * dt);
        x += dir * d; walkPh += d / cd; gait = (running ? 0 : turnCyc) + walkPh;
        if (left - d < 0.01) {
          x = target; walkPh = walkN; gait = (running ? 0 : turnCyc) + walkN;
          if (running && hopWalk) { running = false; launchHop(true); }   /* the leap is taken straight out of the run, with no pause */
          else if (running) { if (arrivedAt < 0) arrivedAt = since; runPost = clamp((since - arrivedAt) / 0.5, 0, 1); if (since - arrivedAt > 0.6) { if (zoneStop) { zoneStop = false; running = false; strideMul = 1; arrivedAt = -1; go('edge'); } else if (toEdge) { toEdge = false; finishX = null; strideMul = 1; running = false; go('ledge'); } else next(); } }   /* a runner stands a moment to get its breath */
          else if (toEdge) { toEdge = false; strideMul = 1; go('ledge'); }
          else if (hopWalk) launchHop();
          else if (zoneCreep && ceilingDepth() > 0.02 && (x < half() + 40 * scale || x > width() - half() - 40 * scale)) { zoneCreep = false; running = false; go('ledge'); }   /* at the end of the ledge under the control: it looks down over it */
          else next();
        }
      }
    } else if (roam && since > holdFor(state) && !pet && !menuOpen && !(hibernating && state === 'sleep')) next();   /* hibernating: asleep until it is woken */
    var onMouse = false;
    var hw = (state === 'lie' ? (ms < 0 ? 66 - Math.sin(clock * 0.5) * 16 : 114 + Math.sin(clock * 0.5) * 16) : 90) * DEG, hp = 0;
    if (state === 'walk') {
      hw = want + (90 * DEG - want) * 0.12;
      if (!running) {
        /* while walking the cat looks around now and then: a glance toward you or away, up or down, never a full stare at you */
        lookIn -= dt;
        if (lookIn <= 0) {
          var r0 = Math.random();
          if (r0 < 0.25) { lookOff = 0; lookPit = 0; }
          else if (r0 < 0.5) { lookOff = (36 + Math.random() * 14) * DEG; lookPit = -(0.5 + Math.random() * 0.14); }   /* peers down over the edge of the ledge */
          else { lookOff = (Math.random() * 2 - 1) * 38 * DEG + 4 * DEG; lookPit = (Math.random() * 2 - 1) * 0.2; }
          lookIn = 0.9 + Math.random() * 2.1;
        }
        hw = want + (90 * DEG > want ? 1 : -1) * (Math.abs(90 * DEG - want) * 0.1 + lookOff);
      }
    } else { lookIn = 0; lookOff = 0; lookPit = 0; }
    if (state === 'sleep') { hw = yaw + ms * 8 * DEG; }
    else if (state === 'yawn') { hw = yaw + ms * 16 * DEG; }
    else if (state === 'jump') { hw = yaw + (since < 0 ? Math.sin(since * 2.6) * 0.45 * clamp(-since / 0.4, 0, 1) : 0); }   /* peeking: it looks one way and the other */
    else if (state === 'ledge') { var ff = clamp(since / 1.1, 0, 1); ff = ff * ff * (3 - 2 * ff); hw = yaw + (90 * DEG - yaw) * 0.85 * ff + Math.sin(since * 0.9) * 6 * DEG; }   /* at the edge it turns to face front, head down, as a cat does */
    else if (state === 'lick') { var lh = clamp((since - 1.3) / 1.0, 0, 1); lh = lh * lh * (3 - 2 * lh); hw = yaw + ms * (6 + (40 - 20 * groomTum(since)) * groomW(since)[0] + 28 * groomW(since)[1]) * DEG; }
    else if (mouse && clock - mouseAt < 4 && state !== 'scratch' && (state !== 'walk' || !running)) {
      var r = cv.getBoundingClientRect(); onMouse = true;
      hw = (90 - (state === 'walk' ? clamp((mouse[0] - (r.left + r.width / 2)) / 3, -85, 85) : clamp((mouse[0] - (r.left + r.width / 2)) / 7, -60, 60))) * DEG;
      hp = clamp((r.top + r.height * 0.4 - mouse[1]) / 260, -0.35, 0.4);
    }
    if (keepYaw !== null) hw = yaw + (yaw > Math.PI / 2 ? -8 : 8) * DEG;
    if (peekT > 0 && state !== 'sleep' && state !== 'yawn' && !(state === 'walk' && running)) {
      /* looking down at the end of the ledge it stands on: the head turns toward the nearer end and tips down, eased in and out */
      peekT -= dt;
      var pk = clamp(Math.min(peekMax - peekT, peekT) / 0.6, 0, 1); pk = pk * pk * (3 - 2 * pk);
      hw += ((x < width() / 2 ? 175 : 5) * DEG - hw) * pk; hp += (-0.7 - hp) * pk;
      lookPit = 0;
    }
    if (state === 'lick') { var li = clamp(since / 0.9, 0, 1); hp = (-(0.5 + 0.45 * groomTum(since)) * groomW(since)[0] - 0.75 * groomW(since)[1]) + Math.sin(since * TAU * 2.8) * 0.06 * li; }
    if (state === 'jump') hp = (-0.3 - 0.3 * gs(0.62, 0.95, since)) * (1 - gs(jumpT0 + jumpF, jumpT0 + jumpF + 0.6, since));
    if (state === 'ledge') { var le = clamp(since / 1.1, 0, 1); hp = -0.8 * le * le * (3 - 2 * le) + Math.sin(since * 1.7) * 0.05; }
    if (state === 'walk') hp = running ? -0.04 + Math.sin(walkPh * TAU * 2 + 0.4) * 0.015 : (onMouse ? hp * 0.8 : lookPit) - 0.03 + Math.sin(walkPh * TAU * 2 + 0.9) * 0.03;
    if (peekT > 0 && state === 'walk' && !running) { var pk2 = clamp(Math.min(peekMax - peekT, peekT) / 0.6, 0, 1); pk2 = pk2 * pk2 * (3 - 2 * pk2); hp += (-0.7 - hp) * pk2; }
    if (roam && state === 'walk' && !running) {
      /* near the end of the ledge the cat looks down over the edge */
      var edgeD = dir > 0 ? width() - half() - x : x - half();
      var e0 = clamp(1 - edgeD / (90 * scale), 0, 1), e = e0 * e0 * (3 - 2 * e0);
      hw += (want + (90 * DEG > want ? 1 : -1) * 14 * DEG - hw) * e;
      hp += (-0.62 - hp) * e;
    }
    var lim = (peekT > 0 ? 125 : 72) * DEG;
    hw = yaw + clamp(hw - yaw, -lim, lim);
    hyaw += (hw - hyaw) * Math.min(1, dt * (blend > 1 && since < blend ? 2.2 : state === 'walk' && !running ? 3.5 : 7)); hpitch += (hp - hpitch) * Math.min(1, dt * (state === 'walk' && !running ? 3.5 : 7));
  }
  /* The bells are heavy. Each hangs on a pendulum from the collar: gravity pulls it straight down (whichever way the head is turned), and when the throat speeds up,
     slows down, bobs, or lands from the jump, the bell lags behind and swings, overshoots and settles slowly. The swing is worked out here and given to the shader as
     the direction the bells hang in (in the head's own axes). */
  var COL_W0 = 5, COL_Z = 1.4;   /* the leather collar: slow and overdamped, so it eases into place */
  var BELL_L = 8.9, BELL_W0 = 6.2, BELL_Z = 0.1;   /* length, natural frequency (rad/s: slow, a heavy bell) and damping (low: it keeps swinging) */
  var colS = 0, colV = 0, colTa = 0, colTb = 0;   /* the collar: how far it has slid down the neck (head units) and how fast, and its smoothed tilt */
  var bellTh = [0, 0], bellVel = [0, 0], bellW = null, bellV = null, bellAcc = [0, 0, 0], bellT = -1;
  function bells(p, f, u, s) {
    var dt = bellT < 0 ? 0 : clamp(clock - bellT, 0, 0.05); bellT = clock;
    if (dt > 0) {
      /* where the throat is in the world (units): the cat's place along the ledge, its pose turned by yaw, and the canvas offset while it jumps */
      var A = [p.chest[0] * 0.4 + p.head[0] * 0.6, p.chest[1] * 0.4 + p.head[1] * 0.6, p.chest[2] * 0.4 + p.head[2] * 0.6], cyw = Math.cos(yaw), syw = Math.sin(yaw);
      var Wn = [x / scale + cyw * A[0] - syw * A[2] + jx / scale, A[1] - jy / scale, syw * A[0] + cyw * A[2]];
      if (bellW) {
        var v = [(Wn[0] - bellW[0]) / dt, (Wn[1] - bellW[1]) / dt, (Wn[2] - bellW[2]) / dt];
        if (bellV) { var k = Math.min(1, dt * 25); for (var i = 0; i < 3; i++) bellAcc[i] += (clamp((v[i] - bellV[i]) / dt, -2500, 2500) - bellAcc[i]) * k; }
        bellV = v;
      }
      bellW = Wn;
      /* the acceleration in the pose's own axes, then along the head's forward and side axes */
      var ap = [cyw * bellAcc[0] + syw * bellAcc[2], bellAcc[1], -syw * bellAcc[0] + cyw * bellAcc[2]];
      var af = ap[0] * f[0] + ap[1] * f[1] + ap[2] * f[2], as = ap[0] * s[0] + ap[1] * s[1] + ap[2] * s[2];
      /* the collar is leather: stiff and snug, so it only shifts a little. Its spring is slow and overdamped (no bounce), the pull from the motion is small, and it settles by itself */
      var nx = p.chest[0] - p.head[0], ny = p.chest[1] - p.head[1], nz = p.chest[2] - p.head[2], nl = Math.hypot(nx, ny, nz) || 1;
      var an = (ap[0] * nx + ap[1] * ny + ap[2] * nz) / nl, eq = clamp(0.8 - 1.4 * (ny / nl), -0.4, 2.2);
      for (var jc = 0, nc = Math.max(1, Math.ceil(dt / 0.012)); jc < nc; jc++) {
        colV += (-COL_W0 * COL_W0 * (colS - eq) - 2 * COL_Z * COL_W0 * colV - an * 0.004) * (dt / nc);
        colS = clamp(colS + colV * (dt / nc), -0.6, 2.4);
      }
      var kt = 1 - Math.exp(-dt / 0.3);   /* the tilt follows the bells slowly: a stiff band does not whip about */
      colTa += (bellTh[0] - colTa) * kt; colTb += (bellTh[1] - colTb) * kt;
      var acc = [af, as], n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
      for (var j = 0; j < n; j++) for (var q = 0; q < 2; q++) {
        bellVel[q] += (-BELL_W0 * BELL_W0 * bellTh[q] - 2 * BELL_Z * BELL_W0 * bellVel[q] - acc[q] / BELL_L) * h;
        bellTh[q] = clamp(bellTh[q] + bellVel[q] * h, -0.75, 0.75);
      }
    }
    /* straight down in the head's own axes, mostly (a little towards the head's own down, so the bells stay on the chest when it is lying down), then the swing */
    var g = [-f[1], -u[1], -s[1]], dl = [0.82 * g[0], 0.82 * g[1] - 0.18, 0.82 * g[2]];
    var d = [dl[0] + Math.tan(bellTh[0]), dl[1], dl[2] + Math.tan(bellTh[1])], m = Math.hypot(d[0], d[1], d[2]) || 1;
    var out = [d[0] / m, d[1] / m, d[2] / m];
    /* the collar hangs a little lower at the front (the bells' weight) and tips with the bells' swing */
    out.c = [colS, -0.08 + 0.14 * colTa, 0.14 * colTb];
    return out;
  }
  /* the tail is a real chain of four bones. The pose says where the cat's muscles want it (a spring pulls every joint towards that), and the rest is physics:
     gravity pulls it down a little, the motion of the hips drags it (so it lags behind when the cat sets off, swings on when the cat stops, and floats
     while the cat is in the air), the bones keep their length, and it cannot go through the ledge. Stiffer near the body, looser towards the tip. */
  var TAIL_K = [0, 230, 170, 120, 85], TAIL_Z = 0.4, TAIL_G = 170, TAIL_M = 0.8;
  var tailQ = null, tailU = null, tailT = -1, tailW = null, tailV = null, tailAcc = [0, 0, 0];
  /* the gravity the cat's own springs work against: in the air it is the real gravity of the leap (the body falls with everything on it, so loose parts
     float), on the ledge it is a small weight against the muscles that hold the tail and legs up */
  /* while it peeks the cat is lowered behind the dropdown, and its head bobs up and down over the top edge as if it was being playful; just before the
     crouch it climbs up onto the dropdown. Pixels, positive = down. */
  function peekDip() {
    if (!jumpGo || since >= -0.1) return 0;
    var u = since + PEEK_SECONDS - 0.5, up = clamp((since + 0.5) / 0.4, 0, 1); up = up * up * (3 - 2 * up);
    var bob = 49 + 12 * Math.sin(u * 4.4) + 3 * Math.sin(u * 9.1);
    var start = clamp(u / 0.35, 0, 1);   /* first it rises into view */
    return (bob * (1 - up) + 0 * up + 40 * (1 - start)) * scale;
  }
  function flightG() { var u = since - jumpT0; return state === 'jump' && jumpGo && u >= 0 && u < jumpF ? jumpG / scale : TAIL_G; }
  function tailSim(p) {
    var t = p.tail, dt = tailT < 0 ? 0 : clamp(clock - tailT, 0, 0.05); tailT = clock;
    var tg = t.slice(0, 5), cyw = Math.cos(yaw), syw = Math.sin(yaw), r0 = tg[0];
    /* how the root of the tail is moving in the world, and then in the pose's own axes */
    var Wn = [x / scale + cyw * r0[0] - syw * r0[2] + jx / scale, r0[1] - jy / scale, syw * r0[0] + cyw * r0[2]];
    if (tailW && dt > 0) {
      var v = [(Wn[0] - tailW[0]) / dt, (Wn[1] - tailW[1]) / dt, (Wn[2] - tailW[2]) / dt];
      if (tailV) { var kk = Math.min(1, dt * 25); for (var i = 0; i < 3; i++) tailAcc[i] += (clamp((v[i] - tailV[i]) / dt, -2500, 2500) - tailAcc[i]) * kk; }
      tailV = v;
    }
    tailW = Wn;
    if (!tailQ || opts.manual) { tailQ = tg.map(function (q) { return q.slice(); }); tailU = tg.map(function () { return [0, 0, 0]; }); return t; }   /* the first frame, and a still pose: just as the pose has it */
    if (dt === 0) return tailQ.map(function (q) { return q.slice(); }).concat(t.slice(5));   /* drawn twice in one tick: nothing has moved */
    var ap = [cyw * tailAcc[0] + syw * tailAcc[2], tailAcc[1], -syw * tailAcc[0] + cyw * tailAcc[2]];
    var L = [0, 1, 2, 3, 4].map(function (i) { return i ? Math.hypot(tg[i][0] - tg[i - 1][0], tg[i][1] - tg[i - 1][1], tg[i][2] - tg[i - 1][2]) : 0; });
    var n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, G = flightG();
    for (var st = 0; st < n; st++) {
      tailQ[0] = r0.slice();
      for (var i = 1; i < 5; i++) {
        /* in a hop the tail is held steady: only a little softer and a little more damped, so it makes small movements and settles at once */
        var sp = hopSide && state === 'jump' && jumpGo ? 1 - gs(0.3, 1.2, since - jumpT0 - jumpF) : 0;   /* stiffens again, gradually, as it settles */
        var K = TAIL_K[i] * (1 - 0.1 * sp), C = 2 * (TAIL_Z + 0.12 * sp) * Math.sqrt(K), P = tailQ[i], V = tailU[i], Mt = TAIL_M * (1 + 0.25 * sp);
        for (var a = 0; a < 3; a++) {
          var f = K * (tg[i][a] - P[a]) - C * V[a] - Mt * ap[a] + (a === 1 ? -G : 0);
          V[a] += f * h;
        }
        var Pn = [P[0] + V[0] * h, Math.max(3, P[1] + V[1] * h), P[2] + V[2] * h];
        var ex = Pn[0] - tg[i][0], ey = Pn[1] - tg[i][1], ez = Pn[2] - tg[i][2], em = Math.hypot(ex, ey, ez);
        if (em > 16 + 2 * sp) { var q2 = (16 + 2 * sp) / em; Pn = [tg[i][0] + ex * q2, tg[i][1] + ey * q2, tg[i][2] + ez * q2]; }   /* never far from where the muscles hold it */
        tailQ[i] = Pn;
        /* the bones keep their length: pull this joint back onto a sphere round the one before it */
        var d0 = [Pn[0] - tailQ[i - 1][0], Pn[1] - tailQ[i - 1][1], Pn[2] - tailQ[i - 1][2]], dl = Math.hypot(d0[0], d0[1], d0[2]) || 1, Pc = [tailQ[i - 1][0] + d0[0] / dl * L[i], Math.max(3, tailQ[i - 1][1] + d0[1] / dl * L[i]), tailQ[i - 1][2] + d0[2] / dl * L[i]];
        for (var a2 = 0; a2 < 3; a2++) V[a2] = (Pc[a2] - P[a2]) / h;
        tailQ[i] = Pc;
      }
    }
    return tailQ.map(function (q) { return q.slice(); }).concat(t.slice(5));
  }
  /* The back end of the body in the leap is not rigid. The rump is a mass on a spring behind the chest and the hind paws are masses on springs under it:
     they lag as the cat falls and turns, swing on when the front paws stop it, sink under the impact and rebound. In free fall nothing pulls them, so they
     float with the body. A paw on the ledge is held firm so it never slides. The pose says where the muscles want everything; this only moves it. */
  var RP_K = 120, RP_Z = 0.36, RP_M = 2.4, RP_L = [8, 9, 3], PW_KA = 55, PW_KP = 520, PW_Z = 0.4, PW_M = 1.5, PW_L = 12;
  var rpO = [0, 0, 0], rpU = [0, 0, 0], pwO = [[0, 0, 0], [0, 0, 0]], pwU = [[0, 0, 0], [0, 0, 0]], rpT = -1;
  function lim(v, L) { return L * Math.tanh(v / L); }
  function rumpSim(p, tailPts) {
    var live = state === 'jump' && jumpGo && !opts.manual, dt = rpT < 0 ? 0 : clamp(clock - rpT, 0, 0.05); rpT = clock;
    if (!live) { rpO = [0, 0, 0]; rpU = [0, 0, 0]; pwO = [[0, 0, 0], [0, 0, 0]]; pwU = [[0, 0, 0], [0, 0, 0]]; return [p, tailPts]; }
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), ap = [cyw * tailAcc[0] + syw * tailAcc[2], tailAcc[1], -syw * tailAcc[0] + cyw * tailAcc[2]];
    var u = since - jumpT0, an = [ap[0], ap[1] + (u >= 0 && u < jumpF ? jumpG / scale : 0), ap[2]];   /* in free fall the body and the rump fall together */
    var hkk = p.hk || [0.7, 0.7], w = [0, 1].map(function (i) { return clamp(1 - (p.legs[i][2][1] - 3.6) / 5, 0, 1); });
    var n = dt > 0 ? Math.max(1, Math.ceil(dt / 0.012)) : 0, h = n ? dt / n : 0, C = 2 * RP_Z * Math.sqrt(RP_K);
    for (var st = 0; st < n; st++) {
      for (var a = 0; a < 3; a++) {
        rpU[a] += (-RP_K * rpO[a] - C * rpU[a] - RP_M * an[a]) * h;
        rpO[a] = lim(rpO[a] + rpU[a] * h, RP_L[a]);
      }
      for (var i = 0; i < 2; i++) {
        var K = PW_KA + (PW_KP - PW_KA) * w[i], Cp = 2 * PW_Z * Math.sqrt(K);
        for (var b = 0; b < 3; b++) {
          pwU[i][b] += (-K * pwO[i][b] - Cp * pwU[i][b] - PW_M * (1 - w[i]) * an[b]) * h;
          pwO[i][b] = lim(pwO[i][b] + pwU[i][b] * h, PW_L);
        }
      }
    }
    var q = {}; for (var k in p) q[k] = p[k];
    q.hip = [p.hip[0] + rpO[0], p.hip[1] + rpO[1], p.hip[2] + rpO[2]];
    q.legs = p.legs.map(function (l, i) {
      if (i > 1) return l;
      var hh = [l[0][0] + rpO[0], l[0][1] + rpO[1], l[0][2] + rpO[2]], f = 1 - w[i], pp = l[2];
      var P = [pp[0] + rpO[0] * f + pwO[i][0], Math.max(3.6, pp[1] + rpO[1] * f + pwO[i][1]), pp[2] + rpO[2] * f + pwO[i][2]];
      return leg(hh, reach(hh, P, 25, -1, hkk[i]), P);
    });
    q.arch = (p.arch || 0) + clamp(-rpO[1] * 0.7, -2, 5);
    return [q, tailPts.map(function (t) { return [t[0] + rpO[0], t[1] + rpO[1], t[2] + rpO[2]]; })];
  }
  /* the tail is never a straight rod: from the root on, each joint turns a little over the one before, tip up and forward (a cat's tail curls up and over, never stiff).
     A tail that already bends more than that is left as it is. And the root of the tail is always on the rump: if a pose or a spring ever puts it off the body, it is put back */
  function curveTail(P, hip, rh) {
    var out = [P[0].slice()], prev = null, MIN = 0.3;
    for (var i = 1; i < 5 && i < P.length; i++) {
      var sx = P[i][0] - P[i - 1][0], sy = P[i][1] - P[i - 1][1], sz = P[i][2] - P[i - 1][2], lp = Math.hypot(sx, sy), ang = Math.atan2(sy, sx);
      if (i >= 2) {
        var turn = ang - prev; while (turn > Math.PI) turn -= TAU; while (turn < -Math.PI) turn += TAU;
        ang = prev + Math.min(turn, -MIN);
      }
      prev = ang;
      out.push([out[i - 1][0] + lp * Math.cos(ang), Math.max(3, out[i - 1][1] + lp * Math.sin(ang)), out[i - 1][2] + sz]);
    }
    var last = out.length - 1, shift = [out[last][0] - P[last][0], out[last][1] - P[last][1], out[last][2] - P[last][2]];
    for (var k = out.length; k < P.length; k++) out.push([P[k][0] + shift[0], P[k][1] + shift[1], P[k][2] + shift[2]]);
    var d = Math.hypot(out[0][0] - hip[0], out[0][1] - hip[1], out[0][2] - hip[2]), R = rh || 18;
    if (d > R + 1) {
      var f = R / d, sh = [hip[0] + (out[0][0] - hip[0]) * f - out[0][0], hip[1] + (out[0][1] - hip[1]) * f - out[0][1], hip[2] + (out[0][2] - hip[2]) * f - out[0][2]];
      out = out.map(function (q) { return [q[0] + sh[0], q[1] + sh[1], q[2] + sh[2]]; });
    }
    return out;
  }
  function render() {
    var rs = rumpSim(current, tailSim(current)), p = rs[0], tailPts = curveTail(rs[1], rs[0].hip, rs[0].rh), J = [p.hip, p.chest, p.head];
    p.legs.forEach(function (l) { J.push(l[0], l[1], l[2]); });
    J = J.concat(curlEnd(tailPts)); while (J.length < 24) J.push([0, 0, 0]);
    /* a cat's hind leg has three bones: the thigh runs forward-down to the stifle (the knee), the shin back to the hock, then the long foot bone down to the paw.
       The legs carry the hock (the joint that bends backward); the stifle is worked out here, in front of the line from hip to paw */
    p.legs.slice(0, 2).forEach(function (l) {
      var H = l[0], K = l[1], P = l[2], dx = P[0] - H[0], dy = P[1] - H[1], dd = Math.hypot(dx, dy) || 1, nx = -dy / dd, ny = dx / dd;
      var off = (K[0] - H[0]) * nx + (K[1] - H[1]) * ny, mx = (H[0] + K[0]) / 2, my = (H[1] + K[1]) / 2;
      J.push([mx - nx * 0.45 * off, my - ny * 0.45 * off, (H[2] + K[2]) / 2]);
    });
    var rel = hyaw - yaw, pt = p.pitch + (state === 'sleep' ? 0 : hpitch), rl = p.roll + (pet ? Math.sin(clock * 5) * 0.14 : 0);
    var cy = Math.cos(rel), sy = Math.sin(rel), cp = Math.cos(pt), sp = Math.sin(pt), cr = Math.cos(rl), sr = Math.sin(rl);
    /* world-to-head: rows are the head's forward, up and side axes */
    var f = [cy * cp, sp, sy * cp], u0 = [-cy * sp, cp, -sy * sp], s0 = [-sy, 0, cy];
    var u = [0, 1, 2].map(function (i) { return u0[i] * cr + s0[i] * sr; }), s = [0, 1, 2].map(function (i) { return s0[i] * cr - u0[i] * sr; });
    var bellDir = bells(p, f, u, s);
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.res, cv.width, cv.height); gl.uniform1f(U.yaw, yaw);
    gl.uniform1f(U.eye, p.eye); gl.uniform1f(U.happy, pet ? 1 : p.happy);
    gl.uniform1f(U.beans, p.beans); gl.uniform1f(U.yawn, p.yawn || 0); gl.uniform1f(U.arch, p.arch || 0); gl.uniform1f(U.waist, p.waist || 0); gl.uniform1f(U.neck, p.neck || 1); gl.uniform1f(U.shade, shade); gl.uniform3f(U.bellD, bellDir[0], bellDir[1], bellDir[2]); gl.uniform3f(U.collarU, bellDir.c[0], bellDir.c[1], bellDir.c[2]); gl.uniform1f(U.rh, p.rh); gl.uniform1f(U.rc, p.rc);
    gl.uniform3fv(U.J, new Float32Array([].concat.apply([], J)));
    gl.uniformMatrix3fv(U.headM, false, new Float32Array([f[0], u[0], s[0], f[1], u[1], s[1], f[2], u[2], s[2]].map(function (v) { return v / 0.68; })));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    var left = x - W * scale / 2;
    cv.style.transform = 'translate(' + (left + jx) + 'px,' + jy + 'px)';
    cv.style.clipPath = baseClip;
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
  function place() { x = roam ? (width() < 2 * half() ? width() / 2 : clamp(x || width() - half() - 40, half(), Math.max(half(), width() - half()))) : width() / 2; }
  function start() {
    cv.style.visibility = ''; inFront(false); hit.style.display = ''; jx = 0; jy = 0; shade = 1; jumpGo = false; readyAt = -1;
    cancelAnimationFrame(raf); last = 0; place(); state = first; step = startStep; since = 0; from = null; if (first === 'lie') { lickMirror = Math.random() < 0.5; yaw = (lickMirror ? 5 : 175) * DEG; } current = poses[first](0); current.happy = 0;
    if (startAsleep) { since = 20; zA = 1; lickMirror = recall() ? !!recall().mirror : false;   /* it sleeps on the side it was lying on, however often the page is reloaded */
      yaw = (lickMirror ? 180 - rest.sleep : rest.sleep) * DEG; hyaw = yaw; current = poses.sleep(since); current.happy = 0; }   /* fast asleep, curled up on the spot */
    if (roam && !rm.matches && !opts.manual && !introDone) { state = 'jump'; yaw = JUMP_YAW * DEG; current = poses.jump(0); current.happy = 0; cv.style.visibility = 'hidden'; hit.style.display = 'none'; shade = 0; jy = -9999; }
    render();
    if (!rm.matches && !opts.manual) raf = requestAnimationFrame(frame);
  }
  function onMove(e) { mouse = [e.clientX, e.clientY]; mouseAt = clock; }
  hit.addEventListener('click', function () {
    if (paused || rm.matches) return;
    /* a tap on a sleeping cat wakes it casually: the eyes open and it lifts its head where it lies, still facing the way it slept: no turning, no looking round */
    if (hibernating) { wake(); if (opts.onWake) opts.onWake(); return; }   /* a tap wakes a hibernating cat for good */
    if (state === 'sleep') { step = Math.max(0, script.indexOf('lie')); go('lie'); blend = 2.2; keepYaw = yaw; return; }
    pet = 2.2; if (state === 'walk') { cancelBedtime(); step = Math.max(0, script.indexOf('lie')); go('lie'); }
    if (opts.onTap) opts.onTap();   /* the page opens its action wheel round the cat */
  });
  /* a click near one end of the sheet's top edge, when the cat is over on the other side, calls it over: it runs to that end, stops at the edge and looks down over it.
     The click is only listened to, never stopped, so buttons, links and file drops work as usual. */
  function onEdgeClick(e) {
    if (!roam || opts.routine === 'phone' || paused || rm.matches || opts.manual || !introDone || state === 'jump' || (running && toEdge) || menuOpen) return;   /* the phone's cat never runs over */
    if (e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,label,summary,[data-cat-wheel]')) return;
    var r = box.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, zone = 90 * scale;
    if (py < r.height - 40 * scale || py > r.height + 100 * scale) return;   /* along the top edge of the sheet */
    var left = px >= -zone * 0.4 && px <= zone, right = px >= r.width - zone && px <= r.width + zone * 0.4;
    if (!(left && x > width() / 2) && !(right && x < width() / 2)) return;   /* only from the opposite side */
    step = Math.max(0, script.indexOf('edge')); zA = state === 'sleep' ? zA : 0; cancelBedtime(); go('dash');
  }
  /* pointing at the cat with a mouse for a moment opens the page's action wheel round it (a touch or a click uses the tap above) */
  var hoverTimer = 0;
  hit.addEventListener('pointerenter', function (e) {
    if (e.pointerType !== 'mouse' || !opts.onHover) return;
    clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { if (!paused && !rm.matches) opts.onHover(); }, 220);
  });
  hit.addEventListener('pointerleave', function () { clearTimeout(hoverTimer); });
  window.addEventListener('click', onEdgeClick);
  window.addEventListener('pointermove', onMove);
  var ro = window.ResizeObserver ? new ResizeObserver(function () { place(); if (current) render(); }) : null;
  if (ro) ro.observe(box);
  /* what the cat was doing, kept for the next roaming cat, unless it was still dropping in */
  function save() {
    if (!roam || !introDone || state === 'jump') return;
    remember({ state: state, step: step, since: since, clock: clock, at: (x - half()) / Math.max(1, width() - 2 * half()), yaw: yaw, hyaw: hyaw, mirror: lickMirror, zA: zA, bedtime: bedtime.slice(), qHold: qHold });
  }
  /* a reload or closing the tab does not stop the cat, so it is saved as the page goes */
  window.addEventListener('pagehide', save);
  /* a phone's browser takes the context away when it is short of memory or has been in the background: asking for it
     back, and then setting it up afresh, brings the cat back */
  function onLost(e) { e.preventDefault(); }
  function onRestored() { setup(); if (current) render(); }
  cv.addEventListener('webglcontextlost', onLost);
  cv.addEventListener('webglcontextrestored', onRestored);
  rm.addEventListener('change', start);
  start();
  /* picks up from where the last roaming cat was taken away: it stays in the same behaviour, at the same moment of it */
  if (roam && recall() && !rm.matches) {
    var m = MEMORY;
    x = clamp(half() + m.at * Math.max(0, width() - 2 * half()), half(), Math.max(half(), width() - half()));
    /* a reload: the cat drops in again, onto the spot where it stood, and the rest is not picked up */
    if (introDone && !startAsleep) {
    yaw = m.yaw; hyaw = m.hyaw; zA = m.zA;
    /* a shuffled routine has no place to go back to in the saved order: when the behaviour it was in ends, it starts the groups of this round from the top */
    if (shuffled) { step = script.length - 1; keepRound = true; } else step = m.step % script.length;
    if (STAYS.indexOf(m.state) >= 0) {
      bedtime = m.bedtime.slice(); qHold = m.qHold; go(m.state); lickMirror = m.mirror; keepYaw = null;
      from = null; since = m.since; clock = m.clock; blend = 0.7; current = poses[m.state](m.since); current.happy = 0;
    } else { go(script[step] === 'walk' || script[step] === 'run' || script[step] === 'edge' ? 'sit' : script[step]); from = null; current = poses[state](0); current.happy = 0; }
    }
    render();
  }
  return {
    pause: function (v) { paused = v; },
    hibernate: hibernate,
    wake: wake,
    isHibernating: function () { return hibernating; },
    state: function () { return state; },   /* what it is doing now: for tests */
    /* the action wheel: menu(true) stops the cat where it is (a walking cat sits down) and holds it there, and returns where it is on the screen
       ({ x, y, scale }: the middle of the cat in page pixels) so the page can draw the wheel round it; null when the cat can't be asked now.
       menu(false) lets the routine carry on. */
    menu: function (on) {
      if (!on) { menuOpen = false; return null; }
      if (!roam || paused || rm.matches || opts.manual || !introDone || state === 'jump' || (running && toEdge)) return null;
      menuOpen = true;
      if (state === 'walk') { step = Math.max(0, script.indexOf('sit')); go('sit'); }
      var r = box.getBoundingClientRect();
      return { x: r.left + x, y: r.bottom - 36 * scale, scale: scale };
    },
    /* for testing: go straight to a behaviour (lie, sit, scratch, walk, run, stretch, yawn, sleep), and carry on from there */
    /* whether another ledge is in reach to hop to now (the wheel only offers the hop then) */
    canHop: function () { return !paused && !rm.matches && !opts.manual && state !== 'jump' && !hopWalk && !!otherLedge(); },
    play: function (name) {
      /* in the air, on a leap or the drop in, it takes no orders: a test button pressed then would put it down on nothing */
      if (state === 'jump') return;
      /* tour: runs up to the end of the ledge and leaps, and does it again on every block it can land on, one after another, the way the toolbar is laid out */
      /* blocks: the same, one way only: along the blocks to the last one, and it stops there */
      if (name === 'tour' || name === 'blocks') {
        if (!roam || paused || rm.matches || opts.manual || state === 'jump' || hopWalk) return;
        var d = otherLedge(-1) ? -1 : otherLedge(1) ? 1 : 0;
        if (!d) return;
        cancelBedtime(); forceFace = true; zA = state === 'sleep' ? zA : 0; tourDir = chainDir = d; tourLaps = name === 'tour' ? 4 : 1; runAfter = false;
        step = Math.max(0, script.indexOf('hop')); go('hop');
        return;
      }
      if (name !== 'hop') { tourDir = chainDir = tourLaps = 0; tourRun = false; }
      /* hop: walks to the end of the ledge next to the other one and leaps across, then carries on from there */
      if (name === 'hop') {
        if (!roam || paused || rm.matches || opts.manual || state === 'jump' || hopWalk || !otherLedge()) return;
        cancelBedtime(); forceFace = true; zA = state === 'sleep' ? zA : 0; step = Math.max(0, script.indexOf('hop')); go('hop');
        return;
      }
      /* bedtime: stretch, sit, lie, yawn, then sleep */
      if (name === 'bedtime') { startBedtime(); return; }
      cancelBedtime();
      /* the jump in from the right edge of the screen, again */
      if (name === 'jump') {
        if (!roam || rm.matches || opts.manual) return;
        /* the drop in is onto the ledge it stands on now, at the spot where it stands (the sheet's ledge, or the side panel's) */
        x = clamp(x, half(), Math.max(half(), width() - half()));
        dropAbove = true;
        hopTo = null; hopWalk = false; hopSrc = null; hopSide = false; hopAfter = -1; runAfter = false; hopHome = false; jumpYaw = JUMP_YAW; jumpSteep = 1.1;
        introDone = false; jumpGo = false; readyAt = clock - 0.7; zA = 0; jx = 0; jy = -9999; shade = 0;
        state = 'jump'; since = 0; from = null; keepYaw = null; yaw = JUMP_YAW * DEG; current = poses.jump(0); current.happy = 0;
        cv.style.visibility = 'hidden'; hit.style.display = 'none';
        return;
      }
      if (rm.matches) return; var at = script.indexOf(KNOWN[name] || name);
      step = at < 0 ? script.length - 1 : at; zA = state === 'sleep' ? zA : 0; go(name); if (name === 'sleep') blend = 1.2;
    },
    /* for testing: the cat runs to the far end of the ledge, stops at the edge and looks down over it, then carries on from there */
    peek: function () {
      if (rm.matches) return;
      cancelBedtime();
      step = Math.max(0, script.indexOf('edge')); zA = state === 'sleep' ? zA : 0; go('dash');
    },
    /* the run button: the cat gets up and runs the way it is facing, to the end of the ledge, stops at the edge and looks down over it, then carries on from there */
    run: function () {
      tourDir = chainDir = tourLaps = 0; tourRun = false;
      if (!roam || paused || rm.matches || opts.manual || !introDone || state === 'jump' || (running && toEdge)) return;
      /* on a block of the page too short to run along: it leaps back to its own ledge, and runs from there */
      if (box !== home && home.isConnected && Math.max(0, width() - 2 * half()) < 100 * scale) {
        cancelBedtime(); forceFace = true; zA = state === 'sleep' ? zA : 0; runAfter = true; hopHome = true; step = Math.max(0, script.indexOf('hop')); go('hop');
        return;
      }
      /* on its own ledge, with the Select all link about: the run is straight along the row up to the link, and its finish line is the end of the text (no leap) */
      finishX = null;
      if (box === home && opts.ledges) {
        var stopAt = limitX();
        if (stopAt !== null && stopAt < x - 60 * scale) finishX = stopAt;   /* it stops in front of the text, with its nose at the end of it, and never goes over it */
      }
      cancelBedtime(); forceFace = true; step = Math.max(0, script.indexOf('edge')); zA = state === 'sleep' ? zA : 0; go('dash');
    },
    stop: function () {
      save();
      window.removeEventListener('pagehide', save);
      clearTimeout(hoverTimer); cancelAnimationFrame(raf); window.removeEventListener('click', onEdgeClick); window.removeEventListener('pointermove', onMove); rm.removeEventListener('change', start); if (ro) ro.disconnect(); cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored); if (!gl.isContextLost()) { gl.clear(gl.COLOR_BUFFER_BIT); SPARES.push(cv); } cv.remove(); hit.remove(); zs.forEach(function (zn) { zn.remove(); }); },
    show: function (name, t, face) { running = name === 'run'; if (running) { name = 'walk'; walkN = 1e3; walkPh = 500; } state = name; from = null; current = poses[name](t); if (current.happy === undefined) current.happy = 0;
      yaw = (face === undefined ? (name === 'walk' ? 5 : rest[name]) : face) * DEG; hyaw = yaw + clamp((name === 'sleep' ? yaw / DEG + 8 : name === 'lie' ? 112 : name === 'walk' ? yaw / DEG + (90 - yaw / DEG) * 0.12 : 90) * DEG - yaw, -72 * DEG, 72 * DEG); render(); },
    advance: function (secs) { for (var i = 0; i < secs * 30; i++) tick(1 / 30); render(); return { x: x, state: state }; }
  };
}

/* The device forgets the cat: where it was standing and what it was doing, so a cat brought back starts afresh with its entrance jump.
   (Call it once the cat has been taken away: taking it away is what saves its place.) */
function forgetCat() {
  MEMORY = null; JUMPED_IN = false;
  try { localStorage.removeItem(STORE); } catch (e) { /* nothing was kept */ }
}

export { createCat3D, forgetCat };
