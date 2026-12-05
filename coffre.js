/* Monkey Family — Le Coffre du Temple (récompense de connexion quotidienne)
   Serveur : supabase-coffre-temple.sql (mf_chest_status, mf_chest_claim, mf_chest_admin).
   Chaque jour, 3 coffres du même niveau : on en ouvre un. Le niveau suit les jours de connexion d'affilée :
   1er jour bois, puis fer, bronze, argent, or, platine, diamant (7e jour) ; ensuite un nouveau tour repart du bois.
   Un jour raté = retour au bois. La fenêtre s'ouvre d'elle-même au premier lancement
   du jour quand un coffre attend ; l'icône coffre (colonne de droite) permet d'y revenir. */
(function(){
  const $=id=>document.getElementById(id);
  const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TIERS={
    1:{name:"Coffre en bois",short:"bois",body:"#9a6232",dark:"#5a3415",band:"#3f2a1a",metal:"#d2ab6e",glow:"#ffd98a"},
    2:{name:"Coffre de fer",short:"fer",body:"#8a929c",dark:"#474e57",band:"#3a3f46",metal:"#e2e7ec",glow:"#e9f1ff"},
    3:{name:"Coffre de bronze",short:"bronze",body:"#bb7638",dark:"#6b3a13",band:"#8a5121",metal:"#f3bd82",glow:"#ffc98a"},
    4:{name:"Coffre d'argent",short:"argent",body:"#d3dae3",dark:"#7f8a99",band:"#a2adbb",metal:"#ffffff",glow:"#f2f8ff"},
    5:{name:"Coffre d'or",short:"or",body:"#f2c23a",dark:"#9c6a08",band:"#c98f14",metal:"#fff3b8",glow:"#ffe066"},
    6:{name:"Coffre en platine",short:"platine",body:"#e9eef4",dark:"#6a7a8e",band:"#3e4b5e",metal:"#bfe6ff",glow:"#e3f6ff"},
    7:{name:"Coffre en diamant",short:"diamant",body:"#8fe3ff",dark:"#1d6aa3",band:"#26507e",metal:"#f0fdff",glow:"#a8f3ff"}};
    const BAN="packs/avent/bananes.webp";
  const packImg=()=>{try{return window.MF_PACK_IMG();}catch(e){return "packs/hiver-front.webp";}};

  /* ---------- styles ---------- */
  const css=document.createElement("style");
  css.textContent=`
.socialbtn.cofbtn{padding:0;overflow:visible}
.cofbtn svg,.cofbtn img{width:36px;height:34px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
.cofbtn img,.cwd img{object-fit:cover;object-position:50% 88%}
.cofbtn .cofdot{position:absolute;top:-2px;right:-2px;width:14px;height:14px;border-radius:50%;background:#ff4b45;border:2px solid #fff;animation:advping 1.8s ease-out infinite}
.cofbtn[hidden],.cofdot[hidden]{display:none!important}
.cof{position:fixed;inset:0;z-index:150;overflow-y:auto;overscroll-behavior:contain;color:#f3efe2;font-family:Barlow,var(--ui),sans-serif;
  background:radial-gradient(ellipse at 50% 30%,rgba(255,196,80,.16),transparent 60%),linear-gradient(180deg,#1c2a1d 0%,#22311f 40%,#141c12 100%)}
.cof::before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.25;
  background:repeating-linear-gradient(0deg,transparent 0 46px,rgba(0,0,0,.35) 46px 48px),repeating-linear-gradient(90deg,transparent 0 94px,rgba(0,0,0,.3) 94px 96px)}
.cof[hidden]{display:none}
.cof.bg{background:linear-gradient(180deg,rgba(10,14,8,.45) 0%,rgba(10,14,8,.35) 30%,rgba(8,10,6,.7) 60%,rgba(6,8,4,.92) 100%),url(packs/coffre-fond.webp) center top/cover no-repeat,#141c12}
.cof.bg::before{display:none}
.cofh img{display:block;width:min(100%,440px);height:auto;margin:0 auto;filter:drop-shadow(0 8px 14px rgba(0,0,0,.55))}
.cofh.ti{font-size:0;margin:0 0 2px}
body:has(.cof:not([hidden])) .socialbtn,body:has(.cof:not([hidden])) .tabbar{display:none}
.cofwrap{position:relative;max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 16px) 14px calc(env(safe-area-inset-bottom,0px) + 28px);text-align:center}
.cofx{position:fixed;top:max(12px,env(safe-area-inset-top,0px));right:max(12px,env(safe-area-inset-right,0px));z-index:3;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:rgba(16,24,14,.75);color:#fff;font-size:18px;cursor:pointer}
.cofkick{margin:6px 0 0;padding:0 50px;line-height:1.3!important;font:700 13px/1 "Barlow Condensed",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#ffe3a0;text-shadow:0 1px 2px #000,0 0 10px rgba(0,0,0,.8)}
.cofh{margin:6px 0 4px;font:400 clamp(28px,8vw,40px)/1.05 "Titan One",cursive;color:#ffe08a;text-shadow:0 3px 0 #6b4a12,0 8px 18px rgba(0,0,0,.5)}
.cofsub{margin:0 0 14px;color:#fff6e0;font-weight:700;text-shadow:0 1px 3px #000,0 0 12px rgba(0,0,0,.85)}
.cofweek{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:0 0 18px;padding:10px 8px;border-radius:16px;background:rgba(0,0,0,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.cwd{display:grid;justify-items:center;gap:3px;font:700 12px/1 "Barlow Condensed",sans-serif;letter-spacing:.05em;color:#bfb79c;position:relative}
.cwd svg,.cwd img{width:min(40px,100%);height:34px}
.cwd small{font:600 11px/1 Barlow,sans-serif;color:#9d977f;letter-spacing:0}
.cwd.future svg,.cwd.future img{opacity:.45;filter:grayscale(.3)}
.cwd.today{color:#ffe08a}.cwd.today small{color:#ffe08a}
.cwd.today::before{content:"";position:absolute;inset:-6px -2px;border-radius:12px;box-shadow:0 0 0 2px #ffd447,0 0 16px rgba(255,212,71,.45)}
.cwd .mk{position:absolute;top:12px;font:800 15px/1 Barlow,sans-serif;text-shadow:0 1px 2px #000}
.cwd.done .mk{color:#7ee2a8}.cwd.missed .mk{color:#ff7b6b}
.cofrow{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:end;margin:0 0 6px;min-height:200px}
.cch{position:relative;border:0;background:transparent;padding:104px 0 0;cursor:pointer;color:inherit;font:inherit;-webkit-tap-highlight-color:transparent}
.cch:disabled{cursor:default}
.cch.im{padding-top:84px}
.cch .cimg{position:relative;display:block;width:100%;aspect-ratio:1;filter:drop-shadow(0 10px 10px rgba(0,0,0,.5))}
.cch .cimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transition:opacity .22s}
.cch .cimg .c1{opacity:0}
.cch.open .cimg .c0{opacity:0}.cch.open .cimg .c1{opacity:1}
.cch.open.mine .cimg{filter:drop-shadow(0 0 16px rgba(255,214,90,.75)) drop-shadow(0 10px 10px rgba(0,0,0,.5))}
.cch.opening .cimg{animation:cofpop .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes cofpop{40%{transform:scale(1.1) translateY(-6px)}}
.cch svg{width:100%;height:auto;overflow:visible;filter:drop-shadow(0 10px 10px rgba(0,0,0,.5))}
.cch .lid{transform-box:fill-box;transform-origin:85% 100%;transition:transform .5s cubic-bezier(.3,1.6,.5,1)}
.cch .shine{opacity:0;transition:opacity .4s}
.cch.open .lid{transform:translate(4px,-22px) rotate(-16deg)}
.cch.open .shine{opacity:1}
.cofrow.pick .cch:not(:disabled){animation:cofwig 3.4s ease-in-out infinite}
.cofrow.pick .cch:nth-child(2){animation-delay:.25s}.cofrow.pick .cch:nth-child(3){animation-delay:.5s}
@keyframes cofwig{0%,78%,100%{rotate:0deg}82%{rotate:-4deg}86%{rotate:4deg}90%{rotate:-3deg}94%{rotate:2deg}}
.cch:focus-visible{outline:3px solid #ffd447;outline-offset:4px;border-radius:12px}
.cch .prz{position:absolute;left:50%;top:0;translate:-50% 0;display:grid;justify-items:center;gap:4px;opacity:0;transform:translateY(40px) scale(.5);transition:opacity .3s .15s,transform .6s .15s cubic-bezier(.3,1.6,.5,1);pointer-events:none;width:100%}
.cch.open .prz{opacity:1;transform:none}
.cch .prz img{height:58px;width:auto;max-width:90%;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
.cch .prz b{font:800 13px/1.1 Barlow,sans-serif;color:#fff;text-shadow:0 1px 3px #000;max-width:100%}
.cch.other{opacity:.55;filter:saturate(.6)}
.cch.mine .prz b{color:#ffe08a}
.cch.mine::after{content:"Ton choix";position:absolute;left:50%;bottom:-18px;translate:-50% 0;font:700 12px/1 "Barlow Condensed",sans-serif;letter-spacing:.06em;color:#ffe08a;white-space:nowrap}
.coflots{margin:22px 0 4px;color:#efe6c8;font-size:14px;text-shadow:0 1px 3px #000}
.coflots b{color:#fff}
.cofnote{margin:8px 4px 0;color:#c9c1a6;font-size:14px;min-height:1.3em}
.cofguide{display:flex;align-items:flex-end;gap:6px;max-width:460px;margin:14px auto 0}
.cofguide img{width:86px;height:auto;flex:none;filter:drop-shadow(0 6px 8px rgba(0,0,0,.5))}
.cofguide img[hidden]{display:none}
.cofguide .cofnote{position:relative;flex:1;margin:0 0 18px;padding:10px 12px;border-radius:14px;background:rgba(255,246,222,.95);color:#3b2a12;font-weight:600;text-align:left;box-shadow:0 6px 16px rgba(0,0,0,.35)}
.cofguide img:not([hidden])+.cofnote::before{content:"";position:absolute;left:-8px;bottom:14px;border:8px solid transparent;border-right-color:rgba(255,246,222,.95);border-left:0}
@media (max-height:600px){.cofguide img{display:none}}
.cofbtnok{appearance:none;border:0;border-radius:14px;padding:13px 26px;margin-top:14px;font:700 17px Barlow,sans-serif;cursor:pointer;min-height:48px;background:#ffd447;color:#2e1d00;box-shadow:0 6px 0 #b8860b}
.cofbtnok[hidden]{display:none}
.cofadm{margin:22px auto 0;padding:10px;border-radius:12px;border:1px dashed rgba(255,255,255,.3);display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;font-size:13px;color:#ddd}
.cofadm button,.cofadm select{font:600 13px Barlow,sans-serif;padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.3);background:rgba(0,0,0,.35);color:#fff;cursor:pointer}
.cofadm[hidden]{display:none}
.cwheel{display:block;width:54px;height:54px;border-radius:50%;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.6);animation:cofspin 3s linear infinite}
@keyframes cofspin{to{rotate:360deg}}
.cofrw{position:fixed;inset:0;z-index:5;display:grid;place-items:center;align-content:center;gap:16px;padding:20px;text-align:center;background:radial-gradient(circle at 50% 45%,rgba(34,64,104,.96),rgba(5,10,18,.98) 70%)}
.cofrw[hidden]{display:none}
.cofrw h3{margin:0;font:400 clamp(24px,7vw,44px)/1.05 "Titan One",cursive;color:#ffe08a;text-shadow:0 4px 0 #6b3f1d,0 0 24px rgba(0,0,0,.6);transform:rotate(-3deg)}
.cofrw .wh{position:relative;width:min(78vw,320px);aspect-ratio:1}
.cofrw .whD{position:absolute;inset:0;border-radius:50%;border:6px solid #fff;box-shadow:0 0 0 4px #1d6aa3,0 16px 40px rgba(0,0,0,.6);overflow:hidden}
.cofrw .whD img{position:absolute;left:50%;top:50%;height:34%;width:auto;filter:drop-shadow(0 3px 4px rgba(0,0,0,.5))}
.cofrw .whP{position:absolute;left:50%;top:-14px;translate:-50% 0;width:0;height:0;border-left:16px solid transparent;border-right:16px solid transparent;border-top:30px solid #fff;filter:drop-shadow(0 3px 3px rgba(0,0,0,.6));z-index:2}
.cofrw .bo{height:min(40svh,300px);width:auto;filter:drop-shadow(0 0 24px rgba(255,255,255,.5)) drop-shadow(0 12px 20px rgba(0,0,0,.6));animation:cofpack .8s cubic-bezier(.2,1.5,.4,1) both}
@keyframes cofpack{from{transform:scale(.2) rotate(-200deg);opacity:0}}
.cofrw p{margin:0;font-weight:700;font-size:17px;text-shadow:0 1px 3px #000;max-width:32ch}
@media (prefers-reduced-motion:reduce){.cwheel,.cofrw .bo{animation:none}}
@media (prefers-reduced-motion:reduce){.cofrow.pick .cch,.cofbtn .cofdot,.cch.opening .cimg{animation:none}.cch .lid,.cch .prz,.cch .cimg img{transition:none}}
`;
  document.head.appendChild(css);

  /* ---------- dessin d'un coffre ---------- */
  function chestSVG(t,mini){const T=TIERS[t]||TIERS[1],id="cg"+t+(mini?"m":"")+Math.random().toString(36).slice(2,6);
    const planks=t===1?`<path d="M12 64H108M12 80H108" stroke="${T.dark}" stroke-width="1.5" opacity=".6"/>`:"";
    const rivets=t===2?[22,32,88,98].map(x=>`<circle cx="${x+5-5}" cy="58" r="1.8" fill="${T.metal}"/><circle cx="${x}" cy="90" r="1.8" fill="${T.metal}"/>`).join(""):"";
    const facets=t===7?`<path d="M14 52L32 52L24 98ZM46 72L60 98L74 72ZM88 52L106 52L96 98ZM16 30L40 18L34 42ZM104 30L80 18L86 42Z" fill="#fff" opacity=".28"/>`:t===6?`<path d="M14 54H106" stroke="#fff" stroke-width="2" opacity=".6"/>`:"";
    const sparkle=t>=4?`<g fill="#fff" opacity=".85"><path d="M100 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M18 40l1.4 3.4 3.4 1.4-3.4 1.4L18 49.6l-1.4-3.4-3.4-1.4 3.4-1.4z"/></g>`:"";
    return `<svg viewBox="0 0 120 106" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.body}"/><stop offset="1" stop-color="${T.dark}"/></linearGradient>
      <radialGradient id="${id}s"><stop offset="0" stop-color="${T.glow}" stop-opacity=".95"/><stop offset="1" stop-color="${T.glow}" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="60" cy="101" rx="50" ry="5" fill="#000" opacity=".35"/>
      <ellipse class="shine" cx="60" cy="40" rx="58" ry="40" fill="url(#${id}s)"/>
      <rect x="10" y="48" width="100" height="52" rx="6" fill="url(#${id})" stroke="${T.dark}" stroke-width="2"/>
      ${planks}${facets}
      <rect x="22" y="48" width="10" height="52" fill="${T.band}"/><rect x="88" y="48" width="10" height="52" fill="${T.band}"/>${rivets}
      <rect x="49" y="46" width="22" height="24" rx="4" fill="${T.metal}" stroke="${T.dark}" stroke-width="1.5"/>
      <path d="M60 53a3 3 0 0 1 1.6 5.5L63 64h-6l1.4-5.5A3 3 0 0 1 60 53z" fill="${T.dark}"/>
      <g class="lid">
        <path d="M10 50V34Q10 14 60 14T110 34V50Z" fill="url(#${id})" stroke="${T.dark}" stroke-width="2"/>
        <path d="M22 50V24.5Q26 18.5 32 17.5V50ZM88 17.5Q94 18.5 98 24.5V50H88Z" fill="${T.band}"/>
        <rect x="10" y="44" width="100" height="6" fill="${T.dark}" opacity=".35"/>
      </g>${sparkle}</svg>`;}

  /* ---------- images de Kévin (packs/coffre-*.webp) ; tant qu'une image manque, le dessin SVG la remplace ---------- */
  const P="packs/",SHUT=new Set(),OPEN=new Set();let imgsAsked=false,TITLE_OK=false;
  function load(src){return new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth>0);i.onerror=()=>r(false);i.src=src;});}
  function preload(){if(imgsAsked)return;imgsAsked=true;
    const again=()=>{if(!root.hidden&&!busy&&ST)render();};
    for(let t=1;t<=7;t++){load(`${P}coffre-${t}.webp`).then(ok=>{if(!ok)return;SHUT.add(t);if(t===5)btnIcon();
        load(`${P}coffre-${t}-ouvert.webp`).then(o=>{if(o){OPEN.add(t);again();}});});}
    load(P+"coffre-titre.webp").then(ok=>{TITLE_OK=ok;if(ok){const h=$("cofH");h.classList.add("ti");h.innerHTML=`<img src="${P}coffre-titre.webp" alt="Le Coffre du Temple">`;}});
    load(P+"coffre-fond.webp").then(ok=>{if(ok)root.classList.add("bg");});
    load(P+"coffre-singe.webp").then(ok=>{if(ok){const g=$("cofSinge");g.src=P+"coffre-singe.webp";g.hidden=false;}});}
  const miniArt=t=>SHUT.has(t)?`<img src="${P}coffre-${t}.webp" alt="">`:chestSVG(t,true);
  const bigArt=t=>SHUT.has(t)&&OPEN.has(t)?`<span class="cimg"><img class="c0" src="${P}coffre-${t}.webp" alt=""><img class="c1" src="${P}coffre-${t}-ouvert.webp" alt=""></span>`:chestSVG(t);
  function btnIcon(){const s=btn.querySelector("svg");if(s)s.outerHTML=`<img src="${P}coffre-5.webp" alt="">`;}

  /* ---------- page ---------- */
  const btn=document.createElement("button");btn.type="button";btn.className="socialbtn gearbtn cofbtn";btn.id="cofBtn";btn.hidden=true;
  btn.setAttribute("aria-label","Coffre du Temple");btn.innerHTML=chestSVG(5,true)+`<span class="cofdot" id="cofDot" hidden></span>`;
  const root=document.createElement("div");root.id="coffre";root.className="cof";root.hidden=true;
  root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Coffre du Temple");
  root.innerHTML=`<button type="button" class="cofx" id="cofClose" aria-label="Fermer le coffre">✕</button>
    <div class="cofwrap">
      <h2 class="cofh" id="cofH">Le Coffre du Temple</h2>
      <p class="cofkick" id="cofKick"></p>
      <p class="cofsub" id="cofSub"></p>
      <div class="cofweek" id="cofWeek"></div>
      <div class="cofrow" id="cofRow"></div>
      <p class="coflots" id="cofLots"></p>
      <div class="cofguide"><img id="cofSinge" alt="" hidden><p class="cofnote" id="cofNote" aria-live="polite"></p></div>
      <button type="button" class="cofbtnok" id="cofOk" hidden>Super !</button>
      <div class="cofadm" id="cofAdm" hidden></div>
    </div>
    <div class="cofrw" id="cofRw" hidden><h3 id="cofRwT">ROULETTE DES BOOSTERS !</h3>
      <div class="wh" id="cofRwW"><span class="whP"></span><div class="whD" id="cofRwD"></div></div>
      <img class="bo" id="cofRwB" alt="" hidden><p id="cofRwS" hidden></p><button type="button" class="cofbtnok" id="cofRwOk" hidden>Super !</button></div>`;
  function mount(){document.body.appendChild(btn);document.body.appendChild(root);}
  if(document.body)mount();else document.addEventListener("DOMContentLoaded",mount);

  let ST=null,busy=false,autoTried=false;
  /* roulette des boosters de rareté : mêmes cases, couleurs et images que celle du Plinko Banana */
  const RAR={"Légendaire":{s:"legendaire",c:"#ffc21a"},"Mythique":{s:"mythique",c:"#e8352b"},"Secret":{s:"secret",c:"#ff8a1f"},"Originel":{s:"originel",c:"#a55bff"}};
  const RLIST=Object.keys(RAR),rimg=r=>`packs/r-${(RAR[r]||RAR.Originel).s}-front.webp`;
  const wheelBg="conic-gradient("+RLIST.map((r,i)=>`${RAR[r].c} ${i*25}% ${(i+1)*25}%`).join(",")+")";
  const label=p=>!p?"":p[0]==="ban"?`${p[1]} bananes`:p[0]==="pack"?(p[1]>1?`${p[1]} boosters`:"1 booster"):p[1]?`1 booster ${p[1]}`:"la roulette des boosters de rareté";
  const short=p=>!p?"":p[0]==="ban"?`${p[1]} 🍌`:p[0]==="pack"?(p[1]>1?`${p[1]} boosters`:"1 booster"):p[1]?`Booster ${p[1]}`:"Roulette rareté";
  const prizeArt=p=>!p?"":p[0]==="ban"?`<img src="${BAN}" alt="">`:p[0]==="pack"?`<img src="${packImg()}" alt="">`:p[1]?`<img src="${rimg(p[1])}" alt="">`:`<span class="cwheel" style="background:${wheelBg}"></span>`;
  const pending=()=>!!(ST&&ST.active&&!ST.claimed);
  const nextName=t=>TIERS[Math.min(7,t+1)].name.toLowerCase();

  function renderWeek(){const w=ST.track||[];
    $("cofWeek").innerHTML=w.map(x=>`<div class="cwd ${x.s}">J${x.t}${miniArt(x.t)}<span class="mk">${x.s==="done"?"✓":""}</span><small>${TIERS[x.t].short}</small></div>`).join("");}
  function render(){if(!ST)return;const t=+ST.tier||1,T=TIERS[t],c=ST.claimed;
    const sk=+ST.streak||0;
    $("cofKick").textContent=`${ST.catchup&&/^\d{4}-\d\d-\d\d$/.test(ST.day)?`Rattrapage du ${ST.day.slice(8,10)}/${ST.day.slice(5,7)} · `:""}Jour ${t} · ${T.name}${sk>=7?` · Série de ${sk+(c?0:1)} jours`:""}`;
    $("cofSub").textContent=c?"Coffre du jour ouvert !":"Choisis un coffre : un seul s'ouvre aujourd'hui.";
    renderWeek();
    const row=$("cofRow");row.className="cofrow"+(c?"":" pick");const bigOk=SHUT.has(t)&&OPEN.has(t);
    row.innerHTML=[0,1,2].map(i=>{const p=c&&c.lots?c.lots[i]:null;
      return `<button type="button" class="cch${bigOk?" im":""}${c?" open "+(i===c.slot?"mine":"other"):""}" data-i="${i}" ${c?"disabled":""} aria-label="${c?(i===c.slot?"Ton coffre : ":"Contenait : ")+label(p):"Ouvrir le coffre "+(i+1)}">
        <span class="prz">${p?prizeArt(p)+`<b>${short(p)}</b>`:""}</span>${bigArt(t)}</button>`;}).join("");
    const lots=(ST.lots||[]).map(p=>`<b>${short(p)}</b>`).join(" · ");
    $("cofLots").innerHTML=c?"":`Dans ces coffres : ${lots}`;
    $("cofNote").textContent=c?(t>=7?"Tour complet ! Reviens demain : un nouveau tour commence avec un coffre en bois.":`Reviens demain pour un ${nextName(t)} ! Si tu rates un jour, tu repars du bois.`)
      :"Chaque jour de connexion d'affilée fait monter le coffre : bois, fer, bronze, argent, or, platine, puis diamant le 7e jour. Un jour raté, et tu repars du bois.";
    $("cofOk").hidden=!c;
    renderAdmin();}
  function renderAdmin(){const a=$("cofAdm");if(!ST||!ST.admin){a.hidden=true;return;}a.hidden=false;
    a.innerHTML=`<span>Admin :</span><button type="button" data-a="${ST.open?"close":"open"}">${ST.open?"✓ Ouvert aux joueurs":"✗ Caché aux joueurs"}</button>
      <button type="button" data-a="reset">Rejouer aujourd'hui</button>
      <select aria-label="Niveau imposé (admin)"><option value="0">Niveau : normal</option>${[1,2,3,4,5,6,7].map(n=>`<option value="${n}" ${+ST.force===n?"selected":""}>${TIERS[n].name}</option>`).join("")}</select>`;}
  $("cofAdm")||0;
  root.addEventListener("click",async e=>{const b=e.target.closest(".cofadm button");if(!b)return;
    try{ST=await window.MF_RPC("mf_chest_admin",{p_action:b.dataset.a});render();badge();}catch(err){$("cofNote").textContent="Réglage impossible : "+(err&&err.message||err);}});
  root.addEventListener("change",async e=>{if(!e.target.matches(".cofadm select"))return;
    try{ST=await window.MF_RPC("mf_chest_admin",{p_action:"force",p_n:+e.target.value});render();badge();}catch(err){$("cofNote").textContent="Réglage impossible.";}});

  function burst(el){if(reduce)return;const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height*.55,cols=["#ffd447","#ffffff","#ffb347","#7ee2a8","#fff3b8"];
    for(let i=0;i<30;i++){const s=document.createElement("span");s.className="advspark";s.style.setProperty("--sc",cols[i%5]);s.style.left=cx+"px";s.style.top=cy+"px";document.body.appendChild(s);
      const a=Math.random()*Math.PI*2,d=60+Math.random()*130;
      s.animate([{transform:"translate(-50%,-50%) scale(1)",opacity:1},{transform:`translate(calc(-50% + ${Math.cos(a)*d}px),calc(-50% + ${Math.sin(a)*d}px)) scale(.2)`,opacity:0}],{duration:700+Math.random()*500,easing:"cubic-bezier(.2,.8,.3,1)"}).onfinish=()=>s.remove();}}

  /* la rareté vient du serveur : la roue tourne 5 tours puis s'arrête dessus, puis le booster gagné apparaît */
  function roulette(rar){return new Promise(done=>{const o=$("cofRw"),D=$("cofRwD"),T=$("cofRwT"),B=$("cofRwB"),S=$("cofRwS"),ok=$("cofRwOk");
    if(!RAR[rar])rar="Originel";
    T.textContent="ROULETTE DES BOOSTERS\u00a0!";T.style.color="";$("cofRwW").hidden=false;B.hidden=S.hidden=ok.hidden=true;
    D.style.background=wheelBg;D.innerHTML=RLIST.map((r,i)=>`<img src="${rimg(r)}" alt="${r}" style="transform:translate(-50%,-50%) rotate(${(i+.5)*90}deg) translateY(-92%)">`).join("");
    D.style.transform="rotate(0deg)";o.hidden=false;
    const k=RLIST.indexOf(rar),end=360*5+(360-(k+.5)*90)+(Math.random()-.5)*54,dur=reduce?900:4600,t0=performance.now();
    const f=now=>{const t=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-t,3.2);D.style.transform=`rotate(${end*e}deg)`;
      if(t<1)return requestAnimationFrame(f);
      setTimeout(()=>{$("cofRwW").hidden=true;B.src=rimg(rar);B.alt="Booster "+rar;B.hidden=false;
        T.textContent=`BOOSTER ${rar.toUpperCase()}\u00a0!`;T.style.color=RAR[rar].c;
        S.textContent=`La roulette a parlé ! 1 carte ${rar} t'attend dans l'onglet Booster 🐒`;S.hidden=false;ok.hidden=false;ok.focus();burst(B);
        ok.onclick=()=>{o.hidden=true;ok.onclick=null;done();};},500);};
    requestAnimationFrame(f);});}
  async function pick(i,el){if(busy||!pending())return;busy=true;
    const row=$("cofRow");row.classList.remove("pick");row.querySelectorAll(".cch").forEach(b=>b.disabled=true);
    if(!reduce)await el.animate([{rotate:"0deg"},{rotate:"-6deg"},{rotate:"6deg"},{rotate:"-4deg"},{rotate:"0deg"}],{duration:450}).finished.catch(()=>{});
    let res;
    try{res=await window.MF_RPC("mf_chest_claim",{p_slot:i});}
    catch(e){busy=false;const m=String(e&&e.message||e);render();
      $("cofNote").textContent=/already/.test(m)?"Tu as déjà ouvert le coffre du jour.":/closed/.test(m)?"Le Coffre du Temple est fermé pour le moment.":"Connexion impossible : réessaie dans un instant.";
      if(/already|closed/.test(m))refresh();return;}  // coupure réseau : on garde le message et les coffres restent cliquables
    try{window.MF_APPLY&&window.MF_APPLY(res.state);}catch(e){}
    const p=res.prize,lots=res.lots||[];
    if(p[0]==="rwheel"){el.querySelector(".prz").innerHTML=prizeArt(["rwheel"])+`<b>Roulette !</b>`;el.classList.add("open","mine","opening");burst(el);
      await new Promise(r=>setTimeout(r,reduce?0:900));await roulette(p[1]);}
    el.querySelector(".prz").innerHTML=prizeArt(p)+`<b>${short(p)}</b>`;el.classList.add("open","mine","opening");burst(el);
    $("cofSub").textContent=`Tu gagnes ${label(p)} !`;
    $("cofNote").textContent=p[0]==="ban"?"Elles s'ajoutent à ta réserve tout de suite.":p[0]==="pack"?(p[1]>1?"Ils t'attendent dans ton stock de boosters.":"Il t'attend dans ton stock de boosters."):`Il t'attend dans l'onglet Booster : 1 carte ${p[1]} garantie !`;
    $("cofLots").innerHTML="";
    setTimeout(()=>{row.querySelectorAll(".cch").forEach((b,k)=>{if(k===i)return;b.querySelector(".prz").innerHTML=prizeArt(lots[k])+`<b>${short(lots[k])}</b>`;b.classList.add("open","other");});
      ST=res.status||ST;badge();$("cofOk").hidden=false;$("cofOk").focus();busy=false;},reduce?0:1100);}
  root.addEventListener("click",e=>{const c=e.target.closest(".cch");if(c&&!c.disabled)pick(+c.dataset.i,c);});

  /* ---------- icône (sous le dernier bouton rond de la colonne de droite, cadeau de l'Avent compris) ---------- */
  function badge(){const on=!!(ST&&ST.active);btn.hidden=!on;$("cofDot")&&($("cofDot").hidden=!pending());if(on)place();}
  function place(){if(btn.hidden)return;let low=0;
    document.querySelectorAll(".socialbtn").forEach(b=>{if(b===btn||b.hidden||!b.getClientRects().length)return;const r=b.getBoundingClientRect();if(r.left<innerWidth/2)return;low=Math.max(low,r.bottom);});
    const v=low?Math.round(low+10)+"px":"";if(v&&btn.style.top!==v)btn.style.top=v;}
  let pq=0;new MutationObserver(ms=>{if(ms.every(m=>m.target===btn||btn.contains(m.target)))return;if(!pq)pq=requestAnimationFrame(()=>{pq=0;place();});})
    .observe(document.documentElement,{childList:true,attributes:true,attributeFilter:["hidden","style"],subtree:true});
  addEventListener("resize",place);

  /* ---------- ouverture automatique : une fois par jour, au premier lancement, si un coffre attend ---------- */
  const busyElsewhere=()=>!!document.querySelector('[aria-modal="true"]:not([hidden]):not(#coffre),.giftpop:not([hidden])');
  function autoOpen(){if(autoTried||!pending())return;autoTried=true;let uid="";try{uid=localStorage.getItem("mf-uid")||"";}catch(e){}const k="mf-chest-auto"+(uid?":"+uid:"");let seen="";try{seen=localStorage.getItem(k)||"";}catch(e){}
    if(seen===ST.day)return;let n=0;
    (function tryOpen(){if(!pending())return;if(busyElsewhere()&&n++<30)return setTimeout(tryOpen,2000);if(busyElsewhere())return;
      try{localStorage.setItem(k,ST.day);}catch(e){}show();})();}

  async function refresh(){if(typeof window.MF_RPC!=="function")return;let s;
    try{s=await window.MF_RPC("mf_chest_status");}catch(e){return;}
    const newDay=ST&&s&&ST.day!==s.day;ST=s;if(newDay)autoTried=false;if(ST&&ST.active)preload();
    badge();if(!root.hidden&&!busy)render();setTimeout(autoOpen,1200);}
  function show(){if(!ST||!ST.active)return;render();root.hidden=false;root.scrollTop=0;$("cofClose").focus();}
  function hide(){root.hidden=true;try{btn.focus();}catch(e){}}
  document.addEventListener("click",e=>{if(e.target.closest("#cofBtn"))show();else if(e.target.closest("#cofClose,#cofOk")&&!busy)hide();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!root.hidden&&$("cofRw").hidden&&!busy)hide();});
  setInterval(()=>{if(!document.hidden)refresh();},10*60*1000);
  window.MF_CHEST={refresh,show,hide,status:()=>ST};
  /* la même roulette, utilisable ailleurs (calendrier de l'Avent) : elle passe au-dessus de tout le temps de tourner */
  window.MF_ROULETTE=async rar=>{const o=$("cofRw");if(!o)return;const home=o.parentNode;document.body.appendChild(o);o.style.zIndex="400";
    try{await roulette(rar);}finally{o.style.zIndex="";home.appendChild(o);}};
})();
