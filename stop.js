/* Monkey Family — Stop 10 secondes (duel entre potes : arrêter un chrono caché le plus près possible de 10,00 s)
   Idée de Kévin le 12/12/2026. On défie un pote (mise 5, 10, 25 ou 50 🍌, retirée tout de suite) et on joue sa manche aussitôt :
   décompte 3, 2, 1, puis le chrono part, CACHÉ ; on touche l'écran quand on pense que 10,00 s sont passées.
   Le pote a 6 h pour relever le défi et jouer sa manche, ou refuser. Le plus proche de 10,00 s (au centième) gagne et rafle les
   deux mises ; même écart = nul ; rien au bout de 20 s = chrono arrêté à 20,00 s ; quitter une manche lancée = abandon = défaite.
   Revanche quitte ou double (comme La Dégaine) : le perdant a 1 h pour redemander le duel à double mise, une seule fois.
   Classement : bilan en bananes puis meilleur écart ; le 1er porte le badge « ⏱️ Maître du temps ».
   3 duels lancés par jour. Tout se décide sur le serveur (mf_stop_*, supabase-stop.sql). Jeu de l'Arène, toujours là.
   Visible par l'admin seulement tant que le jeu n'est pas ouvert (« ? » → « Ouvrir à tous les joueurs »). */
(function(){
"use strict";

/* visuels de Kévin (12/12/2026, packs/stop-*.webp ; stop-defi = tête recadrée de stop-tape) ; une image absente est remplacée par la suivante, puis par l'emoji */
const ART={logo:["packs/stop-logo.webp"],fond:["packs/stop-fond.webp"],
 singe:["packs/stop-singe.webp"],tape:["packs/stop-tape.webp","packs/stop-singe.webp"],
 gagne:["packs/stop-gagne.webp","packs/duel-gagne.webp"],perdu:["packs/stop-perdu.webp","packs/duel-perdu.webp"],
 defi:["packs/stop-defi.webp","packs/duel-defi.webp"],vide:["packs/stop-vide.webp","packs/duel-vide.webp"],
 revanche:["packs/stop-revanche.webp","packs/duel-revanche.webp","packs/stop-defi.webp","packs/duel-defi.webp"]};
const REVT="Demande de revanche, Quitte ou double";
const ARTOK={};
function preload(){Object.entries(ART).forEach(([k,L])=>{if(k in ARTOK)return;ARTOK[k]=false;
 const tryI=i=>{if(i>=L.length)return;const im=new Image();im.onload=()=>{ARTOK[k]=L[i];
   if(k==="fond"&&root){root.style.setProperty("--st-fond",`url(${L[i]})`);root.classList.add("st-bg");}
   else if(k==="logo"&&root){const lg=$(".st-logo");if(lg){lg.src=L[i];lg.hidden=false;$(".st-title").hidden=true;}}
   else if(root&&!root.hidden&&S&&!busy&&!SD&&!document.querySelector(".st-ov"))render();};
  im.onerror=()=>tryI(i+1);im.src=L[i];};tryI(0);});}
const artImg=(k,cls,fb)=>ARTOK[k]?`<img class="${cls}" src="${ARTOK[k]}" alt="" draggable="false">`:(fb||"");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ERR={stop_closed:"Stop 10 secondes n'est pas ouvert en ce moment.",stop_bad:"Choix impossible.",stop_who:"Ce pote ne peut pas être défié.",
 stop_busy:"Vous avez déjà un duel Stop 10 secondes en cours tous les deux.",stop_limit:"Tu as déjà lancé tes duels du jour : reviens demain !",
 stop_poor:"Pas assez de bananes pour cette mise.",stop_none:"Ce duel n'existe plus.",stop_over:"Ce duel est déjà terminé.",
 stop_done:"Tu as déjà arrêté ton chrono dans ce duel.",not_member:"Ton accès est en pause.",
 stop_rev_no:"Pas de revanche possible pour ce duel.",stop_rev_asked:"La revanche de ce duel a déjà été demandée.",stop_rev_late:"Trop tard : la revanche se demande dans l'heure qui suit le duel."};
const errText=e=>{const m=String(e&&e.message||e);const k=Object.keys(ERR).find(x=>m.includes(x));return k?ERR[k]:"Connexion impossible : réessaie dans un instant.";};
const rpc=(n,a)=>window.MF_RPC(n,a||{});
const dur=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000);return h?`${h} h ${String(m).padStart(2,"0")}`:`${Math.max(1,m)} min`;};
const ago=ms=>{ms=Math.max(0,ms);const m=Math.floor(ms/60000);if(m<1)return "à l'instant";if(m<60)return `il y a ${m} min`;const h=Math.floor(m/60);if(h<24)return `il y a ${h} h`;return `il y a ${Math.floor(h/24)} j`;};
const target=()=>+(S&&S.targetMs)||10000;
const maxMs=()=>+(S&&S.maxMs)||20000;
/* « 9,98 s », « abandon » ; écart « 0,02 s » */
const cs=ms=>(Math.round(+ms/10)/100).toFixed(2).replace(".",",");
const T=ms=>ms==null?"?":+ms<0?"abandon":`${cs(ms)} s`;
const gap=ms=>ms==null||+ms<0?null:Math.abs(Math.round(+ms/10)*10-target());
const G=g=>g==null?"—":g===0?"pile !":`${cs(g)} s`;
const ecart=ms=>{const g=gap(ms);if(g==null)return "";if(g===0)return "pile 10,00 s !";return `${+ms<target()?"−":"+"}${cs(g)} s`;};
const monkey=(cls,k)=>artImg(k||"singe",cls,`<span class="${cls} st-emo" aria-hidden="true">🐒</span>`);

