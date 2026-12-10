/* Monkey Family — La Dégaine (duel de western entre potes : le plus rapide à dégainer rafle les bananes)
   On provoque un pote (mise 5, 10, 25 ou 50 🍌, retirée tout de suite) et on joue son face-à-face aussitôt.
   Le serveur tire UN délai au hasard (2 à 6 s), le même pour les deux : « DÉGAINE ! » apparaît après ce délai, il faut toucher l'écran
   le plus vite possible. Le pote a 6 h pour relever le défi et jouer son face-à-face (même délai), ou refuser.
   Meilleur temps = victoire (le gagnant rafle les deux mises) ; toucher avant le signal ou en moins de 100 ms = faux départ = défaite ;
   rien dans les 2 s = trop lent (2 000 ms) ; quitter un face-à-face lancé = faux départ ; deux faux départs ou même temps = nul.
   Revanche « quitte ou double » (08/12/2026) : le perdant a 1 h pour redemander le duel à double mise (mf_deg_revenge, il joue son
   face-à-face aussitôt) ; une seule fois, hors limite du jour, le gagnant relève ou refuse comme un défi normal.
   3 duels lancés par jour. Tout se décide sur le serveur (mf_deg_*, supabase-degaine.sql). Jeu de l'Arène, toujours là.
   Visible par l'admin seulement tant que le jeu n'est pas ouvert (« ? » → « Ouvrir à tous les joueurs »). */
(function(){
"use strict";

/* visuels de Kévin (ChatGPT, 02/12/2026, dans packs/) ; une image absente est remplacée par la suivante de la liste, puis par l'emoji */
const ART={logo:["packs/degaine-logo.webp"],fond:["packs/degaine-fond.webp","packs/duel-fond.webp"],
 cowboy:["packs/degaine-cowboy.webp"],tir:["packs/degaine-tir.webp"],tot:["packs/degaine-tot.webp"],
 gagne:["packs/degaine-gagne.webp","packs/duel-gagne.webp"],perdu:["packs/degaine-perdu.webp","packs/duel-perdu.webp"],
 defi:["packs/degaine-defi.webp","packs/duel-defi.webp"],vide:["packs/degaine-vide.webp","packs/duel-vide.webp"],
 revanche:["packs/degaine-revanche.webp","packs/duel-revanche.webp","packs/degaine-defi.webp","packs/duel-defi.webp"]};   // singe blessé qui demande sa revanche (08/12/2026)
const REVT="Demande de revanche, Quitte ou double";
const ARTOK={};   // clé → adresse de l'image qui a chargé (ou false)
function preload(){Object.entries(ART).forEach(([k,L])=>{if(k in ARTOK)return;ARTOK[k]=false;
 const tryI=i=>{if(i>=L.length)return;const im=new Image();im.onload=()=>{ARTOK[k]=L[i];
   if(k==="fond"&&root){root.style.setProperty("--dg-fond",`url(${L[i]})`);root.classList.add("dg-bg");}
   else if(k==="logo"&&root){const lg=$(".dg-logo");if(lg){lg.src=L[i];lg.hidden=false;$(".dg-title").hidden=true;}}
   else if(root&&!root.hidden&&S&&!busy&&!SD&&!document.querySelector(".dg-ov"))render();};
  im.onerror=()=>tryI(i+1);im.src=L[i];};tryI(0);});}
const artImg=(k,cls,fb)=>ARTOK[k]?`<img class="${cls}" src="${ARTOK[k]}" alt="" draggable="false">`:(fb||"");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ERR={deg_closed:"La Dégaine n'est pas ouverte en ce moment.",deg_bad:"Choix impossible.",deg_who:"Ce pote ne peut pas être provoqué.",
 deg_busy:"Vous avez déjà une Dégaine en cours tous les deux.",deg_limit:"Tu as déjà lancé tes duels du jour : reviens demain !",
 deg_poor:"Pas assez de bananes pour cette mise.",deg_none:"Ce duel n'existe plus.",deg_over:"Ce duel est déjà terminé.",
 deg_shot:"Tu as déjà tiré dans ce duel.",not_member:"Ton accès est en pause.",
 deg_rev_no:"Pas de revanche possible pour ce duel.",deg_rev_asked:"La revanche de ce duel a déjà été demandée.",deg_rev_late:"Trop tard : la revanche se demande dans l'heure qui suit le duel."};
const errText=e=>{const m=String(e&&e.message||e);const k=Object.keys(ERR).find(x=>m.includes(x));return k?ERR[k]:"Connexion impossible : réessaie dans un instant.";};
const rpc=(n,a)=>window.MF_RPC(n,a||{});
const dur=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000);return h?`${h} h ${String(m).padStart(2,"0")}`:`${Math.max(1,m)} min`;};
const ago=ms=>{ms=Math.max(0,ms);const m=Math.floor(ms/60000);if(m<1)return "à l'instant";if(m<60)return `il y a ${m} min`;const h=Math.floor(m/60);if(h<24)return `il y a ${h} h`;return `il y a ${Math.floor(h/24)} j`;};
const nf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g," ");
const slowMs=()=>+(S&&S.slowMs)||2000;
/* temps lisible : « 243 ms », « faux départ », « trop lent » */
const T=ms=>ms==null?"?":+ms<0?"faux départ":+ms>=slowMs()?`trop lent (${nf(slowMs())} ms)`:`${nf(ms)} ms`;
const sec=ms=>(Math.round(+ms/100)/10).toString().replace(".",",")+" s";
const cowboy=(cls,k)=>artImg(k||"cowboy",cls,`<span class="${cls} dg-emo" aria-hidden="true">🤠</span>`);

