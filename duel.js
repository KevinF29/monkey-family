/* Monkey Family — Duel (pierre-feuille-ciseaux entre potes, avec des bananes en jeu)
   On défie un pote : mise 5, 10, 25 ou 50 🍌 (retirée tout de suite) et un coup secret. Le pote reçoit une invitation
   (notification + bandeau dans l'appli) et a 6 h pour accepter en jouant son coup, ou refuser. Une seule manche, le gagnant rafle tout ;
   égalité → on rejoue (6 h de nouveau, forfait pour celui qui ne joue pas). 3 duels lancés par jour.
   Revanche « quitte ou double » (08/12/2026) : le perdant a 1 h pour redemander le même duel à double mise (mf_duel_revenge) ;
   une seule fois, hors limite du jour, le gagnant accepte ou refuse comme un défi normal.
   Présence : l'appli signale au serveur chaque minute qu'elle est affichée (mf_duel_ping) → « en ligne » pendant 2 min.
   Tout se passe sur le serveur (mf_duel_*, supabase-duel.sql). Jeu de l'Arène, toujours là.
   Visible par l'admin seulement tant que le jeu n'est pas ouvert (« ? » → « Ouvrir à tous les joueurs »). Pas d'image : tout est en emoji / CSS. */
(function(){
"use strict";

const LOGO="packs/duel-logo.webp";   // logo de Kévin (01/12/2026) ; sans lui, titre en texte
/* visuels de Kévin (ChatGPT, 01/12/2026) ; une image qui ne charge pas est remplacée par l'emoji */
const ART={fond:"packs/duel-fond.webp",1:"packs/duel-pierre.webp",2:"packs/duel-feuille.webp",3:"packs/duel-ciseaux.webp",
 gagne:"packs/duel-gagne.webp",perdu:"packs/duel-perdu.webp",defi:"packs/duel-defi.webp",vide:"packs/duel-vide.webp",
 revanche:"packs/duel-revanche.webp"};   // singe blessé qui demande sa revanche (08/12/2026 ; sans elle : singe du défi)
const revArt=cls=>artImg("revanche",cls,artImg("defi",cls,"🩹"));
const REVT="Demande de revanche, Quitte ou double";
const ARTOK={};   // image chargée ?
function preload(){Object.entries(ART).forEach(([k,u])=>{if(k in ARTOK)return;ARTOK[k]=false;const i=new Image();
 i.onload=()=>{ARTOK[k]=true;if(k==="fond"&&root)root.classList.add("du-bg");else if(root&&!root.hidden&&S&&!busy&&!document.querySelector(".du-ov"))render();};i.src=u;});}
const artImg=(k,cls,fb)=>ARTOK[k]?`<img class="${cls}" src="${ART[k]}" alt="" draggable="false">`:(fb||"");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const MV={1:{e:"✊",n:"Pierre"},2:{e:"✋",n:"Feuille"},3:{e:"✌️",n:"Ciseaux"}};
const ERR={duel_closed:"Le Duel n'est pas ouvert en ce moment.",duel_bad:"Choix impossible.",duel_who:"Ce pote ne peut pas être défié.",
 duel_busy:"Vous avez déjà un duel en cours tous les deux.",duel_limit:"Tu as déjà lancé tes duels du jour : reviens demain !",
 duel_poor:"Pas assez de bananes pour cette mise.",duel_none:"Ce duel n'existe plus.",duel_over:"Ce duel est déjà terminé.",
 duel_wait:"Tu as déjà joué : on attend l'autre.",not_member:"Ton accès est en pause.",
 duel_rev_no:"Pas de revanche possible pour ce duel.",duel_rev_asked:"La revanche de ce duel a déjà été demandée.",duel_rev_late:"Trop tard : la revanche se demande dans l'heure qui suit le duel."};
const errText=e=>{const m=String(e&&e.message||e);const k=Object.keys(ERR).find(x=>m.includes(x));return k?ERR[k]:"Connexion impossible : réessaie dans un instant.";};
const rpc=(n,a)=>window.MF_RPC(n,a||{});
const dur=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000);return h?`${h} h ${String(m).padStart(2,"0")}`:`${Math.max(1,m)} min`;};
const ago=ms=>{ms=Math.max(0,ms);const m=Math.floor(ms/60000);if(m<1)return "à l'instant";if(m<60)return `il y a ${m} min`;const h=Math.floor(m/60);if(h<24)return `il y a ${h} h`;const d=Math.floor(h/24);return `il y a ${d} j`;};
const hand=m=>MV[m]?MV[m].e:"❔";
const handArt=m=>artImg(m,"du-hi",MV[m]?MV[m].e:"❔");   // grande main (image ou emoji)

