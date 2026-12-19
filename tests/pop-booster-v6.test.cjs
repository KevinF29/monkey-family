const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),zlib=require("node:zlib");
const {view,decode,sample,morphWeights,blend,cardFrame}=require("../pop-booster-v6.js");
const dir="packs/pop-v6/",ctx=vm.createContext({window:{}});
for(const f of fs.readdirSync(dir).filter(n=>n.endsWith(".js")))vm.runInContext(fs.readFileSync(dir+f,"utf8"),ctx);
const w=ctx.window,meta=w.MF_V6_META,timing=w.MF_V6_TIMING,raw=zlib.gunzipSync(Buffer.from(w.MF_V6_PARTS.join(""),"base64")),bin=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
test("V6 : six groupes, 27 poses de Blender, données et textures valides",()=>{
 assert.equal(meta.groups.length,6);assert.equal(timing.samples.length,216);assert(raw.length<10000000);assert.equal(meta.images.length,5);
 for(const g of meta.groups)for(const p of g.parts){
   const pos=decode(bin,p.position),nor=decode(bin,p.normal),uv=decode(bin,p.uv),idx=decode(bin,p.indices);
   assert.equal(pos.length,nor.length);assert.equal(uv.length,pos.length/3*2);assert(idx.every(i=>i<pos.length/3));
   if(!g.name.includes("intacte")){assert.equal(p.targets.length,27);for(const t of p.targets){assert.equal(view(bin,t.position).length,pos.length);assert.equal(view(bin,t.normal).length,nor.length);}}
 }
 for(const name of meta.images)assert(w.MF_V6_TEXTURES[name].startsWith("data:image/webp;base64,"));
});
test("interpolation : poids et positions cohérents sur toute la déchirure",()=>{
 for(let i=48;i<216;i++){const f=sample(timing,(i+.4)/60),weights=morphWeights(f);assert(weights.reduce((s,[,v])=>s+v,0)<=1.00001);}
 const a=new Float32Array([1,2]),out=new Float32Array(2);blend(out,a,[[new Int16Array([500,-500]),.5]],10000);
 assert(Math.abs(out[0]-1.025)<.00001);assert(Math.abs(out[1]-1.975)<.00001);
});
test("sortie V6 : première carte cachée jusqu'à la lèvre, puis raccord au centre",()=>{
 assert.equal(cardFrame(timing,1.8,390,844),null);assert.equal(cardFrame(timing,119/60,390,844).visible,false);
 assert.equal(cardFrame(timing,140/60,390,844).visible,true);assert(cardFrame(timing,140/60,390,844).clipPath.includes("polygon("));
 const f=cardFrame(timing,3.05,390,844);assert(Math.abs(f.x)<2.5&&Math.abs(f.y)<1);assert.equal(f.clipPath,"");assert(Math.abs(f.scaleX-1)<.01&&Math.abs(f.scaleY-1)<.01);
});

test("raccord : dernière image de déchirure sans carte, suivante visible",()=>{
 const {EXIT_START,PREVIEW_MAX}=require("../pop-booster-v6.js");
 assert(PREVIEW_MAX<1&&PREVIEW_MAX>.67);
 assert.equal(cardFrame(timing,EXIT_START,390,844).visible,false);
 assert.equal(cardFrame(timing,EXIT_START+1/60,390,844).visible,true);
});
function joinFixture(){
 const source=fs.readFileSync("pop-booster-v6.js","utf8");
 const confirm=source.slice(source.indexOf("    function confirmTear("),source.indexOf("    function autoTear("));
 const exit=source.slice(source.indexOf("    function startOpening("),source.indexOf("    async function init("));
 const events=[],c=vm.createContext({
  committed:false,removed:false,locked:false,drag:null,ready:true,animating:false,tearDone:false,queuedExit:null,finishOpening:null,waitMotion:null,progress:.84,angle:.2,tilt:.1,EXIT_START:128/60,EXIT_END:3.05,
  canOpen:()=>true,exit:{remove(){}},host:{style:{}},seam:{style:{}},stopSpin(){},setMoving(){},sound:k=>events.push(k),smooth:x=>x,reduced:()=>false,
  tween:(ms,fn,done)=>{c.frame=fn;c.done=done;events.push("tween")},pose:t=>events.push(t),draw(){},waitForCards:()=>events.push("wait"),
  onOpen:()=>events.push("rpc"),api:{},remove:()=>{c.removed=true;events.push("remove")}
 });
 vm.runInContext(confirm+exit+";this.confirm=confirmTear;this.start=startOpening;",c);
 return {c,events};
}
test("confirmation : RPC avant la dernière phase, sortie mise en file si réponse rapide",()=>{
 const {c,events}=joinFixture();c.confirm(560);assert.deepEqual(events,["tear","tween","rpc"]);
 c.confirm(560);assert.equal(events.filter(x=>x==="rpc").length,1);
 assert(c.start({onFrame:t=>events.push("frame:"+t),onEnd:()=>events.push("end")}));
 assert(c.animating);assert.equal(events.filter(x=>x==="tween").length,1);
 c.frame(1);c.done();assert.equal(events.filter(x=>x==="tween").length,2);assert(!events.includes("wait"));
 c.frame(0);assert.equal(events.at(-1),"frame:"+128/60);c.frame(1);c.done();assert.equal(events.at(-1),"end");
});
test("réseau lent : pas de carte avant réponse, raccord identique après attente",()=>{
 const {c,events}=joinFixture();c.confirm(560);c.frame(1);c.done();assert.equal(events.at(-1),"wait");
 c.start({onFrame:t=>events.push("frame:"+t),onEnd:()=>events.push("end")});c.frame(0);
 assert.equal(events.at(-1),"frame:"+128/60);c.frame(1);c.done();assert.equal(events.at(-1),"end");
});
test("passer l'animation pendant la fin de déchirure : une seule finalisation",()=>{
 const {c,events}=joinFixture();c.confirm(560);c.start({onEnd:()=>events.push("end")});
 c.finishOpening();assert.equal(events.filter(x=>x==="end").length,1);assert(c.removed);assert.equal(c.finishOpening,null);
});