/* ---------- style (classes préfixées dg-) ---------- */
const CSS=`
#mfDEG{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;align-items:center;overflow:hidden;overscroll-behavior:none;touch-action:manipulation;color:#fbf0dc;font:16px/1.45 Quicksand,system-ui,sans-serif;
 background:radial-gradient(ellipse 90% 40% at 50% 0,rgba(255,170,60,.32),transparent 70%),linear-gradient(180deg,#6a3a14,#24120a)}
#mfDEG.dg-bg{background:linear-gradient(180deg,rgba(30,14,4,.28) 0,rgba(30,14,4,.18) 28%,rgba(30,14,4,.62) 60%,rgba(22,10,3,.82) 100%),var(--dg-fond) center top/cover no-repeat,#2e1608}
#mfDEG[hidden]{display:none}
#mfDEG *{box-sizing:border-box;min-width:0}
#mfDEG [hidden]{display:none!important}
#mfDEG,#mfDEG *{-webkit-tap-highlight-color:transparent}
#mfDEG button:focus-visible{outline:3px solid #8fd3ff;outline-offset:2px}
.dg-top{flex:none;position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:6px;padding:max(10px,env(safe-area-inset-top)) 58px 8px}
.dg-logo{display:block;height:clamp(64px,12svh,120px);width:auto;max-width:100%;filter:drop-shadow(0 6px 12px rgba(0,0,0,.5))}
.dg-title{margin:0;font:400 clamp(28px,8vw,40px)/1.05 "Titan One",sans-serif;color:#ffcf4a;text-shadow:0 3px 0 #6a2a08,0 6px 16px rgba(0,0,0,.5);text-align:center}
.dg-btn{position:absolute;top:max(10px,env(safe-area-inset-top));width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(50,22,6,.88);color:#ffcf4a;font:700 19px Quicksand,sans-serif;cursor:pointer;display:grid;place-items:center}
.dg-btn.l{left:10px}.dg-btn.r{right:10px}
.dg-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 8px}
.dg-chip{background:#3a1c08;border:1px solid #9a5a20;border-radius:999px;padding:3px 10px;font-weight:700;font-size:13.5px;white-space:nowrap}
.dg-chip b{color:#ffcf4a}
.dg-main{flex:1;min-height:0;width:100%;max-width:560px;overflow-y:auto;overscroll-behavior:contain;padding:4px 12px max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px}
.dg-box{background:rgba(48,22,6,.82);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);border:1px solid rgba(255,207,74,.24);border-radius:16px;padding:12px}
.dg-box h3{margin:0 0 8px;font:400 17px "Titan One",sans-serif;color:#ffcf4a;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.dg-box h3 small{font:700 12.5px Quicksand,sans-serif;color:#f0d8b8}
.dg-box.hot{border-color:#ffcf4a;box-shadow:0 0 0 2px rgba(255,207,74,.35),0 0 24px rgba(255,170,40,.25)}
.dg-sub{font-size:13.5px;font-weight:700;color:#f0d8b8}
.dg-empty{color:#f0d8b8;font-size:14px;margin:0}
.dg-fr{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.dg-fr button{width:100%;display:grid;grid-template-columns:14px minmax(0,1fr);gap:2px 8px;align-items:center;text-align:left;padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.12);
 background:rgba(0,0,0,.3);color:#fbf0dc;font:700 14.5px Quicksand,sans-serif;cursor:pointer;min-height:52px}
.dg-fr button .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-fr button small{grid-column:2;font-size:11.5px;font-weight:700;color:#d8b898}
.dg-fr button.on{background:rgba(255,207,74,.2);border-color:#ffcf4a;box-shadow:inset 0 0 0 1px #ffcf4a}
.dg-fr button:disabled{opacity:.5;cursor:default}
.dg-dot{width:10px;height:10px;border-radius:50%;background:#6a5a50;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
.dg-dot.on{background:#3ad46a;box-shadow:0 0 8px #3ad46a}
.dg-fr small.live{color:#8ff0a8}
.dg-lbl{margin:12px 0 6px;font-weight:700;font-size:14px}
.dg-tiers{display:flex;gap:6px}
.dg-tiers button{flex:1;min-height:46px;border-radius:12px;border:1px solid #9a5a20;background:#4a2208;color:#fbf0dc;font:400 18px "Titan One",sans-serif;cursor:pointer}
.dg-tiers button.on{background:#ffcf4a;color:#3b1a06;border-color:#ffcf4a}
.dg-tiers button:disabled{opacity:.4;cursor:default}
.dg-big{display:block;width:100%;min-height:56px;margin-top:12px;padding:8px 18px;border-radius:16px;border:0;background:#ffcf4a;color:#3b1a06;font:400 19px "Titan One",sans-serif;cursor:pointer;box-shadow:0 4px 0 #b8801a}
.dg-big:active{transform:translateY(2px);box-shadow:0 2px 0 #b8801a}
.dg-big:disabled{background:#4a3a30;color:#a89080;box-shadow:none;cursor:default}
.dg-lite{min-height:40px;padding:6px 14px;border-radius:12px;border:1px solid #9a5a20;background:#4a2208;color:#fbf0dc;font:700 14px Quicksand,sans-serif;cursor:pointer}
.dg-d{padding:10px;border-radius:12px;background:rgba(0,0,0,.3);display:flex;flex-direction:column;gap:8px}
.dg-d+.dg-d{margin-top:8px}
.dg-dh{display:flex;justify-content:space-between;gap:8px;align-items:center}
.dg-dh b{font-size:15.5px;display:flex;align-items:center}
.dg-av{flex:none;width:44px;height:44px;object-fit:contain;margin-right:6px}
.dg-stk{flex:none;background:#ffcf4a;color:#3b1a06;border-radius:999px;padding:1px 9px;font-weight:700;font-size:13px}
.dg-tm{font-size:12.5px;font-weight:700;color:#ffc89a}
.dg-row{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.dg-hist{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:14px}
.dg-hist li{display:grid;grid-template-columns:1.5em minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(0,0,0,.25)}
.dg-hist .v,.dg-rank .v{font-weight:700;white-space:nowrap}
.dg-hist .v.w,.dg-rank .v.w{color:#8ff0a8}.dg-hist .v.l,.dg-rank .v.l{color:#ffab98}
.dg-hist small{display:block;font-size:11.5px;color:#d8b898}
.dg-rank{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.dg-rank li{border-radius:12px;background:rgba(0,0,0,.25);border:1px solid transparent}
.dg-rank li.me{border-color:rgba(255,207,74,.45);background:rgba(255,207,74,.08)}
.dg-rank li.open{background:rgba(0,0,0,.4)}
.dg-rank li>button{width:100%;display:grid;grid-template-columns:2em minmax(0,1fr) auto;gap:8px;align-items:center;padding:8px 10px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:48px}
.dg-rk{font:400 18px "Titan One",sans-serif;text-align:center;color:#ffcf4a}
.dg-nm{font-size:14.5px;line-height:1.3}
.dg-nm small{display:block;font-size:12px;font-weight:700;color:#d8b898}
.dg-tag{display:inline-block;margin-left:4px;padding:0 7px;border-radius:999px;background:#5a2a0a;color:#ffcf4a;font-size:11px;font-weight:700;vertical-align:1px}
.dg-rtag{display:inline-block;margin-left:6px;padding:0 7px;border-radius:999px;background:#ffcf4a;color:#3b1a06;font-size:11px;font-weight:700;vertical-align:1px;white-space:nowrap}
.dg-card .dg-lite{width:100%}
.dg-revq{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px}
.dg-rvimg{display:block;height:clamp(110px,20svh,160px);width:auto;max-width:100%;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45));animation:dgPop .45s both}
.dg-revt{margin:0;font:400 21px/1.15 "Titan One",sans-serif;color:#ffcf4a;text-shadow:0 2px 0 #6a1e00}
.dg-tag.k{background:#ffcf4a;color:#3b1a06}
.dg-tag.lg{background:linear-gradient(135deg,#fff1a8,#e0a526 45%,#fff0b0 60%,#b9780f);color:#3b1a06;box-shadow:0 0 8px rgba(255,200,70,.55);white-space:nowrap}
.dg-bd{padding:0 12px 10px 12px;font-size:13.5px}
.dg-bd p{margin:2px 0}
/* face-à-face */
.dg-sd{position:absolute;inset:0;z-index:25;display:flex;flex-direction:column;align-items:center;justify-content:space-between;touch-action:none;user-select:none;-webkit-user-select:none;
 padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(20,8,2,.55),rgba(20,8,2,.35) 40%,rgba(20,8,2,.75)),var(--dg-fond,none) center/cover no-repeat,#2e1608}
.dg-sd.go{background:linear-gradient(180deg,rgba(120,30,0,.35),rgba(255,120,20,.30) 45%,rgba(60,14,0,.55)),var(--dg-fond,none) center/cover no-repeat,#8a3a08}
.dg-sd.early{background:linear-gradient(180deg,rgba(160,10,10,.65),rgba(60,4,4,.8)),var(--dg-fond,none) center/cover no-repeat,#4a0606}
.dg-sdh{width:100%;max-width:520px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:700}
.dg-sdh span{background:rgba(0,0,0,.45);border-radius:999px;padding:4px 12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:42%}
.dg-sdc{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;width:100%;max-width:460px}
.dg-say{margin:0;font:400 clamp(30px,9vw,54px)/1.05 "Titan One",sans-serif;color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.45),0 8px 24px rgba(0,0,0,.5)}
.dg-sd.wait .dg-say{animation:dgPulse 1.6s ease-in-out infinite}
.dg-sd.go .dg-say{font-size:clamp(54px,17vw,110px);color:#fff;-webkit-text-stroke:4px #6a1e00;paint-order:stroke fill;text-shadow:0 6px 0 #6a1e00,0 0 36px rgba(255,90,0,.95);animation:dgBang .18s ease-out both}
.dg-sd .dg-ms{font:400 clamp(44px,14vw,80px)/1 "Titan One",sans-serif;color:#ffe14a;text-shadow:0 5px 0 #6a2a08}
.dg-sdp{margin:0;font-weight:700;font-size:15px;color:#fbe8cc;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.dg-duo{width:100%;max-width:560px;display:flex;justify-content:space-between;align-items:flex-end;pointer-events:none}
.dg-cb{height:clamp(130px,30svh,260px);width:auto;max-width:46%;object-fit:contain;filter:drop-shadow(0 10px 14px rgba(0,0,0,.55))}
.dg-cb.r{transform:scaleX(-1)}
.dg-emo{font-size:clamp(80px,22vw,140px);line-height:1;height:auto;font-variant-emoji:emoji}
.dg-sd.go .dg-cb{animation:dgShake .12s 2}
.dg-sd .dg-big{max-width:420px;pointer-events:auto}
.dg-sd .dg-lite{pointer-events:auto}
/* résultat */
.dg-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(24,8,2,.82);overflow-y:auto;overscroll-behavior:contain}
.dg-ov>.dg-card{margin:auto}   /* écran bas : la carte défile au lieu d'être coupée */
.dg-card{width:min(420px,100%);background:#4a2208;border:2px solid #ffcf4a;border-radius:20px;padding:18px 16px;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center;box-shadow:0 18px 40px rgba(0,0,0,.5);animation:dgPop .4s both}
.dg-card h3{margin:0;font:400 26px "Titan One",sans-serif;color:#ffcf4a}
.dg-card p{margin:0}
.dg-vs{display:flex;align-items:stretch;justify-content:center;gap:10px;width:100%}
.dg-p{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px;border-radius:14px;background:rgba(0,0,0,.28);font-weight:700;font-size:14px}
.dg-p .n{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-p .t{font:400 22px "Titan One",sans-serif;color:#fbf0dc}
.dg-p.win{background:rgba(255,207,74,.18);box-shadow:inset 0 0 0 2px #ffcf4a}.dg-p.win .t{color:#ffe14a}
.dg-p.lose{opacity:.75}
.dg-p.fd .t{color:#ffab98;font-size:17px}
.dg-x{align-self:center;font:400 20px "Titan One",sans-serif;color:#ffab98}
.dg-char{display:block;height:clamp(110px,22svh,170px);width:auto;max-width:100%;margin:0 auto;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45));animation:dgPop .45s both}
.dg-ban{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));z-index:9500;transform:translate(-50%,-140%);width:min(440px,calc(100% - 20px));display:flex;align-items:center;gap:10px;
 padding:10px 12px;border-radius:16px;background:#5a2a0a;border:2px solid #ffcf4a;color:#fbf0dc;font:700 14.5px/1.3 Quicksand,system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.45);transition:transform .35s cubic-bezier(.2,1.3,.4,1)}
.dg-ban.on{transform:translate(-50%,0)}
.dg-ban .i{font-size:28px;flex:none;display:flex}
.dg-ban .i img{width:52px;height:52px;object-fit:contain}
.dg-ban p{flex:1;margin:0}
.dg-ban button{min-height:40px;padding:6px 12px;border-radius:12px;border:0;background:#ffcf4a;color:#3b1a06;font:400 15px "Titan One",sans-serif;cursor:pointer}
.dg-ban button.x{background:transparent;color:#fbf0dc;font:700 18px Quicksand,sans-serif;padding:6px 8px}
.dg-panel{position:absolute;top:0;left:0;bottom:0;z-index:30;width:min(400px,100%);overflow-y:auto;overscroll-behavior:contain;background:#4a2208;border-right:1px solid #9a5a20;
 padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));box-shadow:20px 0 40px rgba(0,0,0,.5);transform:translateX(-105%);transition:transform .25s;visibility:hidden}
.dg-panel.open{transform:none;visibility:visible}
.dg-ph{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.dg-panel h3{font:400 19px "Titan One",sans-serif;color:#ffcf4a;margin:14px 0 6px}
.dg-ph h3{margin:0}
.dg-panel p,.dg-panel li{color:#f0d8b8;font-size:14px}
.dg-panel ul{margin:4px 0;padding-left:18px}
.dg-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.dg-btns button{min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid #9a5a20;background:#6a320c;color:#fbf0dc;font:700 14px Quicksand,sans-serif;cursor:pointer}
.dg-btns button.on{background:#ffcf4a;color:#3b1a06;border-color:#ffcf4a}
.dg-toast{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));z-index:40;transform:translate(-50%,12px);background:#6a320c;border:1px solid #ffcf4a;border-radius:14px;padding:9px 14px;font-weight:700;font-size:14px;max-width:92%;transition:transform .3s,opacity .3s;pointer-events:none;opacity:0;text-align:center}
.dg-toast.on{transform:translate(-50%,0);opacity:1}
@keyframes dgPop{from{transform:scale(.9);opacity:0}to{transform:none;opacity:1}}
@keyframes dgPulse{0%,100%{opacity:1}50%{opacity:.55}}
@keyframes dgBang{from{transform:scale(1.6);opacity:.3}to{transform:none;opacity:1}}
@keyframes dgShake{0%,100%{translate:0 0}50%{translate:0 -6px}}
@media(max-height:640px){.dg-logo{height:52px}}
@media(max-height:520px){.dg-ov{padding:10px}.dg-card{gap:6px;padding:12px 14px}.dg-card h3{font-size:22px}.dg-card .dg-char{height:72px}.dg-rvimg{height:96px}.dg-card .dg-big{min-height:46px;margin-top:4px}}
@media(max-height:520px){.dg-sdc{gap:6px;min-height:0}.dg-cb{height:clamp(64px,22svh,110px)}.dg-emo{font-size:56px}.dg-say{font-size:30px}
 .dg-sd.go .dg-say{font-size:64px}.dg-sd .dg-ms{font-size:42px}.dg-sd .dg-big{min-height:46px;margin-top:4px}.dg-sdp{font-size:13.5px}}
@media(prefers-reduced-motion:reduce){.dg-toast,.dg-panel,.dg-ban{transition:none}.dg-card,.dg-char,.dg-sd .dg-say,.dg-sd .dg-cb{animation:none!important}.dg-big:active{transform:none}}
`;

