const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {create,selection,CLIPS,boosterFrame,metrics,packGesture}=require("../pop-cinema.js");
function fake(){
 class El{
  constructor(tag){this.tag=tag;this.listeners={};this.currentTime=0;this.clientWidth=390;this.clientHeight=620;this.classList={s:new Set(),add(k){this.s.add(k)},remove(k){this.s.delete(k)},contains(k){return this.s.has(k)}};this.style={setProperty(){}};}
  setAttribute(){} removeAttribute(k){delete this[k]} addEventListener(k,f){this.listeners[k]=f} fire(k){this.listeners[k]?.()} pause(){} load(){this.currentTime=0} play(){return Promise.resolve()}
  prepend(e){this.children??=[];this.children.unshift(e)}
  requestVideoFrameCallback(cb){this.frame=cb;return 1}cancelVideoFrameCallback(){}
 }
 const doc={createElement:t=>new El(t),head:{appendChild(){}}};const stage=new El("stage");stage.ownerDocument=doc;
 return {stage};
}
test("mapping exact, sélection admin préservée, Ultime distincte",()=>{
 const picked=(id,prk="rare")=>selection({pop:true,popAnim:true,animId:id,prk});
 assert.equal(picked("levelup").cue,52/30);assert.equal(picked("hyper","secret").file,"secrete");assert.equal(picked("hyper","ultime-secrete").cue,10.5);
 assert.equal(picked("clap"),null);assert.equal(picked("constructor"),null);assert.equal(picked("booster"),null);assert.equal(picked("boosterExit"),null);assert.equal(selection({pop:false}),null);
});
test("révélation une fois, fond final conservé, nettoyé pour carte suivante",()=>{
 const {stage}=fake();const player=create(stage);const [img,vid]=stage.children;let cue=0,end=0;
 player.play(CLIPS.crystal,{onCue:()=>cue++,onEnd:()=>end++});
 assert.equal(vid.src,"packs/pop-cinema-v1/ultime-secrete.mp4");
 vid.currentTime=10.49;vid.fire("timeupdate");assert.equal(cue,0);
 vid.currentTime=10.5;vid.fire("timeupdate");vid.fire("timeupdate");assert.equal(cue,1);
 vid.fire("ended");assert.equal(end,1);assert.equal(cue,1);assert(img.classList.contains("on"));assert.equal(img.src,"packs/pop-cinema-v1/ultime-secrete-last.jpg");
 player.clear();assert.equal(img.src,undefined);assert(!img.classList.contains("on"));
});
test("passer, erreur et réduction des animations ne bloquent jamais la révélation",()=>{
 const {stage}=fake();const player=create(stage);const [img,vid]=stage.children;let cue=0;
 player.play(CLIPS.booster,{still:false,onCue:()=>cue++});player.skip();assert.equal(cue,1);assert(!img.classList.contains("on"));
 player.play(CLIPS.levelup,{onCue:()=>cue++,fast:true});assert.equal(vid.playbackRate,2.5);vid.fire("error");assert.equal(cue,2);assert(!player.isPlaying());
 const h=fake(),r=create(h.stage,{reduced:()=>true});r.play(CLIPS.aura,{onCue:()=>cue++});assert.equal(cue,3);assert.equal(h.stage.children[1].src,undefined);
});
test("un callback de booster peut lancer la carte suivante sans annuler cette vidéo",()=>{
 const {stage}=fake();const p=create(stage),vid=stage.children[1];p.play(CLIPS.booster,{still:false,onCue:()=>p.play(CLIPS.succes)});
 vid.currentTime=3;vid.fire("ended");assert(p.isPlaying());assert.equal(vid.src,"packs/pop-cinema-v1/ultra-rare.mp4");p.clear();
});
test("verrou RPC : appels simultanés refusés, pas de réessai",async()=>{
 const src=fs.readFileSync("cloud.js","utf8");
 const code=src.slice(src.indexOf("  let popOpening=false;"),src.indexOf("  window.MF_RPC = (name, args) => {"));
 let count=0,resolve,req;const data=new Map(),ctx=vm.createContext({window:{},session:{user:{id:"a"}},CFG:{url:"fixture"},ready:Promise.resolve(),navigator:{},crypto:require("node:crypto").webcrypto,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},rpcOne:(name,args)=>{assert.equal(name,"mf_pop_open_safe");count++;req=args.p_request;return new Promise(r=>resolve=r);}});
 vm.runInContext(code+"\nthis.guarded=popOpenOnce;",ctx);
 const a=ctx.guarded({});await assert.rejects(ctx.guarded({}),/pop_open_in_progress/);assert.equal(count,1);const result={request_id:req,cards:["1","2","3","4","5"],state:{}};resolve(result);assert.equal(await a,result);
 const b=ctx.guarded({});await new Promise(setImmediate);assert.equal(count,2);assert.equal(req,result.request_id);resolve(result);await b;ctx.window.MF_POP_ACK(result);assert.equal(ctx.window.MF_POP_PENDING(),null);
 ctx.navigator.locks={request:(_,opts,cb)=>cb(null)};await assert.rejects(ctx.guarded({}),/pop_open_in_progress/);assert.equal(count,2);
});
test("médias présents, timings et intégration service worker",()=>{
 for(const meta of Object.values(CLIPS)){
  assert(fs.existsSync("packs/pop-cinema-v1/"+meta.file+".mp4"));
  assert(fs.existsSync("packs/pop-cinema-v1/"+(meta.stillFile||meta.file)+"-last.jpg"));
  assert(meta.cue<=meta.duration);
 }
 const html=fs.readFileSync("index.html","utf8"),sw=fs.readFileSync("sw.js","utf8");
 assert.equal((html.match(/MF_RPC\("mf_pop_open"/g)||[]).length,1);assert(html.includes('if(busy||mode!=="pack")return;'));assert(sw.includes('"pop-cinema.js"'));assert(!sw.includes('booster-v5.mp4'));
 for(const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
});

test("geste de déchirure distinct de la rotation et des taps",()=>{
 assert(packGesture({cut:true,x:10,y:15},{x:240,y:24},280));
 assert(packGesture({cut:true,x:240,y:15},{x:10,y:24},280));
 assert(!packGesture({cut:false,x:10,y:150},{x:240,y:150},280));
 assert(!packGesture({cut:true,x:10,y:15},{x:40,y:18},280));
 assert(!packGesture({cut:true,x:10,y:15},{x:240,y:200},280));
});
test("la première carte suit la sortie du paquet, cadrage plein écran mobile",()=>{
 assert.equal(boosterFrame(1.5),null);
 assert(boosterFrame(1.65).clip>.8);
 assert(boosterFrame(1.8).clip<.5);
 assert.equal(boosterFrame(2.2).clip,0);
 assert(Math.abs(boosterFrame(3).y)<5);
 assert.equal(metrics(390,844).fit,"cover");assert.equal(metrics(1280,720).fit,"contain");
 assert(metrics(390,844).width>240);
 const {stage}=fake();const player=create(stage),vid=stage.children[1];let frame=null,ended=0;
 player.fullscreen();assert(stage.classList.contains("mf-pop-fullscreen"));
 player.play(CLIPS.booster,{still:false,onFrame:t=>frame=boosterFrame(t),onEnd:()=>ended++});
 vid.currentTime=1.8;vid.fire("timeupdate");assert(frame&&frame.clip<.5);
 vid.fire("ended");assert.equal(ended,1);
 player.clear({keepMode:false});assert(!stage.classList.contains("mf-pop-fullscreen"));
});
test("la pile ne dépasse pas du cadre de face, tranche fine seulement en inclinaison",()=>{
 const {rearGeometry}=require("../pop-cinema.js");
 assert.equal(rearGeometry(0).opacity,1);
 for(let d=1;d<=4;d++){
   const rest=rearGeometry(d);assert.equal(rest.opacity,0);assert.equal(rest.x,0);assert.equal(rest.y,0);assert(rest.scale<1);
   assert.equal(rearGeometry(d,.72,.5).opacity,0);
   const tilt=rearGeometry(d,1,.5,260);assert(tilt.opacity>0);assert(Math.abs(tilt.x)<=10);assert(tilt.scale<1);
 }
 const html=fs.readFileSync("index.html","utf8");
 const code=html.slice(html.indexOf("  function openPopCinema("),html.indexOf("  function popCardReady("));
 assert(code.includes("CLIPS.booster"));assert(code.includes("model.startOpening"));assert(html.includes("pop-booster-v5.js"));assert(code.includes("boosterFrame"));assert(!code.includes("P3.open("));
 assert(html.includes('classList.remove("mf-pop-rear")'));
});

test("les images vidéo pilotent seules la position quand disponibles",async()=>{
 const {stage}=fake();const player=create(stage),vid=stage.children[1],frames=[];
 player.play(CLIPS.booster,{onFrame:t=>frames.push(t)});await Promise.resolve();
 vid.currentTime=1.8;vid.fire("timeupdate");assert.equal(frames.length,0);
 vid.frame(0,{mediaTime:1.75});assert.deepEqual(frames,[1.75]);player.clear();
});
test("masque distinct pour chaque rareté, sans injection de chemin",()=>{
 const {rarityMask}=require("../pop-cinema.js");
 for(const key of ["rare","super-rare","ultra-rare","epique","legendaire","secret","ultime-secrete"]){
  const path="packs/pop-cinema-v1/mask-"+key+".png";
  assert.equal(rarityMask(key),"url("+path+")");assert(fs.existsSync(path));
 }
 assert.equal(rarityMask("../secret"),"url(packs/pop-mask.png)");
 assert.equal(CLIPS.booster.file,"booster-v5-clean");
});
test("son de la première carte : au premier pixel visible, une fois, même si on passe",()=>{
 const {firstCardSound,boosterFrame}=require("../pop-cinema.js");
 let times=0;const cue=firstCardSound(()=>times++);
 assert.equal(cue(boosterFrame(1.4)),false);assert.equal(cue({clip:1}),false);
 assert.equal(cue(boosterFrame(98/60)),true);assert.equal(times,1);
 assert.equal(cue(boosterFrame(2)),false);assert.equal(cue(null,true),false);assert.equal(times,1);
 const skip=firstCardSound(()=>times++);assert.equal(skip(null,true),true);assert.equal(times,2);
});
test("préférence 2D respectée, repli 2D sans WebGL ou avec réduction des animations",()=>{
 const {packDisplayMode}=require("../pop-cinema.js");
 assert.equal(packDisplayMode(true,true,false),"3d");
 assert.equal(packDisplayMode(false,true,false),"2d");
 assert.equal(packDisplayMode(true,false,false),"2d");
 assert.equal(packDisplayMode(true,true,true),"2d");
});
test("défaire la bande 2D progressivement dans les deux sens, sans déplacer le sachet",()=>{
 const {flatTearVisual}=require("../pop-cinema.js");
 assert.equal(flatTearVisual(0,1).angle,0);assert.equal(flatTearVisual(.5,1).origin,"50% 9.6%");
 assert.equal(flatTearVisual(.25,-1).origin,"75% 9.6%");
 assert.equal(flatTearVisual(1,-1).angle,-22);assert.equal(flatTearVisual(2,1).progress,1);
 assert.equal(flatTearVisual(1,1).uncut,"polygon(100% 0,100% 0,100% 9.6%,100% 9.6%)");
});
test("raccord 2D : reprend le MP4 après la déchirure, sans répéter le son",async()=>{
 const {stage}=fake();const sounds=[],frames=[];let start=0,end=0;
 const player=create(stage,{sound:k=>sounds.push(k)}),vid=stage.children[1];
 player.play(CLIPS.booster,{startAt:1.48,onStart:()=>start++,onFrame:t=>frames.push(t),onEnd:()=>end++});
 assert(!vid.classList.contains("on"));vid.fire("loadedmetadata");assert.equal(vid.currentTime,1.48);
 vid.fire("timeupdate");assert.equal(frames.length,0);vid.fire("seeked");await Promise.resolve();
 assert(vid.classList.contains("on"));assert.equal(start,0);vid.frame(0,{mediaTime:1.48});vid.frame(0,{mediaTime:1.7});
 assert.equal(start,1);assert.deepEqual(frames,[1.48,1.7]);assert.deepEqual(sounds,[]);
 player.skip();assert.equal(end,1);
 player.play(CLIPS.booster,{startAt:1.48,onEnd:()=>end++});player.skip();vid.fire("seeked");assert.equal(end,2);assert(!player.isPlaying());
});
test("sortie 2D dédiée : démarre à zéro, conserve le minutage Blender et le fond original",async()=>{
 const {stage}=fake();const player=create(stage),[img,vid]=stage.children,frames=[];
 const m=CLIPS.boosterExit;let result;
 player.play(m,{onStart:()=>{},onFrame:t=>frames.push(boosterFrame(t+m.offset)),onEnd:r=>result=r,startDeadline:1500});
 assert.equal(vid.src,"packs/pop-cinema-v1/booster-v5-exit.mp4");
 assert.equal(vid.currentTime,0);assert(vid.classList.contains("on"));
 assert.equal(img.src,"packs/pop-cinema-v1/booster-v5-clean-last.jpg");
 await Promise.resolve();vid.frame(0,{mediaTime:.3});assert(frames[0]&&frames[0].clip<1);
 vid.fire("ended");assert(result.ok&&result.started);assert(!player.isPlaying());
});
test("si le MP4 ne commence pas ou échoue, le raccord 2D reçoit un signal de secours",async()=>{
 const {stage}=fake();const player=create(stage),vid=stage.children[1],results=[];
 player.play(CLIPS.boosterExit,{startDeadline:15,onEnd:r=>results.push(r)});
 await new Promise(r=>setTimeout(r,35));assert.deepEqual(results,[{ok:false,started:false}]);assert(!player.isPlaying());
 player.play(CLIPS.boosterExit,{startDeadline:1500,onEnd:r=>results.push(r)});vid.fire("error");
 assert.deepEqual(results[1],{ok:false,started:false});assert(!player.isPlaying());
});
test("animation de secours 2D : bande et sachet quittent l'écran même sans vidéo",()=>{
 let now=0,id=0;const frames=new Map(),parts=new Map();
 function el(){return {style:{setProperty(){}},addEventListener(){},setAttribute(){},remove(){},getBoundingClientRect(){return {top:110,height:380}},clientWidth:225,clientHeight:380};}
 const host={...el(),querySelector(k){if(!parts.has(k))parts.set(k,el());return parts.get(k);}};
 const stage={ownerDocument:{createElement:()=>host},appendChild(){},clientWidth:390,clientHeight:844,getBoundingClientRect(){return {top:0,height:844};}};
 const ctx=vm.createContext({window:{},performance:{now:()=>now},requestAnimationFrame:f=>{frames.set(++id,f);return id;},cancelAnimationFrame:i=>frames.delete(i)});
 vm.runInContext(fs.readFileSync("pop-cinema.js","utf8"),ctx);
 const pack=ctx.window.MF_POP_CINEMA.presentPack(stage,{flat:true});let seen=[],ended=0;
 assert(pack.startExit({onFrame:t=>seen.push(t),onEnd:()=>ended++}));assert(pack.animating);
 for(let i=0;i<100;i++){now+=16.67;const callbacks=[...frames.values()];frames.clear();callbacks.forEach(f=>f(now));}
 assert(seen.length>30);assert.equal(ended,1);assert.equal(pack.animating,false);
 assert.equal(parts.get(".mf-pop-flat-lifted").style.opacity,"0");assert.equal(parts.get(".mf-pop-flat-body").style.opacity,"0");
 pack.skip();assert.equal(ended,1);
});
