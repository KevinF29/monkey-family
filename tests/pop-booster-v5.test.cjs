const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),zlib=require("node:zlib");
const {tearProgress,tearLift,mouthPosition,decode}=require("../pop-booster-v5.js");
const {boosterFrame}=require("../pop-cinema.js");
test("déformation locale progressive et symétrique gauche/droite",()=>{
 assert.equal(tearProgress(0,300),0);assert(tearProgress(150,300)>.67);assert.equal(tearProgress(-216,300),1);
 for(const d of [-1,1]){assert.equal(tearLift(-d*1.075,0,d),0);assert(tearLift(-d*1.075,.4,d)>.9);assert.equal(tearLift(d*1.075,.4,d),0);assert(tearLift(d*1.075,1,d)>.99);}
});
test("la bouche du sachet suit exactement le bord de sortie V5",()=>{
 for(let i=98;i<115;i++){const f=boosterFrame(i/60),mouth=mouthPosition(i/60,f);assert(Math.abs(640-(mouth+1.48)*235-(f.y+640+280-f.clip*560))<.001);}
 assert(Math.abs(mouthPosition(115/60,boosterFrame(115/60))+2.29)<.01);assert(mouthPosition(2.55,boosterFrame(2.55))<-5);
});
test("six vrais maillages Blender, textures intégrées et données valides",()=>{
 const dir="packs/pop-cinema-v1/",m=JSON.parse(fs.readFileSync(dir+"v5-model.json","utf8")),bytes=zlib.gunzipSync(fs.readFileSync(dir+"v5-mesh.bin.gz")),bin=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 assert.equal(m.groups.length,6);for(const n of ["intacte","sachet ouvert","bande déchirable"])assert.equal(m.groups.filter(g=>g.name.includes(n)).length,2);
 for(const g of m.groups)for(const p of g.parts){const pos=decode(bin,p.position),nor=decode(bin,p.normal),uv=decode(bin,p.uv,false),idx=decode(bin,p.indices,false);assert.equal(pos.length,nor.length);assert.equal(uv.length,pos.length/3*2);assert(idx.every(i=>i<pos.length/3));assert(pos.every(Number.isFinite));}
 for(const f of m.images)assert(fs.statSync(dir+f).size>0);
 assert.throws(()=>decode(bin,{offset:bin.byteLength,count:2,scale:1}),/invalide/);
});
test("chargement statique sans fetch, gzip ou CORS : données identiques",()=>{
 const vm=require("node:vm"),ctx={window:{}};vm.createContext(ctx);
 const base="packs/pop-cinema-v1/";
 for(const f of ["v5-geometry-2.js","v5-geometry-0.js","v5-textures-1.js","v5-geometry-1.js","v5-textures-0.js"])vm.runInContext(fs.readFileSync(base+f,"utf8"),ctx);
 const w=ctx.window;assert.equal(w.MF_V5_GEOMETRY_PARTS.length,3);
 assert(Buffer.from(w.MF_V5_GEOMETRY_PARTS.join(""),"base64").equals(zlib.gunzipSync(fs.readFileSync(base+"v5-mesh.bin.gz"))));
 for(const name of w.MF_V5_GEOMETRY_META.images)assert(Buffer.from(w.MF_V5_TEXTURES[name].split(",")[1],"base64").equals(fs.readFileSync(base+name)));
});
test("rotation amortie : suit le doigt, puis conserve l'inertie et revient de face",()=>{
 const {spinStep}=require("../pop-booster-v5.js");
 let s={angle:0,tilt:0,vx:0,vy:0,targetAngle:2,targetTilt:.2};
 for(let i=0;i<20;i++)s=spinStep(s,1/60,true);
 assert(Math.abs(s.angle-2)<.001);assert(Math.abs(s.tilt-.2)<.001);
 s.vx=10;s.vy=1;const a=s.angle;s=spinStep(s,1/60,false);assert(s.angle>a);
 for(let i=0;i<600;i++)s=spinStep(s,1/60,false);
 assert(Math.abs(s.angle-Math.round(s.angle/(2*Math.PI))*2*Math.PI)<.006);assert(Math.abs(s.tilt)<.006);assert(Math.abs(s.vx)<.025);
});
test("résolution élevée au repos, budget GPU limité pendant la rotation",()=>{
 const {pixelRatio}=require("../pop-booster-v5.js");
 assert.equal(pixelRatio(3,360,600),2.25);assert.equal(pixelRatio(3,360,600,true),1.5);
 assert(pixelRatio(3,1000,1000,true)<=1);assert.equal(pixelRatio(1,360,600),1);
});
test("surface adoucie : réduit les bosses sans toucher aux coutures ni aux bords",()=>{
 const {smoothBody}=require("../pop-booster-v5.js");
 const a=new Float32Array([0,0,.15,0,0,.10,1.075,0,.05,0,1.48,.10,0,-1.7,.02]);
 const b=smoothBody(a.slice(),1);
 assert(Math.abs(b[2]-b[5])<.015);assert.equal(b[8],a[8]);assert.equal(b[11],a[11]);assert.equal(b[14],a[14]);
 for(let i=0;i<a.length;i+=3){assert.equal(b[i],a[i]);assert.equal(b[i+1],a[i+1]);}
 const rear=smoothBody(new Float32Array([0,0,-.15]),-1);assert(Math.abs(rear[2]+b[2])<1e-6);
});