/* ---------- état ---------- */
let root=null,USER=null,ADMIN=false,S=null,PING=null,skew=0,busy=false,poll=0,SD=null;
const pick={to:null,stake:null};
const $=s=>root.querySelector(s);
const nowS=()=>Date.now()+skew;
function take(info){if(!info)return;S=info;if(info.now)skew=+info.now-Date.now();try{if(info.state&&window.MF_APPLY)window.MF_APPLY(info.state);}catch(e){}}
const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms);}catch(e){}};
const bananas=()=>S&&S.state?+S.state.bananas:0;
const online=f=>f.seen&&nowS()-+f.seen<(+S.onlineS||120)*1000;
const myTurn=d=>d.status==="invite"&&!d.me_a&&!d.started;

/* ---------- morceaux d'écran ---------- */
function turnHTML(){const L=(S.live||[]).filter(myTurn);if(!L.length)return "";
 return `<div class="dg-box hot"><h3>On te provoque !<small>${L.length} duel${L.length>1?"s":""}</small></h3>${L.map(d=>`<div class="dg-d">
  ${d.rev?`<div class="dg-revq">${artImg("revanche","dg-rvimg","🩹")}<p class="dg-revt">Demande de revanche,<br>Quitte ou double</p></div>`:""}<div class="dg-dh"><b>${d.rev?`${esc(d.name)} veut sa revanche`:`${artImg("defi","dg-av","🤠 ")}${esc(d.name)} te provoque en duel !`}</b><span class="dg-stk">${esc(d.stake)} 🍌</span></div>
  <span class="dg-tm">Réponds avant ${esc(dur(+d.dueAt-nowS()))} · ${d.hisDone?`${esc(d.name)} a déjà tiré, son temps est secret`:`${esc(d.name)} est en train de dégainer…`}</span>
  <div class="dg-row"><button type="button" class="dg-big" data-acc="${d.id}" style="flex:1;margin-top:0"${busy?" disabled":""}>Relever le défi (−${esc(d.stake)} 🍌)</button>
  <button type="button" class="dg-lite" data-no="${d.id}"${busy?" disabled":""}>Refuser</button></div></div>`).join("")}</div>`;}
