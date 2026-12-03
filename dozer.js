/* Monkey Family — Banana Dozer (jeu du Casino, dans la rotation des jeux du jour depuis le 03/12/2026 : coin dozer en 3D)
   On lâche des pièces sur un plateau, un pousseur les fait avancer ; celles qui tombent à l'avant rendent un jeton.
   Toutes les 15 pièces lâchées, un cadeau tombe sur le plateau : son contenu est tiré par le serveur (mf_dozer_sync)
   et payé par le serveur quand il tombe à l'avant (mf_dozer_claim). Entrée : 15 🍌 → 20 jetons (mf_dozer_cfg.price).
   La physique (Rapier, lib/rapier.es.js, chargée à la première ouverture) et la 3D (three.js de l'appli) tournent sur le téléphone ;
   le plateau (position des pièces) est gardé sur l'appareil. */
(function(){
"use strict";
const NAME="Banana Dozer";
const IMG={logo:"packs/dozer-titre.webp",fond:"packs/dozer-fond.webp",piece:"packs/dozer-piece.webp",sol:"packs/dozer-sol.webp",singe:"packs/dozer-singe.webp"};
const GIFT={
  b3:{c:0x27ae60,t:"+3 🍌 !",img:"bananes",l:"+3 bananes"},
  b5:{c:0xf39c12,t:"+5 🍌 !",img:"bananes",l:"+5 bananes"},
  b10:{c:0x2e86de,t:"+10 🍌 !",img:"bananes",l:"+10 bananes"},
  pack:{c:0x8e44ad,t:"Booster offert !",img:"booster",l:"1 booster"},
  rwheel:{c:0xe2553f,t:"Roulette des boosters !",img:"rare",l:"Roulette des boosters rareté"},
  // cadeaux piégés : déguisés en cadeau de bananes (même boîte), révélés quand ils tombent
  trap:{c:0x27ae60,fake:1,t:"Piège ! −10 🍌",src:"packs/dozer-singe.webp",l:"Piège : −10 bananes (même sous 0)"},
  thief:{c:0x27ae60,fake:1,t:"Piège ! Un singe te vole 5 lancers",src:"packs/dozer-singe.webp",l:"Piège : −5 lancers"},
  // le singe arnaqueur : boîte de booster, fausse annonce « Booster offert ! », puis le singe fait un doigt d'honneur (rien n'est gagné)
  wait:{c:0x27ae60,fake:1,t:"Piège ! +1 h d'attente pour tes boosters ⏳",src:"packs/dozer-singe.webp",l:"Piège : +1 h d'attente des boosters"},
  scam:{c:0x27ae60,fake:1,look:"pack",t:"Arnaqué ! Pas de booster 🐒",src:"packs/monkey-scam.webp",src2:"packs/monkey-scam-ferme.webp",l:"Piège : le singe arnaqueur (faux booster)"}};
const LOOKS=["b3","b5","b10"],look=(t,id)=>GIFT[t]&&GIFT[t].look?GIFT[t].look:GIFT[t]&&GIFT[t].fake?LOOKS[[...String(id)].reduce((n,c)=>n+c.charCodeAt(0),0)%3]:t;
const lotImg=k=>GIFT[k].src||`packs/dozer-lot-${GIFT[k].img}.webp`;
const RAR={"Légendaire":{s:"legendaire",c:"#ffc21a"},"Mythique":{s:"mythique",c:"#e8352b"},"Secret":{s:"secret",c:"#ff8a1f"},"Originel":{s:"originel",c:"#a55bff"}};
const RLIST=Object.keys(RAR),rimg=r=>`packs/r-${(RAR[r]||RAR.Originel).s}-front.webp`;
const BOARD_KEY="mf_dozer_board_v3",CLAIM_KEY="mf_dozer_claims_v2";   // v3 / v2 : tout remis à zéro le 03/12 vers 21 h 20 (demande de Kévin)
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ERR={no_bananas:"Pas assez de bananes.",dozer_closed:"Le Banana Dozer est fermé pour le moment.",dozer_has_jetons:"Tu as encore des jetons : joue-les d'abord !",dozer_limit:"Tu as déjà utilisé ton entrée du jour : reviens demain !",not_member:"Ton accès est en pause."};
const errText=e=>{const m=String(e&&e.message||e);const k=Object.keys(ERR).find(x=>m.includes(x));return k?ERR[k]:"Connexion impossible : réessaie dans un instant.";};
const rpc=(n,a)=>window.MF_RPC(n,a||{});
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const ls={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};

/* ---------- physique (les mêmes réglages que le prototype testé) ---------- */
const DROPZ=-1.5,DROPY=2.2,FRONT=2.4,MAXC=220,PW=2.4,MID=-.75;   // PW : demi-largeur de l'avant du plateau (plus étroit : pertes sur les côtés)
function createSim(R){
  // réglages légers pour les téléphones : 2 itérations du solveur, pas de CCD, collision des pièces en pavé plat (3 à 4 fois plus rapide qu'en cylindre)
  const world=new R.World({x:0,y:-9.81,z:0});world.timestep=1/60;try{world.integrationParameters.numSolverIterations=2;}catch(e){}
  const fixed=(hx,hy,hz,x,y,z,fr)=>{const b=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,y,z));world.createCollider(R.ColliderDesc.cuboid(hx,hy,hz).setFriction(fr),b);};
  // plateau (dessus à y=0) : l'arrière (sous le pousseur) fait toute la largeur, l'avant (z = -0,75 → 2,4) est plus étroit ;
  // vitres arrêtées au bout du pousseur : les pièces poussées sur les bords tombent sur les côtés et sont perdues (03/12, demande de Kévin)
  fixed(3.2,.25,(5.2+MID)/2,0,-.25,(-5.2+MID)/2,.4);
  fixed(PW,.25,(FRONT-MID)/2,0,-.25,(FRONT+MID)/2,.4);
  fixed(.1,1.5,(MID+5.2)/2,-3.3,1.5,(MID-5.2)/2,.1);
  fixed(.1,1.5,(MID+5.2)/2,3.3,1.5,(MID-5.2)/2,.1);
  fixed(3.2,1.2,.12,0,1.83,-3.95,.2);         // mur du fond, juste au-dessus du pousseur
  const PY=.305,pusher=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,PY,-3));
  world.createCollider(R.ColliderDesc.cuboid(3.18,.3,1.5).setFriction(.35),pusher);
  const coins=[],gifts=[];let t=0;
  const pz=tt=>-3+.75*Math.sin(tt*Math.PI*2/3.2);
  const body=(x,y,z,q,dom)=>{const d=R.RigidBodyDesc.dynamic().setTranslation(x,y,z).setRotation(q||{x:0,y:0,z:0,w:1}).setLinearDamping(.05).setAngularDamping(.4);if(dom)try{d.setDominanceGroup(dom);}catch(e){}return world.createRigidBody(d);};
  function addCoin(x,y,z,q){const b=body(x,y,z,q);world.createCollider(R.ColliderDesc.cuboid(.285,.045,.285).setDensity(8).setFriction(.45).setRestitution(.05),b);coins.push(b);return b;}
  function addGift(id,type,x,y,z,q){const b=body(x,y,z,q,-1);/* dominance -1 : les pièces poussent les cadeaux, jamais l'inverse */world.createCollider(R.ColliderDesc.cuboid(.3,.3,.3).setDensity(3).setFriction(.6).setRestitution(.05),b);const g={id,type,body:b};gifts.push(g);return g;}
  function removeGift(g){const i=gifts.indexOf(g);if(i<0)return;world.removeRigidBody(g.body);gifts.splice(i,1);}
  function setT(v){t=v;pusher.setTranslation({x:0,y:PY,z:pz(t)},true);}
  function step(){t+=world.timestep;pusher.setNextKinematicTranslation({x:0,y:PY,z:pz(t)});world.step();for(const b of coins)mark(b);for(const g of gifts)mark(g.body);}
  // avant ou côté : décidé quand l'objet passe sous le plateau (y < -0,1), au bord qu'il vient de franchir ;
  // avant (03/12 soir) c'était décidé à y = -1, après la chute : une pièce qui dérivait en tombant pouvait être mal comptée.
  const edge=new WeakMap();
  const side=p=>p.z>FRONT-.03&&Math.abs(p.x)<PW+.35;
  const isWin=b=>{const v=edge.get(b);return v===undefined?side(b.translation()):v;};
  function mark(b){const p=b.translation();if(p.y<-.1&&!edge.has(b))edge.set(b,side(p));return p;}
  function collect(){const out=[];
    for(let i=coins.length-1;i>=0;i--){const b=coins[i],p=mark(b);if(p.y<-1||p.y>30||!isFinite(p.y)){const w=isWin(b);world.removeRigidBody(b);coins.splice(i,1);out.push({kind:"coin",win:w});}}
    for(let i=gifts.length-1;i>=0;i--){const g=gifts[i],p=mark(g.body);if(p.y<-1||p.y>30||!isFinite(p.y)){const w=isWin(g.body);world.removeRigidBody(g.body);gifts.splice(i,1);out.push({kind:"gift",win:w,obj:g});}}
    return out;}
  function prefill(){const j=()=>(Math.random()-.5)*.06;
    for(let r=0;r<4;r++)for(let c=0;c<7;c++)addCoin(-2.04+c*.68+j(),.05,-.4+r*.68+j());
    for(let r=0;r<3;r++)for(let c=0;c<6;c++)addCoin(-1.7+c*.68+j(),.15,-.06+r*.68+j());
    for(let c=0;c<9;c++)addCoin(-2.72+c*.68+j(),.66,-3.3+j());}
  return {world,coins,gifts,pusher,addCoin,addGift,removeGift,step,collect,prefill,setT,get t(){return t;}};
}