/* ---------- style (classes préfixées st-) ---------- */
const CSS=`
#mfSTOP{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;align-items:center;overflow:hidden;overscroll-behavior:none;touch-action:manipulation;color:#eaf7f2;font:16px/1.45 Quicksand,system-ui,sans-serif;
 background:radial-gradient(ellipse 90% 40% at 50% 0,rgba(80,230,200,.25),transparent 70%),linear-gradient(180deg,#0f4a48,#071c22)}
#mfSTOP.st-bg{background:linear-gradient(180deg,rgba(4,20,24,.28) 0,rgba(4,20,24,.18) 28%,rgba(4,20,24,.62) 60%,rgba(3,14,18,.84) 100%),var(--st-fond) center top/cover no-repeat,#0b2a2e}
#mfSTOP[hidden]{display:none}
#mfSTOP *{box-sizing:border-box;min-width:0}
#mfSTOP [hidden]{display:none!important}
#mfSTOP,#mfSTOP *{-webkit-tap-highlight-color:transparent}
#mfSTOP button:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}
.st-top{flex:none;position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:6px;padding:max(10px,env(safe-area-inset-top)) 58px 8px}
.st-logo{display:block;height:clamp(64px,12svh,120px);width:auto;max-width:100%;filter:drop-shadow(0 6px 12px rgba(0,0,0,.5))}
.st-title{margin:0;font:400 clamp(26px,7.5vw,38px)/1.05 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 3px 0 #0b4b3c,0 6px 16px rgba(0,0,0,.5);text-align:center}
.st-btn{position:absolute;top:max(10px,env(safe-area-inset-top));width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(6,40,40,.9);color:#ffd23f;font:700 19px Quicksand,sans-serif;cursor:pointer;display:grid;place-items:center}
.st-btn.l{left:10px}.st-btn.r{right:10px}
.st-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 8px}
.st-chip{background:#0c3a38;border:1px solid #2a8a7a;border-radius:999px;padding:3px 10px;font-weight:700;font-size:13.5px;white-space:nowrap}
.st-chip b{color:#ffd23f}
.st-main{flex:1;min-height:0;width:100%;max-width:560px;overflow-y:auto;overscroll-behavior:contain;padding:4px 12px max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px}
.st-box{background:rgba(6,38,40,.84);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);border:1px solid rgba(255,210,63,.22);border-radius:16px;padding:12px}
.st-box h3{margin:0 0 8px;font:400 17px "Titan One",sans-serif;color:#ffd23f;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.st-box h3 small{font:700 12.5px Quicksand,sans-serif;color:#c6e6de}
.st-box.hot{border-color:#ffd23f;box-shadow:0 0 0 2px rgba(255,210,63,.35),0 0 24px rgba(255,210,63,.2)}
.st-sub{font-size:13.5px;font-weight:700;color:#c6e6de}
.st-empty{color:#c6e6de;font-size:14px;margin:0}
.st-fr{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.st-fr button{width:100%;display:grid;grid-template-columns:14px minmax(0,1fr);gap:2px 8px;align-items:center;text-align:left;padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.12);
 background:rgba(0,0,0,.3);color:#eaf7f2;font:700 14.5px Quicksand,sans-serif;cursor:pointer;min-height:52px}
.st-fr button .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-fr button small{grid-column:2;font-size:11.5px;font-weight:700;color:#a8cfc6}
.st-fr button.on{background:rgba(255,210,63,.18);border-color:#ffd23f;box-shadow:inset 0 0 0 1px #ffd23f}
.st-fr button:disabled{opacity:.5;cursor:default}
.st-dot{width:10px;height:10px;border-radius:50%;background:#4a5a58;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
.st-dot.on{background:#3ad46a;box-shadow:0 0 8px #3ad46a}
.st-fr small.live{color:#8ff0a8}
.st-lbl{margin:12px 0 6px;font-weight:700;font-size:14px}
.st-tiers{display:flex;gap:6px}
.st-tiers button{flex:1;min-height:46px;border-radius:12px;border:1px solid #2a8a7a;background:#0e4440;color:#eaf7f2;font:400 18px "Titan One",sans-serif;cursor:pointer}
.st-tiers button.on{background:#ffd23f;color:#08302c;border-color:#ffd23f}
.st-tiers button:disabled{opacity:.4;cursor:default}
.st-big{display:block;width:100%;min-height:56px;margin-top:12px;padding:8px 18px;border-radius:16px;border:0;background:#ffd23f;color:#08302c;font:400 19px "Titan One",sans-serif;cursor:pointer;box-shadow:0 4px 0 #b88a10}
.st-big:active{transform:translateY(2px);box-shadow:0 2px 0 #b88a10}
.st-big:disabled{background:#2e4a48;color:#8aa8a2;box-shadow:none;cursor:default}
.st-lite{min-height:40px;padding:6px 14px;border-radius:12px;border:1px solid #2a8a7a;background:#0e4440;color:#eaf7f2;font:700 14px Quicksand,sans-serif;cursor:pointer}
.st-d{padding:10px;border-radius:12px;background:rgba(0,0,0,.3);display:flex;flex-direction:column;gap:8px}
.st-d+.st-d{margin-top:8px}
.st-dh{display:flex;justify-content:space-between;gap:8px;align-items:center}
.st-dh b{font-size:15.5px;display:flex;align-items:center}
.st-av{flex:none;width:44px;height:44px;object-fit:contain;margin-right:6px}
.st-stk{flex:none;background:#ffd23f;color:#08302c;border-radius:999px;padding:1px 9px;font-weight:700;font-size:13px}
.st-tm{font-size:12.5px;font-weight:700;color:#9fe8d6}
.st-row{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.st-hist{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:14px}
.st-hist li{display:grid;grid-template-columns:1.5em minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(0,0,0,.25)}
.st-hist .v,.st-rank .v{font-weight:700;white-space:nowrap}
.st-hist .v.w,.st-rank .v.w{color:#8ff0a8}.st-hist .v.l,.st-rank .v.l{color:#ffab98}
.st-hist small{display:block;font-size:11.5px;color:#a8cfc6}
.st-rank{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.st-rank li{border-radius:12px;background:rgba(0,0,0,.25);border:1px solid transparent}
.st-rank li.me{border-color:rgba(255,210,63,.45);background:rgba(255,210,63,.08)}
.st-rank li.open{background:rgba(0,0,0,.4)}
.st-rank li>button{width:100%;display:grid;grid-template-columns:2em minmax(0,1fr) auto;gap:8px;align-items:center;padding:8px 10px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:48px}
.st-rk{font:400 18px "Titan One",sans-serif;text-align:center;color:#ffd23f}
.st-nm{font-size:14.5px;line-height:1.3}
.st-nm small{display:block;font-size:12px;font-weight:700;color:#a8cfc6}
.st-tag{display:inline-block;margin-left:4px;padding:0 7px;border-radius:999px;background:#0b4b44;color:#ffd23f;font-size:11px;font-weight:700;vertical-align:1px;white-space:nowrap}
.st-tag.k{background:linear-gradient(135deg,#fff1a8,#e0a526 45%,#fff0b0 60%,#b9780f);color:#2a1a02;box-shadow:0 0 8px rgba(255,200,70,.55)}
.st-tag.lg{background:#ffd23f;color:#08302c}
.st-rtag{display:inline-block;margin-left:6px;padding:0 7px;border-radius:999px;background:#ffd23f;color:#08302c;font-size:11px;font-weight:700;vertical-align:1px;white-space:nowrap}
.st-revq{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px}
.st-rvimg{display:block;height:clamp(110px,20svh,160px);width:auto;max-width:100%;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45));animation:stPop .45s both}
.st-revt{margin:0;font:400 21px/1.15 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 2px 0 #0b4b3c}
.st-bd{padding:0 12px 10px 12px;font-size:13.5px}
.st-bd p{margin:2px 0}
/* manche */
.st-sd{position:absolute;inset:0;z-index:25;display:flex;flex-direction:column;align-items:center;justify-content:space-between;touch-action:none;user-select:none;-webkit-user-select:none;
 padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(2,16,20,.55),rgba(2,16,20,.35) 40%,rgba(2,16,20,.78)),var(--st-fond,none) center/cover no-repeat,#0b2a2e}
.st-sd.run{cursor:pointer}
.st-sdh{width:100%;max-width:520px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:700}
.st-sdh span{background:rgba(0,0,0,.45);border-radius:999px;padding:4px 12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:42%}
.st-sdc{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;width:100%;max-width:460px}
.st-say{margin:0;font:400 clamp(30px,9vw,54px)/1.05 "Titan One",sans-serif;color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.45),0 8px 24px rgba(0,0,0,.5)}
.st-cnt{margin:0;font:400 clamp(110px,40vw,200px)/1 "Titan One",sans-serif;color:#ffd23f;-webkit-text-stroke:5px #0b4b3c;paint-order:stroke fill;text-shadow:0 8px 0 #0b4b3c;animation:stBang .9s ease-out both}
.st-clock{font:400 clamp(60px,20vw,110px)/1 "Titan One",sans-serif;color:#eaf7f2;letter-spacing:.02em;text-shadow:0 5px 0 rgba(0,0,0,.4);font-variant-numeric:tabular-nums}
.st-sd.run .st-clock{color:#5fd8c0;animation:stPulse 1s ease-in-out infinite}
.st-stop{display:grid;place-items:center;width:min(62vw,240px);aspect-ratio:1;border-radius:50%;border:6px solid #fff;background:radial-gradient(circle at 35% 30%,#ff7a6a,#d9261c 60%,#8e0f0a);color:#fff;
 font:400 clamp(34px,11vw,56px) "Titan One",sans-serif;box-shadow:0 10px 0 #6a0806,0 18px 30px rgba(0,0,0,.5);pointer-events:none}
.st-sd.shot .st-stop{transform:translateY(8px);box-shadow:0 2px 0 #6a0806}
.st-sd .st-ms{font:400 clamp(54px,17vw,96px)/1 "Titan One",sans-serif;color:#ffd23f;text-shadow:0 5px 0 #0b4b3c;font-variant-numeric:tabular-nums}
.st-sd .st-gap{font:400 22px "Titan One",sans-serif;color:#fff}
.st-gap.ok{color:#8ff0a8}
.st-sdp{margin:0;font-weight:700;font-size:15px;color:#d8f2ea;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.st-duo{width:100%;max-width:560px;display:flex;justify-content:center;align-items:flex-end;pointer-events:none}
.st-cb{height:clamp(120px,26svh,230px);width:auto;max-width:60%;object-fit:contain;filter:drop-shadow(0 10px 14px rgba(0,0,0,.55))}
.st-emo{font-size:clamp(70px,20vw,120px);line-height:1;height:auto;font-variant-emoji:emoji}
.st-sd .st-big{max-width:420px;pointer-events:auto}
.st-sd .st-lite{pointer-events:auto}
/* résultat */
.st-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(2,16,20,.84);overflow-y:auto;overscroll-behavior:contain}
.st-ov>.st-card{margin:auto}
.st-card{width:min(420px,100%);background:#0c3a38;border:2px solid #ffd23f;border-radius:20px;padding:18px 16px;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center;box-shadow:0 18px 40px rgba(0,0,0,.5);animation:stPop .4s both}
.st-card h3{margin:0;font:400 26px "Titan One",sans-serif;color:#ffd23f}
.st-card p{margin:0}
.st-card .st-lite{width:100%}
.st-vs{display:flex;align-items:stretch;justify-content:center;gap:10px;width:100%}
.st-p{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 6px;border-radius:14px;background:rgba(0,0,0,.28);font-weight:700;font-size:14px}
.st-p .n{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-p .t{font:400 22px "Titan One",sans-serif;color:#eaf7f2}
.st-p .e{font-size:12.5px;color:#a8cfc6}
.st-p.win{background:rgba(255,210,63,.16);box-shadow:inset 0 0 0 2px #ffd23f}.st-p.win .t{color:#ffd23f}
.st-p.lose{opacity:.75}
.st-p.ab .t{color:#ffab98;font-size:17px}
.st-x{align-self:center;font:400 20px "Titan One",sans-serif;color:#ffab98}
.st-char{display:block;height:clamp(110px,22svh,170px);width:auto;max-width:100%;margin:0 auto;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45));animation:stPop .45s both}
.st-ban{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));z-index:9500;transform:translate(-50%,-140%);width:min(440px,calc(100% - 20px));display:flex;align-items:center;gap:10px;
 padding:10px 12px;border-radius:16px;background:#0c3a38;border:2px solid #ffd23f;color:#eaf7f2;font:700 14.5px/1.3 Quicksand,system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.45);transition:transform .35s cubic-bezier(.2,1.3,.4,1)}
.st-ban.on{transform:translate(-50%,0)}
.st-ban .i{font-size:28px;flex:none;display:flex}
.st-ban .i img{width:52px;height:52px;object-fit:contain}
.st-ban p{flex:1;margin:0}
.st-ban button{min-height:40px;padding:6px 12px;border-radius:12px;border:0;background:#ffd23f;color:#08302c;font:400 15px "Titan One",sans-serif;cursor:pointer}
.st-ban button.x{background:transparent;color:#eaf7f2;font:700 18px Quicksand,sans-serif;padding:6px 8px}
.st-panel{position:absolute;top:0;left:0;bottom:0;z-index:30;width:min(400px,100%);overflow-y:auto;overscroll-behavior:contain;background:#0c3a38;border-right:1px solid #2a8a7a;
 padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));box-shadow:20px 0 40px rgba(0,0,0,.5);transform:translateX(-105%);transition:transform .25s;visibility:hidden}
.st-panel.open{transform:none;visibility:visible}
.st-ph{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.st-panel h3{font:400 19px "Titan One",sans-serif;color:#ffd23f;margin:14px 0 6px}
.st-ph h3{margin:0}
.st-panel p,.st-panel li{color:#c6e6de;font-size:14px}
.st-panel ul{margin:4px 0;padding-left:18px}
.st-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.st-btns button{min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid #2a8a7a;background:#125450;color:#eaf7f2;font:700 14px Quicksand,sans-serif;cursor:pointer}
.st-btns button.on{background:#ffd23f;color:#08302c;border-color:#ffd23f}
.st-toast{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));z-index:40;transform:translate(-50%,12px);background:#125450;border:1px solid #ffd23f;border-radius:14px;padding:9px 14px;font-weight:700;font-size:14px;max-width:92%;transition:transform .3s,opacity .3s;pointer-events:none;opacity:0;text-align:center}
.st-toast.on{transform:translate(-50%,0);opacity:1}
@keyframes stPop{from{transform:scale(.9);opacity:0}to{transform:none;opacity:1}}
@keyframes stPulse{0%,100%{opacity:1}50%{opacity:.55}}
@keyframes stBang{0%{transform:scale(1.5);opacity:0}25%{transform:scale(1);opacity:1}85%{opacity:1}100%{transform:scale(.85);opacity:.2}}
@media(max-height:640px){.st-logo{height:52px}}
@media(max-height:520px){.st-ov{padding:10px}.st-card{gap:6px;padding:12px 14px}.st-card h3{font-size:22px}.st-card .st-char{height:72px}.st-rvimg{height:96px}.st-card .st-big{min-height:46px;margin-top:4px}
 .st-sdc{gap:6px;min-height:0}.st-cb{height:clamp(60px,20svh,100px)}.st-emo{font-size:52px}.st-say{font-size:28px}.st-cnt{font-size:96px}.st-clock{font-size:52px}.st-stop{width:120px;font-size:30px;border-width:4px}
 .st-sd .st-ms{font-size:46px}.st-sd .st-big{min-height:46px;margin-top:4px}.st-sdp{font-size:13.5px}}
@media(prefers-reduced-motion:reduce){.st-toast,.st-panel,.st-ban{transition:none}.st-card,.st-char,.st-cnt,.st-sd .st-clock,.st-rvimg{animation:none!important}.st-big:active{transform:none}}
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
const waitH=()=>Math.round((+S.waitMin||360)/60);

/* ---------- morceaux d'écran ---------- */
function turnHTML(){const L=(S.live||[]).filter(myTurn);if(!L.length)return "";
 return `<div class="st-box hot"><h3>On te défie !<small>${L.length} duel${L.length>1?"s":""}</small></h3>${L.map(d=>`<div class="st-d">
  ${d.rev?`<div class="st-revq">${artImg("revanche","st-rvimg","🩹")}<p class="st-revt">Demande de revanche,<br>Quitte ou double</p></div>`:""}<div class="st-dh"><b>${d.rev?`${esc(d.name)} veut sa revanche`:`${artImg("defi","st-av","⏱️ ")}${esc(d.name)} te défie !`}</b><span class="st-stk">${esc(d.stake)} 🍌</span></div>
  <span class="st-tm">Réponds avant ${esc(dur(+d.dueAt-nowS()))} · ${d.hisDone?`${esc(d.name)} a déjà arrêté son chrono, son temps est secret`:`${esc(d.name)} est en train de jouer…`}</span>
  <div class="st-row"><button type="button" class="st-big" data-acc="${d.id}" style="flex:1;margin-top:0"${busy?" disabled":""}>Relever le défi (−${esc(d.stake)} 🍌)</button>
  <button type="button" class="st-lite" data-no="${d.id}"${busy?" disabled":""}>Refuser</button></div></div>`).join("")}</div>`;}
function waitHTML(){const L=(S.live||[]).filter(d=>!myTurn(d));if(!L.length)return "";
 return `<div class="st-box"><h3>En attente<small>${L.length}</small></h3>${L.map(d=>{const mine=d.mine==null?"manche en cours…":`ton temps : <b>${esc(T(d.mine))}</b>${d.mine>=0?` (${esc(ecart(d.mine))})`:""}`;
  const who=d.status==="invite"?(d.me_a?`En attente de ${esc(d.name)}`:""):`${esc(d.name)} est en train de jouer`;
  const tm=d.status==="invite"&&d.me_a?`Il a encore ${esc(dur(+d.dueAt-nowS()))} pour relever le défi`:d.mine==null?"Interrompu ? Ça comptera comme abandon dans une minute.":"Résultat dès qu'il a arrêté son chrono";
  return `<div class="st-d"><div class="st-dh"><b>${who||`Duel contre ${esc(d.name)}`}${d.rev?`<span class="st-rtag">Revanche</span>`:""}</b><span class="st-stk">${esc(d.stake)} 🍌</span></div>
   <span class="st-sub">${mine} <span style="opacity:.8">(secret pour lui)</span><br><span class="st-tm">${tm}</span></span></div>`;}).join("")}</div>`;}
function revHTML(){const L=(S.revs||[]).filter(d=>+d.revUntil>nowS());if(!L.length)return "";
 return `<div class="st-box hot"><h3>Quitte ou double !<small>${L.length>1?`${L.length} revanches`:"revanche"}</small></h3>${L.map(d=>{const st=2*d.stake,poor=st>bananas(),
   f=(S.friends||[]).find(x=>x.uid===d.other),taken=f&&f.busy;
  return `<div class="st-d"><div class="st-dh"><b>🔁 Revanche contre ${esc(d.name)}</b><span class="st-stk">${esc(st)} 🍌</span></div>
   <span class="st-tm">Tu as perdu ${esc(d.stake)} 🍌 · revanche à demander avant ${esc(dur(+d.revUntil-nowS()))}</span>
   <button type="button" class="st-big" data-rev="${d.id}" style="margin-top:0"${busy||poor||taken?" disabled":""}>${taken?"Vous avez déjà un duel en cours":poor?`Il te faut ${esc(st)} 🍌`:`Revanche : rejouer pour ${esc(st)} 🍌`}</button>
   <span class="st-sub">Mise doublée, ne compte pas dans tes duels du jour. Tu joues ta manche tout de suite ; ${esc(d.name)} a ${esc(waitH())} h pour relever ou refuser (mise rendue s'il refuse). Une seule revanche.</span></div>`;}).join("")}</div>`;}
function friendLine(f){const h=(+f.w||0)+(+f.l||0)?` · toi ${+f.w||0}-${+f.l||0}`:"";
 if(f.busy)return {t:(online(f)?"en ligne · duel en cours":"duel en cours")+h,live:false};if(online(f))return {t:"en ligne"+h,live:true};
 return {t:(f.seen?`vu ${ago(nowS()-+f.seen)}`:"pas encore vu")+h,live:false};}
function launchHTML(){const F=S.friends||[],left=(+S.perDay||3)-(+S.today||0),ban=bananas();
 if(pick.to&&!F.some(f=>f.uid===pick.to&&!f.busy))pick.to=null;
 if(pick.stake&&pick.stake>ban)pick.stake=null;
 const sel=F.find(f=>f.uid===pick.to),ok=sel&&pick.stake&&left>0&&!busy,nOn=F.filter(online).length;
 const head=`<h3>Défier un pote<small>${left>0?`${left} restant${left>1?"s":""} aujourd'hui`:"plus de duel aujourd'hui"}</small></h3>`;
 if(!S.open&&!ADMIN)return `<div class="st-box"><h3>Défier un pote</h3><p class="st-empty">Stop 10 secondes est encore en test : tu peux relever les défis qu'on t'envoie, mais pas encore en lancer.</p></div>`;
 if(left<=0)return `<div class="st-box">${head}<p class="st-empty">Tu as lancé tes ${esc(S.perDay)} duels du jour. Tu peux toujours relever ceux qu'on te lance ! Nouveaux duels demain.</p></div>`;
 if(!F.length)return `<div class="st-box">${head}<p class="st-empty">Personne à défier pour l'instant.</p></div>`;
 return `<div class="st-box">${head}
  <p class="st-lbl" style="margin-top:0">1. Choisis ton adversaire <span class="st-sub">· ${nOn} en ligne</span></p>
  <ul class="st-fr">${F.map(f=>{const s=friendLine(f);return `<li><button type="button" data-to="${esc(f.uid)}" class="${pick.to===f.uid?"on":""}" aria-pressed="${pick.to===f.uid}"${f.busy||busy?" disabled":""}>
   <span class="st-dot${online(f)?" on":""}" aria-hidden="true"></span><span class="nm">${esc(f.name)}</span><small class="${s.live?"live":""}">${esc(s.t)}</small></button></li>`;}).join("")}</ul>
  <p class="st-lbl">2. La mise <span class="st-sub">· le plus proche de 10,00 s rafle le double</span></p>
  <div class="st-tiers" role="group" aria-label="Mise">${(S.tiers||[]).map(t=>`<button type="button" data-st="${t}" class="${pick.stake===+t?"on":""}" aria-pressed="${pick.stake===+t}"${+t>ban||busy?" disabled":""}>${esc(t)} 🍌</button>`).join("")}</div>
  <button type="button" class="st-big" id="stGo"${ok?"":" disabled"}>${sel&&pick.stake?`Défier ${esc(sel.name)} · ${esc(pick.stake)} 🍌`:"Défier"}</button>
  <p class="st-sub" style="margin:8px 0 0;text-align:center">Tu joues ta manche tout de suite. ${esc(sel?sel.name:"Ton pote")} aura ${esc(waitH())} h pour relever le défi (sinon ta mise t'est rendue).</p></div>`;}