function waitHTML(){const L=(S.live||[]).filter(d=>!myTurn(d));if(!L.length)return "";
 return `<div class="dg-box"><h3>En attente<small>${L.length}</small></h3>${L.map(d=>{const mine=d.mine==null?"face-à-face en cours…":`ton temps : <b>${esc(T(d.mine))}</b>`;
  const who=d.status==="invite"?(d.me_a?`En attente de ${esc(d.name)}`:""):`${esc(d.name)} est en train de dégainer`;
  const tm=d.status==="invite"&&d.me_a?`Il a encore ${esc(dur(+d.dueAt-nowS()))} pour relever le défi`:d.mine==null?"Interrompu ? Il comptera comme faux départ dans une minute.":"Résultat dès qu'il a tiré";
  return `<div class="dg-d"><div class="dg-dh"><b>${who||`Face-à-face contre ${esc(d.name)}`}${d.rev?`<span class="dg-rtag">Revanche</span>`:""}</b><span class="dg-stk">${esc(d.stake)} 🍌</span></div>
   <span class="dg-sub">${mine} <span style="opacity:.8">(secret pour lui)</span><br><span class="dg-tm">${tm}</span></span></div>`;}).join("")}</div>`;}
/* revanches possibles : duels perdus il y a moins d'1 h (S.revs) */
function revHTML(){const L=(S.revs||[]).filter(d=>+d.revUntil>nowS());if(!L.length)return "";
 return `<div class="dg-box hot" id="dgRev"><h3>Quitte ou double !<small>${L.length>1?`${L.length} revanches`:"revanche"}</small></h3>${L.map(d=>{const st=2*d.stake,poor=st>bananas(),
   f=(S.friends||[]).find(x=>x.uid===d.other),taken=f&&f.busy;
  return `<div class="dg-d"><div class="dg-dh"><b>🔁 Revanche contre ${esc(d.name)}</b><span class="dg-stk">${esc(st)} 🍌</span></div>
   <span class="dg-tm">Tu as perdu ${esc(d.stake)} 🍌 · revanche à demander avant ${esc(dur(+d.revUntil-nowS()))}</span>
   <button type="button" class="dg-big" data-rev="${d.id}" style="margin-top:0"${busy||poor||taken?" disabled":""}>${taken?"Vous avez déjà une Dégaine en cours":poor?`Il te faut ${esc(st)} 🍌`:`Revanche : dégainer pour ${esc(st)} 🍌`}</button>
   <span class="dg-sub">Mise doublée, ne compte pas dans tes duels du jour. Tu joues ton face-à-face tout de suite ; ${esc(d.name)} a ${esc(Math.round((+S.waitMin||360)/60))} h pour relever ou refuser (mise rendue s'il refuse). Une seule revanche.</span></div>`;}).join("")}</div>`;}
function friendLine(f){const h=(+f.w||0)+(+f.l||0)?` · toi ${+f.w||0}-${+f.l||0}`:"";
 if(f.busy)return {t:(online(f)?"en ligne · duel en cours":"duel en cours")+h,live:false};if(online(f))return {t:"en ligne"+h,live:true};
 return {t:(f.seen?`vu ${ago(nowS()-+f.seen)}`:"pas encore vu")+h,live:false};}
function launchHTML(){const F=S.friends||[],left=(+S.perDay||3)-(+S.today||0),ban=bananas();
 if(pick.to&&!F.some(f=>f.uid===pick.to&&!f.busy))pick.to=null;
 if(pick.stake&&pick.stake>ban)pick.stake=null;
 const sel=F.find(f=>f.uid===pick.to),ok=sel&&pick.stake&&left>0&&!busy,nOn=F.filter(online).length;
 const head=`<h3>Provoquer un pote<small>${left>0?`${left} restant${left>1?"s":""} aujourd'hui`:"plus de duel aujourd'hui"}</small></h3>`;
 if(!S.open&&!ADMIN)return `<div class="dg-box"><h3>Provoquer un pote</h3><p class="dg-empty">La Dégaine est encore en test : tu peux relever les défis qu'on t'envoie, mais pas encore en lancer.</p></div>`;
 if(left<=0)return `<div class="dg-box">${head}<p class="dg-empty">Tu as lancé tes ${esc(S.perDay)} duels du jour. Tu peux toujours relever ceux qu'on te lance ! Nouveaux duels demain.</p></div>`;
 if(!F.length)return `<div class="dg-box">${head}<p class="dg-empty">Personne à provoquer pour l'instant.</p></div>`;
 return `<div class="dg-box">${head}
  <p class="dg-lbl" style="margin-top:0">1. Choisis ton adversaire <span class="dg-sub">· ${nOn} en ligne</span></p>
  <ul class="dg-fr">${F.map(f=>{const s=friendLine(f);return `<li><button type="button" data-to="${esc(f.uid)}" class="${pick.to===f.uid?"on":""}" aria-pressed="${pick.to===f.uid}"${f.busy||busy?" disabled":""}>
   <span class="dg-dot${online(f)?" on":""}" aria-hidden="true"></span><span class="nm">${esc(f.name)}</span><small class="${s.live?"live":""}">${esc(s.t)}</small></button></li>`;}).join("")}</ul>
  <p class="dg-lbl">2. La mise <span class="dg-sub">· le plus rapide rafle le double</span></p>
  <div class="dg-tiers" role="group" aria-label="Mise">${(S.tiers||[]).map(t=>`<button type="button" data-st="${t}" class="${pick.stake===+t?"on":""}" aria-pressed="${pick.stake===+t}"${+t>ban||busy?" disabled":""}>${esc(t)} 🍌</button>`).join("")}</div>
  <button type="button" class="dg-big" id="dgGo"${ok?"":" disabled"}>${sel&&pick.stake?`Provoquer ${esc(sel.name)} · ${esc(pick.stake)} 🍌`:"Provoquer"}</button>
  <p class="dg-sub" style="margin:8px 0 0;text-align:center">Tu joues ton face-à-face tout de suite. ${esc(sel?sel.name:"Ton pote")} aura le même délai avant « Dégaine ! » et ${esc(Math.round((+S.waitMin||360)/60))} h pour relever le défi (sinon ta mise t'est rendue).</p></div>`;}
function histLine(d){const me=S.me_uid,win=d.winner===me;
 if(d.status==="done"||d.status==="draw"){const how=`${T(d.mine)} contre ${T(d.his)}`;
  if(d.status==="draw")return `<li><span aria-hidden="true">🤝</span><span>Nul contre <b>${esc(d.name)}</b><small>${esc(how)} · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v">0 🍌</span></li>`;
  return `<li><span aria-hidden="true">${win?"🏆":"💥"}</span><span>${win?"Victoire":"Défaite"} contre <b>${esc(d.name)}</b>${d.rev?`<span class="dg-rtag">Revanche</span>`:""}<small>${esc(how)} · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v ${win?"w":"l"}">${win?"+":"−"}${esc(win?2*d.stake:d.stake)} 🍌</span></li>`;}
 const t=d.status==="declined"?(d.me_a?`${esc(d.name)} a refusé`:`Tu as refusé ${esc(d.name)}`):`Expiré avec ${esc(d.name)}`;
 return `<li><span aria-hidden="true">${d.status==="expired"?"⌛":"↩️"}</span><span>${t}<small>mise rendue · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v">0 🍌</span></li>`;}

/* ---------- classement des pistoleros (mf_deg_board) ---------- */
let BOARD=null,boardAt=0,boardKey="",openRow=null;
async function loadBoard(force){const k=JSON.stringify(S&&S.stats||{});
 if(!force&&BOARD&&k===boardKey&&Date.now()-boardAt<60000)return;
 try{const r=await rpc("mf_deg_board");BOARD=r.board||[];boardAt=Date.now();boardKey=k;if(root&&!root.hidden&&!busy&&!SD)render();}catch(e){}}
function boardHTML(){const H="Les plus rapides de l'Ouest";if(!BOARD)return `<div class="dg-box"><h3>${H}</h3><p class="dg-empty">Chargement…</p></div>`;
 const me=S.me_uid,P=BOARD.filter(x=>+x.played>0),Z=BOARD.filter(x=>!+x.played),tot=P.reduce((n,x)=>n+ +x.played,0)/2;
 if(!P.length)return `<div class="dg-box"><h3>${H}</h3><p class="dg-empty">Personne n'a encore terminé de duel. Le premier à dégainer prendra la tête !</p></div>`;
 const fast=P.filter(x=>x.best!=null).reduce((a,x)=>!a||+x.best<+a.best?x:a,null),med=["🥇","🥈","🥉"];
 const row=(x,i)=>{const isMe=x.uid===me,o=openRow===x.uid,f=(S.friends||[]).find(y=>y.uid===x.uid);
  /* titre permanent (mf_deg_cfg.titles, ex. « 🤠 Légende de l'Ouest » pour Fredho le 10/12/2026), avant les badges qui changent de main */
  const badge=(x.title?`<span class="dg-tag lg">${esc(x.title)}</span>`:"")+(i===0&&+x.net>0?`<span class="dg-tag k">⭐ Shérif</span>`:"")+(fast&&fast.uid===x.uid?`<span class="dg-tag">⚡ Plus rapide</span>`:"");
  const det=o?`<div class="dg-bd">
    ${x.title?`<p><b>${esc(x.title)}</b> · titre permanent</p>`:""}
    <p>Meilleur temps : <b>${x.best!=null?esc(nf(x.best))+" ms":"—"}</b> · moyenne : <b>${x.avg!=null?esc(nf(x.avg))+" ms":"—"}</b></p>
    <p>Faux départs : <b>${esc(x.fd)}</b> sur ${esc(x.played)} duel${+x.played>1?"s":""}</p>
    ${!isMe&&f?`<div class="dg-row" style="margin-top:8px"><span>Toi contre ${esc(x.name)} : <b>${+f.w||0} V · ${+f.l||0} D</b></span>${!f.busy&&(S.open||ADMIN)&&(+S.perDay||3)>(+S.today||0)?`<button type="button" class="dg-lite" data-dare="${esc(x.uid)}">Le provoquer 🤠</button>`:""}</div>`:""}
   </div>`:"";
  return `<li class="${isMe?"me":""}${o?" open":""}"><button type="button" data-row="${esc(x.uid)}" aria-expanded="${o}">
   <span class="dg-rk">${i<3?med[i]:i+1}</span><span class="dg-nm"><b>${esc(x.name)}</b>${isMe?' <span class="dg-tag">toi</span>':""}${badge}<small>${esc(x.w)} V · ${esc(x.l)} D · record ${x.best!=null?esc(nf(x.best))+" ms":"—"}</small></span>
   <span class="v ${+x.net>0?"w":+x.net<0?"l":""}">${+x.net>0?"+":+x.net<0?"−":""}${esc(Math.abs(+x.net))} 🍌</span></button>${det}</li>`;};
 return `<div class="dg-box"><h3>${H}<small>${tot} duel${tot>1?"s":""}</small></h3>
  <ol class="dg-rank">${P.map(row).join("")}</ol>
  ${Z.length?`<p class="dg-sub" style="margin:8px 0 0">Pas encore de duel : ${Z.map(x=>esc(x.name)).join(", ")}</p>`:""}
  <p class="dg-sub" style="margin:6px 0 0;opacity:.8">Classés selon les bananes gagnées ou perdues, puis le meilleur temps. Touche un joueur pour voir ses stats.</p></div>`;}
function histHTML(){const H=S.hist||[],st=S.stats||{};
 return `<div class="dg-box"><h3>Mes derniers duels<small>${esc(st.w||0)} V · ${esc(st.l||0)} D · ${+st.net>0?"+":+st.net<0?"−":""}${esc(Math.abs(+st.net||0))} 🍌${st.best!=null?` · record ${esc(nf(st.best))} ms`:""}</small></h3>
  ${H.length?`<ul class="dg-hist">${H.map(histLine).join("")}</ul>`:`<p class="dg-empty">Aucun duel pour l'instant. Provoque quelqu'un !</p>`}</div>`;}

function render(){if(!root||!S)return;
 $("#dgBan").textContent=S.state?S.state.bananas:"…";$("#dgDay").textContent=`${S.today||0}/${S.perDay||3}`;
 const y=$("#dgMain").scrollTop;
 $("#dgMain").innerHTML=turnHTML()+revHTML()+launchHTML()+waitHTML()+boardHTML()+histHTML();
 $("#dgMain").scrollTop=y;
 if(ADMIN){const o=$("#dgOpen");o.textContent=S.open?"Cacher aux joueurs":"Ouvrir à tous les joueurs";o.classList.toggle("on",!S.open);
  $("#dgState").textContent=S.open?"La Dégaine est ouverte à tous les joueurs (jeu de l'Arène, toujours là).":"La Dégaine est visible par toi seulement.";}
 if(!SD&&(S.results||[]).length&&!$(".dg-ov"))showResult(S.results[0]);}

/* ---------- face-à-face ---------- */
/* o = {kind:"dare", to, stake, name} (je provoque), {kind:"accept", id, stake, name} (je relève)
   ou {kind:"rev", id (duel perdu), stake (doublée), name} (je demande ma revanche) */
function sdHTML(){const o=SD,me="Toi",him=esc(o.name);
 let c="";
 if(o.phase==="intro")c=`<p class="dg-say">${o.kind==="rev"?"Revanche !":"Face-à-face"}</p><p class="dg-sdp">${o.kind==="rev"?"Quitte ou double contre":"Contre"} <b>${him}</b> pour <b>${esc(o.stake)} 🍌</b>.<br>Touche l'écran dès que <b>« DÉGAINE ! »</b> apparaît.<br>Avant le signal : <b>faux départ</b>, duel perdu.</p>
   <button type="button" class="dg-big" id="dgReady"${o.sending?" disabled":""}>${o.sending?"…":o.kind!=="dare"?`Je suis prêt (−${esc(o.stake)} 🍌)`:"Je suis prêt"}</button>
   <button type="button" class="dg-lite" id="dgBack"${o.sending?" disabled":""}>Pas maintenant</button>
   <p class="dg-sdp" style="opacity:.85;font-size:13px">Une fois prêt, pas de retour : quitter le face-à-face compte comme faux départ.</p>`;
 else if(o.phase==="wait")c=`<p class="dg-say" aria-live="assertive">Attends…</p><p class="dg-sdp">La main près du holster. Ne touche pas encore !</p>`;
 else if(o.phase==="go")c=`<p class="dg-say" aria-live="assertive">DÉGAINE !</p>`;
 else{const ms=o.ms,fd=ms<0;
  const big=fd?`<p class="dg-say">${o.why==="quit"?"Tu as quitté le face-à-face":"Trop tôt !"}</p><p class="dg-sdp">Faux départ.</p>`
   :ms>=o.slow?`<p class="dg-say">Trop lent !</p><p class="dg-sdp">Compté ${esc(nf(o.slow))} ms.</p>`
   :`<p class="dg-ms">${esc(nf(ms))} ms</p><p class="dg-sdp">${ms<200?"Éclair ! ⚡":ms<260?"Rapide comme une balle !":ms<350?"Joli tir.":"Un peu lent du pistolet…"}</p>`;
  const st=o.err?`<p class="dg-sdp" style="color:#ffab98">${esc(o.err)}</p>`
   :o.sending?`<p class="dg-sdp">Envoi du tir…</p>`
   :o.srv!=null&&o.srv<0&&ms>=0?`<p class="dg-sdp" style="color:#ffab98">Le serveur a reçu ce tir trop tôt : compté comme faux départ.</p>`
   :o.done?`<p class="dg-sdp">${him} avait déjà tiré : voici le résultat !</p>`
   :`<p class="dg-sdp">Ton temps reste secret. ${o.kind!=="accept"?`${him} a ${esc(Math.round((+S.waitMin||360)/60))} h pour relever ${o.kind==="rev"?"ta revanche":"le défi"}.`:`On attend que ${him} tire.`}</p>`;
  c=big+st+(o.sending?"":`<button type="button" class="dg-big" id="dgSdOk">${o.done?"Voir le résultat":"Continuer"}</button>`);}
 const shot=o.phase==="shot"&&o.ms>=0,early=o.phase==="shot"&&o.ms<0;
 return `<div class="dg-sdh"><span>${me}</span><b style="color:#ffcf4a">${esc(o.stake)} 🍌</b><span>${him}</span></div>
  <div class="dg-sdc">${c}</div>
  <div class="dg-duo" aria-hidden="true">${cowboy("dg-cb",shot&&ARTOK.tir?"tir":early&&ARTOK.tot?"tot":"cowboy")}${cowboy("dg-cb r","cowboy")}</div>`;}
function sdDraw(){if(!SD||!SD.el)return;SD.el.className="dg-sd "+SD.phase+(SD.phase==="shot"&&SD.ms<0?" early":"");SD.el.innerHTML=sdHTML();
 const r=SD.el.querySelector("#dgReady");if(r)r.focus({preventScroll:true});const k=SD.el.querySelector("#dgSdOk");if(k)k.focus({preventScroll:true});}
function sdOpen(o){if(SD)return;panel(false);
 SD=Object.assign({phase:"intro",slow:slowMs()},o);
 const el=document.createElement("div");el.setAttribute("role","dialog");el.setAttribute("aria-label","Face-à-face");SD.el=el;root.appendChild(el);sdDraw();
 el.addEventListener("pointerdown",sdTap,{capture:true});
 el.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!SD)return;
  if(b.id==="dgReady")sdReady();else if(b.id==="dgBack")sdClose();else if(b.id==="dgSdOk")sdClose();});}
