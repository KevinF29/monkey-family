const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {create,selection,CLIPS,boosterFrame,metrics,packGesture}=require("../pop-cinema.js");
function fake(){
 class El{
  constructor(tag){this.tag=tag;this.listeners={};this.currentTime=0;this.clientWidth=390;this.clientHeight=620;this.classList={s:new Set(),add(k){this.s.add(k)},remove(k){this.s.delete(k)},contains(k){return this.s.has(k)}};this.style={setProperty(){}};}
  setAttribute(){} removeAttribute(k){delete this[k]} addEventListener(k,f){this.listeners[k]=f} fire(k){this.listeners[k]?.()} pause(){} load(){this.currentTime=0} play(){return Promise.resolve()}
  prepend(e){this.children??=[];this.children.unshift(e)}
  requestVideoFrameCallback(){return 1}cancelVideoFrameCallback(){}
 }
 const doc={createElement:t=>new El(t),head:{appendChild(){}}};const stage=new El("stage");stage.ownerDocument=doc;
 return {stage};
}
test("mapping exact, sélection admin préservée, Ultime distincte",()=>{
 const picked=(id,prk="rare")=>selection({pop:true,popAnim:true,animId:id,prk});
 assert.equal(picked("levelup").cue,52/30);assert.equal(picked("hyper","secret").file,"secrete");assert.equal(picked("hyper","ultime-secrete").cue,10.5);
 assert.equal(picked("clap"),null);assert.equal(picked("constructor"),null);assert.equal(picked("booster"),null);assert.equal(selection({pop:false}),null);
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
 let count=0,resolve;const ctx=vm.createContext({navigator:{},rpcOne:()=>{count++;return new Promise(r=>resolve=r);}});
 vm.runInContext(code+"\nthis.guarded=popOpenOnce;",ctx);
 const a=ctx.guarded({});await assert.rejects(ctx.guarded({}),/pop_open_in_progress/);assert.equal(count,1);resolve("ok");assert.equal(await a,"ok");
 const b=ctx.guarded({});assert.equal(count,2);resolve("ok");await b;
 ctx.navigator.locks={request:(_,opts,cb)=>cb(null)};await assert.rejects(ctx.guarded({}),/pop_open_in_progress/);assert.equal(count,2);
});
test("médias présents, timings et intégration service worker",()=>{
 for(const meta of Object.values(CLIPS)){
  assert(fs.existsSync("packs/pop-cinema-v1/"+meta.file+".mp4"));
  if(meta!==CLIPS.booster)assert(fs.existsSync("packs/pop-cinema-v1/"+meta.file+"-last.jpg"));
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
test("le vrai booster 3D reste en scène jusqu'à la sortie et dévoile la face sans vidéo factice",()=>{
 const src=fs.readFileSync("index.html","utf8");
 const code=src.slice(src.indexOf("  function openPop3D("),src.indexOf("  function openPopCinema("));
 let calls=[],callbacks,tween,ticks=new Set();
 const box={left:0,top:0,width:390,height:844},el={offsetWidth:260,offsetHeight:364};
 const stack={style:{},getBoundingClientRect:()=>box},s={el,flip:{}};
 const P3={resize(){},mouth:()=>({x:195,y:220,width:300}),mouthY:()=>520,open:cb=>callbacks=cb};
 const ctx=vm.createContext({getPopCinema:()=>({enable(){},fullscreen(){}}),shown:[s],stack,P3,mode:"pack",busy:false,removePopSealed(){},setHint(){},setBtn(){},SFX:{play(){}},D:x=>x,
 gsap:{set:(e,p)=>Object.assign(e,p),to:(e,p)=>{tween=p;},ticker:{add:f=>ticks.add(f),remove:f=>ticks.delete(f)}},layoutStack(){},showPopCinemaCard:v=>calls.push(v)});
 vm.runInContext(code+"\nthis.start=openPop3D;",ctx);
 ctx.start({cut:true});assert.equal(ctx.mode,"opening");assert.equal(s.flip.rotationY,180);assert.equal(stack.style.visibility,"hidden");
 callbacks.onTorn();assert.equal(el.opacity,1);assert.equal(stack.style.visibility,"");assert(stack.style.clipPath.includes("324px"));assert.equal(ticks.size,1);assert.equal(calls.length,0);
 callbacks.onDone();assert.equal(calls.length,0);tween.onComplete();assert.deepEqual(calls,[true]);assert.equal(stack.style.clipPath,"");assert.equal(ticks.size,0);
 callbacks.onDone();assert.deepEqual(calls,[true]);
});
