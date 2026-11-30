/* Monkey Family — Coco Ninja (couper les fruits au doigt, façon Fruit Ninja)
   Les fruits sont lancés depuis le bas de l'écran ; on les tranche en glissant le doigt (ou la souris, bouton appuyé).
   Banane 1 point, noix de coco 1, ananas 3, banane dorée 5 ; 3 fruits ou plus d'un même geste = combo (+1 par fruit).
   Un fruit qui retombe sans être coupé coûte une vie (3 vies) ; couper une ruche termine la partie.
   Les lancers sont les mêmes pour tout le monde pendant une manche (tirés à partir de la date de la manche).
   Une manche va de 18 h à 18 h. 5 parties par manche : la 1re gratuite, puis 1 🍌. On garde la meilleure.
   À 18 h, le serveur classe la manche et donne les récompenses (comme Flying Monkey, Monkey Rush et Monkey Jump).
   Chaque partie a un jeton du serveur (mf_ninja_*, supabase-ninja.sql) qui refuse les scores impossibles.
   Visible par l'admin seulement tant que le jeu n'est pas ouvert (réglages admin → « Ouvrir à tous »). */
(function(){
"use strict";

// Visuels de Kévin (packs/ninja-*, faits avec ChatGPT le 30/11) + la banane de Flying Monkey.
// Si une image manque, le dessin en code prend le relais.
const P="packs/ninja-";
const IMG={banana:"packs/fly-banana.webp",bg:P+"fond.webp",coco:P+"coco.webp",ana:P+"ananas.webp",hive:P+"ruche.webp",gold:P+"doree.webp"};
const LOGO=P+"titre.webp",HERO=P+"singe.webp";
// taille dessinée de chaque image (× le rayon de coupe du fruit)
const SZ={coco:2.45,ana:3,hive:3.3,gold:2.9};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ERR={no_bananas:"Pas assez de bananes.",ninja_limit:"Plus de parties dans cette manche : reviens après 18 h !",ninja_closed:"Coco Ninja n'est pas ouvert en ce moment.",
 ninja_token:"Cette partie n'est plus valable.",not_member:"Ton accès est en pause."};
const errText=e=>{const m=String(e&&e.message||e);const k=Object.keys(ERR).find(x=>m.includes(x));return k?ERR[k]:"Connexion impossible : réessaie dans un instant.";};
const rpc=(n,a)=>window.MF_RPC(n,a||{});
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse=matchMedia("(pointer: coarse)").matches;
const MED=["🥇","🥈","🥉"];
const rew=x=>{const b=+(x&&x.boost)||0,n=+(x&&x.ban)||0;return [b?`${b} booster${b>1?"s":""}`:"",n?`${n} 🍌`:""].filter(Boolean).join(" + ");};
const dur=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000);return h?`${h} h ${String(m).padStart(2,"0")}`:`${Math.max(1,m)} min`;};

/* ---------- style ---------- */
const CSS=`#mfNINJA{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;align-items:center;overflow:hidden;overscroll-behavior:none;touch-action:manipulation;color:#f6f0d8;font:16px/1.45 Quicksand,system-ui,sans-serif;
 background:#0f3b2a;background-image:radial-gradient(ellipse at 50% 0,#2f7a4d,#0f3b2a 55%,#08231a)}
#mfNINJA[hidden]{display:none}
#mfNINJA *{box-sizing:border-box;min-width:0}
#mfNINJA [hidden]{display:none!important}
#mfNINJA,#mfNINJA *{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
#mfNINJA button:focus-visible{outline:3px solid #8fd3ff;outline-offset:2px}
.nj-top{flex:none;position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:4px;padding:max(8px,env(safe-area-inset-top)) 58px 4px}
.nj-logo{display:block;height:clamp(48px,9svh,96px);width:auto;max-width:100%;filter:drop-shadow(0 6px 10px rgba(0,0,0,.5))}
.nj-logoT{margin:0;font:400 clamp(26px,7vw,36px)/1.1 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 3px 0 #6b3f1d}
.nj-btn{position:absolute;top:max(8px,env(safe-area-inset-top));width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(10,30,18,.8);color:#ffd23f;font:700 19px Quicksand,sans-serif;cursor:pointer;display:grid;place-items:center}
.nj-btn.l{left:10px}.nj-btn.r{right:10px}
.nj-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 8px}
.nj-chip{background:#2a1a0c;border:1px solid #6b4520;border-radius:999px;padding:3px 10px;font-weight:700;font-size:13.5px;white-space:nowrap}
.nj-chip b{color:#ffd23f}
.nj-main{flex:1;min-height:0;width:100%;display:flex;align-items:flex-start;justify-content:center;padding:4px 8px max(10px,env(safe-area-inset-bottom))}
.nj-cab{position:relative;flex:none;border-radius:18px;padding:8px;background:linear-gradient(180deg,#8a5a2e,#5a3618);box-shadow:0 14px 30px rgba(0,0,0,.55),inset 0 2px 0 rgba(255,255,255,.2)}
.nj-scr{position:relative;width:100%;height:100%;border-radius:11px;overflow:hidden;box-shadow:inset 0 0 0 2px rgba(0,0,0,.5);touch-action:none;cursor:pointer}
.nj-scr canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.nj-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 12px;background:rgba(6,32,20,.62);overflow-y:auto;overscroll-behavior:contain;cursor:default;text-align:center}
.nj-ov h3{margin:2px 0 0;font:400 clamp(22px,4.2svh,30px)/1.1 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 3px 0 rgba(0,0,0,.5)}
.nj-ov p{margin:0}
.nj-big{min-height:54px;padding:8px 24px;border-radius:16px;border:0;background:#ffd23f;color:#3b2410;font:400 19px "Titan One",sans-serif;cursor:pointer;box-shadow:0 4px 0 #b8901a}
.nj-big:active{transform:translateY(2px);box-shadow:0 2px 0 #b8901a}
.nj-big:disabled{background:#4a4030;color:#a09880;box-shadow:none;cursor:default}
.nj-sub{font-size:13.5px;font-weight:700;color:#e3efd9;text-shadow:0 1px 3px #000}
.nj-score{font:400 clamp(44px,9svh,64px)/1 "Titan One",sans-serif;color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.45)}
.nj-res{font:700 15px Quicksand,sans-serif;color:#ffe7a8}
.nj-res.win{color:#8fe3a8}
.nj-board{width:100%;max-width:340px;margin-top:2px;text-align:left}
.nj-board h4{margin:6px 0 4px;font:400 15px "Titan One",sans-serif;color:#ffd23f;display:flex;justify-content:space-between;gap:8px}
.nj-board h4 small{font:700 12px Quicksand,sans-serif;color:#cfe0c8;white-space:nowrap}
.nj-board ol{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.nj-board li{display:grid;grid-template-columns:2em minmax(0,1fr) auto auto;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:rgba(0,0,0,.35);font-size:14px}
.nj-board li.me{background:rgba(255,210,63,.18);box-shadow:inset 0 0 0 2px #ffd23f}
.nj-board .rk{font:400 15px "Titan One",sans-serif;text-align:center}
.nj-board .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
.nj-board .sc{font:400 16px "Titan One",sans-serif;color:#fff;white-space:nowrap;text-align:right}
.nj-board .rw{font-size:12px;font-weight:700;color:#ffe7a8;white-space:nowrap;text-align:right}
.nj-board .empty{color:#cfe0c8;font-size:14px;padding:6px 2px}
.nj-panel{position:absolute;top:0;left:0;bottom:0;z-index:30;width:min(400px,100%);overflow-y:auto;overscroll-behavior:contain;background:#14301f;border-right:1px solid #2f5a3a;
 padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));box-shadow:20px 0 40px rgba(0,0,0,.5);transform:translateX(-105%);transition:transform .25s;visibility:hidden}
.nj-panel.open{transform:none;visibility:visible}
.nj-ph{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.nj-panel h3{font:400 19px "Titan One",sans-serif;color:#ffd23f;margin:14px 0 6px}
.nj-ph h3{margin:0}
.nj-panel p,.nj-panel li{color:#d6e4cc;font-size:14px}
.nj-panel ul.r{margin:4px 0;padding-left:18px}
.nj-rw{width:100%;border-collapse:collapse;font-size:14px}
.nj-rw td{padding:3px 4px;border-bottom:1px solid #2a4a32;color:#d6e4cc}
.nj-rw td:last-child{text-align:right;font-weight:700;color:#ffd23f}
.nj-hist{list-style:none;margin:0;padding:0;font-size:14px}
.nj-hist li{padding:5px 0;border-bottom:1px solid #2a4a32}
.nj-hist:empty::after{content:"Aucune partie pour l'instant.";color:#9fb59a}
.nj-hero{display:block;height:clamp(70px,15svh,150px);width:auto;filter:drop-shadow(0 6px 10px rgba(0,0,0,.5))}
@media(max-height:700px){.nj-hero{display:none}}
.nj-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.nj-btns button{min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid #3f6a4a;background:#1f4a30;color:#f6f0d8;font:700 14px Quicksand,sans-serif;cursor:pointer}
.nj-btns button.on{background:#ffd23f;color:#3b2410;border-color:#ffd23f}
.nj-toast{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));z-index:40;transform:translate(-50%,12px);background:#1f4a30;border:1px solid #ffd23f;border-radius:14px;padding:9px 14px;font-weight:700;font-size:14px;max-width:92%;transition:transform .3s,opacity .3s;pointer-events:none;opacity:0}
.nj-toast.on{transform:translate(-50%,0);opacity:1}
@media(max-height:640px){.nj-logo{height:40px}.nj-big{min-height:46px}}
@media(prefers-reduced-motion:reduce){.nj-toast,.nj-panel{transition:none}.nj-big:active{transform:none}}
.nj-ctrl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;font-size:13.5px;font-weight:700;color:#e3efd9;text-shadow:0 1px 3px #000}
.nj-ctrl button{min-height:40px;padding:4px 14px;border-radius:999px;border:1px solid #6b8a5a;background:rgba(10,30,18,.75);color:#f6f0d8;font:700 14px Quicksand,sans-serif;cursor:pointer}
.nj-ctrl button[aria-pressed="true"]{background:#ffd23f;color:#3b2410;border-color:#ffd23f}
`;

