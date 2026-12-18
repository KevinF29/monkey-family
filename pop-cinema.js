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
    booster:{file:"booster-v5",cue:3,duration:3,sounds:[[.8,"tear"]]}
  });
  function selection(card){
    if(!card?.pop||!card.popAnim)return null;
    const key=card.animId==="hyper"&&card.prk==="ultime-secrete"?"crystal":card.animId;
    return key!=="booster"&&Object.hasOwn(CLIPS,key)?CLIPS[key]:null;
  }
  function create(stage,{sound=()=>{},reduced=()=>false}={}){
    const doc=stage.ownerDocument;
    const bg=doc.createElement("img");bg.alt="";bg.setAttribute("aria-hidden","true");bg.className="mf-pop-cinema-media";
    const video=doc.createElement("video");video.className="mf-pop-cinema-media";video.muted=true;video.playsInline=true;video.preload="none";video.setAttribute("aria-hidden","true");
    const style=doc.createElement("style");style.textContent=".mf-pop-cinema-media{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;pointer-events:none;z-index:2;background:#100820}.mf-pop-cinema-media.on{opacity:1}.stage.mf-pop-cinema .card{width:var(--mf-pop-card-width,240px)}.stage.mf-pop-cinema .card .tilt{transition:none}.stage.mf-pop-cinema .row{touch-action:pan-y}";
    doc.head.appendChild(style);stage.prepend(video);stage.prepend(bg);
    let active=null,version=0,raf=0,timeout=0,videoFrame=false;
    const size=()=>stage.style.setProperty("--mf-pop-card-width",Math.max(100,Math.min(stage.clientWidth,stage.clientHeight*9/16)*.64)+"px");
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(size).observe(stage);
    function enable(){stage.classList.add("mf-pop-cinema");size();}
    function clear({keepStill=false,keepMode=true}={}){
      version++;active=null;clearTimeout(timeout);
      if(raf){if(videoFrame&&video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(raf);else cancelAnimationFrame(raf);}
      raf=0;video.pause();video.classList.remove("on");video.removeAttribute("src");video.load();
      if(!keepStill){bg.classList.remove("on");bg.removeAttribute("src");}
      if(!keepMode)stage.classList.remove("mf-pop-cinema");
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
      clear({keepStill:still});a.onEnd();
    }
    function tick(a,t){
      if(active!==a)return;
      while(a.soundIndex<a.meta.sounds.length&&a.meta.sounds[a.soundIndex][0]<=t){
        const [at,key]=a.meta.sounds[a.soundIndex++];if(t-at<.35)try{sound(key);}catch(_){}
      }
      if(t>=a.meta.cue)cue(a);
    }
    function follow(a){
      if(active!==a)return;
      videoFrame=typeof video.requestVideoFrameCallback==="function";
      if(videoFrame)raf=video.requestVideoFrameCallback((_,frame)=>{tick(a,frame.mediaTime);follow(a);});
      else raf=requestAnimationFrame(()=>{tick(a,video.currentTime);follow(a);});
    }
    function play(meta,{onCue=()=>{},onEnd=()=>{},still=true,fast=false}={}){
      clear();enable();
      if(!meta||reduced()){onCue();onEnd();return;}
      const a={meta,onCue,onEnd,still,didCue:false,soundIndex:0,version};active=a;
      if(still)bg.src=BASE+meta.file+"-last.jpg";
      video.src=BASE+meta.file+".mp4";video.playbackRate=fast?2.5:1;video.classList.add("on");
      timeout=setTimeout(()=>finish(a,false),meta.duration*1000/(fast?2.5:1)+8000);
      try{Promise.resolve(video.play()).then(()=>{if(active===a)follow(a);}).catch(()=>finish(a,false));}catch(_){finish(a,false);}
    }
    bg.addEventListener("error",()=>bg.classList.remove("on"));
    video.addEventListener("timeupdate",()=>{const a=active;if(a)tick(a,video.currentTime);});
    video.addEventListener("ended",()=>{const a=active;if(a)finish(a,true);});
    video.addEventListener("error",()=>{const a=active;if(a)finish(a,false);});
    return {play,enable,clear,skip:()=>{const a=active;if(a)finish(a,true);},isPlaying:()=>!!active};
  }
  const api={create,selection,CLIPS};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.MF_POP_CINEMA=api;
})(typeof window!=="undefined"?window:globalThis);