/* ---------- style ---------- */
const CSS=`
#mfDZ{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;overflow:hidden;overscroll-behavior:none;color:#fdf6e3;font:16px/1.4 Quicksand,system-ui,sans-serif;-webkit-user-select:none;user-select:none;
 background:#0d2418;background-image:linear-gradient(rgba(8,22,14,.35),rgba(8,22,14,.72)),url(${IMG.fond});background-size:cover;background-position:center 30%}
#mfDZ[hidden]{display:none}
#mfDZ *{box-sizing:border-box;min-width:0}
#mfDZ [hidden]{display:none!important}
#mfDZ,#mfDZ *{-webkit-tap-highlight-color:transparent}
#mfDZ button:focus-visible{outline:3px solid #8fd3ff;outline-offset:2px}
.dz-top{flex:none;position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:max(8px,env(safe-area-inset-top)) 58px 4px}
.dz-logo{display:block;height:clamp(50px,9svh,96px);width:auto;max-width:100%;filter:drop-shadow(0 6px 12px rgba(0,0,0,.55))}
.dz-logoT{margin:0;font:400 clamp(24px,6.6vw,36px)/1.1 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 3px 0 #6b4a00}
.dz-btn{position:absolute;top:max(8px,env(safe-area-inset-top));width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(16,28,22,.8);color:#ffd23f;font:700 19px Quicksand,sans-serif;cursor:pointer;display:grid;place-items:center}
.dz-btn.l{left:10px}.dz-btn.r{right:10px}
.dz-chips{display:flex;flex-wrap:nowrap;justify-content:center;gap:6px;max-width:100%}
.dz-chip{flex:none;background:rgba(18,34,26,.9);border:1px solid #2f5a42;border-radius:999px;padding:3px 10px;font-weight:700;font-size:14px;white-space:nowrap;transition:transform .15s;font-variant-numeric:tabular-nums}
.dz-chip b{display:inline-block;min-width:2.2ch;text-align:right}
.dz-chip b{color:#ffd23f}
.dz-chip.bump{transform:scale(1.15)}
/* gains du jour (cadeaux) : ligne de hauteur fixe pour ne pas faire sauter le plateau */
.dz-gain{height:22px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700;font-size:13px;white-space:nowrap;font-variant-numeric:tabular-nums;color:#e6f2ea;text-shadow:0 1px 3px #000}
.dz-gain b{color:#ffd23f;transition:transform .15s;display:inline-block}.dz-gain b.neg{color:#ff8a7a}.dz-gain b.bump{transform:scale(1.25)}
.dz-stage{position:relative;flex:1;min-height:200px;touch-action:none;cursor:crosshair}
.dz-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.dz-load{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:20px;color:#cfe3d5;font-weight:700}
.dz-bot{flex:none;height:calc(70px + max(12px,env(safe-area-inset-bottom)));display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 14px max(12px,env(safe-area-inset-bottom))}
.dz-hint{margin:0;font-size:13.5px;font-weight:700;color:#cfe3d5;text-align:center;text-shadow:0 1px 3px #000}
.dz-big{min-height:52px;min-width:min(100%,280px);padding:10px 22px;border-radius:16px;border:0;background:#ffd23f;color:#2a1145;font:400 19px "Titan One",sans-serif;cursor:pointer;box-shadow:0 4px 0 #b8901a}
.dz-big:active{transform:translateY(2px);box-shadow:0 2px 0 #b8901a}
.dz-big:disabled{background:#3c4a44;color:#93a89c;box-shadow:none;cursor:default}
.dz-toast{position:absolute;left:50%;top:10px;z-index:4;transform:translate(-50%,-10px);background:#1f3a2b;border:1px solid #ffd23f;border-radius:14px;padding:8px 14px;font-weight:700;font-size:14px;max-width:92%;text-align:center;transition:.3s;pointer-events:none;opacity:0}
.dz-toast.on{transform:translate(-50%,0);opacity:1}
.dz-prize{position:absolute;left:50%;top:44%;z-index:5;transform:translate(-50%,-50%) scale(.6);opacity:0;pointer-events:none;text-align:center;transition:.3s cubic-bezier(.2,1.6,.4,1);width:92%}
.dz-prize.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
/* singe arnaqueur : même artwork que le Monkey Scam de la roue (monkey-scam / monkey-scam-ferme en alternance) */
.dz-pm{position:relative;width:clamp(120px,30vw,180px);margin:0 auto -6px}
.dz-pm img{width:100%!important;margin:0!important}
.dz-pm .m2{display:none;position:absolute;inset:0}
.dz-prize.scam .dz-pm{width:clamp(190px,56vw,290px);transform-origin:50% 90%;animation:dzFu .5s cubic-bezier(.2,1.6,.4,1) both,dzLol .32s .5s infinite alternate ease-in-out}
.dz-prize.scam .dz-pm .m2{display:block;opacity:0;animation:dzBlep .44s steps(1) .5s infinite}
.dz-prize.scam b{background:#e2553f;color:#fff}
@keyframes dzFu{from{transform:scale(.2) rotate(-20deg);opacity:0}to{transform:scale(1) rotate(0);opacity:1}}
@keyframes dzLol{from{transform:rotate(-5deg)}to{transform:rotate(5deg) translateY(-4px)}}
@keyframes dzBlep{0%{opacity:0}50%{opacity:1}}
.dz-prize img{display:block;width:clamp(120px,30vw,180px);margin:0 auto -6px;filter:drop-shadow(0 10px 24px rgba(0,0,0,.65))}
.dz-prize b{display:inline-block;max-width:100%;background:#ffd23f;color:#3b2200;font:400 22px/1.15 "Titan One",sans-serif;padding:8px 16px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
.dz-rw{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;background:rgba(6,14,10,.88);text-align:center}
.dz-rwT{font:400 clamp(24px,6.5vw,34px)/1.1 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 3px 0 #6b4a00}
.dz-wheel{position:relative;width:min(72vw,300px);aspect-ratio:1}
.dz-wheel::after{content:"";position:absolute;left:50%;top:-6px;transform:translateX(-50%);border:14px solid transparent;border-top:24px solid #fff;filter:drop-shadow(0 2px 3px #000)}
.dz-disc{position:absolute;inset:0;border-radius:50%;border:6px solid #ffd23f;box-shadow:0 0 30px rgba(255,210,63,.4)}
.dz-disc img{position:absolute;left:50%;top:50%;width:26%}
.dz-rwB{width:min(46vw,190px);filter:drop-shadow(0 10px 24px rgba(0,0,0,.7));animation:dzIn .6s cubic-bezier(.2,1.5,.4,1)}
@keyframes dzIn{from{transform:scale(.3) rotate(-25deg);opacity:0}}
.dz-rwS{max-width:420px;font-weight:700;color:#e5f2e8}
.dz-panel{position:absolute;top:0;left:0;bottom:0;z-index:30;width:min(400px,100%);overflow-y:auto;overscroll-behavior:contain;background:#14241b;border-right:1px solid #2f5a42;
 padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));box-shadow:20px 0 40px rgba(0,0,0,.5);transform:translateX(-105%);transition:transform .25s;visibility:hidden;-webkit-user-select:text;user-select:text}
.dz-panel.open{transform:none;visibility:visible}
.dz-ph{display:flex;align-items:center;justify-content:space-between;gap:10px}
.dz-panel h3{font:400 19px "Titan One",sans-serif;color:#ffd23f;margin:14px 0 6px}
.dz-ph h3{margin:0}
.dz-sg{float:right;width:110px;margin:4px -4px 4px 8px}
.dz-panel p,.dz-panel li{color:#c6dccd;font-size:14px}
.dz-panel ul.r{margin:4px 0;padding-left:18px}.dz-panel li{margin:4px 0}
.dz-tab{width:100%;border-collapse:collapse;font-size:14px;clear:both}
.dz-tab td{padding:4px 2px;border-bottom:1px solid #24402f;color:#e5f2e8}.dz-tab td:last-child{text-align:right;font-weight:700;color:#ffd23f;white-space:nowrap}
.dz-hist{list-style:none;margin:0;padding:0;font-size:14px}.dz-hist li{padding:5px 0;border-bottom:1px solid #24402f}
.dz-hist:empty::after{content:"Rien pour l'instant.";color:#9cb8a6}
.dz-adm label{display:block;margin:10px 0 4px;font-weight:700;font-size:14px}
.dz-adm select{width:100%;min-height:44px;font:16px Quicksand,sans-serif;border-radius:10px;border:1px solid #3a6a4f;background:#0f1c15;color:#f1edf9;padding:0 10px}
.dz-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.dz-btns button{min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid #3a6a4f;background:#1f3a2b;color:#f1edf9;font:700 14px Quicksand,sans-serif;cursor:pointer}
.dz-btns button.on{background:#ffd23f;color:#2a1145;border-color:#ffd23f}
@media(max-width:370px){.dz-chip{font-size:12.5px;padding:2px 7px}.dz-btn{width:38px;height:38px}.dz-top{padding-left:50px;padding-right:50px}}
@media(max-height:620px){.dz-logo{height:42px}.dz-chip{font-size:12.5px;padding:2px 9px}.dz-big{min-height:44px;font-size:17px}}
@media(prefers-reduced-motion:reduce){.dz-prize,.dz-toast,.dz-chip{transition:none}.dz-prize.scam .dz-pm,.dz-prize.scam .dz-pm .m2{animation:none}.dz-rwB{animation:none}}
`;