/* ---------- état serveur ---------- */
let root=null,USER=null,ADMIN=false,S=null,skew=0,busy=false;
const $=s=>root.querySelector(s);
const nowS=()=>Date.now()+skew;
function take(info){if(!info)return;S=info;if(info.now)skew=+info.now-Date.now();try{if(info.state&&window.MF_APPLY)window.MF_APPLY(info.state);}catch(e){}}

/* ---------- sons ---------- */
let AC=null;
function ac(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)();}catch(e){}}if(AC&&AC.state==="suspended")AC.resume().catch(()=>{});return AC;}
function beep(f,t0,d,vol,type,f2){const a=AC;if(!a)return;try{const o=a.createOscillator(),g=a.createGain();o.type=type||"square";o.frequency.setValueAtTime(f,a.currentTime+t0);if(f2)o.frequency.exponentialRampToValueAtTime(f2,a.currentTime+t0+d);g.gain.setValueAtTime(vol,a.currentTime+t0);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+t0+d);o.connect(g).connect(a.destination);o.start(a.currentTime+t0);o.stop(a.currentTime+t0+d+.02);}catch(e){}}
let NB=null;  // bruit blanc pour le « chhk » de la lame
function swish(vol){const a=AC;if(!a)return;try{if(!NB){NB=a.createBuffer(1,a.sampleRate*.25|0,a.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);}
 const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=NB;f.type="bandpass";f.frequency.value=2600+Math.random()*1400;f.Q.value=1.2;g.gain.value=vol;s.connect(f).connect(g).connect(a.destination);s.start();}catch(e){}}
const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms);}catch(e){}};

/* ---------- les lancers (même suite pour tout le monde dans une manche) ----------
   GEN-BEGIN (bloc recopié tel quel par la simulation du plafond anti-triche) */