function sdClose(){if(!SD)return;clearTimeout(SD.tm);clearTimeout(SD.tm2);SD.el.remove();SD=null;render();schedule();ping();loadBoard(true);}
async function sdReady(){const o=SD;if(!o||o.phase!=="intro"||o.sending)return;o.sending=true;sdDraw();
 let r;try{r=o.kind==="dare"?await rpc("mf_deg_challenge",{p_to:o.to,p_stake:o.stake}):o.kind==="rev"?await rpc("mf_deg_revenge",{p_id:o.id}):await rpc("mf_deg_start",{p_id:o.id});}
 catch(e){if(SD===o){SD.el.remove();SD=null;}toast(errText(e));try{take(await rpc("mf_deg_status"));}catch(_){}render();return;}
 take(r);
 if(SD!==o)return;
 if(!r||!r.go){SD.el.remove();SD=null;toast(o.kind==="rev"?"Trop tard pour la revanche.":"Trop tard : ce duel a expiré.");render();return;}
 if(o.kind==="dare"){pick.to=null;pick.stake=null;}
 o.id=+r.go.id;o.slow=+r.go.slow||o.slow;o.sending=false;o.phase="wait";sdDraw();
 const delay=Math.max(0,+r.go.delay||0);
 o.tm=setTimeout(()=>sdSignal(o),delay);}