/* ---------- état ---------- */
let root=null,USER=null,ADMIN=false,S=null,R=null,sim=null,G=null,running=false,raf=0,loading=null;
let skew=0,pend={d:0,w:0},fly={d:0,w:0},syncing=false,claims=ls.get(CLAIM_KEY)||[],losts=[],aimX=0,lastDrop=0,hold=0,syncT=0;
const $=s=>root.querySelector(s);
// quiet = envoi des pièces : l'état du joueur (bananes, boosters) n'a pas changé, on ne fait pas redessiner toute l'appli derrière le jeu
function take(info,quiet){if(!info)return;S=info;if(info.now)skew=+info.now-Date.now();if(quiet)return;try{if(window.MF_APPLY&&info.state)window.MF_APPLY(info.state);}catch(e){}}
const lancers=()=>S?Math.max(0,(S.lancers==null?1e9:+S.lancers)-pend.d-fly.d):0;   // pièces encore lâchables avec l'entrée du jour
const jetons=()=>S?Math.max(0,+S.jetons-pend.d-fly.d+pend.w+fly.w):0;   // vrais jetons (les pièces qui tombent à l'avant comptent toujours)
const playable=()=>Math.min(lancers(),jetons());   // pièces qu'on peut encore lâcher : jetons ET lancers du jour
const nextGift=()=>S?Math.max(0,+S.next-pend.d-fly.d):15;

/* ---------- sons ---------- */
let AC=null;
function ac(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)();}catch(e){}}if(AC&&AC.state==="suspended")AC.resume().catch(()=>{});return AC;}
function beep(f,t0,dur,vol,type){const a=AC;if(!a)return;try{const o=a.createOscillator(),g=a.createGain();o.type=type||"triangle";o.frequency.value=f;g.gain.setValueAtTime(vol,a.currentTime+t0);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+t0+dur);o.connect(g).connect(a.destination);o.start(a.currentTime+t0);o.stop(a.currentTime+t0+dur+.02);}catch(e){}}
const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms);}catch(e){}};
const sDrop=()=>beep(900+Math.random()*200,0,.05,.03);
const sWin=()=>{beep(1320,0,.08,.04);beep(1760,.06,.1,.035);};
const sTrap=()=>{[392,330,262,196].forEach((f,i)=>beep(f,i*.12,.2,.06));vib([120,60,120]);};
const sLol=()=>{[0,1,2,3,4].forEach(i=>beep(i%2?520:660,i*.11,.09,.05,"square"));beep(180,.62,.35,.06,"sawtooth");vib([30,40,30,40,200]);};
const sGift=()=>{[523,659,784,1047,1319].forEach((f,i)=>beep(f,i*.08,.16,.06));vib([40,30,80]);};