const W=420,H=640,G=980;
const KINDS={ban:{r:27,p:1},coco:{r:26,p:1},ana:{r:30,p:3},gold:{r:24,p:5},hive:{r:30,p:0}};
function seedOf(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function mulberry(a){return function(){a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// renvoie next() → {at, objs:[{k,x,vx,vy,vr,dt}]} : une volée lancée à l'instant at (s), dt = léger décalage de chaque fruit
function makeGen(seed){const R=mulberry(seed);let T=1;
 return function next(){const at=T;
  const n=1+Math.floor(R()*Math.min(4,1+at/20))+(at>45&&R()<.15?1:0);
  const rafale=n>1&&R()<.35,objs=[];
  for(let i=0;i<n;i++){
   const q=R(),ph=at<6?0:Math.min(.2,.05+at/500);
   let k=q<ph?"hive":q<ph+.035?"gold":(at>=12&&q<ph+.155)?"ana":q<ph+.45?"coco":"ban";
   if(n===1&&k==="hive"&&at<20)k="coco";
   const x=50+R()*320,peak=70+R()*200,vy=-Math.sqrt(2*G*(H+40-peak)),ft=-2*vy/G,tx=80+R()*260;
   const vx=Math.max(-170,Math.min(170,(tx-x)/ft));   // arrive sur tx à la retombée : reste dans l'écran
   objs.push({k,x,vx,vy:k==="gold"?vy*1.04:vy,vr:(R()-.5)*6,dt:rafale?i*.16:0});}
  T+=Math.max(.6,1.7-at*.012);
  return {at,objs};};}
/* GEN-END */

/* ---------- le jeu (coordonnées logiques 420 × 640, y vers le bas) ---------- */
const LIVES=3;
const IM={};let cv=null,cx=null,dpr=1,raf=0,last=0,goldImg=null;
const ok=n=>IM[n]&&IM[n].complete&&IM[n].naturalWidth>0;
let mode="menu",t=0,score=0,lives=LIVES,nCut=0,bestCombo=0,objs=[],halves=[],parts=[],splats=[],pops=[],miss=[],trail=[],
 gen=null,nextV=null,queue=[],down=false,stroke=0,comboN=0,comboT=-9,comboX=0,comboY=0,shake=0,flash=0,deadAt=0,why="lives",token=null,playT=0,decoT=0,oid=0;
const rnd=(a,b)=>a+Math.random()*(b-a);

function reset(){t=0;score=0;lives=LIVES;nCut=0;bestCombo=0;objs=[];halves=[];parts=[];splats=[];pops=[];miss=[];trail=[];queue=[];
 comboN=0;comboT=-9;shake=0;flash=0;playT=0;decoT=.4;gen=null;nextV=null;}
function launch(o){objs.push({id:++oid,k:o.k,x:o.x,y:H+40,vx:o.vx,vy:o.vy,r:KINDS[o.k].r,rot:Math.random()*6,vr:o.vr,deco:!!o.deco,bz:Math.random()*6});}
function burst(x,y,c,n,s,l){for(let i=0;i<n;i++){const a=Math.random()*6.28,v=rnd(.3,1)*(s||220);parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-60,l:rnd(.35,.75)*(l||1),c,r:rnd(2,4.5)});}}
const JUICE={ban:"#ffe066",coco:"#f4efe2",ana:"#ffc93c",gold:"#ffd23f",hive:"#ffb300"};
function flushCombo(){if(comboN>=3){score+=comboN;bestCombo=Math.max(bestCombo,comboN);
  pops.push({x:comboX,y:comboY-30,txt:`Combo ×${comboN} · +${comboN}`,l:1.3,big:true});[523,659,784,1047].slice(0,Math.min(4,comboN-1)).forEach((f,i)=>beep(f,i*.06,.12,.04,"triangle"));vib(25);}
 comboN=0;}
function cut(o,ang){o.cut=true;
 if(o.k==="hive"){if(mode==="play"){burst(o.x,o.y,"#ffb300",26,320,1.4);burst(o.x,o.y,"#222",14,260,1.4);die("hive");}return;}
 const pts=KINDS[o.k].p;score+=pts;nCut++;
 pops.push({x:o.x,y:o.y-o.r,txt:"+"+pts,l:.8,gold:o.k==="gold"});
 const nx=Math.cos(ang+Math.PI/2),ny=Math.sin(ang+Math.PI/2);
 for(const s of [-1,1])halves.push({k:o.k,x:o.x,y:o.y,vx:o.vx*.5+s*nx*90,vy:Math.min(o.vy,0)*.3+s*ny*90-80,rot:o.rot,vr:o.vr+s*3,ca:ang-o.rot,side:s,r:o.r,l:1.6});
 burst(o.x,o.y,JUICE[o.k],o.k==="gold"?22:14,240);splats.push({x:o.x,y:o.y,r:o.r*rnd(1,1.4),c:JUICE[o.k],l:2.5,seed:Math.random()*6});
 swish(.05);beep(o.k==="gold"?1320:880,0,.07,.025,"triangle",o.k==="gold"?1760:1180);
 // combo : fruits coupés d'un même geste à moins de 0,25 s d'écart
 if(comboN>0&&stroke===comboS&&t-comboT<.25)comboN++;else{flushCombo();comboN=1;}
 comboS=stroke;comboT=t;comboX=o.x;comboY=o.y;}
let comboS=-1,pid=null;   // pid : le doigt qui tient la lame (un seul à la fois)
// distance d'un point au segment [a,b]
function segD(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let k=l?((px-ax)*dx+(py-ay)*dy)/l:0;k=Math.max(0,Math.min(1,k));const x=ax+dx*k-px,y=ay+dy*k-py;return Math.sqrt(x*x+y*y);}
function blade(ax,ay,bx,by){if(mode!=="play")return;const len=Math.hypot(bx-ax,by-ay);if(len<3)return;const ang=Math.atan2(by-ay,bx-ax);
 for(const o of objs){if(o.cut||o.deco)continue;if(segD(o.x,o.y,ax,ay,bx,by)<=o.r*(o.k==="hive"?.85:1.1)){cut(o,ang);if(mode!=="play")return;}}}
function update(dt){t+=dt;
 for(const p of parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=600*dt;p.l-=dt;}parts=parts.filter(p=>p.l>0);
 for(const h of halves){h.vy+=G*dt;h.x+=h.vx*dt;h.y+=h.vy*dt;h.rot+=h.vr*dt;h.l-=dt;}halves=halves.filter(h=>h.l>0&&h.y<H+80);
 for(const s of splats)s.l-=dt;splats=splats.filter(s=>s.l>0);
 for(const p of pops){p.l-=dt;p.y-=40*dt;}pops=pops.filter(p=>p.l>0);
 for(const m of miss)m.l-=dt;miss=miss.filter(m=>m.l>0);
 const now=performance.now();trail=trail.filter(p=>now-p.t<140);
 shake=Math.max(0,shake-dt);flash=Math.max(0,flash-dt);
 for(const o of objs){o.vy+=G*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.rot+=o.vr*dt;}
 if(mode!=="play"){ // derrière l'écran d'accueil : quelques fruits pour le décor
  if(mode==="menu"){decoT-=dt;if(decoT<=0){decoT=rnd(.9,1.6);const ks=["ban","coco","ana","ban","coco","gold"],x=rnd(60,360),peak=rnd(60,240);
   launch({k:ks[Math.random()*ks.length|0],x,vx:rnd(-80,80),vy:-Math.sqrt(2*G*(H+40-peak)),vr:rnd(-3,3),deco:true});}}
  objs=objs.filter(o=>!(o.vy>0&&o.y>H+60));return;}
 playT+=dt;
 // nouvelles volées (même suite pour tous : la date de la manche donne la graine)
 while(nextV&&nextV.at<=playT){for(const o of nextV.objs)queue.push(Object.assign({},o,{when:nextV.at+o.dt}));nextV=gen();}
 queue.sort((a,b)=>a.when-b.when);while(queue.length&&queue[0].when<=playT){const o=queue.shift();launch(o);if(o.k==="hive")beep(150,0,.25,.02,"sawtooth",120);}
 if(comboN>0&&t-comboT>=.25)flushCombo();
 // fruits retombés sans être coupés
 for(const o of objs){if(!o.cut&&o.vy>0&&o.y>H+o.r+6){o.gone=true;if(o.k!=="hive"){lives--;miss.push({x:Math.max(26,Math.min(W-26,o.x)),l:1.2});
   beep(220,0,.18,.04,"sine",110);vib(30);flash=.25;if(lives<=0){die("lives");return;}}}}
 objs=objs.filter(o=>!o.cut&&!o.gone);}

/* ---------- dessin ---------- */
let bgc=null;
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function makeBg(){bgc=document.createElement("canvas");bgc.width=W*2;bgc.height=H*2;const c=bgc.getContext("2d");c.scale(2,2);
 // planche de bois façon billot, avec un peu de jungle dans les coins
 const PL=[["#7a4a24","#6a3f1d"],["#84522a","#704420"],["#6f421f","#5e3618"],["#7f4e27","#6a401e"],["#74471f","#62391a"]];
 const pw=W/5;for(let i=0;i<5;i++){const g=c.createLinearGradient(i*pw,0,(i+1)*pw,0);g.addColorStop(0,PL[i][0]);g.addColorStop(1,PL[i][1]);c.fillStyle=g;c.fillRect(i*pw,0,pw+1,H);
  c.strokeStyle="rgba(40,20,6,.28)";c.lineWidth=1.4;let s=i*7.3+1;
  for(let j=0;j<6;j++){s=(s*9301+49297)%233280;const x0=i*pw+8+(s/233280)*(pw-16);c.beginPath();c.moveTo(x0,0);for(let y=0;y<=H;y+=40)c.lineTo(x0+Math.sin(y/90+j+i)*5,y);c.stroke();}
  c.fillStyle="rgba(20,10,2,.55)";c.fillRect(i*pw-1,0,2,H);
  s=(s*9301+49297)%233280;const ky=60+(s/233280)*(H-120);c.fillStyle="rgba(45,22,8,.45)";c.beginPath();c.ellipse(i*pw+pw/2,ky,9,5,0,0,7);c.fill();}
 const v=c.createRadialGradient(W/2,H/2,H*.25,W/2,H/2,H*.75);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,0,.55)");c.fillStyle=v;c.fillRect(0,0,W,H);
 const leaf=(x,y,a,s,col)=>{c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);c.fillStyle=col;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(40,-28,95,0);c.quadraticCurveTo(40,28,0,0);c.fill();
  c.strokeStyle="rgba(0,0,0,.25)";c.lineWidth=1.5;c.beginPath();c.moveTo(4,0);c.lineTo(90,0);c.stroke();c.restore();};
 [[-10,-10,.5,1.1,"#2e8a4a"],[-6,30,.15,.9,"#1f6b3a"],[30,-14,.95,.85,"#3fae5f"],[W+10,-10,2.6,1.1,"#2e8a4a"],[W+6,34,3.0,.9,"#1f6b3a"],[W-30,-14,2.2,.85,"#3fae5f"],
  [-10,H+8,-.45,1,"#1f6b3a"],[W+10,H+8,-2.7,1,"#2e8a4a"]].forEach(a=>leaf(...a));}
