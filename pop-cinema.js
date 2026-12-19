/* Cinématiques Pop-Culture : présentation uniquement. Aucun RPC, aucun tirage. */
(function(root){
  "use strict";
  const BASE="packs/pop-cinema-v1/";
  const CLIPS=Object.freeze({
    levelup:{file:"super-rare",cue:52/30,duration:2.8,sounds:[[.1,"blip"],[.28,"blip"],[.46,"blip"],[.64,"blip"],[.82,"blip"],[1.35,"up"]]},
    succes:{file:"ultra-rare",cue:43/30,duration:3.6,sounds:[[.2,"ding"],[43/30,"chord"]]},
    arcade:{file:"epique",cue:65/30,duration:4.5,sounds:[[1.45,"coin"],[65/30,"up"]]},
    aura:{file:"legendaire",cue:5,duration:7,sounds:[[.1,"hum:5.2"],[.4,"power:1.3"],[1.9,"power:1.3"],[3.4,"power:1.6"],[5,"boom"]]},
    hyper:{file:"secrete",cue:4.8,duration:7.1,sounds:[[.6,"blip"],[1.2,"blip"],[1.8,"blip"],[2.4,"whoosh:1.6"],[4.8,"boom"],[5,"chord"]]},
    crystal:{file:"ultime-secrete",cue:10.5,duration:13,sounds:[[.6,"hum:2"],[4,"whoosh:1.6"],[8,"power:1.6"],[10.5,"boom"],[10.7,"chord"]]},
    booster:{file:"booster-v5-clean",cue:3,duration:3,sounds:[[.8,"tear"]]},
    boosterExit:{file:"booster-v5-exit",stillFile:"booster-v5-clean",cue:91/60,duration:91/60,offset:89/60,sounds:[]}
  });
  // Trajectoire à 60 fps du rendu V5, plaque factice retirée du MP4.
  const EXIT_TRACK=[
    [388,401],[383,419],[378,439],[373,460],[367,483],[361,507],[354,532],[348,558],[341,585],[334,613],
    [327,642],[319,672],[312,702],[304,733],[297,765],[289,797],[282,830],[274,834],[267,827],[260,820],
    [253,813],[246,806],[239,799],[233,793],[227,787],[221,781],[216,776],[209,769],[206,766],[202,762],
    [198,758],[193,753],[192,752],[190,750],[188,748],[187,747],[187,747],[188,748],[191,751],[195,755],
    [202,762],[209,769],[218,778],[228,788],[239,799],[250,810],[262,822],[272,832],[285,845],[297,857],
    [308,868],[319,879],[327,887],[336,896],[345,905],[350,910],[356,916],[359,919],[360,920],[360,920],
    [360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],
    [360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],[360,920],
    [360,920],[360,920]
  ];
  function boosterFrame(t){
    if(t<98/60)return null;
    const frame=Math.min(EXIT_TRACK.length-1,Math.max(0,t*60-98));
    const i=Math.floor(frame),a=EXIT_TRACK[i],b=EXIT_TRACK[Math.min(i+1,EXIT_TRACK.length-1)],f=frame-i;
    const top=a[0]+(b[0]-a[0])*f,bottom=a[1]+(b[1]-a[1])*f;
    return {y:top+280-640,clip:Math.max(0,Math.min(1,1-(bottom-top)/560))};
  }
  // The card is already face up while emerging; play once when pixels first become visible.
  function firstCardSound(play){
    let played=false;
    return (frame,force=false)=>{
      if(played||(!force&&(!frame||frame.clip>=1)))return false;
      played=true;play();return true;
    };
  }
  function metrics(w,h){w=Math.max(1,w);h=Math.max(1,h);const cover=w/h<=.8;const scale=cover?Math.max(w/720,h/1280):Math.min(w/720,h/1280);return {scale,fit:cover?"cover":"contain",width:400*scale};}
  // Deux faces CSS : utilisable même sans WebGL. Seul un geste complet sur la bande ouvre le paquet.
  function packGesture(start,end,width){
    return start.cut&&Math.abs(end.x-start.x)>=width*.48&&Math.abs(end.y-start.y)<=width*.45;
  }
  function packDisplayMode(use3d,available,reduced){return use3d&&available&&!reduced?"3d":"2d";}
  // The cut is a travelling hinge: the uncut portion stays attached while the freed portion lifts.
  function flatTearVisual(progress,dir=1){
    const p=Math.max(0,Math.min(1,progress)),x=100*(dir>0?p:1-p);
    const clip=(l,r)=>`polygon(${l}% 0,${r}% 0,${r}% 9.6%,${l}% 9.6%)`;
    return {uncut:dir>0?clip(x,100):clip(0,x),lifted:dir>0?clip(0,x):clip(x,100),origin:`${x}% 9.6%`,angle:dir*22*p,progress:p};
  }
  function presentPack(stage,{onOpen,onCancel,reduced=()=>false,flat=false,sound=()=>{},canOpen=()=>true}={}){
    const doc=stage.ownerDocument,host=doc.createElement("div");host.className="mf-pop-sealed"+(flat?" mf-pop-flat":"");
    host.innerHTML='<div class="mf-pop-wrapper" role="button" tabindex="0" aria-label="Booster Pop-Culture fermé : glisse pour le tourner ou déchire la bande du haut"><div class="mf-pop-wrapper-rotor"><div class="mf-pop-wrapper-front">'+(flat?'<span class="mf-pop-flat-body"></span><span class="mf-pop-flat-uncut"></span><span class="mf-pop-flat-lifted"></span>':'')+'<span class="mf-pop-tear"></span></div><div class="mf-pop-wrapper-back"><span class="mf-pop-tear"></span></div></div></div><button class="mf-pop-exit" type="button" aria-label="Revenir aux boosters">×</button>';
    stage.appendChild(host);const wrapper=host.querySelector(".mf-pop-wrapper"),rotor=host.querySelector(".mf-pop-wrapper-rotor");
    const body=host.querySelector(".mf-pop-flat-body"),uncut=host.querySelector(".mf-pop-flat-uncut"),lifted=host.querySelector(".mf-pop-flat-lifted"),seam=host.querySelector(".mf-pop-wrapper-front .mf-pop-tear");
    if(flat)wrapper.setAttribute("aria-label","Booster Pop-Culture 2D : touche pour ouvrir ou glisse sur la couture");
    let start=null,angle=0,opened=false,removed=false,progress=0,dir=1,raf=0,exitDone=null;
    const play=k=>{try{sound(k);}catch(_){}};
    function peel(p,d){
      const v=flatTearVisual(p,d);progress=v.progress;dir=d;
      if(!flat)return;
      uncut.style.clipPath=v.uncut;lifted.style.clipPath=v.lifted;lifted.style.transformOrigin=v.origin;
      lifted.style.transform=`rotate(${v.angle}deg)`;
      seam.style.opacity=p>0?"0":"1";
    }
    function animate(to,d,ms,done){
      cancelAnimationFrame(raf);const from=progress,t0=performance.now();
      if(reduced()){peel(to,d);done?.();return;}
      const frame=now=>{if(removed)return;const t=Math.min(1,(now-t0)/ms),k=t*t*(3-2*t);peel(from+(to-from)*k,d);if(t<1)raf=requestAnimationFrame(frame);else{raf=0;done?.();}};
      raf=requestAnimationFrame(frame);
    }
    // If the short MP4 cannot start, finish the 2D exit locally using the Blender card trajectory.
    function startExit({onFrame=()=>{},onEnd=()=>{},fast=false}={}){
      if(!flat||removed||exitDone)return false;
      const duration=1520/(fast?2.5:1),t0=performance.now();
      const finish=()=>{if(!exitDone)return;exitDone=null;cancelAnimationFrame(raf);onEnd();};exitDone=finish;
      if(reduced()){finish();return true;}
      const frame=now=>{
        if(removed||!exitDone)return;
        const p=Math.min(1,(now-t0)/duration),t=1.48+1.52*p;
        const f=boosterFrame(t),m=metrics(stage.clientWidth,stage.clientHeight),r=wrapper.getBoundingClientRect(),sr=stage.getBoundingClientRect();
        const top=r.top-sr.top+r.height*.096,u=Math.max(0,Math.min(1,(t-1.48)/.7));
        lifted.style.transform=`translate(${dir*wrapper.clientWidth*.9*u}px,${-wrapper.clientHeight*.65*u}px) rotate(${dir*(22+20*u)}deg)`;
        lifted.style.opacity=String(1-u);
        if(f){
          const last=boosterFrame(115/60),k=Math.max(0,Math.min(1,(t-115/60)/(2.55-115/60)));
          const mouth=stage.clientHeight/2+(f.clip>0?f.y+280-f.clip*560:last.y+280-last.clip*560)*m.scale;
          const down=Math.max(0,mouth-top)+stage.clientHeight*k*k;
          body.style.transform=`translateY(${down}px)`;body.style.opacity=String(1-k);
          onFrame(t);
        }
        if(p<1)raf=requestAnimationFrame(frame);else finish();
      };
      raf=requestAnimationFrame(frame);return true;
    }
    const api={remove(){removed=true;exitDone=null;cancelAnimationFrame(raf);host.remove();},launch:()=>open(),startExit,get animating(){return !!exitDone;},skip:()=>exitDone?.()};
    function open(){
      if(opened||removed||!canOpen())return;opened=true;play("unlock");
      if(!flat){onOpen?.();return;}
      host.style.pointerEvents="none";host.querySelector(".mf-pop-exit")?.remove();
      play("tear");animate(1,dir,progress>0?140:360,()=>onOpen?.({flatTorn:true,cut:true}));
    }
    const turn=(y,x=0)=>{rotor.style.transform=`rotateX(${x}deg) rotateY(${y}deg)`;};
    if(flat)peel(0,1);
    wrapper.addEventListener("pointerdown",e=>{
      if(!e.isPrimary||e.button!==0||opened||start)return;
      cancelAnimationFrame(raf);if(flat){play("unlock");peel(0,1);}
      const r=wrapper.getBoundingClientRect();start={id:e.pointerId,x:e.clientX,y:e.clientY,angle,cut:canOpen()&&e.clientY-r.top<r.height*.25,lastRip:0};
      wrapper.setPointerCapture?.(e.pointerId);rotor.style.transition="none";
    });
    wrapper.addEventListener("pointermove",e=>{
      if(!start||e.pointerId!==start.id||opened)return;
      const dx=e.clientX-start.x,dy=e.clientY-start.y;
      if(start.cut){
        if(flat){const p=Math.min(1,Math.abs(dx)/Math.max(1,wrapper.clientWidth*.72));peel(p,Math.sign(dx)||dir);if(p-start.lastRip>.15){start.lastRip=p;play("rip");}}
        else wrapper.style.setProperty("--tear-progress",Math.min(100,Math.abs(dx)/wrapper.clientWidth*100)+"%");
      }else if(!flat&&!reduced()){angle=start.angle+dx*.85;turn(angle,Math.max(-20,Math.min(20,-dy*.15)));}
    });
    wrapper.addEventListener("pointerup",e=>{
      if(!start||e.pointerId!==start.id||opened)return;
      const st=start;start=null;wrapper.style.setProperty("--tear-progress","0%");rotor.style.transition="transform .25s ease-out";
      if(canOpen()&&(packGesture(st,{x:e.clientX,y:e.clientY},wrapper.clientWidth)||(flat&&Math.hypot(e.clientX-st.x,e.clientY-st.y)<8))){open();return;}
      if(flat){animate(0,dir,150);return;}
      if(!st.cut){angle=Math.round(angle/180)*180;turn(angle);}
    });
    wrapper.addEventListener("pointercancel",()=>{if(opened)return;start=null;wrapper.style.setProperty("--tear-progress","0%");if(flat)animate(0,dir,150);else turn(angle);});
    wrapper.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});
    host.querySelector(".mf-pop-exit").addEventListener("click",()=>onCancel?.());
    return api;
  }
  // Les cartes cachées ne forment pas un halo violet autour du cadre de rareté.
  // Une petite tranche ne se montre que lors d'une vraie inclinaison.
  function rearGeometry(depth,nx=.5,ny=.5,width=260){
    const d=Math.min(4,Math.max(0,depth)),dx=(nx-.5)*2,dy=(ny-.5)*2;
    const strength=Math.max(Math.abs(dx),Math.abs(dy));
    const show=d>0&&strength>.7;
    return {x:show?-dx*d*width*.006:0,y:show?-dy*d*width*.005:0,scale:d?1-.016-d*.004:1,opacity:d?(show?Math.min(.75,(strength-.7)*2):0):1};
  }
  const MASK_KEYS=new Set(["rare","super-rare","ultra-rare","epique","legendaire","secret","ultime-secrete"]);
  function rarityMask(key){return MASK_KEYS.has(key)?"url("+BASE+"mask-"+key+".png)":"url(packs/pop-mask.png)";}
  function selection(card){
    if(!card?.pop||!card.popAnim)return null;
    const key=card.animId==="hyper"&&card.prk==="ultime-secrete"?"crystal":card.animId;
    return key!=="booster"&&key!=="boosterExit"&&Object.hasOwn(CLIPS,key)?CLIPS[key]:null;
  }
  function create(stage,{sound=()=>{},reduced=()=>false}={}){
    const doc=stage.ownerDocument;
    const bg=doc.createElement("img");bg.alt="";bg.setAttribute("aria-hidden","true");bg.className="mf-pop-cinema-media";
    const video=doc.createElement("video");video.className="mf-pop-cinema-media";video.muted=true;video.playsInline=true;video.preload="none";video.setAttribute("aria-hidden","true");
    const style=doc.createElement("style");style.textContent=`
      .mf-pop-cinema-media{position:absolute;inset:0;width:100%;height:100%;object-fit:var(--mf-pop-fit,contain);opacity:0;pointer-events:none;z-index:2;background:#100820}
      .mf-pop-cinema-media.on{opacity:1}.stage.mf-pop-cinema .card{width:var(--mf-pop-card-width,240px)}
      .stage.mf-pop-cinema .card .tilt{transition:none}.stage.mf-pop-cinema .row{touch-action:none}
      .stage.mf-pop-cinema .card.pop .face.back{background:#34234e url(packs/pop-cover.webp) center/100% 100% no-repeat;box-shadow:none;border-radius:0;-webkit-mask:url(packs/pop-mask.png) 0 0/100% 100% no-repeat;mask:url(packs/pop-mask.png) 0 0/100% 100% no-repeat}
      .stage.mf-pop-cinema .card.pop .face.back::before,.stage.mf-pop-cinema .card.pop .face.back .emb{display:none}
      .stage.mf-pop-cinema .card.pop .aura{display:none}
      .stage.mf-pop-cinema .card.pop .face.front{overflow:hidden;isolation:isolate;-webkit-mask:var(--mf-pop-rarity-mask,url(packs/pop-mask.png)) 0 0/100% 100% no-repeat;mask:var(--mf-pop-rarity-mask,url(packs/pop-mask.png)) 0 0/100% 100% no-repeat}
      .stage.mf-pop-cinema .card.pop .holo{-webkit-mask:none;mask:none}
      .stage.mf-pop-cinema .card.pop .face.back{clip-path:inset(0 round 5.5% / 4%)}
      .stage.mf-pop-cinema .card.mf-pop-rear{pointer-events:none}
      .stage.mf-pop-cinema .card.mf-pop-rear .face.back{background:#211b35;box-shadow:inset 0 0 0 1px #8f829c}
      .mf-pop-3d-exit{z-index:8}
      body.mf-pop-fullscreen{overflow:hidden;overscroll-behavior:none}
      .stage.mf-pop-fullscreen{position:fixed;inset:0;width:100vw;height:100dvh;min-height:0;max-width:none;border-radius:0;z-index:100001;background:radial-gradient(ellipse at 50% 45%,#362057,#100820 75%);touch-action:none}
      body.mf-pop-fullscreen #open{position:fixed;z-index:100002;bottom:calc(12px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);width:min(86vw,420px);margin:0}
      .stage.mf-pop-fullscreen #stackhint{bottom:calc(76px + env(safe-area-inset-bottom,0px));text-shadow:0 1px 5px #000}
      .stage.mf-pop-fullscreen #packs{display:none}
      .mf-pop-sealed{position:absolute;inset:0;z-index:7;display:grid;place-items:center;perspective:1000px;touch-action:none}
      .mf-pop-wrapper{position:relative;width:min(88vw,var(--mf-pop-pack-width,280px),385px);aspect-ratio:720/1226;touch-action:none;cursor:grab;outline-offset:8px;filter:drop-shadow(0 12px 25px #0009)}
      .mf-pop-wrapper-rotor{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .25s ease-out}
      .mf-pop-wrapper-front,.mf-pop-wrapper-back{position:absolute;inset:0;background-size:100% 100%;backface-visibility:hidden;-webkit-backface-visibility:hidden}
      .mf-pop-wrapper-front{background-image:url(packs/pop-skin-front.webp);transform:translateZ(1px)}
      .mf-pop-wrapper-back{background-image:url(packs/pop-skin-back.webp);transform:rotateY(180deg) translateZ(1px)}
      .mf-pop-flat{perspective:none}
      .mf-pop-flat .mf-pop-wrapper{cursor:pointer;aspect-ratio:1203/2048}
      .mf-pop-flat .mf-pop-wrapper-rotor{transform:none!important;transform-style:flat}
      .mf-pop-flat .mf-pop-wrapper-front{background-image:none;transform:none}
      .mf-pop-flat-body,.mf-pop-flat-uncut,.mf-pop-flat-lifted{position:absolute;inset:0;background-image:url(packs/pop-cinema-v1/v5-skin0.webp);background-size:100% 100%;pointer-events:none}
      .mf-pop-flat-body{clip-path:polygon(0 9.6%,100% 9.6%,100% 100%,0 100%)}
      .mf-pop-flat-lifted{filter:drop-shadow(0 3px 4px #0008);will-change:transform,clip-path}
      .mf-pop-flat .mf-pop-wrapper-back{display:none}
      .mf-pop-flat .mf-pop-tear{top:9.6%}
      .mf-pop-tear{position:absolute;left:5%;right:5%;top:7%;border-top:2px dashed #fff;filter:drop-shadow(0 1px 2px #000)}
      .mf-pop-tear::after{content:"";position:absolute;top:-2px;left:0;width:var(--tear-progress,0%);border-top:3px solid #ffdc7f}
      .stage.mf-pop-idle .mf-pop-exit{display:none}.stage.mf-pop-idle .packs{z-index:8}.stage.mf-pop-idle.nopack .mf-v6-host,.stage.mf-pop-idle.nopack .mf-v5-host,.stage.mf-pop-idle.nopack .mf-pop-sealed{opacity:.35;filter:grayscale(.7)}
      .mf-pop-exit{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:16px;background:#1a102f;color:white;border:1px solid #ffffff50;border-radius:50%;width:40px;height:40px;font-size:26px;cursor:pointer}
    `;
    doc.head.appendChild(style);stage.prepend(video);stage.prepend(bg);
    let active=null,version=0,raf=0,timeout=0,startup=0,videoFrame=false;
    const size=()=>{const m=metrics(stage.clientWidth,stage.clientHeight);stage.style.setProperty("--mf-pop-card-width",Math.max(100,m.width)+"px");stage.style.setProperty("--mf-pop-fit",m.fit);stage.style.setProperty("--mf-pop-pack-width",495*m.scale+"px");};
    function fullscreen(on=true){if(on){stage.classList.add("mf-pop-fullscreen");doc.body?.classList.add("mf-pop-fullscreen");}else{stage.classList.remove("mf-pop-fullscreen");doc.body?.classList.remove("mf-pop-fullscreen");}size();}
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(size).observe(stage);
    function enable(){stage.classList.add("mf-pop-cinema");size();}
    function clear({keepStill=false,keepMode=true}={}){
      version++;active=null;clearTimeout(timeout);clearTimeout(startup);
      if(raf){if(videoFrame&&video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(raf);else cancelAnimationFrame(raf);}
      raf=0;video.pause();video.classList.remove("on");video.removeAttribute("src");video.load();
      if(!keepStill){bg.classList.remove("on");bg.removeAttribute("src");}
      if(!keepMode){stage.classList.remove("mf-pop-cinema");fullscreen(false);}
    }
    function cue(a){
      if(active!==a||a.didCue)return;
      a.didCue=true;a.onCue();
    }
    function finish(a,hold=true){
      if(active!==a)return;
      cue(a);if(active!==a)return;
      const still=hold&&a.still;
      if(still)bg.classList.add("on");
      clear({keepStill:still});a.onEnd({ok:hold,started:a.didStart});
    }
    function tick(a,t){
      if(active!==a||a.pendingSeek||t<a.startAt-.06)return;
      if(!a.didStart){a.didStart=true;clearTimeout(startup);a.onStart();if(active!==a)return;}
      while(a.soundIndex<a.meta.sounds.length&&a.meta.sounds[a.soundIndex][0]<=t){
        const [at,key]=a.meta.sounds[a.soundIndex++];if(t-at<.35)try{sound(key);}catch(_){}
      }
      a.onFrame(t);
      if(active===a&&t>=a.meta.cue)cue(a);
    }
    function follow(a){
      if(active!==a)return;
      a.following=true;
      videoFrame=typeof video.requestVideoFrameCallback==="function";
      if(videoFrame)raf=video.requestVideoFrameCallback((_,frame)=>{tick(a,frame.mediaTime);follow(a);});
      else raf=requestAnimationFrame(()=>{tick(a,video.currentTime);follow(a);});
    }
    function beginPlayback(a){
      if(active!==a||a.began)return;a.began=true;a.pendingSeek=false;
      video.classList.add("on");
      try{Promise.resolve(video.play()).then(()=>{if(active===a)follow(a);}).catch(()=>finish(a,false));}catch(_){finish(a,false);}
    }
    function seekStart(a){
      if(active!==a||!a.pendingSeek||a.seekRequested)return;a.seekRequested=true;
      try{video.currentTime=a.startAt;}catch(_){finish(a,false);}
    }
    function play(meta,{onCue=()=>{},onEnd=()=>{},onFrame=()=>{},onStart=()=>{},startAt=0,startDeadline=0,still=true,fast=false}={}){
      clear();enable();
      if(!meta||reduced()){onCue();onEnd();return;}
      startAt=Math.max(0,Math.min(Number(startAt)||0,meta.duration-.05));
      const a={meta,onCue,onEnd,onFrame,onStart,startAt,still,didCue:false,didStart:false,soundIndex:0,version,pendingSeek:startAt>0};active=a;
      while(a.soundIndex<meta.sounds.length&&meta.sounds[a.soundIndex][0]<startAt)a.soundIndex++;
      if(still)bg.src=BASE+(meta.stillFile||meta.file)+"-last.jpg";
      video.src=BASE+meta.file+".mp4";video.playbackRate=fast?2.5:1;
      timeout=setTimeout(()=>finish(a,false),meta.duration*1000/(fast?2.5:1)+(startDeadline?3000:8000));
      if(startDeadline)startup=setTimeout(()=>{if(active===a&&!a.didStart)finish(a,false);},startDeadline);
      if(a.pendingSeek){if(video.readyState>=1)seekStart(a);}else beginPlayback(a);
    }
    video.addEventListener("loadedmetadata",()=>{const a=active;if(a)seekStart(a);});
    video.addEventListener("seeked",()=>{const a=active;if(a?.pendingSeek&&a.seekRequested&&Math.abs(video.currentTime-a.startAt)<.15)beginPlayback(a);});
    bg.addEventListener("error",()=>bg.classList.remove("on"));
    video.addEventListener("timeupdate",()=>{const a=active;if(a&&!a.following)tick(a,video.currentTime);});
    video.addEventListener("ended",()=>{const a=active;if(a)finish(a,true);});
    video.addEventListener("error",()=>{const a=active;if(a)finish(a,false);});
    function hold(meta){clear();enable();if(meta){bg.src=BASE+meta.file+"-last.jpg";bg.classList.add("on");}}
    return {play,hold,enable,fullscreen,clear,skip:()=>{const a=active;if(a)finish(a,true);},isPlaying:()=>!!active};
  }
  const api={create,selection,CLIPS,boosterFrame,firstCardSound,metrics,presentPack,packDisplayMode,packGesture,flatTearVisual,rearGeometry,rarityMask};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.MF_POP_CINEMA=api;
})(typeof window!=="undefined"?window:globalThis);