/* ---------- style (classes préfixées du- : l'appli a ses propres classes globales) ---------- */
const CSS=`
#mfDUEL{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;align-items:center;overflow:hidden;overscroll-behavior:none;touch-action:manipulation;color:#fbefe6;font:16px/1.45 Quicksand,system-ui,sans-serif;
 background:radial-gradient(ellipse 90% 40% at 50% 0,rgba(255,150,50,.30),transparent 70%),linear-gradient(180deg,#5a2410,#1f0a06)}
#mfDUEL.du-bg{background:linear-gradient(180deg,rgba(24,8,2,.30) 0,rgba(24,8,2,.20) 28%,rgba(24,8,2,.62) 60%,rgba(18,6,2,.80) 100%),url(packs/duel-fond.webp) center top/cover no-repeat,#2a0f06}
#mfDUEL[hidden]{display:none}
#mfDUEL *{box-sizing:border-box;min-width:0}
#mfDUEL [hidden]{display:none!important}
#mfDUEL,#mfDUEL *{-webkit-tap-highlight-color:transparent}
#mfDUEL button:focus-visible{outline:3px solid #8fd3ff;outline-offset:2px}
.du-top{flex:none;position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:6px;padding:max(10px,env(safe-area-inset-top)) 58px 8px}
.du-logo{display:block;height:clamp(64px,12svh,120px);width:auto;max-width:100%;filter:drop-shadow(0 6px 12px rgba(0,0,0,.5))}
.du-title{margin:0;font:400 clamp(28px,8vw,40px)/1.05 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 3px 0 #7a1e10,0 6px 16px rgba(0,0,0,.5);text-align:center}
.du-btn{position:absolute;top:max(10px,env(safe-area-inset-top));width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(40,8,8,.85);color:#ffd23f;font:700 19px Quicksand,sans-serif;cursor:pointer;display:grid;place-items:center}
.du-btn.l{left:10px}.du-btn.r{right:10px}
.du-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 8px}
.du-chip{background:#2a0a0a;border:1px solid #8a3020;border-radius:999px;padding:3px 10px;font-weight:700;font-size:13.5px;white-space:nowrap}
.du-chip b{color:#ffd23f}
.du-main{flex:1;min-height:0;width:100%;max-width:560px;overflow-y:auto;overscroll-behavior:contain;padding:4px 12px max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px}
.du-box{background:rgba(40,12,6,.80);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);border:1px solid rgba(255,210,63,.22);border-radius:16px;padding:12px}
.du-box h3{margin:0 0 8px;font:400 17px "Titan One",sans-serif;color:#ffd23f;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.du-box h3 small{font:700 12.5px Quicksand,sans-serif;color:#f0d0c0}
.du-box.hot{border-color:#ffd23f;box-shadow:0 0 0 2px rgba(255,210,63,.35),0 0 24px rgba(255,160,40,.25)}
.du-sub{font-size:13.5px;font-weight:700;color:#f0d0c0}
.du-empty{color:#f0d0c0;font-size:14px;margin:0}
/* potes */
.du-fr{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.du-fr button{width:100%;display:grid;grid-template-columns:14px minmax(0,1fr);gap:2px 8px;align-items:center;text-align:left;padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.12);
 background:rgba(0,0,0,.3);color:#fbefe6;font:700 14.5px Quicksand,sans-serif;cursor:pointer;min-height:52px}
.du-fr button .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.du-fr button small{grid-column:2;font-size:11.5px;font-weight:700;color:#d8b0a0}
.du-fr button.on{background:rgba(255,210,63,.2);border-color:#ffd23f;box-shadow:inset 0 0 0 1px #ffd23f}
.du-fr button:disabled{opacity:.5;cursor:default}
.du-dot{width:10px;height:10px;border-radius:50%;background:#6a5a58;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
.du-dot.on{background:#3ad46a;box-shadow:0 0 8px #3ad46a}
.du-fr .on small,.du-fr small.live{color:#8ff0a8}
.du-lbl{margin:12px 0 6px;font-weight:700;font-size:14px}
.du-tiers{display:flex;gap:6px}
.du-tiers button{flex:1;min-height:46px;border-radius:12px;border:1px solid #8a3020;background:#3a0e0a;color:#fbefe6;font:400 18px "Titan One",sans-serif;cursor:pointer}
.du-tiers button.on{background:#ffd23f;color:#3b1408;border-color:#ffd23f}
.du-tiers button:disabled{opacity:.4;cursor:default}
.du-mv{display:flex;gap:8px;justify-content:center}
.du-mv button{flex:1;max-width:120px;aspect-ratio:1/1.05;border-radius:16px;border:2px solid rgba(255,255,255,.18);background:linear-gradient(160deg,#5a1a12,#2a0a08);color:#fff;cursor:pointer;
 display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:700 13px Quicksand,sans-serif;padding:4px}
.du-mv button .e{font-size:clamp(34px,10vw,46px);line-height:1;font-variant-emoji:emoji;display:flex;align-items:center;justify-content:center;height:clamp(42px,12vw,62px)}
.du-mv button .e img{height:100%;width:auto;filter:drop-shadow(0 3px 3px rgba(0,0,0,.35));pointer-events:none}
.du-mv button.on{border-color:#ffd23f;background:linear-gradient(160deg,#ffd23f,#e09a10);color:#3b1408;transform:translateY(-3px);box-shadow:0 6px 0 #8a5a08}
.du-mv button:disabled{opacity:.5;cursor:default}
.du-big{display:block;width:100%;min-height:56px;margin-top:12px;padding:8px 18px;border-radius:16px;border:0;background:#ffd23f;color:#3b1408;font:400 19px "Titan One",sans-serif;cursor:pointer;box-shadow:0 4px 0 #b8901a}
.du-big:active{transform:translateY(2px);box-shadow:0 2px 0 #b8901a}
.du-big:disabled{background:#4a3430;color:#a89088;box-shadow:none;cursor:default}
.du-lite{min-height:40px;padding:6px 14px;border-radius:12px;border:1px solid #8a3020;background:#3a0e0a;color:#fbefe6;font:700 14px Quicksand,sans-serif;cursor:pointer}
/* duels en cours */
.du-d{padding:10px;border-radius:12px;background:rgba(0,0,0,.3);display:flex;flex-direction:column;gap:8px}
.du-d+.du-d{margin-top:8px}
.du-dh{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.du-dh b{font-size:15.5px}
.du-stk{flex:none;background:#ffd23f;color:#3b1408;border-radius:999px;padding:1px 9px;font-weight:700;font-size:13px}
.du-tm{font-size:12.5px;font-weight:700;color:#ffc0a0}
.du-row{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
/* historique */
.du-hist{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:14px}
.du-hist li{display:grid;grid-template-columns:1.5em minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(0,0,0,.25)}
.du-hist .v{font-weight:700;white-space:nowrap}
.du-hist .v.w{color:#8ff0a8}.du-hist .v.l{color:#ffab98}
.du-hist small{display:block;font-size:11.5px;color:#d8b0a0}
.du-eye{margin:0;padding:6px 10px;border-radius:10px;background:rgba(90,40,160,.45);border:1px dashed #c9a6ff;font-size:13.5px;color:#f1e6ff}
.du-rtag{display:inline-block;margin-left:6px;padding:0 7px;border-radius:999px;background:#ffd23f;color:#3b1408;font-size:11px;font-weight:700;vertical-align:1px;white-space:nowrap}
.du-card .du-lite{width:100%}
.du-revq{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px}
.du-rvimg{display:block;height:clamp(110px,20svh,160px);width:auto;max-width:100%;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45));animation:duPop .45s both}
.du-revt{margin:0;font:400 21px/1.15 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 2px 0 #7a1e10}
.du-god{display:block;margin-top:10px;padding:8px 10px;border-radius:12px;background:rgba(0,0,0,.35);border:1px solid rgba(255,210,63,.45);color:#ffd23f;font:400 15px/1.35 "Titan One",sans-serif;letter-spacing:.2px}
/* classement */
.du-rank{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.du-rank li{border-radius:12px;background:rgba(0,0,0,.25);border:1px solid transparent}
.du-rank li.me{border-color:rgba(255,210,63,.45);background:rgba(255,210,63,.08)}
.du-rank li.open{background:rgba(0,0,0,.4)}
.du-rank li>button{width:100%;display:grid;grid-template-columns:2em minmax(0,1fr) auto;gap:8px;align-items:center;padding:8px 10px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:48px}
.du-rk{font:400 18px "Titan One",sans-serif;text-align:center;color:#ffd23f}
.du-nm{font-size:14.5px;line-height:1.3}
.du-nm small{display:block;font-size:12px;font-weight:700;color:#d8b0a0}
.du-rank .v{font-weight:700;white-space:nowrap}.du-rank .v.w{color:#8ff0a8}.du-rank .v.l{color:#ffab98}
.du-tag{display:inline-block;margin-left:4px;padding:0 7px;border-radius:999px;background:#5a1a12;color:#ffd23f;font-size:11px;font-weight:700;vertical-align:1px}
.du-tag.k{background:#ffd23f;color:#3b1408}.du-tag.p{background:#7a2a1a;color:#ffd8c8}
.du-bd{padding:0 12px 10px 12px;font-size:13.5px}
.du-bd p{margin:2px 0}
/* résultat */
.du-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(20,4,2,.82);overflow-y:auto;overscroll-behavior:contain}
.du-ov>.du-card{margin:auto}   /* écran bas : la carte défile au lieu d'être coupée */
.du-card{width:min(400px,100%);background:#3a0e0a;border:2px solid #ffd23f;border-radius:20px;padding:18px 16px;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center;box-shadow:0 18px 40px rgba(0,0,0,.5);animation:duPop .4s both}
.du-card h3{margin:0;font:400 26px "Titan One",sans-serif;color:#ffd23f}
.du-vs{display:flex;align-items:center;justify-content:center;gap:14px;width:100%}
.du-p{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;font-weight:700;font-size:14px}
.du-p span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.du-h{font-size:64px;line-height:1;display:inline-flex;align-items:center;justify-content:center;height:96px;font-variant-emoji:emoji}
.du-hi{height:96px;width:auto;filter:drop-shadow(0 4px 6px rgba(0,0,0,.4));pointer-events:none}
.du-char{display:block;height:clamp(110px,22svh,170px);width:auto;max-width:100%;margin:0 auto 4px;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45));animation:duPop .45s both}
.du-av{flex:none;width:44px;height:44px;object-fit:contain;margin-right:6px;vertical-align:middle}
.du-dh b{display:flex;align-items:center}
.du-h.r{transform:scaleX(-1)}
.du-h.shake{animation:duShake .5s ease-in-out 3}
.du-h.r.shake{animation-name:duShakeR}
.du-h.win{animation:duWin .6s cubic-bezier(.2,1.6,.4,1) both}
.du-h.win:not(:has(img)){filter:drop-shadow(0 0 14px #ffd23f)}
.du-h.win .du-hi{filter:drop-shadow(0 0 6px #ffd23f) drop-shadow(0 0 14px rgba(255,190,40,.8))}
.du-h.r.win{animation-name:duWinR}
.du-h.lose{opacity:.4}
.du-x{font:400 22px "Titan One",sans-serif;color:#ffab98}
.du-say{font:400 20px "Titan One",sans-serif;color:#fff;min-height:1.4em}
.du-ban{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));z-index:9500;transform:translate(-50%,-140%);width:min(440px,calc(100% - 20px));display:flex;align-items:center;gap:10px;
 padding:10px 12px;border-radius:16px;background:#4a1414;border:2px solid #ffd23f;color:#fbefe6;font:700 14.5px/1.3 Quicksand,system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.45);transition:transform .35s cubic-bezier(.2,1.3,.4,1)}
.du-ban.on{transform:translate(-50%,0)}
.du-ban .i{font-size:28px;flex:none;display:flex}
.du-ban .i img{width:52px;height:52px;object-fit:contain}
.du-ban p{flex:1;margin:0}
.du-ban button{min-height:40px;padding:6px 12px;border-radius:12px;border:0;background:#ffd23f;color:#3b1408;font:400 15px "Titan One",sans-serif;cursor:pointer}
.du-ban button.x{background:transparent;color:#fbefe6;font:700 18px Quicksand,sans-serif;padding:6px 8px}
.du-panel{position:absolute;top:0;left:0;bottom:0;z-index:30;width:min(400px,100%);overflow-y:auto;overscroll-behavior:contain;background:#3a0e0a;border-right:1px solid #8a3020;
 padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));box-shadow:20px 0 40px rgba(0,0,0,.5);transform:translateX(-105%);transition:transform .25s;visibility:hidden}
.du-panel.open{transform:none;visibility:visible}
.du-ph{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.du-panel h3{font:400 19px "Titan One",sans-serif;color:#ffd23f;margin:14px 0 6px}
.du-ph h3{margin:0}
.du-panel p,.du-panel li{color:#f0d0c0;font-size:14px}
.du-panel ul{margin:4px 0;padding-left:18px}
.du-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.du-btns button{min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid #8a3020;background:#5a1a12;color:#fbefe6;font:700 14px Quicksand,sans-serif;cursor:pointer}
.du-btns button.on{background:#ffd23f;color:#3b1408;border-color:#ffd23f}
.du-toast{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));z-index:40;transform:translate(-50%,12px);background:#5a1a12;border:1px solid #ffd23f;border-radius:14px;padding:9px 14px;font-weight:700;font-size:14px;max-width:92%;transition:transform .3s,opacity .3s;pointer-events:none;opacity:0;text-align:center}
.du-toast.on{transform:translate(-50%,0);opacity:1}
@keyframes duPop{from{transform:scale(.9);opacity:0}to{transform:none;opacity:1}}
@keyframes duShake{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-22px) rotate(-14deg)}}
@keyframes duShakeR{0%,100%{transform:scaleX(-1) translateY(0) rotate(0)}50%{transform:scaleX(-1) translateY(-22px) rotate(-14deg)}}
@keyframes duWin{0%{transform:scale(.7)}60%{transform:scale(1.25)}100%{transform:scale(1.1)}}
@keyframes duWinR{0%{transform:scaleX(-1) scale(.7)}60%{transform:scaleX(-1) scale(1.25)}100%{transform:scaleX(-1) scale(1.1)}}
@media(max-height:640px){.du-logo{height:52px}}
@media(max-height:520px){.du-ov{padding:10px}.du-card{gap:6px;padding:12px 14px}.du-card h3{font-size:22px}.du-h,.du-hi{height:60px}.du-h{font-size:44px}.du-char{height:72px;margin-bottom:0}.du-rvimg{height:96px}.du-big{min-height:46px;margin-top:4px}}
@media(prefers-reduced-motion:reduce){.du-toast,.du-panel,.du-ban{transition:none}.du-card,.du-h.shake,.du-h.win{animation:none}.du-mv button.on,.du-big:active{transform:none}}
`;