function fruit(k,r){const c=cx;
 if(SZ[k]&&ok(k)){const s=r*SZ[k];
  if(k==="hive"){const p=.5+.5*Math.sin(t*9);c.fillStyle=`rgba(229,57,53,${.12+.14*p})`;c.beginPath();c.arc(0,0,r*1.45,0,7);c.fill();}
  if(k==="gold"){c.fillStyle=`rgba(255,220,80,${.3+.15*Math.sin(t*8)})`;c.beginPath();c.arc(0,0,r*1.2,0,7);c.fill();}
  c.drawImage(IM[k],-s/2,-s/2,s,s);return;}
 if((k==="ban"||k==="gold")&&ok("banana")){const im=k==="gold"&&goldImg?goldImg:IM.banana,s=r*2.3;
  if(k==="gold"){c.fillStyle=`rgba(255,220,80,${.35+.15*Math.sin(t*8)})`;c.beginPath();c.arc(0,0,r*1.25,0,7);c.fill();}
  c.drawImage(im,-s/2,-s/2,s,s*37/38);return;}
 if(k==="ban"||k==="gold"){c.strokeStyle=k==="gold"?"#ffb300":"#f5c518";c.lineWidth=r*.55;c.lineCap="round";c.beginPath();c.arc(0,-r*.5,r*.9,.35,Math.PI-.35);c.stroke();
  c.strokeStyle="#5a3a10";c.lineWidth=3;c.beginPath();c.arc(0,-r*.5,r*.9,.3,.36);c.stroke();return;}
 if(k==="coco"){const g=c.createRadialGradient(-r*.35,-r*.35,r*.2,0,0,r);g.addColorStop(0,"#8a5a2e");g.addColorStop(1,"#4a2a10");c.fillStyle=g;c.beginPath();c.arc(0,0,r,0,7);c.fill();
  c.strokeStyle="rgba(30,15,4,.55)";c.lineWidth=1.3;for(let i=0;i<14;i++){const a=i*.45;c.beginPath();c.moveTo(Math.cos(a)*r*.55,Math.sin(a)*r*.55);c.lineTo(Math.cos(a+.25)*r*.95,Math.sin(a+.25)*r*.95);c.stroke();}
  c.fillStyle="#2a1606";[[-.3,-.42],[.3,-.42],[0,-.08]].forEach(([a,b])=>{c.beginPath();c.ellipse(a*r,b*r,r*.12,r*.15,0,0,7);c.fill();});return;}
 if(k==="ana"){c.fillStyle="#3f9a3a";for(let i=-2;i<=2;i++){c.save();c.translate(0,-r*.85);c.rotate(i*.32);c.beginPath();c.moveTo(-r*.13,0);c.quadraticCurveTo(0,-r*1.1,r*.13,0);c.fill();c.restore();}
  const g=c.createLinearGradient(-r,0,r,0);g.addColorStop(0,"#d9861c");g.addColorStop(.5,"#ffc23c");g.addColorStop(1,"#c9711a");c.fillStyle=g;c.beginPath();c.ellipse(0,r*.08,r*.78,r*.98,0,0,7);c.fill();
  c.save();c.clip();c.strokeStyle="rgba(120,60,10,.6)";c.lineWidth=1.6;for(let i=-4;i<=4;i++){c.beginPath();c.moveTo(i*r*.3-r,-r);c.lineTo(i*r*.3+r,r*1.2);c.stroke();c.beginPath();c.moveTo(i*r*.3+r,-r);c.lineTo(i*r*.3-r,r*1.2);c.stroke();}c.restore();return;}
 if(k==="hive"){const p=.5+.5*Math.sin(t*9);c.fillStyle=`rgba(229,57,53,${.18+.18*p})`;c.beginPath();c.arc(0,0,r*1.35,0,7);c.fill();
  c.strokeStyle=`rgba(229,57,53,${.55+.35*p})`;c.lineWidth=2.5;c.beginPath();c.arc(0,0,r*1.35,0,7);c.stroke();
  const bands=["#e0a030","#c98a1e","#e6ab3a","#c27f18","#d99a2a"];for(let i=0;i<5;i++){const y=-r*.85+i*r*.4,w=r*(.55+Math.sin((i+.5)/5*Math.PI)*.45);c.fillStyle=bands[i];rr(c,-w,y,w*2,r*.44,r*.2);c.fill();}
  c.fillStyle="#3a1e06";c.beginPath();c.ellipse(0,r*.42,r*.2,r*.16,0,0,7);c.fill();
  for(let i=0;i<3;i++){const a=t*4+i*2.1,bx=Math.cos(a)*r*1.05,by=Math.sin(a*1.3)*r*.8;c.fillStyle="#ffd23f";c.beginPath();c.ellipse(bx,by,5,3.6,a,0,7);c.fill();c.fillStyle="#111";c.fillRect(bx-1,by-3.5,2,7);
   c.fillStyle="rgba(255,255,255,.7)";c.beginPath();c.ellipse(bx,by-4,3,2,0,0,7);c.fill();}
  c.fillStyle="#fff";c.font=`700 ${r*.7|0}px Quicksand,sans-serif`;c.textAlign="center";c.textBaseline="middle";c.fillText("!",0,-r*.12);c.textBaseline="alphabetic";}}