function sdSignal(o){if(SD!==o||o.phase!=="wait")return;o.phase="go";sdDraw();vib(60);
 requestAnimationFrame(()=>{if(SD===o&&o.phase==="go")o.t0=performance.now();});
 o.tm2=setTimeout(()=>{if(SD===o&&o.phase==="go")sdFire(o.slow,"slow");},o.slow+150);}
function sdTap(e){const o=SD;if(!o)return;
 if(o.phase==="wait"){e.preventDefault();sdFire(-1,"early");}
 else if(o.phase==="go"){e.preventDefault();
  if(!o.t0){sdFire(-1,"early");return;}   // signal pas encore affiché à l'écran
  let ms=e.timeStamp-o.t0;if(!(ms>=0&&ms<60000))ms=performance.now()-o.t0;sdFire(Math.round(ms),"tap");}}
async function sdFire(ms,why){const o=SD;if(!o||(o.phase!=="wait"&&o.phase!=="go"))return;
 clearTimeout(o.tm);clearTimeout(o.tm2);o.phase="shot";o.ms=ms<0?-1:Math.min(ms,o.slow);o.why=why;o.sending=true;
 vib(ms<0?[80,40,80]:40);sdDraw();
 let r=null;for(let i=0;i<2&&!r;i++){try{r=await rpc("mf_deg_shoot",{p_id:o.id,p_ms:o.ms});}
  catch(e){const m=String(e&&e.message||e);if(/deg_shot|deg_over|deg_none/.test(m))break;if(i===0)await new Promise(z=>setTimeout(z,1500));}}
 if(SD!==o)return;o.sending=false;
 if(r){take(r);o.srv=r.shot?+r.shot.ms:null;o.done=(r.results||[]).some(x=>+x.id===o.id);}
 else{try{const s=await rpc("mf_deg_status");take(s);o.done=(s.results||[]).some(x=>+x.id===o.id);}catch(_){}
  if(!o.done)o.err="Connexion perdue : ton tir n'a pas pu être envoyé. Sans tir reçu, il comptera comme faux départ.";}
 sdDraw();render();}
document.addEventListener("keydown",e=>{if(!SD||(e.key!==" "&&e.key!=="Enter"))return;if(SD.phase==="wait"||SD.phase==="go"){e.preventDefault();sdTap(e);}},true);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&SD&&(SD.phase==="wait"||SD.phase==="go"))sdFire(-1,"quit");});