/* ---------- état ---------- */
let root=null,USER=null,ADMIN=false,CAN=false,S=null,PING=null,skew=0,busy=false,poll=0;
const pick={to:null,stake:null,move:null},ans={},rv={};   // rv[id] = coup choisi pour une revanche   // ans[id] = coup choisi pour un duel à jouer
const $=s=>root.querySelector(s);
const nowS=()=>Date.now()+skew;
function take(info){if(!info)return;S=info;if(info.now)skew=+info.now-Date.now();try{if(info.state&&window.MF_APPLY)window.MF_APPLY(info.state);}catch(e){}}
const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms);}catch(e){}};
const bananas=()=>S&&S.state?+S.state.bananas:0;
const online=f=>f.seen&&nowS()-+f.seen<(+S.onlineS||120)*1000;
const myTurn=d=>d.status==="invite"?!d.me_a:d.mine==null;

/* ---------- morceaux d'écran ---------- */
function mvButtons(sel,attr,dis){return `<div class="du-mv" role="group" aria-label="Ton coup">${[1,2,3].map(m=>
  `<button type="button" ${attr}="${m}" class="${sel===m?"on":""}" aria-pressed="${sel===m}"${dis?" disabled":""}><span class="e" aria-hidden="true">${artImg(m,"",MV[m].e)}</span>${MV[m].n}</button>`).join("")}</div>`;}