const FLESH={ban:["#fff4c2","#f5c518"],gold:["#fff1a8","#ffb300"],coco:["#fbf8f0","#5a3612"],ana:["#ffe27a","#d9861c"]};
function half(h){const c=cx;c.save();c.translate(h.x,h.y);c.rotate(h.rot);c.globalAlpha=Math.min(1,h.l*1.5);
 c.save();c.rotate(h.ca);c.beginPath();c.rect(-h.r*2,h.side<0?-h.r*2:0,h.r*4,h.r*2);c.clip();c.rotate(-h.ca);fruit(h.k,h.r);c.rotate(h.ca);
 const f=FLESH[h.k];if(f){c.fillStyle=f[1];c.beginPath();c.ellipse(0,0,h.r*.95,h.r*.3,0,0,7);c.fill();c.fillStyle=f[0];c.beginPath();c.ellipse(0,0,h.r*.82,h.r*.22,0,0,7);c.fill();}
 c.restore();c.restore();}
function heart(x,y,on){const c=cx;c.save();c.translate(x,y);c.globalAlpha=on?1:.35;
 if(ok("banana"))c.drawImage(IM.banana,-14,-14,28,27);else{c.fillStyle="#ffd23f";c.beginPath();c.arc(0,0,10,0,7);c.fill();}
 if(!on){c.globalAlpha=1;c.strokeStyle="#e53935";c.lineWidth=4;c.lineCap="round";c.beginPath();c.moveTo(-10,-10);c.lineTo(10,10);c.moveTo(10,-10);c.lineTo(-10,10);c.stroke();}c.restore();}
function draw(){const k=cv.width/W;cx.setTransform(k,0,0,k,0,0);
 cx.save();if(shake>0&&!reduce)cx.translate((Math.random()-.5)*shake*34,(Math.random()-.5)*shake*34);
 if(ok("bg")){const b=IM.bg,s=Math.max(W/b.naturalWidth,H/b.naturalHeight),dw=b.naturalWidth*s,dh=b.naturalHeight*s;cx.drawImage(b,(W-dw)/2,(H-dh)/2,dw,dh);
  cx.fillStyle="rgba(20,10,2,.38)";cx.fillRect(0,0,W,H);}  // voile : les fruits ressortent mieux sur le bois clair
 else{if(!bgc)makeBg();cx.drawImage(bgc,0,0,W,H);}
 for(const s of splats){cx.globalAlpha=Math.min(.55,s.l*.3);cx.fillStyle=s.c;cx.beginPath();for(let i=0;i<9;i++){const a=i/9*6.28,rr2=s.r*(.7+.35*Math.sin(s.seed+i*2.3));cx.lineTo(s.x+Math.cos(a)*rr2,s.y+Math.sin(a)*rr2);}cx.closePath();cx.fill();}cx.globalAlpha=1;
 for(const h of halves)half(h);
 for(const o of objs){cx.save();cx.translate(o.x,o.y);cx.rotate(o.k==="hive"?Math.sin(o.rot)*.25:o.rot);fruit(o.k,o.r);cx.restore();}
 for(const p of parts){cx.globalAlpha=Math.max(0,Math.min(1,p.l*1.8));cx.fillStyle=p.c;cx.beginPath();cx.arc(p.x,p.y,p.r,0,7);cx.fill();}cx.globalAlpha=1;
 // la lame : traînée qui s'affine
 if(trail.length>1){const now=performance.now();cx.lineCap="round";cx.lineJoin="round";
  for(let i=1;i<trail.length;i++){const a=trail[i-1],b=trail[i],f=1-(now-b.t)/140,w=Math.max(1,f*9*(i/trail.length));
   cx.strokeStyle=`rgba(180,235,255,${.35*f})`;cx.lineWidth=w+6;cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(b.x,b.y);cx.stroke();
   cx.strokeStyle=`rgba(255,255,255,${.95*f})`;cx.lineWidth=w;cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(b.x,b.y);cx.stroke();}}
 for(const p of pops){cx.globalAlpha=Math.min(1,p.l*2);cx.textAlign="center";cx.font=p.big?'28px "Titan One",sans-serif':'22px "Titan One",sans-serif';cx.lineWidth=5;cx.strokeStyle="#2a1406";
  cx.strokeText(p.txt,p.x,p.y);cx.fillStyle=p.big?"#8fe3ff":p.gold?"#ffd23f":"#fff";cx.fillText(p.txt,Math.max(60,Math.min(W-60,p.x)),p.y);}cx.globalAlpha=1;
 for(const m of miss){cx.globalAlpha=Math.min(1,m.l*1.5);cx.strokeStyle="#e53935";cx.lineWidth=6;cx.lineCap="round";const y=H-26;cx.beginPath();cx.moveTo(m.x-12,y-12);cx.lineTo(m.x+12,y+12);cx.moveTo(m.x+12,y-12);cx.lineTo(m.x-12,y+12);cx.stroke();}cx.globalAlpha=1;
 if(flash>0){cx.fillStyle=why==="hive"&&mode==="dead"?`rgba(255,240,200,${flash})`:`rgba(229,57,53,${flash*.5})`;cx.fillRect(0,0,W,H);}
 if(mode==="play"||(mode==="dead"&&view===null)){
  cx.textAlign="left";cx.lineWidth=6;cx.strokeStyle="#2a1406";cx.font='44px "Titan One",sans-serif';cx.strokeText(score,16,56);cx.fillStyle="#fff";cx.fillText(score,16,56);
  cx.font='700 14px Quicksand,sans-serif';cx.lineWidth=4;const sub=`${nCut} fruit${nCut>1?"s":""} coupé${nCut>1?"s":""}`;cx.strokeText(sub,18,78);cx.fillStyle="#ffe7a8";cx.fillText(sub,18,78);
  for(let i=0;i<LIVES;i++)heart(W-28-i*34,34,i<lives);
  if(mode==="play"&&playT<3){cx.globalAlpha=Math.min(1,3-playT)*.85;cx.textAlign="center";cx.font='700 16px Quicksand,sans-serif';cx.lineWidth=4;cx.strokeStyle="#2a1406";
   const m=coarse?"Glisse le doigt pour trancher · évite les ruches !":"Clique et glisse pour trancher · évite les ruches !";cx.strokeText(m,W/2,H-60);cx.fillStyle="#fff";cx.fillText(m,W/2,H-60);cx.globalAlpha=1;}}
 cx.restore();}