/* ---------- affichage ---------- */
const hhmm=ms=>{const m=Math.max(1,Math.round(ms/60000));return `${Math.floor(m/60)} h ${String(m%60).padStart(2,"0")}`;};
function render(){if(!root)return;const st=S&&S.state,j=playable();
  $("#dzBan").textContent=st?st.bananas:"…";$("#dzJet").textContent=S?jetons():"…";$("#dzNext").textContent=S?nextGift():"…";
  if(S){const gb=+S.gainB||0,gp=+S.gainP||0,B=$("#dzGB"),P=$("#dzGP"),tb=`${gb>0?"+":gb<0?"−":""}${Math.abs(gb)} 🍌`,tp=`${gp} booster${gp>1?"s":""}`;
    if(B.textContent!==tb){B.textContent=tb;B.classList.toggle("neg",gb<0);bump("#dzGB");}if(P.textContent!==tp){P.textContent=tp;bump("#dzGP");}}
  const go=$("#dzGo"),price=S?+S.price:15;
  go.hidden=!S||j>0;$("#dzHint").hidden=!S||j<=0;
  if(S&&j>0){const l=lancers();$("#dzHint").textContent=l<1e8?`Encore ${l} lancer${l>1?"s":""} aujourd'hui · touche le plateau, reste appuyé pour enchaîner`:"Touche le plateau pour lâcher une pièce · reste appuyé pour en lâcher plusieurs";}
  if(S&&j<=0){const ban=st?+st.bananas:0,used=+S.left<=0;go.disabled=used||ban<price||syncing||fly.d>0||pend.d>0||pend.w>0;
    go.textContent=used?`${jetons()>0&&lancers()<=0?"Lancers du jour épuisés · ":""}Prochaine entrée dans ${hhmm(+S.nextDay-(Date.now()+skew))}`:ban<price?"Pas assez de bananes":`Entrée du jour · ${price} 🍌 → ${S.start} jetons`;}
  if(!S)return;
  const w=S.weights||{},tot=Object.keys(GIFT).reduce((n,k)=>n+(+w[k]||0),0)||1;
  $("#dzTab").innerHTML=Object.keys(GIFT).map(k=>`<tr><td>${esc(GIFT[k].l)}</td><td>${String(Math.round((+w[k]||0)/tot*1000)/10).replace(".",",")} %</td></tr>`).join("");
  $("#dzRules").textContent=`Une entrée par jour : ${price} 🍌 pour ${S.start} jetons (valables le jour même seulement), ${S.maxDrop||100} pièces lâchées au plus. Un cadeau toutes les ${S.every} pièces lâchées.`;
  $("#dzHist").innerHTML=(S.hist||[]).map(h=>`<li>${esc(h)}</li>`).join("");
  if(ADMIN){const o=$("#dzOpen");o.textContent=S.open?"Cacher aux joueurs":"Ouvrir à tous les joueurs";o.classList.toggle("on",!S.open);
    $("#dzState").textContent=S.open?"Le Banana Dozer est ouvert à tous les joueurs.":"Le Banana Dozer est visible par toi seulement.";
    $("#dzF").value=S.force||"";}
}
function bump(id){const c=$(id);if(!c)return;c.classList.remove("bump");void c.offsetWidth;c.classList.add("bump");setTimeout(()=>c.classList.remove("bump"),170);}
let tt=0;function toast(t){const e=$(".dz-toast");e.textContent=t;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),2600);}
let pt=0;function prize(src,txt,ms){const el=$(".dz-prize"),im=el.querySelector("img"),k=Object.keys(GIFT).find(x=>GIFT[x].src===src&&GIFT[x].src2);const m2=el.querySelector(".m2");if(k)m2.src=GIFT[k].src2;else m2.removeAttribute("src");el.classList.remove("scam");im.hidden=false;im.onerror=()=>{im.hidden=true;};im.src=src;el.querySelector("b").textContent=txt;el.classList.add("on");clearTimeout(pt);pt=setTimeout(()=>el.classList.remove("on","scam"),ms||2400);}

/* roulette : la rareté vient du serveur, la roue tourne puis s'arrête dessus */
function roulette(rar){return new Promise(done=>{const o=$(".dz-rw"),D=$(".dz-disc"),T=$(".dz-rwT"),B=$(".dz-rwB"),Sx=$(".dz-rwS"),ok=$("#dzRwOk");
  if(!RAR[rar])rar="Originel";
  T.textContent="ROULETTE DES BOOSTERS !";T.style.color="";$(".dz-wheel").hidden=false;B.hidden=Sx.hidden=ok.hidden=true;
  D.style.background="conic-gradient("+RLIST.map((r,i)=>`${RAR[r].c} ${i*25}% ${(i+1)*25}%`).join(",")+")";
  D.innerHTML=RLIST.map((r,i)=>`<img src="${rimg(r)}" alt="" style="transform:translate(-50%,-50%) rotate(${(i+.5)*90}deg) translateY(-92%)">`).join("");
  D.style.transform="rotate(0deg)";o.hidden=false;
  const k=RLIST.indexOf(rar),end=360*5+(360-(k+.5)*90)+(Math.random()-.5)*54,dur=reduce?900:4600,t0=performance.now();let lastQ=-1;
  const f=now=>{const t=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-t,3.2),a=end*e;D.style.transform=`rotate(${a}deg)`;
    const q=Math.floor(a/90);if(q!==lastQ){lastQ=q;beep(1400,0,.03,.03);}
    if(t<1)return requestAnimationFrame(f);
    setTimeout(()=>{$(".dz-wheel").hidden=true;B.src=rimg(rar);B.hidden=false;T.textContent=`BOOSTER ${rar.toUpperCase()} !`;T.style.color=RAR[rar].c;
      Sx.textContent=`La roulette a parlé ! 1 carte ${rar} t'attend dans l'onglet Booster 🐒`;Sx.hidden=false;ok.hidden=false;ok.focus({preventScroll:true});sGift();
      ok.onclick=()=>{o.hidden=true;ok.onclick=null;try{document.activeElement.blur();}catch(e){}done();};},500);};
  requestAnimationFrame(f);});}