function turnHTML(){const L=(S.live||[]).filter(myTurn);if(!L.length)return "";
 return `<div class="du-box hot"><h3>À toi de jouer !<small>${L.length} duel${L.length>1?"s":""}</small></h3>${L.map(d=>{const m=ans[d.id]||null,inv=d.status==="invite";
  return `<div class="du-d">${inv&&d.rev?`<div class="du-revq">${revArt("du-rvimg")}<p class="du-revt">Demande de revanche,<br>Quitte ou double</p></div>`:""}<div class="du-dh"><b>${inv?(d.rev?`${esc(d.name)} veut sa revanche`:`${artImg("defi","du-av","⚔️ ")}${esc(d.name)} te défie !`):`🔁 Égalité contre ${esc(d.name)} : on rejoue`}${d.rev&&!inv?`<span class="du-rtag">Revanche</span>`:""}</b><span class="du-stk">${esc(d.stake)} 🍌</span></div>
   <span class="du-tm">${inv?"Réponds":"Rejoue"} avant ${esc(dur(+d.dueAt-nowS()))}${inv?"":` · manche ${esc(d.round)}`}${!inv&&d.hisDone?` · ${esc(d.name)} a déjà rejoué`:""}</span>
   ${!inv&&(d.rounds||[]).length?`<span class="du-sub">Avant : ${(d.rounds||[]).map(r=>`${hand(d.me_a?r.a:r.b)} contre ${hand(d.me_a?r.b:r.a)}`).join(" · ")}</span>`:""}
   ${d.his&&MV[d.his]?(()=>{const win=d.his%3+1;   // coup qui bat le sien (pierre→feuille, feuille→ciseaux, ciseaux→pierre)
     return `<p class="du-eye">👁️ ${esc(d.name)} a joué <b>${MV[d.his].e} ${MV[d.his].n}</b> · joue <b>${MV[win].e} ${MV[win].n}</b> pour gagner</p>`;})():""}
   ${mvButtons(m,`data-ans="${d.id}" data-m`,busy)}
   <div class="du-row"><button type="button" class="du-big" data-go="${d.id}" style="flex:1;margin-top:0"${!m||busy?" disabled":""}>${m?(inv?`Accepter : ${MV[m].e} ${MV[m].n} (−${esc(d.stake)} 🍌)`:`Jouer ${MV[m].e} ${MV[m].n}`):"Choisis ton coup"}</button>
   ${inv?`<button type="button" class="du-lite" data-no="${d.id}"${busy?" disabled":""}>Refuser</button>`:""}</div></div>`;}).join("")}</div>`;}
function waitHTML(){const L=(S.live||[]).filter(d=>!myTurn(d));if(!L.length)return "";
 return `<div class="du-box"><h3>En attente<small>${L.length}</small></h3>${L.map(d=>{const inv=d.status==="invite";
  return `<div class="du-d"><div class="du-dh"><b>${inv?`En attente de ${esc(d.name)}`:`${esc(d.name)} doit rejouer`}${d.rev?`<span class="du-rtag">Revanche</span>`:""}</b><span class="du-stk">${esc(d.stake)} 🍌</span></div>
   <div class="du-row"><span class="du-sub">Ton coup secret : ${hand(d.mine)} ${MV[d.mine]?MV[d.mine].n:""}${inv?"":` · manche ${esc(d.round)}`}<br><span class="du-tm">${inv?"Invitation valable encore":"Forfait pour lui dans"} ${esc(dur(+d.dueAt-nowS()))}</span></span>
   ${inv?`<button type="button" class="du-lite" data-cancel="${d.id}"${busy?" disabled":""}>Retirer</button>`:""}</div></div>`;}).join("")}</div>`;}