function histLine(d){const me=S.me_uid,win=d.winner===me;
 if(d.status==="done"||d.status==="draw"){const how=`${T(d.mine)} contre ${T(d.his)}`;
  if(d.status==="draw")return `<li><span aria-hidden="true">🤝</span><span>Nul contre <b>${esc(d.name)}</b><small>${esc(how)} · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v">0 🍌</span></li>`;
  return `<li><span aria-hidden="true">${win?"🏆":"⌛"}</span><span>${win?"Victoire":"Défaite"} contre <b>${esc(d.name)}</b>${d.rev?`<span class="st-rtag">Revanche</span>`:""}<small>${esc(how)} · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v ${win?"w":"l"}">${win?"+":"−"}${esc(win?2*d.stake:d.stake)} 🍌</span></li>`;}
 const t=d.status==="declined"?(d.me_a?`${esc(d.name)} a refusé`:`Tu as refusé ${esc(d.name)}`):`Expiré avec ${esc(d.name)}`;
 return `<li><span aria-hidden="true">↩️</span><span>${t}<small>mise rendue · ${esc(ago(nowS()-+(d.endAt||d.at)))}</small></span><span class="v">0 🍌</span></li>`;}

/* ---------- classement (mf_stop_board) : le 1er = « ⏱️ Maître du temps » ---------- */
let BOARD=null,boardAt=0,boardKey="",openRow=null;
async function loadBoard(force){const k=JSON.stringify(S&&S.stats||{});
 if(!force&&BOARD&&k===boardKey&&Date.now()-boardAt<60000)return;
 try{const r=await rpc("mf_stop_board");BOARD=r.board||[];boardAt=Date.now();boardKey=k;if(root&&!root.hidden&&!busy&&!SD)render();}catch(e){}}