/* ---------- serveur ---------- */
async function sync(){
  if(syncing||(!pend.d&&!pend.w))return;
  syncing=true;fly=pend;pend={d:0,w:0};
  try{const r=await rpc("mf_dozer_sync",{p_drop:fly.d,p_win:fly.w});fly={d:0,w:0};take(r,true);(r.new||[]).forEach(g=>spawnGift(g,true));}
  catch(e){const m=String(e&&e.message||e);
    if(/dozer_jetons|dozer_bad|dozer_closed/.test(m)){fly={d:0,w:0};try{take(await rpc("mf_dozer_status"));}catch(x){}if(/closed/.test(m))toast(ERR.dozer_closed);}
    else{pend={d:pend.d+fly.d,w:pend.w+fly.w};fly={d:0,w:0};}}   // coupure réseau : on renverra plus tard
  syncing=false;render();
  if(nextGift()<=0&&pend.d)sync();
}
async function flushClaims(){
  while(claims.length){const id=claims[0];let r;
    try{r=await rpc("mf_dozer_claim",{p_id:id});}
    catch(e){if(/dozer_gift/.test(String(e&&e.message||e))){claims.shift();ls.set(CLAIM_KEY,claims);continue;}return;}   // réseau : on réessaiera
    claims.shift();ls.set(CLAIM_KEY,claims);take(r.info);render();await reward(r);}
  while(losts.length){try{take(await rpc("mf_dozer_lost",{p_id:losts[0]}));}catch(e){if(!/dozer/.test(String(e&&e.message||e)))return;}losts.shift();}
}
async function reward(r){const k=r.t;if(!GIFT[k])return;
  if(k==="scam"){sGift();prize(lotImg("pack"),GIFT.pack.t,3400);await new Promise(x=>setTimeout(x,reduce?400:1500));
    prize(lotImg(k),GIFT[k].t,3200);$(".dz-prize").classList.add("scam");sLol();return;}
  if(GIFT[k].fake){sTrap();prize(lotImg(k),GIFT[k].t);bump(k==="trap"?"#dzBanC":"#dzJetC");return;}
  sGift();
  if(k==="rwheel"){prize(lotImg(k),GIFT[k].t);await new Promise(x=>setTimeout(x,reduce?200:1300));await roulette(r.rarity);return;}
  prize(lotImg(k),GIFT[k].t);
  if(/^b\d/.test(k))bump("#dzBanC");
}