/* revanches possibles : duels perdus il y a moins d'1 h (S.revs) */
function revHTML(){const L=(S.revs||[]).filter(d=>+d.revUntil>nowS());if(!L.length)return "";
 return `<div class="du-box hot" id="duRev"><h3>Quitte ou double !<small>${L.length>1?`${L.length} revanches`:"revanche"}</small></h3>${L.map(d=>{const m=rv[d.id]||null,st=2*d.stake,poor=st>bananas(),
   f=(S.friends||[]).find(x=>x.uid===d.other),taken=f&&f.busy,off=busy||poor||taken;
  return `<div class="du-d"><div class="du-dh"><b>🔁 Revanche contre ${esc(d.name)}</b><span class="du-stk">${esc(st)} 🍌</span></div>
   <span class="du-tm">Tu as perdu ${esc(d.stake)} 🍌 · revanche à demander avant ${esc(dur(+d.revUntil-nowS()))}</span>
   ${mvButtons(m,`data-rva="${d.id}" data-m`,off)}
   <button type="button" class="du-big" data-rvgo="${d.id}" style="margin-top:0"${!m||off?" disabled":""}>${taken?"Vous avez déjà un duel en cours":poor?`Il te faut ${esc(st)} 🍌`:m?`Revanche : ${MV[m].e} ${MV[m].n} (−${esc(st)} 🍌)`:"Choisis ton coup"}</button>
   <span class="du-sub">Mise doublée, ne compte pas dans tes duels du jour. ${esc(d.name)} a ${esc(Math.round((+S.waitMin||360)/60))} h pour accepter ou refuser (mise rendue s'il refuse). Une seule revanche.</span></div>`;}).join("")}</div>`;}
function friendLine(f){const h=(+f.w||0)+(+f.l||0)?` · toi ${+f.w||0}-${+f.l||0}`:"";   // face-à-face : mes victoires - mes défaites
 if(f.busy)return {t:(online(f)?"en ligne · duel en cours":"duel en cours")+h,live:false};if(online(f))return {t:"en ligne"+h,live:true};
 return {t:(f.seen?`vu ${ago(nowS()-+f.seen)}`:"pas encore vu")+h,live:false};}
function launchHTML(){const F=S.friends||[],left=(+S.perDay||3)-(+S.today||0),ban=bananas();
 if(pick.to&&!F.some(f=>f.uid===pick.to&&!f.busy))pick.to=null;
 if(pick.stake&&pick.stake>ban)pick.stake=null;
 const sel=F.find(f=>f.uid===pick.to),ok=sel&&pick.stake&&pick.move&&left>0&&!busy,nOn=F.filter(online).length;
 const head=`<h3>Lancer un duel<small>${left>0?`${left} restant${left>1?"s":""} aujourd'hui`:"plus de duel aujourd'hui"}</small></h3>`;
 if(!S.open&&!ADMIN)return `<div class="du-box"><h3>Lancer un duel</h3><p class="du-empty">Le Duel est encore en test : tu peux répondre aux défis qu'on t'envoie, mais pas encore en lancer.</p></div>`;
 if(left<=0)return `<div class="du-box">${head}<p class="du-empty">Tu as lancé tes ${esc(S.perDay)} duels du jour. Tu peux toujours relever ceux qu'on te lance ! Nouveaux duels demain.</p></div>`;
 if(!F.length)return `<div class="du-box">${head}<p class="du-empty">Personne à défier pour l'instant.</p></div>`;
 return `<div class="du-box">${head}
  <p class="du-lbl" style="margin-top:0">1. Choisis ton adversaire <span class="du-sub">· ${nOn} en ligne</span></p>
  <ul class="du-fr">${F.map(f=>{const s=friendLine(f);return `<li><button type="button" data-to="${esc(f.uid)}" class="${pick.to===f.uid?"on":""}" aria-pressed="${pick.to===f.uid}"${f.busy||busy?" disabled":""}>
   <span class="du-dot${online(f)?" on":""}" aria-hidden="true"></span><span class="nm">${esc(f.name)}</span><small class="${s.live?"live":""}">${esc(s.t)}</small></button></li>`;}).join("")}</ul>
  <p class="du-lbl">2. La mise <span class="du-sub">· le gagnant rafle le double</span></p>
  <div class="du-tiers" role="group" aria-label="Mise">${(S.tiers||[]).map(t=>`<button type="button" data-st="${t}" class="${pick.stake===+t?"on":""}" aria-pressed="${pick.stake===+t}"${+t>ban||busy?" disabled":""}>${esc(t)} 🍌</button>`).join("")}</div>
  <p class="du-lbl">3. Ton coup secret</p>
  ${mvButtons(pick.move,"data-pm",busy)}
  <button type="button" class="du-big" id="duGo"${ok?"":" disabled"}>${busy?"…":sel&&pick.stake?`Défier ${esc(sel.name)} · ${esc(pick.stake)} 🍌`:"Défier"}</button>
  <p class="du-sub" style="margin:8px 0 0;text-align:center">Ta mise est bloquée tout de suite. ${esc(sel?sel.name:"Ton pote")} a ${esc(Math.round((+S.waitMin||360)/60))} h pour répondre, sinon elle t'est rendue.</p></div>`;}
function histLine(d){const me=S.me_uid,win=d.winner===me,ties=(d.rounds||[]).length-1;
 if(d.status==="done"){const last=(d.rounds||[]).slice(-1)[0],mine=last?(d.me_a?last.a:last.b):d.mine,his=last?(d.me_a?last.b:last.a):d.his;
  const how=d.forfeit?(win?"par forfait":"forfait"):`${hand(mine)} contre ${hand(his)}`;
  return `<li><span aria-hidden="true">${win?"🏆":"💥"}</span><span>${win?"Victoire":"Défaite"} contre <b>${esc(d.name)}</b>${d.rev?`<span class="du-rtag">Revanche</span>`:""}<small>${how}${ties>0&&!d.forfeit?` · après ${ties} égalité${ties>1?"s":""}`:""} · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v ${win?"w":"l"}">${win?"+":"−"}${esc(win?2*d.stake:d.stake)} 🍌</span></li>`;}
 const t=d.status==="declined"?(d.me_a?`${esc(d.name)} a refusé`:`Tu as refusé ${esc(d.name)}`):d.status==="cancelled"?(d.me_a?`Duel retiré (${esc(d.name)})`:`${esc(d.name)} a retiré son duel`):`Expiré avec ${esc(d.name)}`;
 return `<li><span aria-hidden="true">${d.status==="expired"?"⌛":"↩️"}</span><span>${t}<small>mise rendue · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v">0 🍌</span></li>`;}
/* ---------- classement des duellistes (mf_duel_board) ---------- */
let BOARD=null,boardAt=0,boardKey="",openRow=null;
async function loadBoard(force){const k=JSON.stringify(S&&S.stats||{});
 if(!force&&BOARD&&k===boardKey&&Date.now()-boardAt<60000)return;
 try{const r=await rpc("mf_duel_board");BOARD=r.board||[];boardAt=Date.now();boardKey=k;if(root&&!root.hidden&&!busy)render();}catch(e){}}
function boardHTML(){if(!BOARD)return `<div class="du-box"><h3>Classement des duellistes</h3><p class="du-empty">Chargement…</p></div>`;
 const me=S.me_uid,P=BOARD.filter(x=>+x.played>0),Z=BOARD.filter(x=>!+x.played),tot=P.reduce((n,x)=>n+ +x.played,0)/2;
 if(!P.length)return `<div class="du-box"><h3>Classement des duellistes</h3><p class="du-empty">Personne n'a encore terminé de duel. Le premier vainqueur prendra la tête !</p></div>`;
 const last=P[P.length-1],med=["🥇","🥈","🥉"];
 const row=(x,i)=>{const isMe=x.uid===me,o=openRow===x.uid,st=+x.streak,f=(S.friends||[]).find(y=>y.uid===x.uid);
  const badge=i===0&&+x.net>0?`<span class="du-tag k">👑 Roi du duel</span>`:(P.length>2&&x===last&&+x.net<0?`<span class="du-tag p">🐔 Pigeon</span>`:"");
  const fire=st>=3?` <span title="${st} victoires de suite">🔥${st}</span>`:st<=-3?` <span title="${-st} défaites de suite">🥶${-st}</span>`:"";
  const det=o?`<div class="du-bd">
    <p>${st>0?`Série en cours : <b>${st} victoire${st>1?"s":""}</b>${st>=3?" 🔥":""}`:st<0?`Série en cours : <b>${-st} défaite${st<-1?"s":""}</b>${st<=-3?" 🥶":""}`:"Pas de série en cours"} · meilleure série : <b>${esc(x.best)}</b></p>
    <p>Plus gros gain : <b>${esc(x.big)} 🍌</b>${+x.ff?` · forfaits : <b>${esc(x.ff)}</b>`:""}</p>
    ${!isMe&&f?`<div class="du-row" style="margin-top:8px"><span>Toi contre ${esc(x.name)} : <b>${+f.w||0} V · ${+f.l||0} D</b></span>${!f.busy&&(S.open||ADMIN)&&(+S.perDay||3)>(+S.today||0)?`<button type="button" class="du-lite" data-dare="${esc(x.uid)}">Le défier ⚔️</button>`:""}</div>`:""}
   </div>`:"";
  return `<li class="${isMe?"me":""}${o?" open":""}"><button type="button" data-row="${esc(x.uid)}" aria-expanded="${o}">
   <span class="du-rk">${i<3?med[i]:i+1}</span><span class="du-nm"><b>${esc(x.name)}</b>${isMe?' <span class="du-tag">toi</span>':""}${badge}${fire}<small>${esc(x.w)} V · ${esc(x.l)} D · ${esc(x.pct)} % de victoires</small></span>
   <span class="v ${+x.net>0?"w":+x.net<0?"l":""}">${+x.net>0?"+":+x.net<0?"−":""}${esc(Math.abs(+x.net))} 🍌</span></button>${det}</li>`;};
 return `<div class="du-box"><h3>Classement des duellistes<small>${tot} duel${tot>1?"s":""} joué${tot>1?"s":""}</small></h3>
  <ol class="du-rank">${P.map(row).join("")}</ol>
  ${Z.length?`<p class="du-sub" style="margin:8px 0 0">Pas encore de duel : ${Z.map(x=>esc(x.name)).join(", ")}</p>`:""}
  <p class="du-sub" style="margin:6px 0 0;opacity:.8">Classés selon les bananes gagnées ou perdues en duel. Touche un joueur pour voir ses stats.</p></div>`;}

function histHTML(){const H=S.hist||[],st=S.stats||{};
 return `<div class="du-box"><h3>Mes derniers duels<small>${esc(st.w||0)} V · ${esc(st.l||0)} D · ${+st.net>0?"+":+st.net<0?"−":""}${esc(Math.abs(+st.net||0))} 🍌</small></h3>
  ${H.length?`<ul class="du-hist">${H.map(histLine).join("")}</ul>`:`<p class="du-empty">Aucun duel pour l'instant. Lance le premier !</p>`}</div>`;}

function render(){if(!root||!S)return;
 $("#duBan").textContent=S.state?S.state.bananas:"…";$("#duDay").textContent=`${S.today||0}/${S.perDay||3}`;
 const y=$("#duMain").scrollTop;
 $("#duMain").innerHTML=turnHTML()+revHTML()+launchHTML()+waitHTML()+boardHTML()+histHTML();
 $("#duMain").scrollTop=y;
 if(ADMIN){const o=$("#duOpen");o.textContent=S.open?"Cacher aux joueurs":"Ouvrir à tous les joueurs";o.classList.toggle("on",!S.open);
  $("#duState").textContent=S.open?"Le Duel est ouvert à tous les joueurs (jeu de l'Arène, toujours là).":"Le Duel est visible par toi seulement.";}
 if((S.results||[]).length&&!$(".du-ov"))showResult(S.results[0]);}

/* défaite contre l'admin : une phrase au hasard (choix de Kévin le 01/12), jamais deux fois de suite la même sur un appareil */
const GOD=["On ne défie pas l'Admin. L'Admin te défie.","Tu as joué ta main. L'Admin, lui, a joué le destin.",
 "Pierre, feuille, ciseaux… l'Admin, lui, joue avec les lois de l'univers.","Tu croyais défier un joueur ? Tu as défié le code source."];
function godLine(){let last=-1;try{last=+(localStorage.getItem("mf-duel-god")??-1);}catch(e){}
 let i=Math.floor(Math.random()*GOD.length);if(GOD.length>1&&i===last)i=(i+1+Math.floor(Math.random()*(GOD.length-1)))%GOD.length;
 try{localStorage.setItem("mf-duel-god",String(i));}catch(e){}return GOD[i];}
/* ---------- résultat (animation « pierre… feuille… ciseaux ! ») ---------- */
function showResult(d){
 panel(false);   // le résultat passe devant les règles
 const o=document.createElement("div");o.className="du-ov";o.setAttribute("role","dialog");o.setAttribute("aria-label","Résultat du duel");
 const me=S.me_uid,win=d.winner===me,last=(d.rounds||[]).slice(-1)[0],mine=last?(d.me_a?last.a:last.b):d.mine,his=last?(d.me_a?last.b:last.a):d.his;
 const ties=(d.rounds||[]).length-1;
 let body,anim=false;
 if(d.status==="done"&&!d.forfeit&&mine&&his){anim=true;
  body=`<div class="du-vs"><div class="du-p"><span class="du-h shake" id="duMe" aria-hidden="true">${handArt(1)}</span><span>Toi</span></div><span class="du-x">VS</span>
   <div class="du-p"><span class="du-h r shake" id="duHim" aria-hidden="true">${handArt(1)}</span><span>${esc(d.name)}</span></div></div>
   <p class="du-say" id="duSay" aria-live="polite">Pierre…</p><p id="duRes" hidden></p>`;}
 let resTxt=d.status==="done"?(d.forfeit?(win?`${esc(d.name)} n'a pas rejoué à temps : <b>victoire par forfait</b> !<br><b>+${esc(2*d.stake)} 🍌</b>`:`Tu n'as pas rejoué à temps contre ${esc(d.name)} : <b>défaite par forfait</b>.<br>−${esc(d.stake)} 🍌`)
   :(win?`${MV[mine].n} bat ${MV[his].n.toLowerCase()}${ties>0?` (après ${ties} égalité${ties>1?"s":""})`:""} !<br><b>+${esc(2*d.stake)} 🍌</b>`:`${MV[his].n} bat ${MV[mine].n.toLowerCase()}${ties>0?` (après ${ties} égalité${ties>1?"s":""})`:""}…<br>−${esc(d.stake)} 🍌`))
  :d.status==="declined"?`${esc(d.name)} a refusé ton duel. Tes ${esc(d.stake)} 🍌 te sont rendues.`
  :d.status==="cancelled"?`${esc(d.name)} a retiré son duel.`
  :d.status==="expired"&&(d.rounds||[]).length?`Personne n'a rejoué à temps contre ${esc(d.name)} : duel annulé, ta mise t'est rendue.`
  :d.me_a?`${esc(d.name)} n'a pas répondu à temps. Tes ${esc(d.stake)} 🍌 te sont rendues.`:`Le duel de ${esc(d.name)} a expiré.`;
 if(d.status==="done"&&!win&&d.oa)resTxt+=`<span class="du-god">« ${esc(godLine())} »</span>`;   // défaite contre l'admin
 const title=d.status==="done"?(d.rev?(win?"Revanche gagnée !":"Revanche perdue…"):(win?"Victoire !":"Défaite…")):d.rev?"Revanche annulée":"Duel annulé";
 const canRev=d.status==="done"&&!win&&+d.revUntil>nowS();   // perdant : revanche quitte ou double proposée
 o.innerHTML=`<div class="du-card"><h3 id="duT">${anim?"Duel !":esc(title)}</h3>${anim?body:`${artImg(d.status==="done"?(win?"gagne":"perdu"):"vide","du-char",`<div class="du-h" aria-hidden="true">${d.status==="done"?(win?"🏆":"💥"):"↩️"}</div>`)}<p>${resTxt}</p>`}
  ${canRev?`<button type="button" class="du-big" id="duRv"${anim?" hidden":""}>🔁 Revanche quitte ou double · ${esc(2*d.stake)} 🍌</button>`:""}
  <button type="button" class="${canRev?"du-lite":"du-big"}" id="duOk"${anim?" hidden":""}>${canRev?"Non merci":"Continuer"}</button></div>`;
 root.appendChild(o);
 const ok=o.querySelector("#duOk"),rvb=o.querySelector("#duRv");
 const done=then=>{o.remove();rpc("mf_duel_seen",{p_id:d.id}).then(x=>{take(x);render();},()=>{S.results=(S.results||[]).filter(x=>x.id!==d.id);render();}).then(()=>{if(then)then();});};
 ok.addEventListener("click",()=>done());
 if(rvb)rvb.addEventListener("click",()=>done(()=>{const b=$("#duRev");if(b)b.scrollIntoView({block:"start",behavior:"smooth"});toast("Choisis ton coup pour la revanche !");}));
 if(!anim){(rvb||ok).focus({preventScroll:true});return;}
 const say=o.querySelector("#duSay"),reduce=matchMedia("(prefers-reduced-motion: reduce)").matches,step=reduce?150:500;
 const words=["Pierre…","Feuille…","Ciseaux !"];let i=0;
 const finish=()=>{if(!o.isConnected||o.dataset.fin)return;o.dataset.fin="1";
  const a=o.querySelector("#duMe"),b=o.querySelector("#duHim");
  a.innerHTML=handArt(mine);b.innerHTML=handArt(his);a.classList.remove("shake");b.classList.remove("shake");
  a.classList.add(win?"win":"lose");b.classList.add(win?"lose":"win");
  say.hidden=true;
  o.querySelector("#duT").textContent=title;const r=o.querySelector("#duRes");r.innerHTML=artImg(win?"gagne":"perdu","du-char","")+resTxt;r.hidden=false;
  ok.hidden=false;if(rvb)rvb.hidden=false;(rvb||ok).focus({preventScroll:true});vib(win?[40,60,40]:80);};
 const tick=()=>{if(!o.isConnected||o.dataset.fin)return;i++;if(i<words.length){say.textContent=words[i];setTimeout(tick,step);}else setTimeout(finish,step*.6);};
 setTimeout(tick,step);
 o.addEventListener("click",e=>{if(e.target!==ok&&e.target!==rvb)finish();});   // toucher l'écran = voir tout de suite
}

/* ---------- actions ---------- */
async function refresh(){try{take(await rpc("mf_duel_status"));render();loadBoard();}catch(e){toast(errText(e));}schedule();}
function schedule(){clearTimeout(poll);if(!root||root.hidden)return;
 const waiting=(S&&S.live||[]).some(d=>!myTurn(d));poll=setTimeout(()=>{if(document.hidden||busy){schedule();return;}refresh();},waiting?10000:30000);}
async function act(fn,args,msg){if(busy)return;busy=true;render();
 try{take(await rpc(fn,args));if(msg)toast(typeof msg==="function"?msg():msg);}catch(e){toast(errText(e));try{take(await rpc("mf_duel_status"));}catch(_){}}
 busy=false;render();schedule();ping();loadBoard();}
function challenge(){const f=(S.friends||[]).find(x=>x.uid===pick.to);if(!f||!pick.stake||!pick.move)return;
 const n=f.name,st=pick.stake;
 act("mf_duel_challenge",{p_to:pick.to,p_stake:pick.stake,p_move:pick.move},()=>{pick.to=null;pick.move=null;return `Défi envoyé à ${n} pour ${st} 🍌 !`;});}
function play(id){const m=ans[id];if(!m)return;
 act("mf_duel_play",{p_id:id,p_move:m},()=>{delete ans[id];const d=(S.live||[]).find(x=>x.id===id);return d?(d.status==="play"&&d.round>1&&d.mine==null?"Égalité ! Rejouez…":"Coup joué : on attend l'autre."):"";});}
function revenge(id){const m=rv[id],d=(S.revs||[]).find(x=>x.id===id);if(!m||!d)return;const n=d.name,st=2*d.stake;
 act("mf_duel_revenge",{p_id:id,p_move:m},()=>{delete rv[id];return `Revanche demandée à ${n} pour ${st} 🍌 !`;});}
let tt=0;function toast(m){if(!m)return;const e=$(".du-toast");e.textContent=m;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),3500);}
function panel(o){$("#duPanel").classList.toggle("open",o);$("#duTog").setAttribute("aria-expanded",String(o));}
async function adm(a,m){try{take(await rpc("mf_duel_admin",{p_action:a}));render();if(m)toast(m);}catch(e){toast(errText(e));}}

/* ---------- construction ---------- */
function css(){if(document.getElementById("duCSS"))return;const st=document.createElement("style");st.id="duCSS";st.textContent=CSS;document.head.appendChild(st);}
function build(){
 css();
 preload();
 root=document.createElement("div");root.id="mfDUEL";root.hidden=true;root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Duel");
 root.innerHTML=`<div class="du-top"><button type="button" class="du-btn l" id="duTog" aria-controls="duPanel" aria-expanded="false" aria-label="Règles">?</button>
  <h2 style="margin:0;display:flex;justify-content:center;max-width:100%"><img class="du-logo" src="${LOGO}" alt="Duel"><span class="du-title" hidden>Duel ⚔️</span></h2>
  <div class="du-chips"><span class="du-chip">🍌 <b id="duBan">…</b></span><span class="du-chip">Duels lancés <b id="duDay">…</b></span></div>
  <button type="button" class="du-btn r" id="duClose" aria-label="Fermer">✕</button></div>
 <div class="du-main" id="duMain" aria-live="polite"><div class="du-box">Chargement…</div></div>
 <aside class="du-panel" id="duPanel" aria-label="Règles et réglages">
  <div class="du-ph"><h3>Règles</h3><button type="button" class="du-btn" style="position:static" id="duPanelX" aria-label="Fermer les règles">✕</button></div>
  <ul>
   <li>Défie un pote à <b>pierre-feuille-ciseaux</b> : choisis ta <b>mise</b> (5, 10, 25 ou 50 🍌) et ton <b>coup secret</b>. Ta mise est bloquée tout de suite.</li>
   <li>Ton pote reçoit une <b>invitation</b> (notification + bandeau dans l'appli). Il a <b>6 h</b> pour accepter en jouant son coup (il mise autant que toi) ou refuser.</li>
   <li>Refus ou pas de réponse à temps : ta mise t'est rendue et le duel ne compte pas dans ta limite.</li>
   <li><b>Une seule manche</b> : ✊ bat ✌️, ✌️ bat ✋, ✋ bat ✊. Le gagnant <b>rafle les deux mises</b>.</li>
   <li><b>Égalité</b> : on rejoue, chacun a de nouveau 6 h. Celui qui ne rejoue pas à temps perd par <b>forfait</b> ; si aucun ne rejoue, le duel est annulé et chacun récupère sa mise.</li>
   <li><b>3 duels lancés par jour</b>, un seul duel à la fois entre deux mêmes potes. Relever un défi ne compte pas.</li>
   <li><b>Revanche quitte ou double</b> 🔁 : tu as perdu ? Pendant <b>1 h</b>, tu peux redemander le duel au gagnant pour <b>le double de la mise</b> (10 🍌 perdues → revanche à 20 🍌). Elle ne compte pas dans tes 3 duels du jour. Le gagnant a 6 h pour accepter ou refuser (ta mise t'est rendue). <b>Une seule revanche</b> par duel.</li>
   <li><b>Classement</b> : les duellistes sont classés selon les bananes gagnées ou perdues en duel. Touche un joueur pour voir ses séries, son plus gros gain et ton bilan contre lui. Ses coups, eux, restent secrets.</li>
   <li>Le point vert 🟢 : ce pote a l'appli ouverte en ce moment (vu il y a moins de 2 min). Les notifications de duel suivent le réglage « enchères ».</li>
  </ul>
  <div id="duAdm" hidden><h3>Réglages admin</h3><p id="duState"></p>
   <div class="du-btns"><button type="button" id="duOpen"></button></div>
   <div class="du-btns"><button type="button" id="duExp">Faire expirer mes duels en cours</button><button type="button" id="duAdd">+50 🍌</button></div>
   <p>« Faire expirer » applique tout de suite la règle des 6 h à tes duels en cours (pour tester : mise rendue, ou forfait après une égalité).</p></div>
 </aside>
 <div class="du-toast" role="status"></div>`;
 document.body.appendChild(root);
 if(ARTOK.fond)root.classList.add("du-bg");
 $("#duAdm").hidden=!ADMIN;
 {const lg=$(".du-logo"),noLogo=()=>{lg.hidden=true;$(".du-title").hidden=false;};lg.onerror=noLogo;if(lg.complete&&!lg.naturalWidth)noLogo();}
 root.addEventListener("keydown",e=>{if(e.key!=="Escape")return;if($(".du-ov"))return;if($("#duPanel").classList.contains("open"))panel(false);else close();});
 $("#duClose").addEventListener("click",close);
 $("#duTog").addEventListener("click",()=>panel(!$("#duPanel").classList.contains("open")));
 $("#duPanelX").addEventListener("click",()=>{panel(false);$("#duTog").focus({preventScroll:true});});
 $("#duOpen").addEventListener("click",()=>adm(S&&S.open?"close":"open",S&&S.open?"Le Duel est de nouveau caché.":"Le Duel est ouvert à tous."));
 $("#duExp").addEventListener("click",()=>adm("expire","Délais appliqués."));
 $("#duAdd").addEventListener("click",()=>adm("bananas","+50 🍌 sur ton compte."));
 $("#duMain").addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled||busy)return;const D=b.dataset;
  if(D.to){pick.to=pick.to===D.to?null:D.to;render();}
  else if(D.st){pick.stake=+D.st;render();}
  else if(D.pm){pick.move=+D.pm;vib(10);render();}
  else if(b.id==="duGo")challenge();
  else if(D.ans){ans[+D.ans]=+D.m;vib(10);render();}
  else if(D.go)play(+D.go);
  else if(D.rva){rv[+D.rva]=+D.m;vib(10);render();}
  else if(D.rvgo)revenge(+D.rvgo);
  else if(D.no){const d=(S.live||[]).find(x=>x.id===+D.no);if(d&&window.confirm(`Refuser le duel de ${d.name} ?`))act("mf_duel_decline",{p_id:+D.no},"Duel refusé.");}
  else if(D.row){openRow=openRow===D.row?null:D.row;render();}
  else if(D.dare){pick.to=D.dare;openRow=null;render();const g=root.querySelector(`[data-to="${window.CSS&&window.CSS.escape?window.CSS.escape(D.dare):D.dare}"]`);if(g)g.scrollIntoView({block:"center",behavior:"smooth"});toast("Choisis ta mise et ton coup !");}
  else if(D.cancel)act("mf_duel_cancel",{p_id:+D.cancel},"Duel retiré : ta mise t'est rendue.");});
 setInterval(()=>{if(root&&!root.hidden&&S&&!busy&&!$(".du-ov"))render();},30000);
}