function fit(){const m=$(".nj-main"),c=$(".nj-cab");if(!m||!c)return;const cs=getComputedStyle(m);
 const aw=m.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-16,ah=m.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)-16;
 let h=Math.max(120,ah),w=h*W/H;if(w>aw){w=Math.max(80,aw);h=w*H/W;}c.style.width=Math.floor(w+16)+"px";c.style.height=Math.floor(h+16)+"px";}
function size(){if(!cv)return;fit();const r=cv.getBoundingClientRect();if(!r.width)return;dpr=Math.min(2,window.devicePixelRatio||1);
 const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}draw();}
function loop(n){raf=0;if(!root||root.hidden)return;const dt=Math.min((n-last)/1000,1/30);last=n;
 let r=dt;while(r>1e-6){const s=Math.min(r,1/120);update(s);r-=s;}draw();raf=requestAnimationFrame(loop);}
function run(){if(!raf){last=performance.now();raf=requestAnimationFrame(loop);}}

/* ---------- une partie ---------- */
async function go(){
 if(busy||mode==="play"||!S)return;ac();busy=true;render();
 try{const r=await rpc("mf_ninja_start");token=r.token;take(r.info);
  reset();pid=null;down=false;gen=makeGen(seedOf("ninja-"+(S.round||"")));nextV=gen();mode="play";busy=false;show(null);render();swish(.06);
  if(+r.cost>0)toast(`Partie payée : ${r.cost} 🍌`);
 }catch(e){busy=false;toast(errText(e));render();rpc("mf_ninja_status").then(x=>{take(x);render();},()=>{});}
}
const WHY={lives:"Trop de fruits tombés !",hive:"Aïe ! Piqué par les abeilles !",away:"Partie interrompue"};
function die(k){if(mode!=="play")return;flushCombo();mode="dead";why=k||"lives";deadAt=t;down=false;trail=[];
 if(k==="hive"){shake=.5;flash=.9;vib([60,40,120]);beep(110,0,.7,.06,"sawtooth",70);beep(220,.05,.5,.03,"sawtooth",160);}
 else{vib([30,40,30]);beep(330,0,.5,.05,"triangle",90);}
 send(score);}
async function send(sc){
 const tk=token;token=null;busy=true;let r=null,err=null;
 for(let i=0;i<3&&!r;i++){try{r=await rpc("mf_ninja_end",{p_token:tk,p_score:sc});}catch(e){err=e;if(String(e&&e.message||e).includes("ninja_token"))break;await new Promise(z=>setTimeout(z,800*(i+1)));}}
 busy=false;
 const res=!r?{t:"Score non envoyé : "+errText(err),w:false}
  :r.why==="ninja_bad"?{t:"Cette partie n'a pas été comptée.",w:false}
  :r.why==="ninja_late"?{t:"La manche était déjà terminée : cette partie ne compte pas.",w:false}
  :r.newBest?{t:`Meilleure partie de la manche !${r.rank?` Tu es ${r.rank===1?"1er":r.rank+"e"}.`:" (hors classement)"}`,w:true}
  :{t:`Ta meilleure partie reste ${S&&S.myBest!=null?S.myBest:"—"} points${r.rank?` · ${r.rank===1?"1er":r.rank+"e"}`:""}.`,w:false};
 if(r){take(r.info);render();}
 if(r&&r.newBest)[523,659,784,1047].forEach((f,i)=>beep(f,i*.08,.16,.05,"triangle"));
 const n=nCut,bc=bestCombo;
 setTimeout(()=>{if(mode==="dead")show("end",{score:sc,n,bc,res});},Math.max(0,900-(t-deadAt)*1000));
}

/* ---------- écrans par-dessus le jeu ---------- */
function boardHTML(list,title,note){const me=S&&S.me;
 const rows=(list||[]).slice(0,10).map(x=>`<li class="${x.uid===me?"me":""}"><span class="rk">${MED[x.rank-1]||esc(x.rank)}</span><span class="nm">${esc(x.name||"?")}${x.uid===me?" (toi)":""}</span><span class="sc">${esc(x.best)}</span><span class="rw">${esc(rew(x))}</span></li>`).join("");
 return `<div class="nj-board"><h4>${esc(title)}<small>${esc(note||"")}</small></h4>${rows?`<ol>${rows}</ol>`:`<div class="empty">Personne n'a encore sorti la lame dans cette manche. À toi d'ouvrir le bal !</div>`}</div>`;}
function goLabel(){if(!S)return["…",true];if(+S.left<=0)return["Plus de parties",true];const bn=S.state?+S.state.bananas:0;
 if(+S.freeLeft>0)return["Trancher · partie gratuite",false];if(bn<+S.price)return["Pas assez de bananes",true];return[`Trancher · ${S.price} 🍌`,false];}
function menuHTML(){const [lab,dis]=goLabel(),end=S?+S.endsAt-nowS():0;
 const sub=!S?"":(+S.left<=0?`Nouvelles parties à 18 h (dans ${dur(end)})`:`Parties : ${S.left}/${S.max} · classement à 18 h (dans ${dur(end)})`);
 return `<button type="button" class="nj-big" id="njGo"${dis||busy?" disabled":""}>${esc(busy?"…":lab)}</button><div class="nj-sub">${esc(sub)}</div>
  ${S&&S.myBest!=null?`<div class="nj-res">Ta meilleure partie de la manche : <b>${esc(S.myBest)}</b></div>`:""}
  ${boardHTML(S&&S.board,"Classement de la manche",S?"jusqu'à 18 h":"")}`;}