/* ---------- 3D ---------- */
let T3=null,NEW=false;   // three.js utilisé par le jeu : r160 (lib/three-r160.module.min.js), ou celui de l'appli (r128) en secours
const quat=()=>{const T=T3,q=new T.Quaternion().setFromEuler(new T.Euler((Math.random()-.5)*.25,Math.random()*6.3,(Math.random()-.5)*.25));return {x:q.x,y:q.y,z:q.z,w:q.w};};
const srgb=(T,t)=>{if(NEW)t.colorSpace=T.SRGBColorSpace;else t.encoding=T.sRGBEncoding;return t;};
function canvasTex(T,w,h,draw){const c=document.createElement("canvas");c.width=w;c.height=h;draw(c.getContext("2d"),w,h);return srgb(T,new T.CanvasTexture(c));}
function loadTex(T,src){return new Promise(res=>{new T.TextureLoader().load(src,t=>res(srgb(T,t)),undefined,()=>res(null));});}
async function build3d(){
  // three.js récent pour ce jeu seulement (reflets et couleurs comme le prototype) ; l'appli garde sa version
  let Room=null;
  try{if(window.__DZ_OLD)throw 0;const m=await import("./lib/three-r160.module.min.js");T3=m;NEW=true;try{Room=(await import("./lib/three-r160-room.js")).RoomEnvironment;}catch(e){}}
  catch(e){T3=window.THREE;NEW=false;}
  const T=T3;if(!T)throw new Error("three");
  const mod=await import("./lib/rapier.es.js");R=mod.default||mod;await R.init();
  sim=createSim(R);
  const stage=$(".dz-stage"),dpr=Math.min(devicePixelRatio||1,2),renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"});
  renderer.setPixelRatio(dpr);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  if(!NEW)renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  stage.prepend(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.1,100);
  // lumières : celles du prototype en r160 (unités physiques) ; réglage équivalent en r128
  scene.add(new T.HemisphereLight(0xfff2cc,0x1d3b2a,NEW?.7:.5));
  if(!NEW)scene.add(new T.AmbientLight(0xffffff,.15));
  const sun=new T.DirectionalLight(0xfff0d0,NEW?1.7:1);sun.position.set(3,10,5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0005;
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:7,bottom:-6,near:1,far:25});scene.add(sun);
  // reflets : RoomEnvironment (comme le prototype), sinon petite pièce lumineuse faite main
  try{const pm=new T.PMREMGenerator(renderer);
    if(Room)scene.environment=pm.fromScene(new Room(),.04).texture;
    else{const env=new T.Scene(),bm=(c,k)=>{const m=new T.MeshBasicMaterial({color:c,side:T.BackSide});m.color.multiplyScalar(k);return m;};
      env.add(new T.Mesh(new T.BoxGeometry(12,8,12),bm(0x3a3428,1)));
      const pn=(k,x,y,z,w,h,rx,ry)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),bm(0xfff4dc,k));m.material.side=T.DoubleSide;m.position.set(x,y,z);m.rotation.set(rx,ry,0);env.add(m);};
      pn(4,0,3.9,0,6,4,Math.PI/2,0);pn(2,-5.9,1,0,3,4,0,Math.PI/2);pn(2,5.9,1,-1,3,4,0,-Math.PI/2);pn(1.6,0,1.5,5.9,6,2,0,Math.PI);pn(1,0,1,-5.9,8,2,0,0);
      scene.environment=pm.fromScene(env,.04).texture;}
    pm.dispose();}catch(e){}
  const [coinImg,floorImg]=await Promise.all([loadTex(T,IMG.piece),loadTex(T,IMG.sol)]);
  const coinTex=coinImg||canvasTex(T,256,256,g=>{const gr=g.createRadialGradient(105,95,10,128,128,135);gr.addColorStop(0,"#fff0b0");gr.addColorStop(.65,"#f2b927");gr.addColorStop(1,"#a8720c");g.fillStyle=gr;g.fillRect(0,0,256,256);
    g.fillStyle="#8a5a06";g.beginPath();g.moveTo(72,84);g.quadraticCurveTo(88,192,192,168);g.quadraticCurveTo(112,158,90,80);g.closePath();g.fill();});
  if(floorImg){floorImg.wrapS=floorImg.wrapT=T.RepeatWrapping;floorImg.repeat.set(2,2.4);}
  // three.js r128 : les couleurs en hexa sont lues comme linéaires ; on les convertit pour garder les vraies teintes
  // r128 : les couleurs en hexa sont lues comme linéaires, on les convertit ; r160 gère les couleurs tout seul
  const lin=m=>{if(!NEW){if(m.color)m.color.convertSRGBToLinear();if(m.emissive)m.emissive.convertSRGBToLinear();}return m;};
  const std=o=>{const m=lin(new T.MeshStandardMaterial(o));if(!NEW)m.envMapIntensity=(o.metalness||0)>.5?1:.25;return m;};
  const box=(w,h,d,mat,x,y,z,sh=true)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=sh;m.receiveShadow=true;scene.add(m);return m;};
  const gold=std({color:0xf4c430,metalness:1,roughness:.25});
  let stone=std({color:0x6b5a45,roughness:.9});
  if(floorImg){const w=floorImg.clone();w.repeat.set(2,.75);w.needsUpdate=true;stone=std({map:w,roughness:.9,color:0xbfae94});}
  const floorMat=floorImg?std({map:floorImg,roughness:.85}):std({color:0x3e6e4c,roughness:.85});
  box(6.4,.5,5.2+MID,floorMat,0,-.25,(-5.2+MID)/2);box(PW*2,.5,FRONT-MID,floorMat,0,-.25,(FRONT+MID)/2);
  box(PW*2+.04,.08,.14,gold,0,-.03,2.35);[-1,1].forEach(k=>box(.08,.08,FRONT-MID,gold,k*(PW+.02),-.03,(FRONT+MID)/2));
  const glass=NEW?new T.MeshPhysicalMaterial({color:0xcff7e0,transparent:true,opacity:.13,roughness:.05,depthWrite:false}):lin(new T.MeshBasicMaterial({color:0xcff7e0,transparent:true,opacity:.07,depthWrite:false}));
  [-3.3,3.3].forEach(x=>{box(.2,3,MID+5.2,glass,x,1.5,(MID-5.2)/2,false);box(.24,.1,MID+5.2,gold,x,3.02,(MID-5.2)/2);});
  box(6.4,2.4,.24,stone,0,1.82,-3.95);box(6.6,.1,.3,gold,0,.66,-3.8);
  [-3.45,3.45].forEach(x=>box(.42,4.6,.42,stone,x,2,-3.95));
  const wood=canvasTex(T,512,256,g=>{for(let i=0;i<6;i++){g.fillStyle=["#8a5a2b","#7d5026","#94622f"][i%3];g.fillRect(0,i*43,512,43);g.fillStyle="rgba(0,0,0,.35)";g.fillRect(0,i*43,512,3);}});
  const pusherMesh=new T.Group(),side=std({color:0x7d5026,roughness:.7});
  const pb=new T.Mesh(new T.BoxGeometry(6.36,.6,3),[side,side,std({map:wood,roughness:.6}),std({color:0x5a3a1c}),std({color:0x9a6a35,roughness:.6}),std({color:0x5a3a1c})]);
  pb.castShadow=pb.receiveShadow=true;pusherMesh.add(pb);
  const trim=new T.Mesh(new T.BoxGeometry(6.36,.07,.07),gold);trim.position.set(0,.29,1.5);pusherMesh.add(trim);scene.add(pusherMesh);
  const coinGeo=new T.CylinderGeometry(.32,.32,.09,28),face=std(NEW?{map:coinTex,metalness:.45,roughness:.35}:{map:coinTex,metalness:.6,roughness:.32});
  const coinMesh=new T.InstancedMesh(coinGeo,[std({color:0xe8a91c,metalness:.9,roughness:.32}),face,face],MAXC);
  coinMesh.castShadow=coinMesh.receiveShadow=true;coinMesh.frustumCulled=false;coinMesh.count=0;scene.add(coinMesh);
  const ghost=new T.Mesh(coinGeo,lin(new T.MeshBasicMaterial({color:0xfff1a8,transparent:true,opacity:.55})));scene.add(ghost);
  const guide=new T.Mesh(new T.CylinderGeometry(.015,.015,1.6,6),new T.MeshBasicMaterial({color:0xfff1a8,transparent:true,opacity:.35}));scene.add(guide);
  const ribbon=std({color:0xfff4d6,roughness:.4}),giftGeo=new T.BoxGeometry(.6,.6,.6),rib1=new T.BoxGeometry(.62,.62,.13),rib2=new T.BoxGeometry(.13,.62,.62),bow=new T.TorusGeometry(.1,.035,8,18);
  const giftMat={};Object.keys(GIFT).forEach(k=>giftMat[k]=std({color:GIFT[k].c,roughness:.45}));
  function giftMesh(type,id){type=look(type,id);const g=new T.Group();const add=(geo,mat,y=0,ry=0)=>{const x=new T.Mesh(geo,mat);x.position.y=y;x.rotation.y=ry;x.castShadow=x.receiveShadow=true;g.add(x);};
    add(giftGeo,giftMat[type]||giftMat.b10);add(rib1,ribbon);add(rib2,ribbon);add(bow,ribbon,.36,.7);add(bow,ribbon,.36,-.9);scene.add(g);return g;}
  const ray=new T.Raycaster(),ndc=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),-DROPY),hit=new T.Vector3(),dummy=new T.Object3D();
  let lw=0,lh=0;
  function resize(force){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;if(force!==true&&Math.abs(w-lw)<2&&Math.abs(h-lh)<24&&lw)return;lw=w;lh=h;renderer.setSize(w,h,false);camera.aspect=w/h;const a=camera.aspect;
    if(a>=1.2){camera.position.set(0,7.8,9.4);camera.lookAt(0,1,-1.1);}else{const k=Math.min(2.2,1.25/a);camera.position.set(0,8.6*k,5.6*k);camera.lookAt(0,1.4,-.7);}
    camera.updateProjectionMatrix();}
  new ResizeObserver(()=>resize()).observe(stage);resize(true);
  function aim(e){const r=stage.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ndc,camera);
    if(ray.ray.intersectPlane(plane,hit))aimX=Math.max(-2.75,Math.min(2.75,hit.x));}
  const stop=()=>{clearInterval(hold);hold=0;};
  stage.addEventListener("pointermove",aim);
  stage.addEventListener("pointerdown",e=>{ac();aim(e);try{stage.setPointerCapture(e.pointerId);}catch(x){}drop();stop();hold=setInterval(drop,330);});
  ["pointerup","pointercancel","lostpointercapture"].forEach(ev=>stage.addEventListener(ev,stop));
  function frame(now){if(!running)return;
    const dt=Math.min(.1,(now-G.prev)/1000);G.prev=now;G.acc+=dt;let n=0;
    while(G.acc>=sim.world.timestep&&n<2){sim.step();G.acc-=sim.world.timestep;n++;}if(n===2)G.acc=0;
    // téléphone trop lent : on coupe les ombres puis on baisse la définition (une fois chacun)
    G.ft=G.ft*.95+dt*.05;if(++G.fc>120&&G.ft>.024&&G.lvl<2){G.fc=0;G.lvl++;if(G.lvl===1){renderer.shadowMap.enabled=false;scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>m.needsUpdate=true);});}else{renderer.setPixelRatio(Math.max(1,renderer.getPixelRatio()-.5));G.resize(true);}}
    sim.collect().forEach(out);
    const p=sim.pusher.translation();pusherMesh.position.set(p.x,p.y,p.z);
    const nC=Math.min(sim.coins.length,MAXC);
    for(let i=0;i<nC;i++){const b=sim.coins[i],t=b.translation(),q=b.rotation();dummy.position.set(t.x,t.y,t.z);dummy.quaternion.set(q.x,q.y,q.z,q.w);dummy.updateMatrix();coinMesh.setMatrixAt(i,dummy.matrix);}
    coinMesh.count=nC;coinMesh.instanceMatrix.needsUpdate=true;
    sim.gifts.forEach(g=>{const t=g.body.translation(),q=g.body.rotation();g.mesh.position.set(t.x,t.y,t.z);g.mesh.quaternion.set(q.x,q.y,q.z,q.w);});
    ghost.position.set(aimX,DROPY,DROPZ);ghost.rotation.y+=dt;guide.position.set(aimX,DROPY-.85,DROPZ);ghost.visible=guide.visible=playable()>0;
    renderer.render(scene,camera);raf=requestAnimationFrame(frame);}
  G={scene,giftMesh,frame,prev:0,acc:0,resize,ft:1/60,fc:0,lvl:0,renderer,camera};
  // plateau gardé sur l'appareil, sinon plateau neuf
  if(!restore()){sim.prefill();for(let i=0;i<180;i++)sim.step();sim.collect();}
}
function out(o){
  if(o.kind==="coin"){if(o.win){pend.w++;sWin();bump("#dzJetC");render();}return;}
  G.scene.remove(o.obj.mesh);
  if(o.win){claims.push(o.obj.id);ls.set(CLAIM_KEY,claims);flushClaims();}
  else{losts.push(o.obj.id);toast(GIFT[o.obj.type]&&GIFT[o.obj.type].fake?"Ouf ! C'était un cadeau piégé, tombé sur le côté 😅":"Cadeau tombé sur le côté…");flushClaims();}
}
function spawnGift(g,fresh){if(!sim||!GIFT[g.t]||sim.gifts.some(x=>x.id===g.id)||claims.includes(g.id))return;
  const o=sim.addGift(g.id,g.t,(Math.random()-.5)*4.4,DROPY+.5,DROPZ,quat());o.mesh=G.giftMesh(g.t,g.id);if(fresh)toast("Un cadeau tombe… 🎁");}
