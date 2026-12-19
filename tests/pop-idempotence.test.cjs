const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),{webcrypto}=require("node:crypto");
const src=fs.readFileSync(process.env.MF_POP_GUARD||"cloud.js","utf8");
const start=src.indexOf("  let popOpening=false;"),end=src.indexOf("  window.MF_RPC = (name, args) => {",start);
const code=end<0?src:src.slice(start,end);
function mock({data=new Map(),uid="a",rpc,storageError=false}={}){
 const window={},calls=[];
 const ctx=vm.createContext({window,session:{user:{id:uid}},CFG:{url:"fixture"},navigator:{},ready:Promise.resolve(),crypto:webcrypto,
 localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>{if(storageError)throw Error("quota");data.set(k,v);},removeItem:k=>data.delete(k)},
 rpcOne:async(name,a)=>{calls.push({name,...a});return rpc?rpc(a):{request_id:a.p_request,cards:["1","2","3","4","5"],state:{stock:1}};}});
 vm.runInContext(code+"\nthis.open=popOpenOnce;",ctx);return {window,calls,open:ctx.open,data};
}
test("timeout puis rechargement : même UUID, résultat et acquittement",async()=>{
 const a=mock({rpc:()=>{throw Error("timeout");}});await assert.rejects(a.open({}),/timeout/);const pending=a.window.MF_POP_PENDING();assert(pending);
 const b=mock({data:a.data});const res=await b.open({});assert.equal(b.calls[0].p_request,pending.id);assert.equal(b.calls[0].name,"mf_pop_open_safe");assert(b.window.MF_POP_PENDING());
 b.window.MF_POP_ACK({request_id:"stale"});assert(b.window.MF_POP_PENDING());b.window.MF_POP_ACK(res);assert.equal(b.window.MF_POP_PENDING(),null);
 await b.open({});assert.notEqual(b.calls[1].p_request,pending.id);
});
test("réponse perdue ou malformée : pas de nouvel identifiant",async()=>{
 const a=mock({rpc:()=>({cards:[],state:{}})});await assert.rejects(a.open({}),/pop_result_uncertain/);assert(a.window.MF_POP_PENDING());
});
test("erreur serveur métier : annulation avérée, prochaine demande nouvelle",async()=>{
 const a=mock({rpc:()=>{throw Error("no_pack");}});await assert.rejects(a.open({}),/no_pack/);assert.equal(a.window.MF_POP_PENDING(),null);
 const b=mock({data:a.data});await b.open({});assert.notEqual(b.calls[0].p_request,a.calls[0].p_request);
});
test("changement compte et cadeau : aucune confusion de demandes",async()=>{
 const a=mock();const r=await a.open({p_gift:true});await assert.rejects(a.open({p_free:true}),/pop_pending_other/);assert.equal(a.calls.length,1);
 const b=mock({data:a.data,uid:"b"});const q=await b.open({});assert.notEqual(q.request_id,r.request_id);assert.equal(a.window.MF_POP_PENDING().id,r.request_id);
});
test("sans stockage persistant : échec avant RPC",async()=>{
 const a=mock({storageError:true});await assert.rejects(a.open({}),/quota/);assert.equal(a.calls.length,0);
});