function boardHTML(){const H="Les maîtres du temps";if(!BOARD)return `<div class="st-box"><h3>${H}</h3><p class="st-empty">Chargement…</p></div>`;
 const me=S.me_uid,P=BOARD.filter(x=>+x.played>0),Z=BOARD.filter(x=>!+x.played),tot=Math.round(P.reduce((n,x)=>n+ +x.played,0)/2);
 if(!P.length)return `<div class="st-box"><h3>${H}</h3><p class="st-empty">Personne n'a encore terminé de duel. Le premier à gagner deviendra Maître du temps !</p></div>`;
 const prec=P.filter(x=>x.best!=null).reduce((a,x)=>!a||+x.best<+a.best?x:a,null),med=["🥇","🥈","🥉"];
 const row=(x,i)=>{const isMe=x.uid===me,o=openRow===x.uid,f=(S.friends||[]).find(y=>y.uid===x.uid);
  const badge=(x.title?`<span class="st-tag lg">${esc(x.title)}</span>`:"")+(i===0?`<span class="st-tag k">⏱️ Maître du temps</span>`:"")+(prec&&prec.uid===x.uid&&i!==0?`<span class="st-tag">🎯 Plus précis</span>`:"");
  const det=o?`<div class="st-bd">
    ${i===0?`<p><b>⏱️ Maître du temps</b> · 1er du classement</p>`:""}
    <p>Meilleur écart : <b>${esc(G(x.best!=null?+x.best:null))}</b> · écart moyen : <b>${x.avg!=null?esc(cs(x.avg))+" s":"—"}</b></p>
    <p>Pile 10,00 s : <b>${esc(x.perfect||0)}</b> · abandons : <b>${esc(x.ab||0)}</b> sur ${esc(x.played)} duel${+x.played>1?"s":""}</p>
    ${!isMe&&f?`<div class="st-row" style="margin-top:8px"><span>Toi contre ${esc(x.name)} : <b>${+f.w||0} V · ${+f.l||0} D</b></span>${!f.busy&&(S.open||ADMIN)&&(+S.perDay||3)>(+S.today||0)?`<button type="button" class="st-lite" data-dare="${esc(x.uid)}">Le défier ⏱️</button>`:""}</div>`:""}
   </div>`:"";
  return `<li class="${isMe?"me":""}${o?" open":""}"><button type="button" data-row="${esc(x.uid)}" aria-expanded="${o}">
   <span class="st-rk">${i<3?med[i]:i+1}</span><span class="st-nm"><b>${esc(x.name)}</b>${isMe?' <span class="st-tag">toi</span>':""}${badge}<small>${esc(x.w)} V · ${esc(x.l)} D · meilleur écart ${esc(G(x.best!=null?+x.best:null))}</small></span>
   <span class="v ${+x.net>0?"w":+x.net<0?"l":""}">${+x.net>0?"+":+x.net<0?"−":""}${esc(Math.abs(+x.net))} 🍌</span></button>${det}</li>`;};
 return `<div class="st-box"><h3>${H}<small>${tot} duel${tot>1?"s":""}</small></h3>
  <ol class="st-rank">${P.map(row).join("")}</ol>
  ${Z.length?`<p class="st-sub" style="margin:8px 0 0">Pas encore de duel : ${Z.map(x=>esc(x.name)).join(", ")}</p>`:""}
  <p class="st-sub" style="margin:6px 0 0;opacity:.8">Classés selon les bananes gagnées ou perdues, puis le meilleur écart. Le 1er est Maître du temps. Touche un joueur pour voir ses stats.</p></div>`;}