/* ---------- résultat ---------- */
function showResult(d){
 panel(false);
 const o=document.createElement("div");o.className="dg-ov";o.setAttribute("role","dialog");o.setAttribute("aria-label","Résultat du duel");
 const me=S.me_uid,win=d.winner===me,fin=d.status==="done"||d.status==="draw";
 let html;
 if(fin){const cls=(ms,w)=>`dg-p${d.status==="draw"?"":w?" win":" lose"}${+ms<0?" fd":""}`;
  const title=d.status==="draw"?"Match nul":d.rev?(win?"Revanche gagnée !":"Revanche perdue…"):win?"Victoire !":"Défaite…";
  const line=d.status==="draw"?(+d.mine<0?"Deux faux départs : personne ne gagne, chacun récupère sa mise.":"Même temps au millième près ! Chacun récupère sa mise.")
   :win?(+d.his<0?`${esc(d.name)} a fait un faux départ !`:`Tu as dégainé plus vite que ${esc(d.name)} !`)+`<br><b>+${esc(2*d.stake)} 🍌</b>`
   :(+d.mine<0?"Faux départ… ":`${esc(d.name)} a dégainé plus vite que toi. `)+`<br>−${esc(d.stake)} 🍌`;
  html=`<h3>${esc(title)}</h3>${artImg(d.status==="draw"?"vide":win?"gagne":"perdu","dg-char",`<div class="dg-emo" aria-hidden="true">${d.status==="draw"?"🤝":win?"🏆":"💥"}</div>`)}
   <div class="dg-vs"><div class="${cls(d.mine,win)}"><span class="n">Toi</span><span class="t">${esc(T(d.mine))}</span></div><span class="dg-x">VS</span>
   <div class="${cls(d.his,!win)}"><span class="n">${esc(d.name)}</span><span class="t">${esc(T(d.his))}</span></div></div>
   <p>${line}</p>${d.delay?`<p class="dg-sub">Le signal est arrivé après ${esc(sec(d.delay))} pour vous deux.</p>`:""}`;}
 else{const t=d.status==="declined"?`${esc(d.name)} a refusé ta Dégaine. Tes ${esc(d.stake)} 🍌 te sont rendues.`
   :d.me_a?`${esc(d.name)} n'a pas relevé le défi à temps. Tes ${esc(d.stake)} 🍌 te sont rendues.`:`La Dégaine de ${esc(d.name)} a expiré.`;
  html=`<h3>Duel annulé</h3>${artImg("vide","dg-char",`<div class="dg-emo" aria-hidden="true">↩️</div>`)}<p>${t}</p>`;}
 const canRev=d.status==="done"&&!win&&+d.revUntil>nowS(),st=2*d.stake;   // perdant : revanche quitte ou double proposée
 o.innerHTML=`<div class="dg-card">${html}${canRev?`<button type="button" class="dg-big" id="dgRv"${st>bananas()?" disabled":""}>${st>bananas()?`Revanche : il te faut ${esc(st)} 🍌`:`🔁 Revanche quitte ou double · ${esc(st)} 🍌`}</button>`:""}
  <button type="button" class="${canRev?"dg-lite":"dg-big"}" id="dgOk">${canRev?"Non merci":"Continuer"}</button></div>`;
 root.appendChild(o);
 if(fin)vib(win?[40,60,40]:80);
 const ok=o.querySelector("#dgOk"),rvb=o.querySelector("#dgRv");(rvb&&!rvb.disabled?rvb:ok).focus({preventScroll:true});
 const done=then=>{o.remove();rpc("mf_deg_seen",{p_id:d.id}).then(x=>{take(x);render();loadBoard(true);},()=>{S.results=(S.results||[]).filter(x=>x.id!==d.id);render();}).then(()=>{if(then)then();});};
 ok.addEventListener("click",()=>done());
 if(rvb)rvb.addEventListener("click",()=>done(()=>{if(!SD)sdOpen({kind:"rev",id:d.id,name:d.name,stake:st});}));}

/* ---------- actions ---------- */
async function refresh(){try{take(await rpc("mf_deg_status"));if(!SD)render();loadBoard();}catch(e){toast(errText(e));}schedule();}
function schedule(){clearTimeout(poll);if(!root||root.hidden)return;
 const waiting=(S&&S.live||[]).some(d=>!myTurn(d));poll=setTimeout(()=>{if(document.hidden||busy||(SD&&SD.phase!=="shot")){schedule();return;}refresh();},waiting?10000:30000);}
async function act(fn,args,msg){if(busy)return;busy=true;render();
 try{take(await rpc(fn,args));if(msg)toast(msg);}catch(e){toast(errText(e));try{take(await rpc("mf_deg_status"));}catch(_){}}
 busy=false;render();schedule();ping();loadBoard();}
let tt=0;function toast(m){if(!m||!root)return;const e=$(".dg-toast");e.textContent=m;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),3500);}
function panel(o){if(!root)return;$("#dgPanel").classList.toggle("open",o);$("#dgTog").setAttribute("aria-expanded",String(o));}
async function adm(a,m){try{take(await rpc("mf_deg_admin",{p_action:a}));render();if(m)toast(m);}catch(e){toast(errText(e));}}

/* ---------- construction ---------- */
function css(){if(document.getElementById("dgCSS"))return;const st=document.createElement("style");st.id="dgCSS";st.textContent=CSS;document.head.appendChild(st);}
function build(){
 css();
 root=document.createElement("div");root.id="mfDEG";root.hidden=true;root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","La Dégaine");
 root.innerHTML=`<div class="dg-top"><button type="button" class="dg-btn l" id="dgTog" aria-controls="dgPanel" aria-expanded="false" aria-label="Règles">?</button>
  <h2 style="margin:0;display:flex;justify-content:center;max-width:100%"><img class="dg-logo" alt="La Dégaine" hidden><span class="dg-title">La Dégaine 🤠</span></h2>
  <div class="dg-chips"><span class="dg-chip">🍌 <b id="dgBan">…</b></span><span class="dg-chip">Duels lancés <b id="dgDay">…</b></span></div>
  <button type="button" class="dg-btn r" id="dgClose" aria-label="Fermer">✕</button></div>
 <div class="dg-main" id="dgMain" aria-live="polite"><div class="dg-box">Chargement…</div></div>
 <aside class="dg-panel" id="dgPanel" aria-label="Règles et réglages">
  <div class="dg-ph"><h3>Règles</h3><button type="button" class="dg-btn" style="position:static" id="dgPanelX" aria-label="Fermer les règles">✕</button></div>
  <ul>
   <li>Provoque un pote en duel avec une <b>mise</b> (5, 10, 25 ou 50 🍌), bloquée tout de suite, et joue ton <b>face-à-face</b> aussitôt.</li>
   <li>Après un délai au hasard, <b>« DÉGAINE ! »</b> apparaît : touche l'écran le plus vite possible. Le délai est <b>le même pour vous deux</b>, choisi par le serveur : chacun joue quand il veut, c'est équitable.</li>
   <li>Ton pote reçoit une invitation (notification + bandeau). Il a <b>6 h</b> pour relever le défi (il mise autant que toi) ou refuser. Refus ou pas de réponse : ta mise t'est rendue.</li>
   <li>Le <b>meilleur temps</b> gagne et <b>rafle les deux mises</b>. Les temps restent secrets jusqu'à la fin.</li>
   <li><b>Faux départ</b> = duel perdu : toucher avant le signal, en moins de 100 ms (c'est de l'anticipation), ou quitter le face-à-face une fois lancé. Rien dans les 2 s : <b>trop lent</b> (2 000 ms).</li>
   <li>Deux faux départs, ou le même temps : <b>match nul</b>, chacun récupère sa mise.</li>
   <li><b>3 duels lancés par jour</b>, un seul à la fois entre deux mêmes potes. Relever un défi ne compte pas.</li>
   <li><b>Revanche quitte ou double</b> 🔁 : tu as perdu ? Pendant <b>1 h</b>, tu peux redemander le duel au gagnant pour <b>le double de la mise</b> (10 🍌 perdues → revanche à 20 🍌) et tu joues ton face-à-face aussitôt. Elle ne compte pas dans tes 3 duels du jour. Le gagnant a 6 h pour la relever ou la refuser (ta mise t'est rendue). <b>Une seule revanche</b> par duel.</li>
   <li>Le point vert 🟢 : ce pote a l'appli ouverte en ce moment. Les notifications suivent le réglage « enchères ».</li>
  </ul>
  <div id="dgAdm" hidden><h3>Réglages admin</h3><p id="dgState"></p>
   <div class="dg-btns"><button type="button" id="dgOpen"></button></div>
   <div class="dg-btns"><button type="button" id="dgExp">Faire expirer mes invitations</button><button type="button" id="dgAdd">+50 🍌</button></div>
   <p>« Faire expirer » applique tout de suite la règle des 6 h à tes invitations en cours (pour tester : mise rendue).</p></div>
 </aside>
 <div class="dg-toast" role="status"></div>`;
 document.body.appendChild(root);
 preload();
 if(ARTOK.fond){root.style.setProperty("--dg-fond",`url(${ARTOK.fond})`);root.classList.add("dg-bg");}
 if(ARTOK.logo){const lg=$(".dg-logo");lg.src=ARTOK.logo;lg.hidden=false;$(".dg-title").hidden=true;}
 $("#dgAdm").hidden=!ADMIN;
 root.addEventListener("keydown",e=>{if(e.key!=="Escape")return;if(SD||$(".dg-ov"))return;if($("#dgPanel").classList.contains("open"))panel(false);else close();});
 $("#dgClose").addEventListener("click",close);
 $("#dgTog").addEventListener("click",()=>panel(!$("#dgPanel").classList.contains("open")));
 $("#dgPanelX").addEventListener("click",()=>{panel(false);$("#dgTog").focus({preventScroll:true});});
 $("#dgOpen").addEventListener("click",()=>adm(S&&S.open?"close":"open",S&&S.open?"La Dégaine est de nouveau cachée.":"La Dégaine est ouverte à tous."));
 $("#dgExp").addEventListener("click",()=>adm("expire","Délais appliqués."));
 $("#dgAdd").addEventListener("click",()=>adm("bananas","+50 🍌 sur ton compte."));
 $("#dgMain").addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled||busy||SD)return;const D=b.dataset;
  if(D.to){pick.to=pick.to===D.to?null:D.to;render();}
  else if(D.st){pick.stake=+D.st;render();}
  else if(b.id==="dgGo"){const f=(S.friends||[]).find(x=>x.uid===pick.to);if(f&&pick.stake)sdOpen({kind:"dare",to:f.uid,name:f.name,stake:pick.stake});}
  else if(D.rev){const d=(S.revs||[]).find(x=>x.id===+D.rev);if(d)sdOpen({kind:"rev",id:d.id,name:d.name,stake:2*d.stake});}
  else if(D.acc){const d=(S.live||[]).find(x=>x.id===+D.acc);if(d)sdOpen({kind:"accept",id:d.id,name:d.name,stake:d.stake});}
  else if(D.no){const d=(S.live||[]).find(x=>x.id===+D.no);if(d&&window.confirm(`Refuser la Dégaine de ${d.name} ?`))act("mf_deg_decline",{p_id:+D.no},"Duel refusé.");}
  else if(D.row){openRow=openRow===D.row?null:D.row;render();}
  else if(D.dare){pick.to=D.dare;openRow=null;render();const g=root.querySelector(`[data-to="${window.CSS&&window.CSS.escape?window.CSS.escape(D.dare):D.dare}"]`);if(g)g.scrollIntoView({block:"center",behavior:"smooth"});toast("Choisis ta mise !");}});
 setInterval(()=>{if(root&&!root.hidden&&S&&!busy&&!SD&&!$(".dg-ov"))render();},30000);
}

