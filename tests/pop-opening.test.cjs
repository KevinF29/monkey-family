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
 const c=vm.createContext({busy:false,mode:'pack',PSIDE:'pop',SRV:true,S:{stock:2},gift:false,limit:true,use3d:true,POPDECK:false,POPTEST:false,XP:null,idx:0,deckCards:[],popCinema:null,popPresentation:null,popSealed:null,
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
 f.resolve();await p;assert.deepEqual(Array.from(f.c.deckCards,x=>x.key),Object.keys(cards));assert.deepEqual(Array.from(f.c.S.popFresh),['PC-003']);assert.equal(f.c.S.stock,1);assert.deepEqual(f.events.slice(-5),['save','art:PC-001','art:'+Object.keys(cards).slice(1).join(','),'stack:'+Object.keys(cards).join(','),'cinema']);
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

test('bouton : utilise le booster déjà affiché, sans nouvelle présentation ni RPC',async()=>{
 let count=0;const f=fixture({popPresentation:{idle:true},popSealed:{launch:()=>count++}});
 await f.c.openReal();assert.equal(count,1);assert.equal(f.calls.length,0);assert.equal(f.c.mode,'pack');
});
function idleFixture(opts={}){
 const events=[],classes=new Set();let ctrl;
 const root={MF_POP_CINEMA:{create:()=>({enable:()=>events.push('enable'),fullscreen:()=>events.push('fullscreen'),clear:()=>events.push('clear')}),packDisplayMode:(use3d,model,reduce)=>use3d&&model&&!reduce?'3d':'2d',presentPack:(stage,o)=>mount('flat',o)},MF_POP_BOOSTER_V6:{present:(stage,o)=>mount('v6',o)}};
 function mount(kind,o){events.push(kind);ctrl={...o,remove:()=>events.push('remove'),launch:()=>o.onOpen({model:ctrl})};return ctrl;}
 const c=vm.createContext({window:root,mode:'pack',busy:false,popCinema:null,popSealed:null,popPresentation:null,popTestCards:null,use3d:true,reduce:false,S:{stock:2},limitOn:()=>true,stage:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),remove:k=>classes.delete(k)}},stack:{style:{}},P3:{show:()=>events.push('classic')},gsap:{set:()=>events.push('classic2d')},pack:{},SFX:{play:()=>{}},PSFX:()=>{},hidePack:()=>events.push('hideOld'),setHint:()=>{},setBtn:()=>{},backToPack:()=>events.push('cancel'),open:o=>events.push(o),...opts});
 vm.runInContext(raw.slice(raw.indexOf('  function getPopCinema()'),raw.indexOf('  function openPopCinema('))+'\nthis.sync=syncPopIdle;',c);
 return {c,events,classes,get ctrl(){return ctrl;}};
}
test('sélection Pop-Culture : V6 immédiatement, même modèle jusqu’à la déchirure',()=>{
 const f=idleFixture();f.c.sync(true,true,null);const model=f.ctrl;
 assert.equal(f.c.mode,'pack');assert(f.classes.has('mf-pop-idle'));assert.deepEqual(f.events.filter(x=>x==='v6'),['v6']);assert(!f.events.includes('fullscreen'));
 f.c.sync(true,true,null);assert.equal(f.ctrl,model);
 model.onOpen({cut:true,model});assert.equal(f.events.at(-1).model,model);assert.equal(f.events.at(-1).popIntent.gift,true);assert.equal(f.events.at(-1).popSealed,true);assert(!f.classes.has('mf-pop-idle'));assert.equal(f.events.filter(x=>x==='fullscreen').length,1);
 model.onOpen({cut:true,model});assert.equal(f.events.filter(x=>typeof x==='object').length,1);
});
test('retour classique, préférence 2D et stock épuisé préservés',()=>{
 const f=idleFixture({S:{stock:0}});f.c.sync(true,false,null);assert.equal(f.ctrl.canOpen(),false);f.c.S.stock=1;assert.equal(f.ctrl.canOpen(),true);
 f.c.sync(false,false,null);assert(f.events.includes('remove'));assert(f.events.includes('classic'));assert(!f.classes.has('mf-pop-idle'));
 f.c.use3d=false;f.c.sync(true,false,null);assert.equal(f.events.at(-1),'flat');assert.equal(f.c.mode,'pack');assert.equal(f.c.use3d,false);
});
test('ancien trait effacé au masquage et au prêt du canvas ; service worker valide',()=>{
 const clear=raw.slice(raw.indexOf('function clearCutOverlay()'),raw.indexOf('api.show=function(anim)',raw.indexOf('function clearCutOverlay()')));
 const st={cut:{},trail:1,guide:1,dirty:true};let clears=0;
 vm.runInNewContext(clear+';clearCutOverlay();',{st,cx2:{setTransform(){},clearRect(){clears++;}},cc:{width:100,height:100}});
 assert.deepEqual(st,{cut:null,trail:0,guide:0,dirty:false});assert.equal(clears,1);
 assert.match(raw,/api\.hide=function\(\)\{[^\n]*clearCutOverlay\(\);cc\.style\.display="none"/);
 assert.match(raw,/clearCutOverlay\(\);cc\.style\.display="none";cv\.before\(marker\)/);
 assert.doesNotThrow(()=>new vm.Script(fs.readFileSync('sw.js','utf8')));
});

test('sortie Pop : attend uniquement le premier artwork, jamais les 4 autres ou les sons',async()=>{
 const starts=[];let firstDone,restDone,voiceDone;
 const f=fixture({prepareDeckArt:cs=>{starts.push(cs.map(c=>c.key).join(','));return new Promise(ok=>{if(cs.length===1)firstDone=ok;else restDone=ok;});},VOICE:{prepareDeck:()=>new Promise(ok=>{voiceDone=ok;})}});
 await f.c.openReal();const p=f.launch();f.resolve();await new Promise(setImmediate);
 assert.deepEqual(starts,['PC-001']);assert(!f.events.includes('cinema'));assert.equal(f.calls.length,1);
 firstDone();await p;
 assert.deepEqual(starts,['PC-001','PC-002,PC-003,PC-004,PC-005']);assert(f.events.includes('cinema'));assert.equal(typeof restDone,'function');assert.equal(typeof voiceDone,'function');restDone();voiceDone();
});

test("V6 : création de pile avec les quatre faces arrière différées",async()=>{
 let deferred;const f=fixture({buildStack:(cs,flag)=>{deferred=flag;}});
 await f.c.openReal();const p=f.launch();f.resolve();await p;assert.equal(deferred,true);
 assert.match(raw,/deferredFront=deferRear&&c\.pop&&i>0;if\(!deferredFront\)paint\(cv,c,0\)/);
 assert.match(raw,/if\(s\.deferredFront\)\{s\.deferredFront=false;paint\(s\.cv,s\.c,0\);\}/);
});