function histHTML(){const H=S.hist||[],st=S.stats||{};
 return `<div class="st-box"><h3>Mes derniers duels<small>${esc(st.w||0)} V · ${esc(st.l||0)} D · ${+st.net>0?"+":+st.net<0?"−":""}${esc(Math.abs(+st.net||0))} 🍌${st.best!=null?` · meilleur écart ${esc(G(+st.best))}`:""}</small></h3>
  ${H.length?`<ul class="st-hist">${H.map(histLine).join("")}</ul>`:`<p class="st-empty">Aucun duel pour l'instant. Défie quelqu'un !</p>`}</div>`;}

function render(){if(!root||!S)return;
 $("#stBan").textContent=S.state?S.state.bananas:"…";$("#stDay").textContent=`${S.today||0}/${S.perDay||3}`;
 const y=$("#stMain").scrollTop;
 $("#stMain").innerHTML=turnHTML()+revHTML()+launchHTML()+waitHTML()+boardHTML()+histHTML();
 $("#stMain").scrollTop=y;
 if(ADMIN){const o=$("#stOpen");o.textContent=S.open?"Cacher aux joueurs":"Ouvrir à tous les joueurs";o.classList.toggle("on",!S.open);
  $("#stState").textContent=S.open?"Stop 10 secondes est ouvert à tous les joueurs (jeu de l'Arène, toujours là).":"Stop 10 secondes est visible par toi seulement.";}
 if(!SD&&(S.results||[]).length&&!$(".st-ov"))showResult(S.results[0]);}

/* ---------- manche : intro → décompte 3, 2, 1 → chrono caché → arrêt ---------- */
/* o = {kind:"dare", to, stake, name} (je défie), {kind:"accept", id, stake, name} (je relève), {kind:"rev", id, stake (doublée), name} */
function sdHTML(){const o=SD,him=esc(o.name);
 let c="";
 if(o.phase==="intro")c=`<p class="st-say">${o.kind==="rev"?"Revanche !":"À toi de jouer"}</p><p class="st-sdp">${o.kind==="rev"?"Quitte ou double contre":"Contre"} <b>${him}</b> pour <b>${esc(o.stake)} 🍌</b>.<br>Après le décompte <b>3, 2, 1</b>, le chrono part <b>caché</b>.<br>Touche l'écran quand tu penses que <b>10,00 s</b> sont passées.</p>
   <button type="button" class="st-big" id="stReady"${o.sending?" disabled":""}>${o.sending?"…":o.kind!=="dare"?`Je suis prêt (−${esc(o.stake)} 🍌)`:"Je suis prêt"}</button>
   <button type="button" class="st-lite" id="stBack"${o.sending?" disabled":""}>Pas maintenant</button>
   <p class="st-sdp" style="opacity:.85;font-size:13px">Une fois prêt, pas de retour : quitter la manche compte comme abandon.</p>`;
 else if(o.phase==="count")c=`<p class="st-cnt" aria-live="assertive">${o.n}</p><p class="st-sdp">Prépare-toi…</p>`;
 else if(o.phase==="run")c=`<p class="st-clock" aria-hidden="true">??,??</p><div class="st-stop">STOP</div><p class="st-sdp" aria-live="assertive">Le chrono tourne… Touche l'écran à 10,00 s !</p>`;
 else{const ms=o.ms,ab=ms<0,g=gap(ms);
  const big=ab?`<p class="st-say">${o.why==="quit"?"Tu as quitté la manche":"Abandon"}</p><p class="st-sdp">Compté comme abandon.</p>`
   :`<p class="st-ms">${esc(cs(ms))} s</p><p class="st-gap${g<=50?" ok":""}">${esc(ecart(ms))}</p><p class="st-sdp">${g===0?"Pile poil ! Une horloge suisse 🐒⏱️":g<=50?"Incroyable précision !":g<=200?"Très joli !":g<=500?"Pas mal du tout.":ms>=o.max?"Le chrono s'est arrêté tout seul à 20 s…":ms<o.target?"Un peu trop pressé…":"Un peu trop patient…"}</p>`;
  const st=o.err?`<p class="st-sdp" style="color:#ffab98">${esc(o.err)}</p>`
   :o.sending?`<p class="st-sdp">Envoi du temps…</p>`
   :o.srv!=null&&o.srv<0&&ms>=0?`<p class="st-sdp" style="color:#ffab98">Le serveur a reçu ce temps trop tôt : compté comme abandon.</p>`
   :o.done?`<p class="st-sdp">${him} avait déjà joué : voici le résultat !</p>`
   :`<p class="st-sdp">Ton temps reste secret. ${o.kind!=="accept"?`${him} a ${esc(waitH())} h pour relever ${o.kind==="rev"?"ta revanche":"le défi"}.`:`On attend que ${him} arrête son chrono.`}</p>`;
  c=big+st+(o.sending?"":`<button type="button" class="st-big" id="stSdOk">${o.done?"Voir le résultat":"Continuer"}</button>`);}
 return `<div class="st-sdh"><span>Toi</span><b style="color:#ffd23f">${esc(o.stake)} 🍌</b><span>${him}</span></div>
  <div class="st-sdc">${c}</div>
  <div class="st-duo" aria-hidden="true">${o.phase==="shot"&&o.ms>=0&&ARTOK.tape?monkey("st-cb","tape"):monkey("st-cb","singe")}</div>`;}