/* ---------- ouvrir / fermer ---------- */
let opener=null,prevOverflow="";
async function open(){
 if(!root)build();if(!root.hidden)return;
 hideBanner();
 root.hidden=false;opener=document.activeElement;prevOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
 if(S)render();$("#duClose").focus({preventScroll:true});
 await refresh();
}
function close(){panel(false);clearTimeout(poll);const o=$(".du-ov");if(o)o.remove();root.hidden=true;document.body.style.overflow=prevOverflow;if(opener&&opener.focus)opener.focus();ping();}

/* ---------- présence + bandeau d'invitation (partout dans l'appli) ---------- */
const INV_KEY="mf-duel-inv";
const shownInv=()=>{try{return JSON.parse(localStorage.getItem(INV_KEY)||"[]");}catch(e){return [];}};
let banEl=null,banT=0;
function hideBanner(){if(banEl){banEl.classList.remove("on");clearTimeout(banT);}}
function banner(inv){
 css();
 if(!banEl){banEl=document.createElement("div");banEl.className="du-ban";banEl.setAttribute("role","alert");document.body.appendChild(banEl);}
 banEl.innerHTML=`<span class="i" aria-hidden="true">${inv.rev?revArt(""):artImg("defi","","⚔️")}</span><p>${inv.rev?`<b>${REVT}</b><br>${esc(inv.name)} · ${esc(inv.stake)} 🍌`:`<b>${esc(inv.name)}</b> te défie en duel pour <b>${esc(inv.stake)} 🍌</b> !`}<br><small>Réponds avant ${esc(dur(+inv.dueAt-nowS()))}</small></p>
  <button type="button" class="go">Voir</button><button type="button" class="x" aria-label="Plus tard">✕</button>`;
 banEl.querySelector(".go").onclick=()=>{hideBanner();open();};
 banEl.querySelector(".x").onclick=hideBanner;
 requestAnimationFrame(()=>banEl.classList.add("on"));
 clearTimeout(banT);banT=setTimeout(hideBanner,15000);vib([30,40,30]);}