// les cadeaux du plateau suivent le serveur (gagnés ailleurs, oubliés, ou pas encore posés sur cet appareil)
function reconcile(){if(!sim||!S)return;const ids=new Set((S.gifts||[]).map(g=>g.id));
  sim.gifts.slice().forEach(g=>{if(!ids.has(g.id)){G.scene.remove(g.mesh);sim.removeGift(g);}});
  (S.gifts||[]).forEach(g=>spawnGift(g,false));}
const pack=b=>{const p=b.translation(),q=b.rotation();return [p.x,p.y,p.z,q.x,q.y,q.z,q.w].map(v=>+v.toFixed(4));};
function save(){if(!sim)return;ls.set(BOARD_KEY,{t:sim.t,c:sim.coins.map(pack),g:sim.gifts.map(g=>[g.id,g.type,...pack(g.body)])});}
function restore(){const d=ls.get(BOARD_KEY);if(!d||!Array.isArray(d.c)||d.c.length<20)return false;
  try{sim.setT(+d.t||0);d.c.forEach(a=>sim.addCoin(a[0],a[1],a[2],{x:a[3],y:a[4],z:a[5],w:a[6]}));
    (d.g||[]).forEach(a=>{if(!GIFT[a[1]])return;const o=sim.addGift(a[0],a[1],a[2],a[3],a[4],{x:a[5],y:a[6],z:a[7],w:a[8]});o.mesh=G.giftMesh(a[1],a[0]);});return true;}
  catch(e){return false;}}

function drop(){if(!sim||!S)return;const now=performance.now();if(now-lastDrop<160)return;lastDrop=now;
  if(playable()<=0){render();return;}
  if(sim.coins.length>=MAXC){toast("Plateau plein : attends que des pièces tombent");return;}
  pend.d++;sim.addCoin(aimX+(Math.random()-.5)*.06,DROPY,DROPZ,quat());sDrop();render();
  if(nextGift()<=0||playable()<=0)sync();}

async function buy(){if(!S||playable()>0)return;ac();const b=$("#dzGo");b.disabled=true;
  try{take(await rpc("mf_dozer_buy"));toast(`${S.start} jetons : à toi de jouer !`);bump("#dzJetC");}
  catch(e){toast(errText(e));try{take(await rpc("mf_dozer_status"));}catch(x){}}
  render();}

/* ---------- admin ---------- */
async function adm(a,v,msg){try{const r=await rpc("mf_dozer_admin",{p_action:a,p_v:v||null});take(r);
  if(a==="reset"&&sim){sim.gifts.slice().forEach(g=>{G.scene.remove(g.mesh);sim.removeGift(g);});while(sim.coins.length)sim.world.removeRigidBody(sim.coins.pop());
    sim.setT(0);sim.prefill();for(let i=0;i<180;i++)sim.step();sim.collect();pend={d:0,w:0};claims=[];ls.set(CLAIM_KEY,claims);save();}
  render();if(msg)toast(msg);}catch(e){toast(errText(e));}}