function sdDraw(){if(!SD||!SD.el)return;SD.el.className="st-sd "+SD.phase;SD.el.innerHTML=sdHTML();
 const r=SD.el.querySelector("#stReady");if(r)r.focus({preventScroll:true});const k=SD.el.querySelector("#stSdOk");if(k)k.focus({preventScroll:true});}
function sdOpen(o){if(SD)return;panel(false);
 SD=Object.assign({phase:"intro",target:target(),max:maxMs(),count:+(S&&S.countMs)||3000},o);
 const el=document.createElement("div");el.setAttribute("role","dialog");el.setAttribute("aria-label","Manche Stop 10 secondes");SD.el=el;root.appendChild(el);sdDraw();
 el.addEventListener("pointerdown",sdTap,{capture:true});
 el.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!SD)return;
  if(b.id==="stReady")sdReady();else if(b.id==="stBack")sdClose();else if(b.id==="stSdOk")sdClose();});}
function sdClose(){if(!SD)return;clearTimeout(SD.tm);clearTimeout(SD.tm2);SD.el.remove();SD=null;render();schedule();ping();loadBoard(true);}
async function sdReady(){const o=SD;if(!o||o.phase!=="intro"||o.sending)return;o.sending=true;sdDraw();
 let r;try{r=o.kind==="dare"?await rpc("mf_stop_challenge",{p_to:o.to,p_stake:o.stake}):o.kind==="rev"?await rpc("mf_stop_revenge",{p_id:o.id}):await rpc("mf_stop_start",{p_id:o.id});}
 catch(e){if(SD===o){SD.el.remove();SD=null;}toast(errText(e));try{take(await rpc("mf_stop_status"));}catch(_){}render();return;}
 take(r);
 if(SD!==o)return;
 if(!r||!r.go){SD.el.remove();SD=null;toast(o.kind==="rev"?"Trop tard pour la revanche.":"Trop tard : ce duel a expiré.");render();return;}
 if(o.kind==="dare"){pick.to=null;pick.stake=null;}
 o.id=+r.go.id;o.count=+r.go.count||o.count;o.max=+r.go.max||o.max;o.target=+r.go.target||o.target;o.sending=false;
 /* décompte calé sur l'horloge (pas de dérive) : 3, 2, 1 puis départ */
 o.phase="count";const step=o.count/3,c0=performance.now();o.n=3;sdDraw();vib(30);
 const tick=()=>{if(SD!==o||o.phase!=="count")return;const k=Math.floor((performance.now()-c0)/step);
  if(k>=3){o.phase="run";sdDraw();vib(80);
   requestAnimationFrame(()=>{if(SD===o&&o.phase==="run"){o.t0=performance.now();
    o.tm2=setTimeout(()=>{if(SD===o&&o.phase==="run")sdFire(o.max,"max");},o.max+50);}});return;}
  if(3-k!==o.n){o.n=3-k;sdDraw();vib(30);}
  o.tm=setTimeout(tick,Math.max(10,(k+1)*step-(performance.now()-c0)));};
 o.tm=setTimeout(tick,step);}
function sdTap(e){const o=SD;if(!o)return;
 if(o.phase==="count"){e.preventDefault();return;}        // toucher pendant le décompte : ignoré
 if(o.phase==="run"){e.preventDefault();if(!o.t0)return;  // départ pas encore affiché
  let ms=e.timeStamp-o.t0;if(!(ms>=0&&ms<600000))ms=performance.now()-o.t0;sdFire(Math.round(ms),"tap");}}
async function sdFire(ms,why){const o=SD;if(!o||(o.phase!=="count"&&o.phase!=="run"))return;
 clearTimeout(o.tm);clearTimeout(o.tm2);o.phase="shot";o.ms=ms<0?-1:Math.round(Math.min(ms,o.max)/10)*10;o.why=why;o.sending=true;
 vib(ms<0?[80,40,80]:50);sdDraw();
 let r=null;for(let i=0;i<2&&!r;i++){try{r=await rpc("mf_stop_stop",{p_id:o.id,p_ms:ms<0?-1:Math.min(ms,o.max)});}
  catch(e){const m=String(e&&e.message||e);if(/stop_done|stop_over|stop_none/.test(m))break;if(i===0)await new Promise(z=>setTimeout(z,1500));}}
 if(SD!==o)return;o.sending=false;
 if(r){take(r);o.srv=r.shot?+r.shot.ms:null;if(o.srv!=null&&o.srv>=0)o.ms=o.srv;o.done=(r.results||[]).some(x=>+x.id===o.id);}
 else{try{const s=await rpc("mf_stop_status");take(s);o.done=(s.results||[]).some(x=>+x.id===o.id);}catch(_){}
  if(!o.done)o.err="Connexion perdue : ton temps n'a pas pu être envoyé. Sans temps reçu, ça comptera comme abandon.";}
 sdDraw();render();}
document.addEventListener("keydown",e=>{if(!SD||(e.key!==" "&&e.key!=="Enter"))return;if(SD.phase==="count"||SD.phase==="run"){e.preventDefault();sdTap(e);}},true);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&SD&&(SD.phase==="count"||SD.phase==="run"))sdFire(-1,"quit");});