/* ---------- ouvrir / fermer ---------- */
let opener=null,prevOverflow="";
async function open(){
 if(!root)build();if(!root.hidden)return;
 hideBanner();
 root.hidden=false;opener=document.activeElement;prevOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
 if(S)render();$("#dgClose").focus({preventScroll:true});
 await refresh();
}
function close(){if(SD&&SD.phase!=="intro"&&SD.phase!=="shot")return;if(SD)sdClose();panel(false);clearTimeout(poll);const o=$(".dg-ov");if(o)o.remove();root.hidden=true;document.body.style.overflow=prevOverflow;if(opener&&opener.focus)opener.focus();ping();}

/* ---------- bandeau d'invitation (partout dans l'appli) ---------- */
const INV_KEY="mf-deg-inv";
const shownInv=()=>{try{return JSON.parse(localStorage.getItem(INV_KEY)||"[]");}catch(e){return [];}};
let banEl=null,banT=0;
function hideBanner(){if(banEl){banEl.classList.remove("on");clearTimeout(banT);}}
function banner(inv){
 css();
 if(!banEl){banEl=document.createElement("div");banEl.className="dg-ban";banEl.setAttribute("role","alert");document.body.appendChild(banEl);}
 banEl.innerHTML=`<span class="i" aria-hidden="true">${inv.rev?artImg("revanche","","🩹"):artImg("defi","","🤠")}</span><p>${inv.rev?`<b>${REVT}</b><br>La Dégaine · ${esc(inv.name)} · ${esc(inv.stake)} 🍌`:`<b>${esc(inv.name)}</b> te provoque à La Dégaine pour <b>${esc(inv.stake)} 🍌</b> !`}<br><small>Réponds avant ${esc(dur(+inv.dueAt-nowS()))}</small></p>
  <button type="button" class="go">Voir</button><button type="button" class="x" aria-label="Plus tard">✕</button>`;
 banEl.querySelector(".go").onclick=()=>{hideBanner();open();};
 banEl.querySelector(".x").onclick=hideBanner;
 requestAnimationFrame(()=>banEl.classList.add("on"));
 clearTimeout(banT);banT=setTimeout(hideBanner,15000);vib([30,40,30]);}
let pingT=0,pinging=false,again=false,lastSig="",REG=false;
async function ping(){clearTimeout(pingT);
 if(pinging){again=true;return;}
 if(document.visibilityState==="visible"){pinging=true;
  try{PING=await rpc("mf_deg_ping");
   if(PING&&PING.open!==false&&!REG)reg();
   if(REG&&PING&&PING.open!==false){
    const seen=shownInv(),fresh=(PING.invites||[]).filter(x=>!seen.includes(x.id));
    if(fresh.length&&(!root||root.hidden)&&!document.querySelector(".du-ban.on"))banner(fresh[fresh.length-1]);
    if(fresh.length){try{localStorage.setItem(INV_KEY,JSON.stringify(seen.concat(fresh.map(x=>x.id)).slice(-50)));}catch(e){}}
    const sig=JSON.stringify([(PING.invites||[]).map(x=>x.id),PING.results,PING.revs]);
    if(sig!==lastSig){lastSig=sig;try{window.MF_CASINO&&window.MF_CASINO.refreshGame("degaine");}catch(e){}}}}
  catch(e){}
  pinging=false;if(again){again=false;return ping();}}
 pingT=setTimeout(ping,60000);}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){ping();if(root&&!root.hidden&&!SD)refresh();}});

/* ---------- démarrage : le jeu s'inscrit dans l'Arène ---------- */
async function boot(){
 if(!window.claude||!window.claude.use)return;
 try{USER=await window.claude.use("user");}catch(e){}
 if(!USER||typeof window.MF_RPC!=="function")return;
 try{ADMIN=!!(await USER.isOwner());}catch(e){}
 let can=ADMIN;if(!can){try{can=!!(await rpc("mf_deg_open"));}catch(e){}}
 setTimeout(ping,4000);   // après celui du Duel, pour ne pas tout envoyer au démarrage
 if(can)reg();
}
function reg(){
 if(REG||!window.MF_CASINO)return;REG=true;
 setTimeout(preload,3500);
 window.MF_CASINO.add({id:"degaine",name:"La Dégaine",order:18,root:"mfDEG",open,
  icon:`<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h15l2-2 1 1-1 3H10l-1 2H7l-1 6H3l1-6z"/><path d="M10 11v3h3"/></svg>`,
  status:async()=>{const P=PING||await rpc("mf_deg_ping").then(x=>(PING=x),()=>null);if(!P||P.open===false)return null;
   const inv=(P.invites||[]).length,res=+P.results||0;
   if(inv)return {line:inv>1?`${inv} potes te provoquent en duel !`:P.invites[0].rev?`${P.invites[0].name} demande sa revanche (${P.invites[0].stake} 🍌) !`:`${P.invites[0].name} te provoque pour ${P.invites[0].stake} 🍌 !`,pre:"Réponds avant ",in:Math.min(...P.invites.map(x=>+x.dueAt))-nowS(),hot:true};
   if(res)return {line:"Résultat de duel à voir !",hot:true};
   if(+P.revs)return {line:"Revanche quitte ou double possible !",hot:true};
   return {line:"Le plus rapide à dégainer rafle les bananes",hot:false};}});
 if(location.hash==="#degaine"){try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}open();}
}
window.MF_DEGAINE={open};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