let view="menu",vdata=null,heroOk=true;
const hero=()=>heroOk?`<img class="nj-hero" src="${HERO}" alt="" onerror="this.remove()">`:"";
function show(v,d){view=v;vdata=d||null;const o=$(".nj-ov");if(!v){o.hidden=true;return;}o.hidden=false;
 if(v==="menu")o.innerHTML=`${hero()}<h3>Prêt à trancher ?</h3>${menuHTML()}`;
 else if(v==="end")o.innerHTML=`<h3>${esc(WHY[why]||WHY.lives)}</h3><div class="nj-score">${esc(d.score)}</div><div class="nj-sub">${esc(d.n)} fruit${d.n>1?"s":""} coupé${d.n>1?"s":""}${d.bc>=3?` · meilleur combo ×${esc(d.bc)}`:""}</div><div class="nj-res${d.res.w?" win":""}">${esc(d.res.t)}</div>${menuHTML()}`;
 else if(v==="last"){const L=S.last,m=L.me||{},rk=+m.rank||0,got=rew(m);
  o.innerHTML=`<h3>Résultat de la manche</h3><div class="nj-score">${rk?(MED[rk-1]||rk+"e"):"—"}</div>
   <div class="nj-res${got?" win":""}">${rk?`Tu as fini ${rk===1?"1er":rk+"e"} avec ${esc(m.best)} point${+m.best>1?"s":""}`:""}${got?` : +${esc(got)} !`:"."}</div>
   <button type="button" class="nj-big" id="njOk">Continuer</button>${boardHTML(L.board,"Classement final",fmtRound(L.round))}`;
  const b=o.querySelector("#njOk");b.addEventListener("click",()=>{rpc("mf_ninja_seen",{p_round:L.round}).then(x=>{take(x);},()=>{});S.last.seen=true;show("menu");});b.focus({preventScroll:true});return;}
 const g=o.querySelector("#njGo");if(g)g.addEventListener("click",go);}
const fmtRound=d=>{try{const [Y,M,D]=String(d).split("-").map(Number);const p=new Date(Y,M-1,D-1);return `du ${p.getDate()}/${p.getMonth()+1} 18 h au ${D}/${M} 18 h`;}catch(e){return "";}};
function render(){if(!root)return;const st=S&&S.state;
 $("#njBan").textContent=st?st.bananas:"…";$("#njLeft").textContent=S?`${S.left}/${S.max}`:"…";
 if(view==="menu"||view==="end")show(view,vdata);
 if(S){$("#njHist").innerHTML=(S.hist||[]).map(h=>`<li>${esc(h)}</li>`).join("");
  $("#njRw").innerHTML=(S.rewards||[]).map((x,i)=>`<tr><td>${MED[i]||(i+1)+"e"}</td><td>${esc(rew(x))}</td></tr>`).join("")+`<tr><td>${(S.rewards||[]).length+1}e et après</td><td>rien</td></tr>`;
  $("#njBestAll").textContent=S.bestAll||0;}
 if(ADMIN&&S){const o=$("#njOpen");o.textContent=S.open?"Cacher aux joueurs":"Ouvrir à tous les joueurs";o.classList.toggle("on",!S.open);
  $("#njState").textContent=S.open?"Coco Ninja est ouvert à tous les joueurs (dans l'Arène).":"Coco Ninja est visible par toi seulement.";}}
let tt=0;function toast(m){if(!root)return;const e=$(".nj-toast");e.textContent=m;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),3500);}
function panel(o){$("#njPanel").classList.toggle("open",o);$("#njTog").setAttribute("aria-expanded",String(o));}
async function adm(a,m){try{take(await rpc("mf_ninja_admin",{p_action:a}));render();if(m)toast(m);}catch(e){toast(errText(e));}}

/* ---------- construction ---------- */
function build(){
 const st=document.createElement("style");st.textContent=CSS;document.head.appendChild(st);
 root=document.createElement("div");root.id="mfNINJA";root.hidden=true;root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Coco Ninja");
 root.innerHTML=`<div class="nj-top"><button type="button" class="nj-btn l" id="njTog" aria-controls="njPanel" aria-expanded="false" aria-label="Règles">?</button>
  <h2 style="margin:0">${LOGO?`<img class="nj-logo" src="${LOGO}" alt="Coco Ninja">`:""}<span class="nj-logoT"${LOGO?" hidden":""}>Coco Ninja</span></h2>
  <div class="nj-chips"><span class="nj-chip">🍌 <b id="njBan">…</b></span><span class="nj-chip">Parties <b id="njLeft">…</b></span></div>
  <button type="button" class="nj-btn r" id="njClose" aria-label="Fermer">✕</button></div>
 <div class="nj-main"><div class="nj-cab"><div class="nj-scr" id="njScr" aria-label="Zone de jeu : glisse le doigt sur les fruits pour les trancher">
  <canvas></canvas><div class="nj-ov" aria-live="polite"></div></div></div></div>
 <aside class="nj-panel" id="njPanel" aria-label="Règles et réglages">
  <div class="nj-ph"><h3>Règles</h3><button type="button" class="nj-btn" style="position:static" id="njPanelX" aria-label="Fermer les règles">✕</button></div>
  <ul class="r">
   <li>Des fruits sont lancés depuis le bas de l'écran : <b>glisse le doigt</b> dessus pour les trancher (sur ordinateur : clique et glisse).</li>
   <li><b>Banane</b> 1 point · <b>noix de coco</b> 1 point · <b>ananas</b> 3 points · <b>banane dorée</b> 5 points.</li>
   <li><b>Combo</b> : 3 fruits ou plus d'un même geste rapportent 1 point de plus par fruit (combo ×4 = +4).</li>
   <li>Un fruit qui retombe sans être coupé te fait perdre une <b>vie</b> (3 vies). <b>Ne coupe jamais une ruche</b> (cercle rouge) : la partie s'arrête net.</li>
   <li>Ça va de plus en plus vite. Les lancers sont <b>les mêmes pour tout le monde</b> pendant la manche.</li>
   <li>Une <b>manche</b> va de 18 h à 18 h. <b>5 parties</b> par manche : la 1re est <b>gratuite</b>, les suivantes coûtent <b>1 🍌</b>. Seule ta <b>meilleure partie</b> compte ; égalité : le premier à avoir fait ce score passe devant.</li>
   <li>Chaque soir à <b>18 h</b>, le classement est figé et les récompenses arrivent toutes seules sur ton compte.</li>
  </ul>
  <h3>Récompenses de 18 h</h3><table class="nj-rw"><tbody id="njRw"></tbody></table>
  <p>Ton record de tous les temps : <b id="njBestAll">0</b></p>
  <h3>Dernières parties</h3><ul class="nj-hist" id="njHist"></ul>
  <div id="njAdm" hidden><h3>Réglages admin</h3><p id="njState"></p>
   <div class="nj-btns"><button type="button" id="njOpen"></button></div>
   <div class="nj-btns"><button type="button" id="njReset">Rendre mes parties de la manche</button><button type="button" id="njAdd">+50 🍌</button></div></div>
 </aside>
 <div class="nj-toast" role="status"></div>`;
 document.body.appendChild(root);
 $("#njAdm").hidden=!ADMIN;
 cv=$("canvas");cx=cv.getContext("2d");
 const lg=$(".nj-logo");if(lg){const noLogo=()=>{lg.hidden=true;$(".nj-logoT").hidden=false;};lg.onerror=noLogo;if(lg.complete&&!lg.naturalWidth)noLogo();}
 Object.entries(IMG).forEach(([k,u])=>{const i=new Image();i.src=u;IM[k]=i;});
 // banane dorée : la banane teintée d'or une fois pour toutes
 IM.banana.addEventListener("load",()=>{try{const b=IM.banana,c=document.createElement("canvas");c.width=b.naturalWidth;c.height=b.naturalHeight;const g=c.getContext("2d");
  g.drawImage(b,0,0);g.globalCompositeOperation="source-atop";g.fillStyle="rgba(255,190,20,.55)";g.fillRect(0,0,c.width,c.height);
  g.globalCompositeOperation="lighter";g.fillStyle="rgba(90,60,0,.25)";g.fillRect(0,0,c.width,c.height);goldImg=c;}catch(e){}});
 try{new ResizeObserver(size).observe($(".nj-main"));}catch(e){addEventListener("resize",size);}
 // la lame : coordonnées du doigt ramenées à l'écran logique 420 × 640
 const scr=$("#njScr");
 const pos=e=>{const r=scr.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H};};
 let lastP=null;
 scr.addEventListener("pointerdown",e=>{if(mode!=="play")return;e.preventDefault();if(pid!=null&&pid!==e.pointerId)return;pid=e.pointerId;down=true;stroke++;flushCombo();
  lastP=pos(e);trail=[{x:lastP.x,y:lastP.y,t:performance.now()}];try{scr.setPointerCapture(e.pointerId);}catch(x){}});
 scr.addEventListener("pointermove",e=>{if(!down||e.pointerId!==pid||mode!=="play")return;
  const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
  for(const ev of (evs.length?evs:[e])){const p=pos(ev);blade(lastP.x,lastP.y,p.x,p.y);lastP=p;trail.push({x:p.x,y:p.y,t:performance.now()});if(mode!=="play")break;}
  if(trail.length>24)trail.splice(0,trail.length-24);});
 const up=e=>{if(e.pointerId!==pid)return;pid=null;down=false;lastP=null;};
 ["pointerup","pointercancel","lostpointercapture"].forEach(n=>scr.addEventListener(n,up));
 scr.addEventListener("contextmenu",e=>{if(mode==="play")e.preventDefault();});
 document.addEventListener("keydown",e=>{if(!root||root.hidden)return;
  if(e.key==="Escape"){if($("#njPanel").classList.contains("open"))panel(false);else close();}});
 addEventListener("blur",()=>{down=false;pid=null;});
 $("#njClose").addEventListener("click",close);
 $("#njTog").addEventListener("click",()=>panel(!$("#njPanel").classList.contains("open")));
 $("#njPanelX").addEventListener("click",()=>{panel(false);$("#njTog").focus({preventScroll:true});});
 $("#njOpen").addEventListener("click",()=>adm(S&&S.open?"close":"open",S&&S.open?"Coco Ninja est de nouveau caché.":"Coco Ninja est ouvert à tous les joueurs."));
 $("#njReset").addEventListener("click",()=>adm("reset","Tes parties de la manche sont rendues."));
 $("#njAdd").addEventListener("click",()=>adm("bananas","+50 🍌 sur ton compte."));
 setInterval(()=>{if(root&&!root.hidden&&mode!=="play"&&(view==="menu"||view==="end"))render();},30000);
}