/* ---------- résultat ---------- */
function showResult(d){
 panel(false);
 const o=document.createElement("div");o.className="st-ov";o.setAttribute("role","dialog");o.setAttribute("aria-label","Résultat du duel");
 const me=S.me_uid,win=d.winner===me,fin=d.status==="done"||d.status==="draw";
 let html;
 if(fin){const cls=(ms,w)=>`st-p${d.status==="draw"?"":w?" win":" lose"}${+ms<0?" ab":""}`;
  const title=d.status==="draw"?"Match nul":d.rev?(win?"Revanche gagnée !":"Revanche perdue…"):win?"Victoire !":"Défaite…";
  const line=d.status==="draw"?(+d.mine<0?"Deux abandons : personne ne gagne, chacun récupère sa mise.":"Même écart au centième près ! Chacun récupère sa mise.")
   :win?(+d.his<0?`${esc(d.name)} a abandonné !`:`Tu as été plus près des 10 s que ${esc(d.name)} !`)+`<br><b>+${esc(2*d.stake)} 🍌</b>`
   :(+d.mine<0?"Abandon… ":`${esc(d.name)} a été plus près des 10 s que toi. `)+`<br>−${esc(d.stake)} 🍌`;
  const pl=(ms,w,n)=>`<div class="${cls(ms,w)}"><span class="n">${n}</span><span class="t">${esc(T(ms))}</span>${+ms>=0?`<span class="e">${esc(ecart(ms))}</span>`:""}</div>`;
  html=`<h3>${esc(title)}</h3>${artImg(d.status==="draw"?"vide":win?"gagne":"perdu","st-char",`<div class="st-emo" aria-hidden="true">${d.status==="draw"?"🤝":win?"🏆":"⌛"}</div>`)}
   <div class="st-vs">${pl(d.mine,win,"Toi")}<span class="st-x">VS</span>${pl(d.his,!win,esc(d.name))}</div><p>${line}</p>`;}
 else{const t=d.status==="declined"?`${esc(d.name)} a refusé ton défi. Tes ${esc(d.stake)} 🍌 te sont rendues.`
   :d.me_a?`${esc(d.name)} n'a pas relevé le défi à temps. Tes ${esc(d.stake)} 🍌 te sont rendues.`:`Le défi de ${esc(d.name)} a expiré.`;
  html=`<h3>Duel annulé</h3>${artImg("vide","st-char",`<div class="st-emo" aria-hidden="true">↩️</div>`)}<p>${t}</p>`;}
 const canRev=d.status==="done"&&!win&&+d.revUntil>nowS(),st=2*d.stake;
 o.innerHTML=`<div class="st-card">${html}${canRev?`<button type="button" class="st-big" id="stRv"${st>bananas()?" disabled":""}>${st>bananas()?`Revanche : il te faut ${esc(st)} 🍌`:`🔁 Revanche quitte ou double · ${esc(st)} 🍌`}</button>`:""}
  <button type="button" class="${canRev?"st-lite":"st-big"}" id="stOk">${canRev?"Non merci":"Continuer"}</button></div>`;
 root.appendChild(o);
 if(fin)vib(win?[40,60,40]:80);
 const ok=o.querySelector("#stOk"),rvb=o.querySelector("#stRv");(rvb&&!rvb.disabled?rvb:ok).focus({preventScroll:true});
 const done=then=>{o.remove();rpc("mf_stop_seen",{p_id:d.id}).then(x=>{take(x);render();loadBoard(true);},()=>{S.results=(S.results||[]).filter(x=>x.id!==d.id);render();}).then(()=>{if(then)then();});};
 ok.addEventListener("click",()=>done());
 if(rvb)rvb.addEventListener("click",()=>done(()=>{if(!SD)sdOpen({kind:"rev",id:d.id,name:d.name,stake:st});}));}

/* ---------- actions ---------- */
async function refresh(){try{take(await rpc("mf_stop_status"));if(!SD)render();loadBoard();}catch(e){toast(errText(e));}schedule();}
function schedule(){clearTimeout(poll);if(!root||root.hidden)return;
 const waiting=(S&&S.live||[]).some(d=>!myTurn(d));poll=setTimeout(()=>{if(document.hidden||busy||(SD&&SD.phase!=="shot")){schedule();return;}refresh();},waiting?10000:30000);}
async function act(fn,args,msg){if(busy)return;busy=true;render();
 try{take(await rpc(fn,args));if(msg)toast(msg);}catch(e){toast(errText(e));try{take(await rpc("mf_stop_status"));}catch(_){}}
 busy=false;render();schedule();ping();loadBoard();}
let tt=0;function toast(m){if(!m||!root)return;const e=$(".st-toast");e.textContent=m;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),3500);}
function panel(o){if(!root)return;$("#stPanel").classList.toggle("open",o);$("#stTog").setAttribute("aria-expanded",String(o));}
async function adm(a,m){try{take(await rpc("mf_stop_admin",{p_action:a}));render();if(m)toast(m);}catch(e){toast(errText(e));}}

/* ---------- construction ---------- */
function css(){if(document.getElementById("stCSS"))return;const st=document.createElement("style");st.id="stCSS";st.textContent=CSS;document.head.appendChild(st);}
function build(){
 css();
 root=document.createElement("div");root.id="mfSTOP";root.hidden=true;root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Stop 10 secondes");
 root.innerHTML=`<div class="st-top"><button type="button" class="st-btn l" id="stTog" aria-controls="stPanel" aria-expanded="false" aria-label="Règles">?</button>
  <h2 style="margin:0;display:flex;justify-content:center;max-width:100%"><img class="st-logo" alt="Stop 10 secondes" hidden><span class="st-title">Stop 10 secondes ⏱️</span></h2>
  <div class="st-chips"><span class="st-chip">🍌 <b id="stBan">…</b></span><span class="st-chip">Duels lancés <b id="stDay">…</b></span></div>
  <button type="button" class="st-btn r" id="stClose" aria-label="Fermer">✕</button></div>
 <div class="st-main" id="stMain" aria-live="polite"><div class="st-box">Chargement…</div></div>
 <aside class="st-panel" id="stPanel" aria-label="Règles et réglages">
  <div class="st-ph"><h3>Règles</h3><button type="button" class="st-btn" style="position:static" id="stPanelX" aria-label="Fermer les règles">✕</button></div>
  <ul>
   <li>Défie un pote avec une <b>mise</b> (5, 10, 25 ou 50 🍌), bloquée tout de suite, et joue ta <b>manche</b> aussitôt.</li>
   <li>Décompte <b>3, 2, 1</b>, puis le chrono part, <b>caché</b> : touche l'écran quand tu penses que <b>10,00 s</b> sont passées.</li>
   <li>Ton pote reçoit une invitation (notification + bandeau). Il a <b>6 h</b> pour relever le défi (il mise autant que toi) ou refuser. Refus ou pas de réponse : ta mise t'est rendue.</li>
   <li>Le <b>plus proche de 10,00 s</b> (au centième, en avance ou en retard) gagne et <b>rafle les deux mises</b>. Les temps restent secrets jusqu'à la fin.</li>
   <li>Même écart : <b>match nul</b>, chacun récupère sa mise. Rien au bout de 20 s : chrono arrêté à 20,00 s.</li>
   <li><b>Abandon</b> = duel perdu : quitter la manche une fois lancée (appli fermée ou mise en arrière-plan).</li>
   <li><b>3 duels lancés par jour</b>, un seul à la fois entre deux mêmes potes. Relever un défi ne compte pas.</li>
   <li><b>Revanche quitte ou double</b> 🔁 : tu as perdu ? Pendant <b>1 h</b>, redemande le duel au gagnant pour <b>le double de la mise</b>. Elle ne compte pas dans tes 3 duels du jour. <b>Une seule revanche</b> par duel.</li>
   <li>Le <b>1er du classement</b> porte le badge <b>⏱️ Maître du temps</b>.</li>
   <li>Le point vert 🟢 : ce pote a l'appli ouverte en ce moment. Les notifications suivent le réglage « enchères ».</li>
  </ul>
  <div id="stAdm" hidden><h3>Réglages admin</h3><p id="stState"></p>
   <div class="st-btns"><button type="button" id="stOpen"></button></div>
   <div class="st-btns"><button type="button" id="stExp">Faire expirer mes invitations</button><button type="button" id="stAdd">+50 🍌</button></div>
   <p>« Faire expirer » applique tout de suite la règle des 6 h à tes invitations en cours (pour tester : mise rendue).</p></div>
 </aside>
 <div class="st-toast" role="status"></div>`;
 document.body.appendChild(root);
 preload();
 if(ARTOK.fond){root.style.setProperty("--st-fond",`url(${ARTOK.fond})`);root.classList.add("st-bg");}
 if(ARTOK.logo){const lg=$(".st-logo");lg.src=ARTOK.logo;lg.hidden=false;$(".st-title").hidden=true;}
 $("#stAdm").hidden=!ADMIN;
 root.addEventListener("keydown",e=>{if(e.key!=="Escape")return;if(SD||$(".st-ov"))return;if($("#stPanel").classList.contains("open"))panel(false);else close();});
 $("#stClose").addEventListener("click",close);
 $("#stTog").addEventListener("click",()=>panel(!$("#stPanel").classList.contains("open")));
 $("#stPanelX").addEventListener("click",()=>{panel(false);$("#stTog").focus({preventScroll:true});});
 $("#stOpen").addEventListener("click",()=>adm(S&&S.open?"close":"open",S&&S.open?"Stop 10 secondes est de nouveau caché.":"Stop 10 secondes est ouvert à tous."));
 $("#stExp").addEventListener("click",()=>adm("expire","Délais appliqués."));
 $("#stAdd").addEventListener("click",()=>adm("bananas","+50 🍌 sur ton compte."));
 $("#stMain").addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled||busy||SD)return;const D=b.dataset;
  if(D.to){pick.to=pick.to===D.to?null:D.to;render();}
  else if(D.st){pick.stake=+D.st;render();}
  else if(b.id==="stGo"){const f=(S.friends||[]).find(x=>x.uid===pick.to);if(f&&pick.stake)sdOpen({kind:"dare",to:f.uid,name:f.name,stake:pick.stake});}
  else if(D.rev){const d=(S.revs||[]).find(x=>x.id===+D.rev);if(d)sdOpen({kind:"rev",id:d.id,name:d.name,stake:2*d.stake});}
  else if(D.acc){const d=(S.live||[]).find(x=>x.id===+D.acc);if(d)sdOpen({kind:"accept",id:d.id,name:d.name,stake:d.stake});}
  else if(D.no){const d=(S.live||[]).find(x=>x.id===+D.no);if(d&&window.confirm(`Refuser le défi de ${d.name} ?`))act("mf_stop_decline",{p_id:+D.no},"Duel refusé.");}
  else if(D.row){openRow=openRow===D.row?null:D.row;render();}
  else if(D.dare){pick.to=D.dare;openRow=null;render();const g=root.querySelector(`[data-to="${window.CSS&&window.CSS.escape?window.CSS.escape(D.dare):D.dare}"]`);if(g)g.scrollIntoView({block:"center",behavior:"smooth"});toast("Choisis ta mise !");}});
 setInterval(()=>{if(root&&!root.hidden&&S&&!busy&&!SD&&!$(".st-ov"))render();},30000);
}