let pingT=0,pinging=false,again=false,lastSig="",REG=false;
async function ping(){clearTimeout(pingT);
 if(pinging){again=true;return;}   // un ping est déjà en route : on en refait un juste après
 if(document.visibilityState==="visible"){pinging=true;
  try{PING=await rpc("mf_duel_ping");
   if(PING&&PING.open!==false&&!REG)reg();   // jeu ouvert entre-temps, ou un duel reçu pendant le test admin
   if(REG&&PING&&PING.open!==false){
    const seen=shownInv(),fresh=(PING.invites||[]).filter(x=>!seen.includes(x.id));
    if(fresh.length&&(!root||root.hidden)){banner(fresh[fresh.length-1]);}
    if(fresh.length){try{localStorage.setItem(INV_KEY,JSON.stringify(seen.concat(fresh.map(x=>x.id)).slice(-50)));}catch(e){}}
    const sig=JSON.stringify([(PING.invites||[]).map(x=>x.id),PING.turn,PING.results,PING.revs]);
    if(sig!==lastSig){lastSig=sig;try{window.MF_CASINO&&window.MF_CASINO.refreshGame("duel");}catch(e){}}}}
  catch(e){}
  pinging=false;if(again){again=false;return ping();}}
 pingT=setTimeout(ping,60000);}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){ping();if(root&&!root.hidden)refresh();}});