/* ---------- ouvrir / fermer ---------- */
let opener=null,prevOverflow="";
async function open(){
 if(!root)build();if(!root.hidden)return;
 root.hidden=false;opener=document.activeElement;prevOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
 mode="menu";reset();show("menu");render();size();run();$("#njClose").focus({preventScroll:true});
 try{take(await rpc("mf_ninja_status"));render();if(S.last&&!S.last.seen)show("last");}catch(e){toast(errText(e));}
}
function close(){
 if(mode==="play"){toast("Termine ta partie d'abord !");return;}
 if(busy&&mode==="dead"){toast("Envoi du score…");return;}
 panel(false);root.hidden=true;mode="menu";document.body.style.overflow=prevOverflow;if(opener&&opener.focus)opener.focus();
}
// l'appli passe en arrière-plan pendant une partie : on la termine (le score part quand même)
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&mode==="play")die("away");});

/* ---------- démarrage : le jeu s'inscrit dans l'Arène ---------- */
async function boot(){
 if(!window.claude||!window.claude.use)return;
 try{USER=await window.claude.use("user");}catch(e){}
 if(!USER||typeof window.MF_RPC!=="function")return;
 try{ADMIN=!!(await USER.isOwner());}catch(e){}
 let can=ADMIN;if(!can){try{can=!!(await rpc("mf_ninja_open"));}catch(e){}}
 if(!can||!window.MF_CASINO)return;
 Object.values(IMG).forEach(u=>{const i=new Image();i.src=u;});
 window.MF_CASINO.add({id:"ninja",name:"Coco Ninja",order:16,root:"mfNINJA",open,
  icon:`<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>`,
  status:async()=>{if(!(root&&!root.hidden)){const r=await rpc("mf_ninja_status");take(r);}const I=S;if(!I)return null;
   const end=+I.endsAt-nowS(),unseen=!!(I.last&&!I.last.seen),me=(I.board||[]).find(x=>x.uid===I.me);
   const pos=me?` · tu es ${me.rank===1?"1er":me.rank+"e"}`:"";
   if(unseen)return {line:"Résultat de la manche à voir !",hot:true};
   if(+I.freeLeft>0)return {line:"Partie gratuite disponible"+pos,pre:"Classement dans ",in:end,hot:true};
   if(+I.left>0)return {line:`Encore ${I.left} partie${+I.left>1?"s":""} · ${I.price} 🍌 la partie${pos}`,pre:"Classement dans ",in:end,hot:false};
   return {line:"Plus de parties dans cette manche"+pos,pre:"Classement dans ",in:end,hot:false};}});
}
window.MF_NINJA={open};
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.MF_NINJA._test={st:()=>({mode,score,lives,nCut,bestCombo,objs:objs.length,why,playT}),
 objs:()=>objs.map(o=>({id:o.id,k:o.k,x:o.x,y:o.y,r:o.r,deco:o.deco})),blade:(a,b,c,d)=>{stroke++;blade(a,b,c,d);},flush:()=>flushCombo(),
 add:(k,x,y)=>{launch({k,x,vx:0,vy:0,vr:0});const o=objs[objs.length-1];o.y=y;return o.id;},hold:()=>{nextV=null;queue=[];objs=[];},gen:s=>{const g=makeGen(seedOf(s));return [g(),g(),g()];},
 skip:s=>{playT+=s;}};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