/* ---------- construction ---------- */
function build(){
  const st=document.createElement("style");st.textContent=CSS;document.head.appendChild(st);
  root=document.createElement("div");root.id="mfDZ";root.hidden=true;root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label",NAME);
  root.innerHTML=`<div class="dz-top"><button type="button" class="dz-btn l" id="dzTog" aria-controls="dzPanel" aria-expanded="false" aria-label="Règles">?</button>
   <h2 style="margin:0"><img class="dz-logo" src="${IMG.logo}" alt="${NAME}"><span class="dz-logoT" hidden>${NAME}</span></h2>
   <div class="dz-chips"><span class="dz-chip" id="dzBanC">🍌 <b id="dzBan">…</b></span><span class="dz-chip" id="dzJetC">Jetons <b id="dzJet">…</b></span><span class="dz-chip">🎁 dans <b id="dzNext">…</b></span></div>
   <div class="dz-gain" aria-live="polite">Gagné aujourd'hui : <b id="dzGB">0 🍌</b>·<b id="dzGP">0 booster</b></div>
   <button type="button" class="dz-btn r" id="dzClose" aria-label="Fermer">✕</button></div>
  <div class="dz-stage"><div class="dz-load">Mise en place de la machine…</div><div class="dz-toast" role="status"></div><div class="dz-prize" aria-live="polite"><div class="dz-pm"><img alt=""><img class="m2" alt=""></div><b></b></div></div>
  <div class="dz-bot"><p class="dz-hint" id="dzHint">Touche le plateau pour lâcher une pièce · reste appuyé pour en lâcher plusieurs</p><button type="button" class="dz-big" id="dzGo" hidden></button></div>
  <div class="dz-rw" hidden role="dialog" aria-label="Roulette des boosters"><div class="dz-rwT"></div><div class="dz-wheel"><div class="dz-disc"></div></div><img class="dz-rwB" alt="" hidden><p class="dz-rwS" hidden></p><button type="button" class="dz-big" id="dzRwOk" hidden>Super !</button></div>
  <aside class="dz-panel" id="dzPanel" aria-label="Règles et réglages">
   <div class="dz-ph"><h3>Règles</h3><button type="button" class="dz-btn" style="position:static" id="dzPanelX" aria-label="Fermer les règles">✕</button></div>
   <img class="dz-sg" src="${IMG.singe}" alt="" onerror="this.remove()">
   <ul class="r">
    <li id="dzRules"></li>
    <li>Touche le plateau pour lâcher une pièce à cet endroit. Reste appuyé pour en lâcher plusieurs.</li>
    <li>Le pousseur avance et recule : choisis ton moment pour que la pièce tombe juste devant lui.</li>
    <li>Une pièce qui tombe à l'avant te rend un jeton. Sur les côtés, elle est perdue.</li>
    <li>Un cadeau qui tombe à l'avant est à toi. Sur les côtés, il est perdu.</li>
    <li>Attention aux cadeaux piégés : ils ressemblent aux autres. À l'avant, ils te coûtent des bananes ou des lancers ; mieux vaut qu'ils tombent sur les côtés !</li>
    <li>Ton plateau est gardé : tu retrouves ta pile en revenant.</li>
   </ul>
   <h3>Cadeaux</h3><table class="dz-tab" id="dzTab"></table>
   <h3>Derniers événements</h3><ul class="dz-hist" id="dzHist"></ul>
   <div class="dz-adm" id="dzAdm" hidden>
    <h3>Réglages admin</h3><p id="dzState"></p>
    <div class="dz-btns"><button type="button" id="dzOpen"></button></div>
    <label for="dzF">Prochain cadeau</label>
    <select id="dzF"><option value="">Au hasard</option>${Object.keys(GIFT).map(k=>`<option value="${k}">${esc(GIFT[k].l)}</option>`).join("")}</select>
    <div class="dz-btns"><button type="button" id="dzJ">+20 jetons</button><button type="button" id="dzE">Rendre mon entrée du jour</button><button type="button" id="dzAdd">+50 🍌</button><button type="button" id="dzReset">Plateau neuf (jetons à 0)</button></div>
   </div>
  </aside>`;
  document.body.appendChild(root);
  $("#dzAdm").hidden=!ADMIN;
  const lg=$(".dz-logo"),noLogo=()=>{lg.hidden=true;$(".dz-logoT").hidden=false;};lg.onerror=noLogo;if(lg.complete&&!lg.naturalWidth)noLogo();
  Object.keys(GIFT).forEach(k=>{new Image().src=lotImg(k);if(GIFT[k].src2)new Image().src=GIFT[k].src2;});
  $("#dzClose").addEventListener("click",close);
  $("#dzGo").addEventListener("click",buy);
  $("#dzTog").addEventListener("click",()=>panel(!$("#dzPanel").classList.contains("open")));
  $("#dzPanelX").addEventListener("click",()=>{panel(false);$("#dzTog").focus({preventScroll:true});});
  $("#dzOpen").addEventListener("click",()=>adm(S&&S.open?"close":"open",null,S&&S.open?"Le Banana Dozer est de nouveau caché.":`${NAME} est ouvert à tous les joueurs !`));
  $("#dzF").addEventListener("change",e=>adm("force",e.target.value,e.target.value?"Prochain cadeau choisi.":"Prochain cadeau au hasard."));
  $("#dzJ").addEventListener("click",()=>adm("jetons",null,"+20 jetons."));
  $("#dzE").addEventListener("click",()=>adm("entry",null,"Ton entrée du jour est rendue."));
  $("#dzAdd").addEventListener("click",()=>adm("bananas",null,"+50 🍌 sur ton compte."));
  $("#dzReset").addEventListener("click",()=>adm("reset",null,"Plateau neuf."));
  document.addEventListener("keydown",e=>{if(root.hidden)return;
    if(e.key==="Escape"){if(!$(".dz-rw").hidden)return;if($("#dzPanel").classList.contains("open"))panel(false);else close();return;}
    if(e.target.closest&&e.target.closest("button,select"))return;
    if(e.key==="ArrowLeft")aimX=Math.max(-2.75,aimX-.25);else if(e.key==="ArrowRight")aimX=Math.min(2.75,aimX+.25);else if(e.key===" "){e.preventDefault();ac();drop();}});
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&root&&!root.hidden){save();sync();}});
  setInterval(()=>{if(root&&!root.hidden)render();},30000);
  addEventListener("pagehide",()=>{if(root&&!root.hidden)save();});
}
function panel(o){$("#dzPanel").classList.toggle("open",o);$("#dzTog").setAttribute("aria-expanded",String(o));}

/* ---------- ouvrir / fermer ---------- */
let opener=null,prevOverflow="";
async function open(){
  if(!root)build();
  root.hidden=false;opener=document.activeElement;prevOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
  $("#dzClose").focus({preventScroll:true});render();
  try{take(await rpc("mf_dozer_status"));}catch(e){toast(errText(e));}
  render();
  if(!sim){if(!loading)loading=build3d().catch(e=>{loading=null;const l=$(".dz-load");if(l)l.textContent="La machine n'a pas pu se lancer sur cet appareil. Ferme et réessaie.";throw e;});
    try{await loading;}catch(e){return;}const l=$(".dz-load");if(l)l.remove();}
  if(root.hidden)return;
  reconcile();G.resize(true);
  running=true;G.prev=performance.now();G.acc=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(G.frame);
  clearInterval(syncT);let tick=0;syncT=setInterval(()=>{sync();if(claims.length||losts.length)flushClaims();if(++tick%8===0)save();},1500);
  if(claims.length)flushClaims();
}
function close(){
  if(!root||root.hidden)return;
  running=false;cancelAnimationFrame(raf);clearInterval(syncT);clearInterval(hold);hold=0;
  save();sync();
  panel(false);root.hidden=true;document.body.style.overflow=prevOverflow;if(opener&&opener.focus)opener.focus();
  if(window.MF_CASINO)window.MF_CASINO.refresh();
}

/* ---------- démarrage : le jeu s'inscrit au Casino (dans la rotation : mf_dozer_open est faux les jours où il n'est pas tiré) ---------- */
async function boot(){
  if(!window.claude||!window.claude.use)return;
  try{USER=await window.claude.use("user");}catch(e){}
  if(!USER||typeof window.MF_RPC!=="function")return;
  try{ADMIN=!!(await USER.isOwner());}catch(e){}
  let ok=ADMIN;if(!ok){try{ok=!!(await rpc("mf_dozer_open"));}catch(e){}}
  if(!ok||!window.MF_CASINO)return;
  window.MF_CASINO.add({id:"dozer",name:NAME,order:1,root:"mfDZ",open,
    icon:`<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18"/><path d="M4 20l2-7h12l2 7"/><ellipse cx="9" cy="11" rx="2.4" ry=".9"/><ellipse cx="14.5" cy="10.2" rx="2.4" ry=".9"/><path d="M12 3v4M10.5 5.5 12 7l1.5-1.5"/></svg>`,
    status:async()=>{if(!(root&&!root.hidden))take(await rpc("mf_dozer_status"));const I=S;if(!I)return null;const j=playable();
      if(j>0)return {line:`${lancers()} lancer${lancers()>1?"s":""} · cadeau dans ${nextGift()} pièce${nextGift()>1?"s":""}`,hot:false};
      if(+I.left>0)return {line:`Entrée du jour : ${I.price} 🍌 → ${I.start} jetons`,hot:false};
      return {line:"Entrée du jour utilisée",pre:"Nouvelle entrée dans ",in:+I.nextDay-(Date.now()+skew),hot:false};}});
}
window.MF_DOZER={open,_t:()=>({sim,S,pend,fly,claims,losts,jetons:jetons(),next:nextGift(),G,NEW})};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