/* ---------- démarrage : le jeu s'inscrit dans l'Arène ---------- */
async function boot(){
 if(!window.claude||!window.claude.use)return;
 try{USER=await window.claude.use("user");}catch(e){}
 if(!USER||typeof window.MF_RPC!=="function")return;
 try{ADMIN=!!(await USER.isOwner());}catch(e){}
 CAN=ADMIN;if(!CAN){try{CAN=!!(await rpc("mf_duel_open"));}catch(e){}}
 ping();   // présence : même quand le jeu est caché (les potes apparaîtront « en ligne » dès l'ouverture)
 if(CAN)reg();
}
function reg(){
 if(REG||!window.MF_CASINO)return;REG=true;CAN=true;
 setTimeout(preload,3000);   // images prêtes pour le bandeau et l'écran, sans gêner le démarrage de l'appli
 window.MF_CASINO.add({id:"duel",name:"Duel",order:17,root:"mfDUEL",open,
  icon:`<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.12 8.12L12 12"/><path d="M20 4L8.12 15.88"/><path d="M14.8 14.8L20 20"/></svg>`,
  status:async()=>{const P=PING||await rpc("mf_duel_ping").then(x=>(PING=x),()=>null);if(!P||P.open===false)return null;
   const inv=(P.invites||[]).length,turn=+P.turn||0,res=+P.results||0;
   if(inv)return {line:inv>1?`${inv} potes te défient en duel !`:P.invites[0].rev?`${P.invites[0].name} demande sa revanche (${P.invites[0].stake} 🍌) !`:`${P.invites[0].name} te défie pour ${P.invites[0].stake} 🍌 !`,pre:"Réponds avant ",in:Math.min(...P.invites.map(x=>+x.dueAt))-nowS(),hot:true};
   if(turn)return {line:"Égalité : à toi de rejouer !",hot:true};
   if(res)return {line:"Résultat de duel à voir !",hot:true};
   if(+P.revs)return {line:"Revanche quitte ou double possible !",hot:true};
   return {line:"Défie un pote à pierre-feuille-ciseaux",hot:false};}});
 if(location.hash==="#duel"){try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}open();}
}
window.MF_DUEL={open};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
