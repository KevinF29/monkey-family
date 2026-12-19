const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// Exercise the actual production entry point up to the visual handoff, never a real RPC.
const raw=fs.readFileSync(process.env.MF_OPEN_SOURCE||'index.html','utf8');
const start=raw.indexOf('  async function open(o)');
const end=raw.indexOf('    const els=shown.map(s=>s.el);',start);
const code=end<0?raw:raw.slice(start,end)+'\n  }';
const ids=['PC-005','PC-003','PC-001','PC-004','PC-002'];
const cards=Object.fromEntries(['rare','super-rare','ultra-rare','epique','secret'].map((prk,i)=>['PC-00'+(i+1),{key:'PC-00'+(i+1),prk,pop:true}]));
function fixture(opts={}){
 const calls=[],events=[];let launch,resolve,reject;
 const c=vm.createContext({busy:false,mode:'pack',PSIDE:'pop',SRV:true,S:{stock:2},gift:false,limit:true,use3d:true,POPDECK:false,POPTEST:false,XP:null,idx:0,deckCards:[],popCinema:null,
 giftOn:()=>c.gift,popOn:()=>true,limitOn:()=>c.limit,XPK:()=>null,takePack:()=>{throw Error('classic path');},SKINS:{},SFX:{},VOICE:{prepareDeck:()=>Promise.resolve()},
 window:{MF_POP_CINEMA:{},MF_POP_PENDING:()=>c.pending||null,MF_POP_ACK:()=>events.push("ack"),MF_RPC:(name,args)=>{calls.push({name,args:JSON.parse(JSON.stringify(args))});return new Promise((ok,no)=>{resolve=ok;reject=no;});}},
 presentPopSealed:f=>{launch=f;c.mode='pop-sealed';},renderPacks:()=>events.push('render'),setHint:()=>{},setBtn:()=>{},say:s=>events.push(s),resetPopCinema:()=>events.push('reset'),P3:{show:()=>{}},srvRefresh:()=>events.push('refresh'),SRV_MSG:{no_pack:'empty'},
 popDeckCard:k=>cards[k],applyServer:s=>{events.push('state');c.S.stock=s.stock;},save:()=>events.push('save'),prepareDeckArt:cs=>{events.push('art:'+cs.map(x=>x.key).join(','));return Promise.resolve();},$:()=>({checked:false}),buildStack:cs=>events.push('stack:'+cs.map(x=>x.key).join(',')),openPopCinema:o=>events.push('cinema'),...opts});
 vm.runInContext(code+'\nthis.openReal=open;',c);
 return {c,calls,events,launch:()=>launch({model:{version:6}}),resolve:(r={cards:ids,fresh:['PC-003'],state:{stock:1}})=>resolve(r),reject:e=>reject(Error(e))};
}
test('inspection, rotation et ouverture concurrente : aucun RPC avant déchirure et exactement un après',async()=>{
 const f=fixture();await f.c.openReal();assert.equal(f.calls.length,0);await f.c.openReal();assert.equal(f.calls.length,0);
 const p=f.launch();await f.c.openReal({popSealed:true});assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0],{name:'mf_pop_open',args:{p_free:false}});assert.equal(f.events.includes('cinema'),false);
 f.resolve();await p;assert.deepEqual(Array.from(f.c.deckCards,x=>x.key),Object.keys(cards));assert.deepEqual(Array.from(f.c.S.popFresh),['PC-003']);assert.equal(f.c.S.stock,1);assert.deepEqual(f.events.slice(-4),['save','art:'+Object.keys(cards).join(','),'stack:'+Object.keys(cards).join(','),'cinema']);
});
test('cadeau choisi au départ : ne consomme jamais un booster normal si le cadeau disparaît',async()=>{
 const f=fixture({gift:true});await f.c.openReal();f.c.gift=false;const p=f.launch();assert.deepEqual(f.calls[0].args,{p_gift:true});f.reject('no_gift');await p;assert.equal(f.calls.length,1);assert(!f.events.includes('cinema'));
});
test('booster normal choisi : ne consomme pas un cadeau arrivé pendant la rotation',async()=>{
 const f=fixture();await f.c.openReal();f.c.gift=true;const p=f.launch();assert.deepEqual(f.calls[0].args,{p_free:false});f.resolve();await p;
});
test('réseau interrompu : aucune relance automatique, aucun affichage inventé',async()=>{
 const f=fixture();await f.c.openReal();const p=f.launch();f.reject('timeout');await p;assert.equal(f.calls.length,1);assert(f.events.some(x=>x.includes('incertain')));assert(f.events.includes('refresh'));assert(!f.events.includes('cinema'));
});
test('réponse incomplète, inconnue ou dupliquée : état serveur conservé, pas de fausse pile',async()=>{
 for(const ids0 of [ids.slice(0,4),[...ids.slice(0,4),'inconnue'],[...ids.slice(0,4),ids[0]]]){const f=fixture();await f.c.openReal();const p=f.launch();f.resolve({cards:ids0,state:{stock:1}});await p;assert.equal(f.c.S.stock,1);assert.equal(f.calls.length,1);assert(!f.events.includes('cinema'));assert(f.events.includes('state'));}
});
test('stock épuisé : aucun tirage ni présentation',async()=>{const f=fixture({S:{stock:0}});await f.c.openReal();assert.equal(f.calls.length,0);assert.equal(f.c.mode,'pack');});

test('reprise après rechargement, stock à zéro : reprend la demande normale sans repayer',async()=>{
 const f=fixture({S:{stock:0},pending:{id:"pending",p_free:false,p_gift:false}});await f.c.openReal();assert.equal(f.c.mode,'pop-sealed');const p=f.launch();assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0].args,{p_free:false});f.resolve({cards:ids,state:{stock:0}});await p;assert(f.events.includes('ack'));assert(f.events.includes('cinema'));
});
