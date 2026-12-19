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