/* ---------- ouvrir / fermer ---------- */
let opener=null,prevOverflow="";
async function open(){
 if(!root)build();if(!root.hidden)return;
 hideBanner();
 root.hidden=false;opener=document.activeElement;prevOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
 if(S)render();$("#stClose").focus({preventScroll:true});
 await refresh();
}
function close(){if(SD&&SD.phase!=="intro"&&SD.phase!=="shot")return;if(SD)sdClose();panel(false);clearTimeout(poll);const o=$(".st-ov");if(o)o.remove();root.hidden=true;document.body.style.overflow=prevOverflow;if(opener&&opener.focus)opener.focus();ping();}

/* ---------- bandeau d'invitation (partout dans l'appli) ---------- */
const INV_KEY="mf-stop-inv";
const shownInv=()=>{try{return JSON.parse(localStorage.getItem(INV_KEY)||"[]");}catch(e){return [];}};
let banEl=null,banT=0;
function hideBanner(){if(banEl){banEl.classList.remove("on");clearTimeout(banT);}}
function banner(inv){
 css();
 if(!banEl){banEl=document.createElement("div");banEl.className="st-ban";banEl.setAttribute("role","alert");document.body.appendChild(banEl);}
 banEl.innerHTML=`<span class="i" aria-hidden="true">${inv.rev?artImg("revanche","","🩹"):artImg("defi","","⏱️")}</span><p>${inv.rev?`<b>${REVT}</b><br>Stop 10 secondes · ${esc(inv.name)} · ${esc(inv.stake)} 🍌`:`<b>${esc(inv.name)}</b> te défie à Stop 10 secondes pour <b>${esc(inv.stake)} 🍌</b> !`}<br><small>Réponds avant ${esc(dur(+inv.dueAt-nowS()))}</small></p>
  <button type="button" class="go">Voir</button><button type="button" class="x" aria-label="Plus tard">✕</button>`;
 banEl.querySelector(".go").onclick=()=>{hideBanner();open();};
 banEl.querySelector(".x").onclick=hideBanner;
 requestAnimationFrame(()=>banEl.classList.add("on"));
 clearTimeout(banT);banT=setTimeout(hideBanner,15000);vib([30,40,30]);}
let pingT=0,pinging=false,again=false,lastSig="",REG=false;
async function ping(){clearTimeout(pingT);
 if(pinging){again=true;return;}
 if(document.visibilityState==="visible"){pinging=true;
  try{PING=await rpc("mf_stop_ping");
   if(PING&&PING.open!==false&&!REG)reg();
   if(REG&&PING&&PING.open!==false){
    const seen=shownInv(),fresh=(PING.invites||[]).filter(x=>!seen.includes(x.id));
    if(fresh.length&&(!root||root.hidden)&&!document.querySelector(".du-ban.on,.dg-ban.on"))banner(fresh[fresh.length-1]);
    if(fresh.length){try{localStorage.setItem(INV_KEY,JSON.stringify(seen.concat(fresh.map(x=>x.id)).slice(-50)));}catch(e){}}
    const sig=JSON.stringify([(PING.invites||[]).map(x=>x.id),PING.results,PING.revs]);
    if(sig!==lastSig){lastSig=sig;try{window.MF_CASINO&&window.MF_CASINO.refreshGame("stop");}catch(e){}}}}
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
 let can=ADMIN;if(!can){try{can=!!(await rpc("mf_stop_open"));}catch(e){}}
 setTimeout(ping,5000);   // après ceux du Duel et de La Dégaine
 if(can)reg();
}
function reg(){
 if(REG||!window.MF_CASINO)return;REG=true;
 setTimeout(preload,3500);
 window.MF_CASINO.add({id:"stop",name:"Stop 10 secondes",order:19,root:"mfSTOP",open,
  icon:`<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="14" r="7.5"/><path d="M12 14V10M10 2.5h4M12 2.5v4M18.5 6.5l1.5-1.5"/></svg>`,
  status:async()=>{const P=PING||await rpc("mf_stop_ping").then(x=>(PING=x),()=>null);if(!P||P.open===false)return null;
   const inv=(P.invites||[]).length,res=+P.results||0;
   if(inv)return {line:inv>1?`${inv} potes te défient !`:P.invites[0].rev?`${P.invites[0].name} demande sa revanche (${P.invites[0].stake} 🍌) !`:`${P.invites[0].name} te défie pour ${P.invites[0].stake} 🍌 !`,pre:"Réponds avant ",in:Math.min(...P.invites.map(x=>+x.dueAt))-nowS(),hot:true};
   if(res)return {line:"Résultat de duel à voir !",hot:true};
   if(+P.revs)return {line:"Revanche quitte ou double possible !",hot:true};
   return {line:"Arrête le chrono caché pile à 10,00 s",hot:false};}});
 if(location.hash==="#stop"){try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}open();}
}
window.MF_STOP={open};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
