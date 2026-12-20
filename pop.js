/* Monkey Family — Extension Pop-Culture (mode caché : visible seulement par l'admin)
   Cartes full art, 6 raretés propres à l'extension, booster et classeur séparés du jeu de base.
   Rien ici ne touche à la collection du jeu de base ni au serveur des boosters :
   les cartes de l'extension vivent dans la collection « popcards », la collection de test de l'admin dans data/users/<id>/pop. */
(function(){
"use strict";

/* ---------- catalogue de départ (onglet « Extension 1 » du Google Sheet) ----------
   ligne n → N° PC-00n | catégorie (J, F, B, A) | œuvre | personnage | nom de la carte | prénom | rareté */
const SEED_TXT=`J|Assassin's Creed|Ezio Auditore||Maxime|
A|Avatar|Bumi|Budri|Adrien|
A|Avatar|Toph|Beel'Toph|Brian|
A|Avatar|Zuko|ZukKyx|DarkKyx|
A|Avatar|Aang|Avatar Fredho|Fred|
A|Avatar|Ozai|Seigneur du feu Kubenaï|Kuben|
A|Avatar|Azula|AzulamesRr|Maxime|
A|Avatar|Sokka|Swokka|Sweevy|
A|Avatar|Iroh|Chelmaquiroh|Wes|
B|Batman|Batman||Maxime|
A|Bob l'éponge|Patrick||Adrien|
A|Bob l'éponge|Carlos||Fred|
A|Bob l'éponge|Mr. Crabbs||Kuben|
A|Bob l'éponge|Bob||Wes|
J|Borderland|Psycho||Adrien|
J|Borderland|Beau Jack|Beau Dark|DarkKyx|
J|Borderland|Etalon du cul||Sweevy|
F|Breaking Bad|Walter White|Walterdo White|Fred|
F|Breaking Bad|Jesse|Jamesse Pinkman|Maxime|
F|Breaking Bad|Walter et Jesse faisant de la Met||Groupe|
J|Brütal Legend|Eddie Riggs||DarkKyx|
B|Captain America|Captain America||Wes|
A|Code Lyoko|Todd||Brian|
A|Code Lyoko|Ulrich||DarkKyx|
A|Code Lyoko|Jeremy||Kuben|
A|Code Lyoko|Yumi||Wes|
J|Devil May Cry|Dante||Wes|
B|Dr. Strange|Dr. Strange||Brian|
B|Dragon Ball|Mr Satan|Mister Dridri|Adrien|
B|Dragon Ball|Vegeta|Vegegraal|Brian|
B|Dragon Ball|Beerus|Deeddus|DarkKyx|
B|Dragon Ball|Boo|Majin Bo|Fred|
B|Dragon Ball|Cell|Kubell|Kuben|
B|Dragon Ball|Freezer|JamesZerZer|Maxime|
B|Dragon Ball|Broly|Sweely|Sweevy|
B|Dragon Ball|Son Goku|Son Gomaque|Wes|
B|Dragon Ball|Combat Son Goku Vegeta||Groupe|
J|Duke Nukkem|Duke Nukkem||Sweevy|
A|Eyeshield 21|Shin||Brian|
A|Eyeshield 21|Sena||DarkKyx|
B|Eyeshield 21|Duel Sena Shin||Groupe|
F|Fast and Furious|Toretto||Fred|
F|Fast and Furious|Brian O'Connor||Maxime|
F|Fast and Furious|Scene iconique F&F7||Groupe|
J|FF7|Cloud||Brian|
B|Food Wars|Soma|Shokugeki no Chelmaque|Wes|
F|Friends|Scene de Friends||Groupe|Secret
B|Full Metal Alchemist|Louis Armstrong|Dridri Armstrong|Adrien|
B|Full Metal Alchemist|Scar|Beel'Scar|Brian|
B|Full Metal Alchemist|Roy Mustang|DarkKoy Mustang|DarkKyx|
B|Full Metal Alchemist|Alphonse|Fredho Elric|Fred|
B|Full Metal Alchemist|King Bradley|King Bradleni|Kuben|
B|Full Metal Alchemist|Ed|James Elric|Maxime|
B|Full Metal Alchemist|Envy|Sweenvy|Sweevy|
B|Full Metal Alchemist|Hugues|Chelmaes Hughes|Wes|
F|Game of Thrones|Ed Stark||Adrien|
F|Game of Thrones|Daenerys Targaryen||Brian|
F|Game of Thrones|Oberyn Martell||DarkKyx|
F|Game of Thrones|Varys||Fred|
F|Game of Thrones|Tyrion Lannister||Kuben|
F|Game of Thrones|Jamie Lannister||Maxime|
F|Game of Thrones|La Montagne||Sweevy|
F|Game of Thrones|Jon Snow||Wes|
J|Gears of War|Marcus Phenix||Adrien|
J|GTA|Trevor Collins||Kuben|
J|Hades|Zagreus||DarkKyx|
B|Haikyuu!!|Tsukishima|Dridrishima|Adrien|
F|Harry Potter|Sorcier Pousouffle||Adrien|
F|Harry Potter|Sorcier Gryffondor||Brian|
F|Harry Potter|Sorcier Serpentard||DarkKyx|
F|Harry Potter|Sorcier Pousouffle||Fred|
F|Harry Potter|Sorcier Pousouffle||Kuben|
F|Harry Potter|Sorcier Gryffondor||Maxime|
F|Harry Potter|Sorcier Serpentard||Sweevy|
F|Harry Potter|Sorcier Pousouffle||Wes|
B|Hawkeye|Hawkeye||Kuben|
J|Hitman|Agent 47||Fred|
B|Hulk|Hulk||Sweevy|
F|Indiana Jones|Indiana Jones||Kuben|
B|Iron Man|Iron Man||DarkKyx|
F|James Bond|James Bond||Maxime|
J|Kurby|Kurby||Kuben|
B|Kuroko no Basket|Momoi|Momodri|Adrien|
B|Kuroko no Basket|Aomine|Aomigraal|Brian|
B|Kuroko no Basket|Kise|DarKise|DarkKyx|
B|Kuroko no Basket|Kuroko|Fredhoko|Fred|
B|Kuroko no Basket|Murasakibara|Kubenibara|Kuben|
B|Kuroko no Basket|Kagami|KagajamesRr|Maxime|
B|Kuroko no Basket|Akashi|Sweevashi|Sweevy|
B|Kuroko no Basket|Midorima|Midorimaque|Wes|
F|Mad Max|Max||Maxime|
B|Mashle|Mashle|Sweemashle|Sweevy|
J|Megaman|Megaman||Adrien|
B|Naruto|Kakashi|Dridrishi Hatake|Adrien|
B|Naruto|Gai|Gaal Maito|Brian|
B|Naruto|Itachi|DarkKyx Uchiwa|DarkKyx|
B|Naruto|Naruto|Narudo Uzumaki|Fred|
B|Naruto|Sasuke|Sasubeni Uchiwa|Kuben|
B|Naruto|Kiba|Kibames Inuzuka|Maxime|
B|Naruto|Jiraiya|Jireevy|Sweevy|
B|Naruto|Orochimaru|Orochimaku|Wes|
B|Naruto|Combat Naruto Sasuke||Groupe|
B|One Piece|Kaido|Drido aux Cent Bêtes|Adrien|
B|One Piece|Fujitora|Fujitoraal|Brian|
B|One Piece|Luffy|Monkey D. DarkKy|DarkKyx|
B|One Piece|Mihawk|Dracule Mihok|Fred|
B|One Piece|Teach|Marshall D. Kubeach|Kuben|
B|One Piece|Ace|Portgas D. James|Maxime|
B|One Piece|Shanks|Sweevy le Roux|Sweevy|
B|One Piece|Zoro|Roronoa Chelmaque|Wes|
B|One Piece|Combat Luffy Barbe Noire||Groupe|
B|One Punch Man|Genos||Brian|
B|One Punch Man|Saitama||Fred|
J|Overwatch|Reinhardt||Adrien|
J|Overwatch|Tracer||Brian|
J|Overwatch|Chacal||DarkKyx|
J|Overwatch|Winston||Fred|
J|Overwatch|Cassidy||Kuben|
J|Overwatch|Soldat 76||Maxime|
J|Overwatch|Mei||Sweevy|
J|Overwatch|Ange||Wes|
A|Pokemon|Dresseur||Adrien|
A|Pokemon|Dresseur||Brian|
A|Pokemon|Dresseur||DarkKyx|
A|Pokemon|Dresseur||Fred|
A|Pokemon|Dresseur||Kuben|
A|Pokemon|Dresseur||Maxime|
A|Pokemon|Dresseur||Sweevy|
A|Pokemon|Dresseur||Wes|
F|Rambo|Rambo||Wes|
J|Red Dead Redemption|Arthur Morgan||Maxime|
F|Rocky Balboa|Rocky||Brian|
F|Seigneur des Anneaux|Gimli||Adrien|
F|Seigneur des Anneaux|Frodon||Brian|
F|Seigneur des Anneaux|Aragorn||DarkKyx|
F|Seigneur des Anneaux|Gollum||Fred|
F|Seigneur des Anneaux|Nazgul reunis|Les nazes gül|Groupe|Secret
F|Seigneur des Anneaux|Saroumane||Kuben|
F|Seigneur des Anneaux|Theoden||Maxime|
F|Seigneur des Anneaux|Legolas||Sweevy|
F|Seigneur des Anneaux|Gandalf||Wes|
B|Shaman King|Yoh|Asakura Beel'Yoh|Brian|
B|Shaman King|Hao|Asakura DarkHao|DarkKyx|
A|Simpsons|Style Simpsons||Adrien|
A|Simpsons|Style Simpsons||Brian|
A|Simpsons|Style Simpsons||DarkKyx|
A|Simpsons|Style Simpsons||Fred|
A|Simpsons|Style Simpsons||Kuben|
A|Simpsons|Style Simpsons||Maxime|
A|Simpsons|Style Simpsons||Sweevy|
A|Simpsons|Style Simpsons||Wes|
B|Solo Leveling|Sung Jin-Woo|Sung Darkin-woo|DarkKyx|
J|Sonic|Shadow||DarkKyx|
J|Sonic|Dr. Eggman||Fred|
J|Sonic|Sonic||Brian|
A|South Park|Style South Park||Adrien|
A|South Park|Style South Park||Brian|
A|South Park|Style South Park||DarkKyx|
A|South Park|Style South Park||Fred|
A|South Park|Style South Park||Kuben|
A|South Park|Style South Park||Maxime|
A|South Park|Style South Park||Sweevy|
A|South Park|Style South Park||Wes|
B|Spider Man|Spider Man||Maxime|
F|Star Wars|Yan Solo||Adrien|
F|Star Wars|Luke Skywalker||Brian|
F|Star Wars|Dark Sidious||DarkKyx|
F|Star Wars|Dark Maul||Fred|
F|Star Wars|Chewbacca||Kuben|
F|Star Wars|Anakin / ombre de Vador||Maxime|
F|Star Wars|Obi-Wan||Sweevy|
F|Star Wars|Yoda||Wes|
J|Super Mario|Waluigi||Adrien|
J|Super Mario|Luigi||DarkKyx|
J|Super Mario|Toad||Fred|
J|Super Mario|Boowser||Kuben|
J|Super Mario|Peach||Maxime|
J|Super Mario|Mario||Sweevy|
J|Super Mario|Wario||Wes|
B|Superman|Superman||Sweevy|
F|The Office|Scene style The Office||Groupe|Secret
J|The Witcher|Geralt de Riv||Sweevy|
B|Thor|Thor||Adrien|
A|Totally Spies|Alex||Brian|
A|Totally Spies|Jerry||Fred|
A|Totally Spies|Sam||Kuben|
A|Totally Spies|Clover||Wes|
A|Totally Spies|Pose des spies + Jerry||Groupe|
J|Uncharted|Nathan Drake||Sweevy|
B|Vision|Vision||Fred|
J|World of Warcraft|Leroy Jenkins||Adrien|
J|World of Warcraft|Malfurion||Brian|
J|World of Warcraft|Anduin||DarkKyx|
J|World of Warcraft|Garrosh||Fred|
J|World of Warcraft|Gul'dan||Kuben|
J|World of Warcraft|Roi-Liche||Maxime|
J|World of Warcraft|Uther||Sweevy|
J|World of Warcraft|Thrall||Wes|
A|Yu-Gi-Oh|Bakura||Adrien|
A|Yu-Gi-Oh|Joey||Brian|
A|Yu-Gi-Oh|Kaiba||DarkKyx|
A|Yu-Gi-Oh|Tristan||Fred|
A|Yu-Gi-Oh|Pegasus||Kuben|
A|Yu-Gi-Oh|Yugi||Maxime|
A|Yu-Gi-Oh|Le Pharaon||Sweevy|
A|Yu-Gi-Oh|Grand-père de Yugi||Wes|
A|Yu-Gi-Oh|Pharaon vs Kaiba||Groupe|
J|Zelda|Link||Adrien|`;

const EXT_NAME="Extension Pop-Culture";
const CATS=["Jeux vidéo","Film / Série","BD / Manga","Animé"];
const CAT_CODE={J:"Jeux vidéo",F:"Film / Série",B:"BD / Manga",A:"Animé"};
const CAT_ICO={"Jeux vidéo":"🎮","Film / Série":"🎬","BD / Manga":"📚","Animé":"📺"};
/* prénom (Google Sheet) → pseudo affiché sur la carte */
const POTES=[["DarkKyx","DarkKyx"],["Maxime","JamesRr"],["Fred","Fredho"],["Wes","Chelmaque"],["Sweevy","Sweevy"],["Brian","Beel'Graal"],["Adrien","Dridriix"],["Kuben","Kubeni"],["Groupe","Monkey Family"]];
const PSEUDO=Object.fromEntries(POTES);

/* ---------- raretés de l'extension ---------- */
const RAR=[
  {key:"rare",name:"Rare",sym:"star",a:"#1449c8",b:"#7fb4ff",tx:"#9cc8ff"},
  {key:"super-rare",name:"Super Rare",sym:"stars2",a:"#5a17c4",b:"#c799ff",tx:"#cfaaff"},
  {key:"ultra-rare",name:"Ultra Rare",sym:"pint",a:"#d45a06",b:"#ffc073",tx:"#ffb366",sheen:true},
  {key:"epique",name:"Épique",sym:"pad",a:"#b80f19",b:"#ff6f63",tx:"#ff8077",sheen:true},
  {key:"legendaire",name:"Légendaire",sym:"bigstar",a:"#b8820a",b:"#ffe27a",tx:"#ffd447",sheen:true,sparkle:true},
  {key:"secret",name:"Secret",sym:"monkey",a:"#ffffff",b:"#ffffff",tx:"#ffffff",sheen:true,sparkle:true,rainbow:true},
  /* ajoutée le 01/12/2026 : au-dessus de Secret, reflets cristal / diamant comme son cadre */
  {key:"ultime-secrete",name:"Ultime Secrète",sym:"diamond",a:"#5aa9e6",b:"#dff3ff",tx:"#e6f6ff",sheen:true,sparkle:true,crystal:true,dy:-52}
];
const CRYSTAL_CSS="conic-gradient(#ffffff,#bfe6ff,#dcc8ff,#ffd3ee,#c8fff0,#ffffff)",RAINBOW_CSS="conic-gradient(red,orange,yellow,lime,cyan,blue,violet,red)";
const rarCss=R=>R.rainbow?RAINBOW_CSS:R.crystal?CRYSTAL_CSS:R.a;
const RI=Object.fromEntries(RAR.map((r,i)=>[r.key,i]));
const RNAME=Object.fromEntries(RAR.map(r=>[r.name.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase(),r.key]));
/* taux provisoires (modifiables dans l'onglet « Taux ») : cartes 1 à 4, puis carte 5 */
/* taux validés le 01/12/2026 : 3 groupes de cartes dans chaque booster */
const DEF_RATES={s12:{"rare":70,"super-rare":22,"ultra-rare":8,"epique":0,"legendaire":0,"secret":0,"ultime-secrete":0},
                 s3:{"rare":60,"super-rare":27,"ultra-rare":12.5,"epique":0.5,"legendaire":0,"secret":0,"ultime-secrete":0},
                 s45:{"rare":0,"super-rare":35,"ultra-rare":30,"epique":22,"legendaire":9,"secret":3.5,"ultime-secrete":0.5}};
const RGROUPS=[["s12","Cartes 1 et 2",2],["s3","Carte 3",1],["s45","Cartes 4 et 5",2]];
const slotGroup=i=>i<2?"s12":i===2?"s3":"s45";
const PACK_SIZE=5;

const W=1060,H=1484,ART={x:96,y:114,w:868,h:1236,r:64};
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const lsGet=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};

/* ---------- cartes : catalogue de départ + modifications du Studio ---------- */
const SEED=SEED_TXT.split("\n").map((l,i)=>{const [c,sub,perso,nom,pr,rar]=l.split("|").map(s=>(s||"").trim());
  const rk=rar?RNAME[rar.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase()]:"";
  return {id:"PC-"+String(i+1).padStart(3,"0"),cat:CAT_CODE[c],sub,perso,name:nom||perso,pote:pr,rarity:rk||"rare",todo:!rk};});
let EDITS={};          // id -> champs modifiés (collection popcards)
let CARDS=[];          // catalogue fusionné, trié
const IMGS=new Map();  // asset -> état du chargement à la demande
const POP_PAINT=new WeakMap();
// low=true : miniature (classeur, vignettes) ; sinon l'image d'origine (booster, zoom, studio)
function imgOf(asset,low){if(!asset)return null;const key=low?"t:"+asset:asset;let e=IMGS.get(key);if(e&&(!e.retryAt||e.retryAt>Date.now()))return e.img;
  const im=new Image();im.decoding="async";e={img:im,pending:null,retryAt:0};IMGS.set(key,e);
  e.pending=new Promise(resolve=>{
    const finish=ok=>{im.onload=null;im.onerror=null;e.pending=null;if(!ok)e.retryAt=Date.now()+15000;else {onArt();if(typeof window.MF_POP_ART_READY==="function")window.MF_POP_ART_READY();}resolve(ok);};
    im.onload=()=>finish(true);im.onerror=()=>finish(false);
    Promise.resolve().then(()=>low&&window.MF_MEDIA.thumb?window.MF_MEDIA.thumb(asset):window.MF_MEDIA.url(asset)).then(u=>{im.src=u;},()=>finish(false));
  });return im;}
// l'image à dessiner selon le contexte : en vignette, la miniature d'abord ; en grand, l'original d'abord
const pickImg=(f,hi)=>!f?null:hi?(ok(f.img)?f.img:ok(f.timg)?f.timg:f.img):(ok(f.timg)?f.timg:ok(f.img)?f.img:f.timg||f.img);
function ensurePopArt(card,all,low){
  if(!card)return [];
  const jobs=[];
  for(const f of all?[card,...(card.forms||[])]:[card]){
    if(!f||!f.asset||ok(f.img))continue;
    if(low){if(ok(f.timg))continue;f.timg=imgOf(f.asset,true);const e=IMGS.get("t:"+f.asset);if(e&&e.pending)jobs.push(e.pending);continue;}
    f.img=imgOf(f.asset);const e=IMGS.get(f.asset);if(e&&e.pending)jobs.push(e.pending);
  }
  return jobs;
}
async function preparePopArt(ids,low=false){
  const jobs=ids.flatMap(id=>ensurePopArt(cardById(id),true,low));if(!jobs.length)return;
  let timer;try{await Promise.race([Promise.all(jobs),new Promise(resolve=>{timer=setTimeout(resolve,6000);})]);}finally{clearTimeout(timer);}
}
function rebuild(){
  const byId=new Map();
  SEED.forEach(s=>byId.set(s.id,{...s}));
  Object.entries(EDITS).forEach(([id,e])=>{const base=byId.get(id)||{id,cat:CATS[0],sub:"",perso:"",name:"",pote:"",rarity:"rare",custom:true};
    const m={...base,...e};if(e.rarity)m.todo=false;byId.set(id,m);});
  CARDS=[...byId.values()].filter(c=>!c.del&&c.name).map(c=>({...c,cat:CATS.includes(c.cat)?c.cat:CATS[0],rarity:RI[c.rarity]!=null?c.rarity:"rare"}));
  CARDS.sort((a,b)=>CATS.indexOf(a.cat)-CATS.indexOf(b.cat)||a.id.localeCompare(b.id,"fr",{numeric:true}));
  CARDS.forEach(c=>{c.R=RAR[RI[c.rarity]];c.img=IMGS.get(c.asset)?.img||null;c.timg=IMGS.get("t:"+c.asset)?.img||null;c.forms=(Array.isArray(c.forms)?c.forms:[]).filter(f=>f&&f.asset).map(f=>({asset:f.asset,zoom:+f.zoom||1,fx:+f.fx||0,fy:+f.fy||0,img:IMGS.get(f.asset)?.img||null,timg:IMGS.get("t:"+f.asset)?.img||null}));});
}
const cardById=id=>CARDS.find(c=>c.id===id);

/* ---------- dessin d'une carte (même rendu que l'atelier « Extension Full Art ») ---------- */
const FRAMES={};let SINGE=null,COVER=null;
function loadStatic(){
  RAR.forEach(R=>{const im=new Image();im.onload=()=>{THUMBS.clear();onArt();};im.src="packs/pop-cadre-"+R.key+".webp";FRAMES[R.key]=im;});
  SINGE=new Image();SINGE.onload=()=>{THUMBS.clear();onArt();};SINGE.src="packs/pop-singe.webp";
  COVER=new Image();COVER.src="packs/pop-cover.webp";
  if(document.fonts&&document.fonts.load)Promise.all([document.fonts.load("40px 'Dela Gothic One'"),document.fonts.load("700 30px 'Barlow Condensed'"),document.fonts.load("600 30px 'Barlow Condensed'")]).then(()=>{THUMBS.clear();onArt();}).catch(()=>{});
}
const ok=im=>im&&im.complete&&im.naturalWidth>0;
function rr(c,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function rainbowGrad(c,x0,y0,x1,y1,ph,alpha){const g=c.createLinearGradient(x0,y0,x1,y1);for(let i=0;i<=8;i++)g.addColorStop(i/8,`hsla(${(i*45+ph)%360},95%,62%,${alpha})`);return g;}
/* cristal (Ultime Secrète) : reflets pastel bleu glacier, lilas, rose, menthe qui glissent avec la phase */
function crystalGrad(c,x0,y0,x1,y1,ph,alpha){const g=c.createLinearGradient(x0,y0,x1,y1),hs=[205,265,320,165];
  for(let i=0;i<=8;i++){const h=hs[(i+Math.floor((ph||0)/45))%4];g.addColorStop(i/8,i%2?`hsla(${h},90%,82%,${alpha})`:`hsla(${h},100%,96%,${alpha})`);}return g;}
const crystalShadow=ph=>`hsl(${[205,265,320,165][Math.floor((ph||0)/90)%4]} 95% 78%)`;
function rarFill(c,R,x,y,w,h,ph){if(R.rainbow)return rainbowGrad(c,x,y,x+w,y+h,ph||0,1);if(R.crystal)return crystalGrad(c,x,y,x+w,y+h,ph||0,1);const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,R.b);g.addColorStop(.5,R.a);g.addColorStop(1,R.b);return g;}
/* certaines polices n'ont pas É, è, ê… : la lettre est dessinée nue et l'accent à la main */
function clusters(t){const out=[];for(const ch of t.normalize("NFD")){if(/[̀-ͯ]/.test(ch)&&out.length)out[out.length-1].m.push(ch);else out.push({b:ch,m:[]});}return out;}
const measureSafe=(c,t)=>clusters(t).reduce((s,k)=>s+c.measureText(k.b).width,0);
function drawMark(c,m,cx,y,s,up){
  const top=up?y-.39*s:y-.2*s,bot=up?y+.36*s:y+.3*s;
  c.save();c.lineCap="round";c.lineJoin="round";
  const line=(pts,w)=>{c.beginPath();pts.forEach(([px,py],i)=>i?c.lineTo(px,py):c.moveTo(px,py));if(c.__stroke){c.lineWidth=w+c.__stroke;c.strokeStyle=c.__strokeC;c.stroke();}c.lineWidth=w;c.strokeStyle=c.fillStyle;c.stroke();};
  if(m==="́")line([[cx-.05*s,top-.07*s],[cx+.09*s,top-.22*s]],.1*s);
  else if(m==="̀")line([[cx+.05*s,top-.07*s],[cx-.09*s,top-.22*s]],.1*s);
  else if(m==="̂")line([[cx-.13*s,top-.07*s],[cx,top-.2*s],[cx+.13*s,top-.07*s]],.09*s);
  else if(m==="̈")[-.1,.1].forEach(d=>{c.beginPath();c.arc(cx+d*s,top-.13*s,.055*s,0,Math.PI*2);c.fill();});
  else if(m==="̧")line([[cx,bot-.02*s],[cx+.03*s,bot+.07*s],[cx-.06*s,bot+.2*s]],.07*s);
  c.restore();
}
function textSafe(c,t,x,y,align){
  const s=parseFloat((c.font.match(/([\d.]+)px/)||[0,30])[1]),ks=clusters(t);
  const ws=ks.map(k=>c.measureText(k.b).width),total=ws.reduce((a,b)=>a+b,0);
  let sx=align==="center"?x-total/2:align==="right"?x-total:x;
  c.save();c.textAlign="left";
  if(c.__stroke){c.save();c.shadowColor="transparent";c.lineWidth=c.__stroke;c.strokeStyle=c.__strokeC;c.lineJoin="round";let px=sx;ks.forEach((k,i)=>{c.strokeText(k.b,px,y);px+=ws[i];});c.restore();}
  ks.forEach((k,i)=>{c.fillText(k.b,sx,y);const up=k.b!==k.b.toLowerCase();k.m.forEach(m=>drawMark(c,m,sx+ws[i]/2,y,s,up));sx+=ws[i];});
  c.restore();
}
function fit(c,t,max,start,min,family,weight){let size=start;const f=()=>c.font=`${weight||""} ${size}px ${family}`.trim();f();while(measureSafe(c,t)>max&&size>min){size-=2;f();}return size;}
function starPath(c,x,y,s,inner){c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?s*(inner||.45):s;c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);}c.closePath();}
function finish(c,fill,stroke,w){c.fillStyle=fill;c.fill();c.lineWidth=w||3;c.lineJoin="round";c.strokeStyle=stroke||"rgba(255,255,255,.9)";c.stroke();}
function pint(c,stroke){
  const top=-26,bot=26,tw=19,bw=14;
  const glass=()=>{c.beginPath();c.moveTo(-tw,top);c.lineTo(tw,top);c.lineTo(bw,bot);c.lineTo(-bw,bot);c.closePath();};
  glass();const g=c.createLinearGradient(-tw,0,tw,0);g.addColorStop(0,"#c97a0c");g.addColorStop(.45,"#f8c03c");g.addColorStop(1,"#b56a08");c.fillStyle=g;c.fill();
  c.save();glass();c.clip();c.fillStyle="#fff8e7";c.fillRect(-tw-2,top-2,tw*2+4,13);c.restore();
  c.fillStyle="#fff8e7";[[-11,top+1,7],[0,top-2,8],[11,top+1,7]].forEach(([dx,yy,r])=>{c.beginPath();c.arc(dx,yy,r,0,Math.PI*2);c.fill();});
  c.fillStyle="rgba(255,255,255,.7)";[[-5,6,2.2],[4,14,1.8],[-2,19,1.5]].forEach(([dx,yy,r])=>{c.beginPath();c.arc(dx,yy,r,0,Math.PI*2);c.fill();});
  glass();c.lineWidth=3;c.lineJoin="round";c.strokeStyle=stroke;c.stroke();
}
function pad(c,stroke){
  rr(c,-31,-15,62,30,14);finish(c,"#f4f2fa",stroke);
  [-1,1].forEach(d=>{c.beginPath();c.ellipse(d*20,10,11,13,d*-.35,0,Math.PI*2);finish(c,"#f4f2fa",stroke);});
  rr(c,-31,-15,62,24,14);c.fillStyle="#f4f2fa";c.fill();
  c.fillStyle="#2a1630";c.fillRect(-23,-3,13,5);c.fillRect(-19,-7,5,13);
  [["#3aa0ff",13,-6],["#ff4b45",20,0],["#39c463",6,0],["#ffc23a",13,6]].forEach(([col,bx,by])=>{c.beginPath();c.arc(bx,by,3.4,0,Math.PI*2);c.fillStyle=col;c.fill();});
}
function symbol(c,R,x,y,size){
  c.save();c.translate(x,y);const k=size/64;c.scale(k,k);const st="rgba(20,10,30,.55)";
  if(R.sym==="star"){starPath(c,0,3,34);finish(c,"#ffffff",st,3);}
  else if(R.sym==="stars2"){starPath(c,-15,8,23);finish(c,"#ffffff",st,3);starPath(c,15,-6,23);finish(c,"#ffffff",st,3);}
  else if(R.sym==="pint"){c.scale(1.1,1.1);pint(c,"rgba(255,255,255,.95)");}
  else if(R.sym==="pad"){pad(c,st);}
  else if(R.sym==="diamond"){c.shadowColor="#dff3ff";c.shadowBlur=20;
    const P=[[-40,-12],[-22,-34],[22,-34],[40,-12],[0,40]];c.beginPath();P.forEach(([px,py],i)=>i?c.lineTo(px,py):c.moveTo(px,py));c.closePath();
    const g=c.createLinearGradient(-40,-34,40,40);g.addColorStop(0,"#ffffff");g.addColorStop(.35,"#bfe6ff");g.addColorStop(.6,"#dcc8ff");g.addColorStop(.8,"#ffd3ee");g.addColorStop(1,"#c8fff0");finish(c,g,"#ffffff",3.5);
    c.shadowBlur=0;c.lineWidth=2;c.strokeStyle="rgba(90,120,170,.55)";c.beginPath();
    c.moveTo(-40,-12);c.lineTo(40,-12);c.moveTo(-22,-34);c.lineTo(-12,-12);c.lineTo(0,40);c.moveTo(22,-34);c.lineTo(12,-12);c.lineTo(0,40);c.moveTo(-12,-12);c.lineTo(0,-34);c.lineTo(12,-12);c.stroke();}
  else if(R.sym==="bigstar"){c.shadowColor="#fff3b0";c.shadowBlur=18;starPath(c,0,4,44,.42);const g=c.createLinearGradient(0,-44,0,44);g.addColorStop(0,"#fffbe6");g.addColorStop(.5,"#ffd447");g.addColorStop(1,"#e09a00");finish(c,g,"#ffffff",3.5);}
  c.restore();
}
function badge(c,R,x,y,r,ph){
  c.save();c.shadowColor="rgba(0,0,0,.55)";c.shadowBlur=14;
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);
  if(R.rainbow&&c.createConicGradient){const g=c.createConicGradient((ph||0)*Math.PI/180,x,y);for(let i=0;i<=6;i++)g.addColorStop(i/6,`hsl(${i*60} 95% 60%)`);c.fillStyle=g;}
  else if(R.crystal&&c.createConicGradient){const g=c.createConicGradient((ph||0)*Math.PI/180,x,y),hs=[205,265,320,165];for(let i=0;i<=8;i++)g.addColorStop(i/8,`hsl(${hs[i%4]} 95% ${i%2?80:94}%)`);c.fillStyle=g;}
  else c.fillStyle=rarFill(c,R,x-r,y-r,2*r,2*r,ph);
  c.fill();c.shadowBlur=0;c.lineWidth=4;c.strokeStyle="rgba(255,255,255,.95)";c.stroke();
  if(R.sym==="monkey"&&ok(SINGE)){c.beginPath();c.arc(x,y,r-9,0,Math.PI*2);c.clip();c.drawImage(SINGE,x-(r-7),y-(r-7),2*(r-7),2*(r-7));}
  else{c.beginPath();c.arc(x,y,r-10,0,Math.PI*2);const g=c.createRadialGradient(x,y-r*.3,4,x,y,r);g.addColorStop(0,R.a);g.addColorStop(1,"#0d0716");c.fillStyle=g;c.fill();
    c.lineWidth=2;c.strokeStyle="rgba(255,255,255,.35)";c.stroke();symbol(c,R.sym==="monkey"?{...R,sym:"bigstar"}:R,x,y,r*1.05);}
  c.restore();
}
function imgSize(im,zoom){const s=Math.max(ART.w/im.naturalWidth,ART.h/im.naturalHeight)*(zoom||1);return {dw:im.naturalWidth*s,dh:im.naturalHeight*s};}
function art(c,o){
  const A=ART,im=o.img;
  c.save();rr(c,A.x,A.y,A.w,A.h,A.r);c.fillStyle="#17121f";c.fill();c.clip();
  if(ok(im)){
    const {dw,dh}=imgSize(im,o.zoom);
    if(dw<A.w-.5||dh<A.h-.5){const cover=Math.max(A.w/im.naturalWidth,A.h/im.naturalHeight)*1.15,bw=im.naturalWidth*cover,bh=im.naturalHeight*cover;
      c.save();if(!o.cheap)c.filter="blur(30px) brightness(.6)";else c.globalAlpha=.45;c.drawImage(im,A.x+(A.w-bw)/2,A.y+(A.h-bh)/2,bw,bh);c.restore();}
    c.drawImage(im,A.x+(A.w-dw)/2+(o.fx||0)*A.w,A.y+(A.h-dh)/2+(o.fy||0)*A.h,dw,dh);
  }else{
    const g=c.createLinearGradient(0,A.y,0,A.y+A.h);g.addColorStop(0,"#2a1d3d");g.addColorStop(1,"#120c1b");c.fillStyle=g;c.fillRect(A.x,A.y,A.w,A.h);
    c.strokeStyle="rgba(255,255,255,.05)";c.lineWidth=2;for(let i=-A.h;i<A.w;i+=36){c.beginPath();c.moveTo(A.x+i,A.y+A.h);c.lineTo(A.x+i+A.h,A.y);c.stroke();}
    c.fillStyle="rgba(255,255,255,.5)";c.textAlign="center";c.textBaseline="middle";c.font="600 44px 'Barlow Condensed',sans-serif";
    c.fillText(o.asset?"Illustration en chargement…":"Illustration à venir",W/2,H/2-80);
    if(o.perso){c.font="500 32px Barlow,sans-serif";c.globalAlpha=.7;c.fillText(o.perso,W/2,H/2-30);c.globalAlpha=1;}
  }
  c.restore();
}
function textLayer(c,o,R,ph){
  const A=ART,title=(o.name||"").trim(),sub=(o.sub||"").trim(),pote=o.pote?(PSEUDO[o.pote]||o.pote):"";
  c.save();rr(c,A.x,A.y,A.w,A.h,A.r);c.clip();
  const g=c.createLinearGradient(0,A.y+A.h-480,0,A.y+A.h);g.addColorStop(0,"rgba(8,4,16,0)");g.addColorStop(.45,"rgba(8,4,16,.55)");g.addColorStop(1,"rgba(8,4,16,.92)");c.fillStyle=g;c.fillRect(A.x,A.y+A.h-480,A.w,480);
  c.restore();
  const L=152,BX=852,BR=66,dy=R.dy||0,titleY=(sub?1150:1176)+dy,subY=1214+dy,badgeY=(sub?1180:1176)+dy,max=BX-BR-26-L;  // dy : cadre aux bords plus épais (Ultime Secrète), textes remontés
  c.save();c.textBaseline="middle";
  if(pote){c.font="700 30px 'Barlow Condensed',sans-serif";const label=pote.toUpperCase(),tw=measureSafe(c,label)+40,py=(sub?1072:1098)+dy;
    c.save();rr(c,L-4,py-22,tw,44,22);c.fillStyle="rgba(10,6,20,.6)";c.fill();c.lineWidth=3;c.strokeStyle=R.rainbow?rainbowGrad(c,L,0,L+tw,0,ph,1):R.crystal?crystalGrad(c,L,0,L+tw,0,ph,1):R.tx;c.stroke();c.restore();
    c.fillStyle=R.rainbow?"#ffffff":R.tx;textSafe(c,label,L+16,py+1,"left");}
  c.__stroke=10;c.__strokeC="rgba(8,4,16,.85)";c.shadowColor=R.rainbow?`hsl(${ph%360} 90% 60%)`:R.crystal?crystalShadow(ph):R.a;c.shadowBlur=o.cheap?0:22;
  if(title){fit(c,title,max,70,24,"'Dela Gothic One','Arial Black',sans-serif");c.fillStyle="#ffffff";textSafe(c,title,L,titleY,"left");}
  c.shadowBlur=0;c.__stroke=7;
  if(sub){c.save();fit(c,sub,max-10,40,18,"'Barlow Condensed',sans-serif","600");c.fillStyle=R.rainbow?"#ffffff":R.tx;c.translate(L+4,subY);c.transform(1,0,-.18,1,0,0);textSafe(c,sub,0,0,"left");c.restore();}
  c.__stroke=0;badge(c,R,BX,badgeY,BR,ph);
  const fy=1298+dy,num=(o.id||"").toUpperCase();c.__stroke=6;c.__strokeC="rgba(8,4,16,.8)";
  if(num){c.font="700 32px 'Barlow Condensed',sans-serif";c.fillStyle="rgba(255,255,255,.9)";textSafe(c,num,L,fy,"left");}
  c.font="700 32px 'Barlow Condensed',sans-serif";const rn=R.name.toUpperCase().split("").join(" ");
  c.fillStyle=R.rainbow?rainbowGrad(c,BX-200,0,BX+60,0,ph,1):R.crystal?crystalGrad(c,BX-330,0,BX+60,0,ph,1):R.tx;textSafe(c,rn,908,fy,"right");
  c.__stroke=0;c.restore();
}
let fcv=null;
function frame(c,R,ph){
  const im=FRAMES[R.key];if(!ok(im))return;
  if(!R.rainbow){c.drawImage(im,0,0,W,H);return;}
  if(!fcv){fcv=document.createElement("canvas");fcv.width=530;fcv.height=742;}
  const f=fcv.getContext("2d");f.clearRect(0,0,530,742);f.globalCompositeOperation="source-over";f.drawImage(im,0,0,530,742);
  f.globalCompositeOperation="source-atop";f.globalAlpha=.36;f.fillStyle=rainbowGrad(f,0,0,530,742,ph,1);f.fillRect(0,0,530,742);
  f.globalAlpha=1;f.globalCompositeOperation="source-over";
  c.drawImage(im,0,0,W,H);c.drawImage(fcv,0,0,W,H);
}
function rand(seed){let s=seed;return()=>((s=(s*16807)%2147483647)/2147483647);}
function effects(c,R,ph){
  if(R.sheen){c.save();c.globalCompositeOperation="source-atop";const p=((ph%360)/360)*(W+H*2)-H,g=c.createLinearGradient(p,0,p+380,H);
    g.addColorStop(0,"rgba(255,255,255,0)");g.addColorStop(.5,R.rainbow||R.crystal?"rgba(255,255,255,.2)":"rgba(255,255,255,.13)");g.addColorStop(1,"rgba(255,255,255,0)");c.fillStyle=g;c.fillRect(0,0,W,H);c.restore();}
  if(R.sparkle){const rnd=rand(R.rainbow?29:R.crystal?41:17);c.save();c.globalCompositeOperation="source-atop";
    for(let i=0;i<(R.crystal?30:22);i++){const x=60+rnd()*(W-120),y=60+rnd()*(H-120),sz=8+rnd()*16,tw=(Math.sin(ph*Math.PI/30+i*1.7)+1)/2;if(tw<.2)continue;
      c.globalAlpha=tw;c.shadowColor=R.rainbow?`hsl(${(ph*2+i*40)%360} 95% 65%)`:R.crystal?`hsl(${[205,265,320,165][i%4]} 100% 80%)`:"#ffe27a";c.shadowBlur=16;c.fillStyle="#fff";
      c.beginPath();c.moveTo(x,y-sz);c.quadraticCurveTo(x,y,x+sz,y);c.quadraticCurveTo(x,y,x,y+sz);c.quadraticCurveTo(x,y,x-sz,y);c.quadraticCurveTo(x,y,x,y-sz);c.fill();}
    c.restore();}
}
/* cartes évolutives : plusieurs images qui défilent en fondu (même rythme que les cartes à formes du jeu classique) */
const FORM_T=1500,FORM_X=500,FORM_MAX=8;
const anyImg=f=>ok(f.img)?f.img:f.timg;  // original ou miniature, celle qui est prête
function formList(card){const l=[{img:anyImg(card),zoom:card.zoom,fx:card.fx,fy:card.fy}];(card.forms||[]).forEach(f=>{if(ok(anyImg(f)))l.push({...f,img:anyImg(f)});});return ok(anyImg(card))&&l.length>1?l:null;}
function formsNow(card){const l=formList(card);if(!l)return null;const n=l.length,t=performance.now()%(n*FORM_T),i=Math.floor(t/FORM_T),loc=t-i*FORM_T;
  const pick=f=>({img:f.img,zoom:f.zoom||1,fx:f.fx||0,fy:f.fy||0});
  return {cur:pick(l[i]),next:pick(l[(i+1)%n]),m:loc>FORM_T-FORM_X?(loc-(FORM_T-FORM_X))/FORM_X:0};}
const formCount=card=>{const l=card&&formList(card);return l?l.length:(card&&card.img?1:0);};
/* draw(canvas, carte, {phase, fx:effets animés, cheap:vignette, still:première image seulement}) — le canvas peut faire n'importe quelle taille au format carte */
const HI_MIN=520; // un canvas plus large que ça reçoit l'image d'origine
function draw(cv,card,o){
  o=o||{};
  const hi=o.hi!==undefined?o.hi:cv.width>HI_MIN;
  const jobs=o.noLoad?[]:ensurePopArt(card,!o.cheap&&!o.still,!hi);
  if(jobs.length){
    const sig=card.id+"|"+(hi?"H":"L")+"|"+card.asset+"|"+(card.forms||[]).map(f=>f.asset).join("|");
    if(POP_PAINT.get(cv)?.sig!==sig){
      const token={sig};POP_PAINT.set(cv,token);
      Promise.all(jobs).then(results=>{if(POP_PAINT.get(cv)!==token)return;POP_PAINT.delete(cv);if(results.some(Boolean)&&cv.isConnected)draw(cv,card,o);});
    }
  }else POP_PAINT.delete(cv);
  const c=cv.getContext("2d"),k=cv.width/W,R=card.R||RAR[RI[card.rarity]||0],ph=o.phase||0;
  c.save();c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,W,H);

  // la carte vue à la bonne définition (miniature en vignette, original en grand)
  const view={...card,img:pickImg(card,hi),forms:(card.forms||[]).map(f=>({...f,img:pickImg(f,hi)}))};
  const d={...view,cheap:o.cheap},F=o.cheap||o.still?null:formsNow(view);
  if(!F)art(c,d);
  else{art(c,{...d,...F.cur});
    if(F.m>0){c.save();c.globalAlpha=F.m*F.m*(3-2*F.m);art(c,{...d,...F.next});c.restore();
      const g=Math.sin(F.m*Math.PI);if(g>.02){c.save();rr(c,ART.x,ART.y,ART.w,ART.h,ART.r);c.clip();
        const r=c.createRadialGradient(W/2,H*.45,0,W/2,H*.45,W*.85);r.addColorStop(0,`rgba(255,255,255,${.6*g})`);r.addColorStop(.45,`rgba(190,230,255,${.28*g})`);r.addColorStop(1,"rgba(255,255,255,0)");
        c.fillStyle=r;c.fillRect(ART.x,ART.y,ART.w,ART.h);c.restore();}}}
  textLayer(c,d,R,ph);frame(c,R,ph);if(o.fx)effects(c,R,ph);
  c.restore();
}
/* vignettes : dessinées une fois sur un canvas partagé, gardées en images (peu de mémoire graphique, pas de zones noires sur téléphone) */
const THUMBS=new Map();let tcv=null,tq=[],tbusy=false;
const sigOf=c=>[c.id,c.name,c.sub,c.pote,c.rarity,c.asset,c.zoom,c.fx,c.fy,ok(c.img),ok(c.timg)].join("|");
const TPEND=new Map();
async function thumbURL(card){if(!card)return "";const jobs=ensurePopArt(card,false,true);if(jobs.length)await Promise.all(jobs);const s=sigOf(card),hit=THUMBS.get(card.id);if(hit&&hit.sig===s)return Promise.resolve(hit.url);
  const pk=card.id+"#"+s;if(TPEND.has(pk)){const j=tq.findIndex(x=>x.pk===pk);if(j>=0)tq.push(tq.splice(j,1)[0]);return TPEND.get(pk);}
  const pr=new Promise(res=>{tq.push({card,s,pk,res});pump();});TPEND.set(pk,pr);return pr;}
/* les vignettes demandées en dernier passent d'abord (l'écran affiché avant le reste) */
function pump(){if(tbusy||!tq.length)return;tbusy=true;const {card,s,pk,res}=tq.pop();TPEND.delete(pk);
  if(!tcv){tcv=document.createElement("canvas");tcv.width=318;tcv.height=445;}
  try{draw(tcv,card,{cheap:true});}catch(e){}
  tcv.toBlob(b=>{const old=THUMBS.get(card.id);if(old&&old.url)setTimeout(()=>URL.revokeObjectURL(old.url),4000);
    const url=b?URL.createObjectURL(b):"";THUMBS.set(card.id,{sig:s,url});res(url);tbusy=false;setTimeout(pump,0);},"image/webp",.85);}

const IO="IntersectionObserver" in window?new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;IO.unobserve(e.target);const c=cardById(e.target.dataset.id);
  if(c)thumbURL(c).then(u=>{if(e.target.isConnected&&e.target.src!==u)e.target.src=u;});}),{rootMargin:"300px"}):null;
function lazy(im,c){im.dataset.id=c.id;if(IO)IO.observe(im);else thumbURL(c).then(u=>{im.src=u;});}

/* ---------- collection de test (admin) ---------- */
const LS_COL="mf-pop-col-v1",LS_RATES="mf-pop-rates-v3";
/* collection Pop-Culture : tenue par le serveur (table inv, clés PC-xxx), reçue avec l'état du joueur */
let COL={owned:{},opened:0};
let ADMIN=false,ENABLED=false;const LISTEN=[];
/* animation d'ouverture de chaque rareté (choisie dans l'onglet Animations) : "Rareté classique:id" ou "Commune" = simple retournement */
const DEF_ANIM={"rare":"Pop:levelup","super-rare":"Pop:clap","ultra-rare":"Pop:succes","epique":"Pop:arcade","legendaire":"Pop:aura","secret":"Pop:hyper","ultime-secrete":"Pop:hyper"};
let ANIMCFG=Object.assign({},DEF_ANIM,lsGet("mf-pop-anim-v2",{})||{});
function saveAnim(){lsSet("mf-pop-anim-v2",ANIMCFG);if(DB&&ADMIN)DB.doc("popconfig/anim").set({...ANIMCFG,t:Date.now()}).catch(()=>{});}
const POPVAL={"rare":2,"super-rare":4,"ultra-rare":8,"epique":20,"legendaire":50,"secret":100,"ultime-secrete":250};  // bananes au recyclage (= mise de départ aux enchères)
function applyState(st){if(!st||typeof st!=="object")return;if(st.state)st=st.state;if(!st.owned)return;
  const o={};Object.entries(st.owned||{}).forEach(([k,n])=>{if(/^PC-/.test(k)&&+n>0)o[k]=+n;});
  const was=ENABLED;ENABLED=!!st.pop;COL={owned:o,opened:+st.popOpened||0};
  if(hub&&!hub.hidden){if(tab==="binder")renderBinder(true);}
  if(was!==ENABLED||true)LISTEN.forEach(f=>{try{f();}catch(e){}});}
const rpc=(n,a)=>window.MF_RPC?window.MF_RPC(n,a||{}):Promise.reject(new Error("offline"));
const errMsg=e=>{const m=String(e&&e.message||e);return /no_pack/.test(m)?"Plus de booster pour le moment.":/pop_closed/.test(m)?"L'extension n'est pas encore ouverte.":/no_cards/.test(m)?"Le catalogue n'est pas encore prêt.":"Connexion impossible : réessaie dans un instant.";};
let RATES=lsGet(LS_RATES,null)||JSON.parse(JSON.stringify(DEF_RATES));
let DB=null,UID=null,ASSETS=null;
let colT=0;
function saveRates(){lsSet(LS_RATES,RATES);if(DB)DB.doc("popconfig/rates").set({...RATES,t:Date.now()}).catch(()=>{});}
const nOwned=id=>COL.owned[id]||0;

/* ---------- tirage ---------- */
function pickRarity(tab){const tot=RAR.reduce((s,R)=>s+Math.max(0,+tab[R.key]||0),0);if(tot<=0)return "rare";
  let x=Math.random()*tot;for(const R of RAR){x-=Math.max(0,+tab[R.key]||0);if(x<0)return R.key;}return RAR[0].key;}
function rollPack(){
  const out=[],taken=new Set();
  for(let i=0;i<PACK_SIZE;i++){
    let rk=pickRarity(RATES[slotGroup(i)]||DEF_RATES.s45),ri=RI[rk],pool=[];
    while(ri>=0){pool=CARDS.filter(c=>c.rarity===RAR[ri].key&&!taken.has(c.id));if(pool.length)break;ri--;}
    if(!pool.length){ri=RI[rk];while(ri<RAR.length&&!pool.length){pool=CARDS.filter(c=>c.rarity===RAR[ri].key&&!taken.has(c.id));ri++;}}
    if(!pool.length)pool=CARDS.filter(c=>!taken.has(c.id));if(!pool.length)break;
    const c=pool[Math.floor(Math.random()*pool.length)];taken.add(c.id);out.push(c);
  }
  return out.sort((a,b)=>RI[a.rarity]-RI[b.rarity]);
}

/* ---------- interface ---------- */
const CSS=`
#popHub{position:fixed;inset:0;z-index:9000;background:var(--bg);color:var(--fg);display:grid;grid-template-rows:auto minmax(0,1fr);overscroll-behavior:contain}
#popHub[hidden]{display:none}
.ph-top{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap;padding:calc(env(safe-area-inset-top,0px) + 10px) max(16px,env(safe-area-inset-right,0px)) 10px max(16px,env(safe-area-inset-left,0px));border-bottom:1px solid var(--line);background:var(--panel)}
.ph-top h2{font-family:var(--display);font-weight:400;font-size:clamp(18px,3.2vw,24px);margin:0;letter-spacing:.02em}
.ph-top .tag{font:600 12px/1 var(--label);letter-spacing:.1em;text-transform:uppercase;padding:5px 8px;border-radius:99px;background:#5a17c4;color:#fff}
.ph-tabs{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;order:3;flex:1 1 100%}
@media (min-width:760px){.ph-tabs{order:0;flex:0 1 auto;margin-left:auto}}
.ph-sw{display:flex;border:1px solid var(--line);border-radius:99px;overflow:hidden;margin-left:auto}.ph-sw[hidden]{display:none}
.ph-sw button{appearance:none;border:0;background:transparent;color:var(--fg);padding:8px 14px;font:600 14px var(--ui);cursor:pointer;min-height:40px}
.ph-sw button[aria-pressed="true"]{background:#5a17c4;color:#fff}
.pc-rec{margin-top:18px;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;display:grid;gap:10px}.pc-rec h3{margin:0;font-size:17px}
.ph-x{margin-left:auto}@media (min-width:760px){.ph-x{margin-left:0}}
.ph-tabs button{flex:0 0 auto;appearance:none;border:1px solid var(--line);background:var(--field);color:var(--fg);border-radius:99px;padding:8px 14px;font:600 14px var(--ui);cursor:pointer}
.ph-tabs button[aria-selected="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.ph-x{appearance:none;border:0;background:none;color:var(--fg);font-size:26px;line-height:1;cursor:pointer;padding:4px 8px}
.ph-body{overflow:auto;-webkit-overflow-scrolling:touch}
.ph-pane{max-width:1100px;margin:0 auto;padding:18px max(16px,env(safe-area-inset-right,0px)) calc(env(safe-area-inset-bottom,0px) + 40px) max(16px,env(safe-area-inset-left,0px));display:grid;gap:18px}
.ph-pane[hidden]{display:none}
.ph-note{margin:0;color:var(--muted);font-size:14px}
.ph-btn{appearance:none;border:1px solid var(--line);background:var(--field);color:var(--fg);border-radius:8px;padding:10px 14px;font:600 15px var(--ui);cursor:pointer}
.ph-btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.ph-btn:disabled{opacity:.5;cursor:not-allowed}
.ph-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
/* booster */
.pb-stage{position:relative;border-radius:18px;overflow:hidden;min-height:min(78svh,720px);background:radial-gradient(circle at 50% 42%,#3a1563 0%,#12081f 70%);color:#f3eaff;display:grid;place-items:center;isolation:isolate;user-select:none;-webkit-user-select:none}
.pb-rays{position:absolute;left:50%;top:46%;width:160vmax;height:160vmax;margin:-80vmax 0 0 -80vmax;background:repeating-conic-gradient(from 0deg,var(--rc,#c799ff) 0 6deg,transparent 6deg 18deg);opacity:0;-webkit-mask-image:radial-gradient(circle,#000 0%,transparent 42%);mask-image:radial-gradient(circle,#000 0%,transparent 42%);transition:opacity .5s;animation:pbspin 18s linear infinite;pointer-events:none;z-index:0}
.pb-stage.rainbow .pb-rays{background:repeating-conic-gradient(from 0deg,#ff3b3b 0 5deg,transparent 5deg 12deg,#ffb020 12deg 17deg,transparent 17deg 24deg,#39d353 24deg 29deg,transparent 29deg 36deg,#3aa0ff 36deg 41deg,transparent 41deg 48deg,#b85cff 48deg 53deg,transparent 53deg 60deg)}
.pb-stage.lit .pb-rays{opacity:.42}
@keyframes pbspin{to{rotate:360deg}}
.pb-scene{position:relative;z-index:1;width:min(70vw,calc((min(78svh,720px) - 150px)*.57),340px);aspect-ratio:720/1268;perspective:1200px}
.pb-pack{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.3,1.4,.5,1);cursor:pointer;animation:pbfloat 3s ease-in-out infinite}
.pb-pack.flipped{transform:rotateY(180deg)}
.pb-pack img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;backface-visibility:hidden;-webkit-backface-visibility:hidden;filter:drop-shadow(0 18px 30px rgba(0,0,0,.6));pointer-events:none}
.pb-pack img.back{transform:rotateY(180deg)}
.pb-gl{position:absolute;left:-45%;right:-45%;top:-14%;bottom:-14%;width:190%;height:128%;display:block;touch-action:none;cursor:grab;outline:none}
.pb-gl.drag{cursor:grabbing}
.pb-gl:focus-visible{box-shadow:0 0 0 3px #ffd447;border-radius:14px}
.pb-scene.is3d .pb-pack{display:none}
.pb-pack.shake{animation:pbshake .6s linear}
.pb-pack.gone{transition:transform .5s ease-in,opacity .5s ease-in;transform:translateY(60vh) rotate(8deg);opacity:0;pointer-events:none;animation:none}
@keyframes pbfloat{50%{translate:0 -8px}}
@keyframes pbshake{0%,100%{rotate:0deg}15%{rotate:-4deg}30%{rotate:4deg}45%{rotate:-3deg}60%{rotate:3deg}75%{rotate:-1.5deg}90%{rotate:1.5deg}}
.pb-card{position:absolute;left:50%;top:50%;width:min(66vw,calc((min(78svh,720px) - 170px)*.714),330px);aspect-ratio:1060/1484;translate:-50% -54%;perspective:1400px;z-index:2;cursor:pointer}
.pb-card[hidden]{display:none}
.pb-flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .75s cubic-bezier(.3,1.25,.5,1)}
.pb-card.up .pb-flip{transform:rotateY(180deg)}
.pb-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:4.5%/3.2%;overflow:hidden}
.pb-face.back{background:#1b0b33 center/cover no-repeat;box-shadow:0 0 0 4px #ffd447 inset,0 16px 30px rgba(0,0,0,.5)}
.pb-face.front{transform:rotateY(180deg);border-radius:0;overflow:visible}
.pb-face.front canvas{width:100%;height:100%;display:block;filter:drop-shadow(0 0 22px var(--rc,#fff))}
.pb-card.enter{animation:pbin .45s cubic-bezier(.2,1.3,.4,1)}
@keyframes pbin{from{transform:translateY(40%) scale(.6);opacity:0}}
.pb-new{position:absolute;top:-4%;right:-4%;z-index:3;background:#ff3b6b;color:#fff;font:700 15px/1 var(--label);letter-spacing:.08em;padding:7px 10px;border-radius:99px;box-shadow:0 4px 12px rgba(0,0,0,.4);opacity:0;transition:opacity .3s .5s}
.pb-card.up .pb-new{opacity:1}
.pb-text{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 74px);text-align:center;z-index:3;font:600 16px/1.3 var(--ui);margin:0;padding:0 16px;min-height:2.6em;text-shadow:0 2px 8px rgba(0,0,0,.6)}
.pb-text b{display:block;font:400 24px/1.15 var(--display);color:var(--rc,#fff);letter-spacing:.04em;text-shadow:0 0 18px var(--rc,#fff)}
.pb-stage.rainbow .pb-text b{background:linear-gradient(90deg,#ff5a5a,#ffc23a,#53e07a,#4aa8ff,#c06bff);-webkit-background-clip:text;background-clip:text;color:transparent}
.pb-act{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);display:flex;gap:10px;justify-content:center;flex-wrap:wrap;z-index:4;padding:0 12px}
.pb-act .ph-btn{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.28);color:#fff}
.pb-act .ph-btn.primary{background:#ffd447;border-color:#ffd447;color:#2a1600}
.pb-count{position:absolute;top:12px;left:0;right:0;text-align:center;z-index:3;font:600 13px/1 var(--label);letter-spacing:.12em;text-transform:uppercase;opacity:.75}
.pb-recap{position:relative;z-index:2;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;width:min(96%,900px);padding:40px 0 110px}
.pb-recap[hidden]{display:none}
@media (max-width:640px){.pb-recap{grid-template-columns:repeat(3,minmax(0,1fr))}}
.pb-recap button{appearance:none;border:0;background:none;padding:0;cursor:pointer;position:relative;animation:pbin .4s backwards}
.pb-recap img{width:100%;aspect-ratio:1060/1484;display:block;filter:drop-shadow(0 6px 14px rgba(0,0,0,.5))}
.pb-recap .pb-new{opacity:1;font-size:11px;padding:5px 7px}
/* classeur */
.pc-head{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:18px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px}
.pc-head img{width:100%;border-radius:10px;display:block;box-shadow:0 10px 24px rgba(40,0,80,.35)}
@media (max-width:560px){.pc-head{grid-template-columns:110px minmax(0,1fr)}}
.pc-big{font:400 clamp(26px,5vw,40px)/1 var(--display);margin:0}
.pc-bars{display:grid;gap:6px;margin-top:10px}
.pc-bar{display:grid;grid-template-columns:minmax(0,120px) minmax(0,1fr) 54px;gap:8px;align-items:center;font-size:13px}
.pc-bar i{display:block;height:8px;border-radius:99px;background:var(--field);overflow:hidden}
.pc-bar i s{display:block;height:100%;background:var(--accent);text-decoration:none}
.pc-bar span:last-child{text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)}
.pc-chips{display:flex;gap:6px;flex-wrap:wrap}
.pc-chips button{appearance:none;border:1px solid var(--line);background:var(--field);color:var(--fg);border-radius:99px;padding:7px 12px;font:600 14px var(--ui);cursor:pointer}
.pc-chips button[aria-pressed="true"]{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.pc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}
@media (max-width:420px){.pc-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}}
.pc-cell{appearance:none;border:0;padding:0;background:none;cursor:pointer;position:relative;color:inherit;text-align:center}
.pc-cell img,.pb-recap img,.ps-item img{background:linear-gradient(160deg,#3a2758,#160e24);border-radius:5%/3.6%}
.pc-cell img[src],.pb-recap img[src],.ps-item img[src]{background:none}
.pc-cell img{width:100%;aspect-ratio:1060/1484;display:block}
.pc-cell .lock{width:100%;aspect-ratio:1060/1484;border-radius:8%/6%;background:repeating-linear-gradient(135deg,rgba(255,255,255,.04) 0 6px,transparent 6px 14px),linear-gradient(160deg,#2a1d3d,#120c1b);border:2px dashed rgba(160,140,200,.35);display:grid;place-content:center;gap:4px;color:#bdb3d6;font:700 15px/1.1 var(--label);letter-spacing:.06em}
.pc-cell .lock b{font:400 30px/1 var(--display);opacity:.5}
.pc-cell .cnt{position:absolute;top:4px;right:4px;background:rgba(10,6,20,.8);color:#fff;font:700 12px/1 var(--label);padding:4px 6px;border-radius:99px}
.pc-sec{font:600 13px/1 var(--label);text-transform:uppercase;letter-spacing:.12em;color:var(--muted);margin:10px 0 0;grid-column:1/-1}
/* zoom */
#popZoom{position:fixed;inset:0;z-index:9100;background:rgba(6,3,12,.92);display:grid;place-items:center;padding:16px}
#popZoom[hidden]{display:none}
#popZoom canvas{width:min(92vw,calc((100svh - 120px)*.714),560px);height:auto;aspect-ratio:1060/1484;touch-action:pan-y}
#popZoom .zb{position:absolute;top:50%;translate:0 -50%;appearance:none;border:0;background:rgba(255,255,255,.12);color:#fff;width:46px;height:46px;border-radius:50%;font-size:26px;cursor:pointer}
#popZoom .zb.l{left:10px}#popZoom .zb.r{right:10px}
#popZoom .zx{position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);right:12px;appearance:none;border:0;background:none;color:#fff;font-size:30px;cursor:pointer}
#popZoom .zc{position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);left:0;right:0;text-align:center;color:#d8cff0;font:600 14px var(--ui)}
/* studio */
.ps-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ps-bar input,.ps-bar select,.ps-form input,.ps-form select{background:var(--field);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:9px 11px;font:500 15px var(--ui);min-width:0}
.ps-bar input{flex:1 1 200px}
.ps-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px}
.ps-item{appearance:none;border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:6px;cursor:pointer;color:var(--fg);display:grid;gap:4px;text-align:left;font:500 12px/1.2 var(--ui)}
.ps-item img{width:100%;aspect-ratio:1060/1484;display:block}
.ps-item small{color:var(--muted)}
.ps-item .warn{color:#c25b00;font-weight:600}
.ps-ed{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}
.ps-ed[hidden]{display:none}
@media (max-width:760px){.ps-ed{grid-template-columns:minmax(0,1fr)}}
.ps-ed canvas{width:100%;max-width:420px;aspect-ratio:1060/1484;display:block;margin:0 auto;touch-action:none;cursor:grab}
.ps-form{display:grid;gap:12px;min-width:0}
.pe-forms{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.pe-forms>span{font-weight:600;margin-right:4px}
.pe-forms button{appearance:none;min-width:40px;height:40px;border-radius:8px;border:1px solid var(--line);background:var(--field);color:var(--fg);font:700 15px var(--ui);cursor:pointer}
.pe-forms button[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.ps-form label{display:grid;gap:5px;font:600 13px/1 var(--label);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.ps-form .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.ps-form input[type=range]{padding:0;accent-color:var(--accent)}
.ps-imp{display:grid;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px}
.ps-imp[hidden]{display:none}
.ps-imp textarea{width:100%;background:var(--field);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:10px;font:13px/1.4 ui-monospace,monospace;resize:vertical}
.ps-msg{min-height:1.4em;margin:0;font-size:14px}
.ps-msg.err{color:#d23b3b}.ps-msg.ok{color:#1f9a52}
/* taux */
.pt-tab{border-collapse:collapse;width:100%;max-width:760px;background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.pt-tab th,.pt-tab td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left}
.pt-tab input{width:76px;background:var(--field);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font:500 15px var(--ui)}
.pt-tab td{white-space:nowrap}.pt-tab input{width:64px}
.pt-dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:8px;vertical-align:-1px}
`;

let hub=null,tab="booster",catF="",zoomList=[],zoomI=0,zoomRaf=0;
function build(){
  const st=document.createElement("style");st.textContent=CSS;document.head.appendChild(st);
  hub=document.createElement("div");hub.id="popHub";hub.hidden=true;hub.setAttribute("role","dialog");hub.setAttribute("aria-modal","true");hub.setAttribute("aria-label",EXT_NAME);
  hub.innerHTML=`<div class="ph-top"><h2>${EXT_NAME}</h2>${ADMIN?`<span class="tag">Admin</span>`:""}
    <div class="ph-tabs" role="tablist">${ADMIN?[["binder","Classeur"],["studio","Studio"],["rates","Taux"],["anims","Animations"]].map(([k,l])=>`<button type="button" role="tab" data-tab="${k}">${l}</button>`).join(""):""}</div>
    <div class="ph-sw" id="phSw" role="group" aria-label="Choisir le classeur"><button type="button" data-sw="classic" aria-pressed="false">Classique</button><button type="button" data-sw="pop" aria-pressed="true">Pop-Culture</button></div>
    <button class="ph-x" type="button" id="phClose" aria-label="Fermer">×</button></div>
  <div class="ph-body">
    <section class="ph-pane" data-pane="booster">
      <div class="pb-stage" id="pbStage">
        <div class="pb-rays"></div><div class="pb-count" id="pbCount"></div>
        <div class="pb-scene" id="pbScene"><div class="pb-pack" id="pbPack" role="button" tabindex="0" aria-label="Ouvrir le booster">
          <img src="packs/pop-front.webp" alt=""><img class="back" src="packs/pop-back.webp" alt=""></div></div>
        <div class="pb-card" id="pbCard" hidden><div class="pb-flip"><div class="pb-face back"></div><div class="pb-face front"><canvas width="636" height="890"></canvas></div></div><span class="pb-new">NOUVELLE</span></div>
        <div class="pb-recap" id="pbRecap" hidden></div>
        <p class="pb-text" id="pbText">Touche le booster pour l'ouvrir</p>
        <div class="pb-act" id="pbAct"></div>
      </div>
      <p class="ph-note" id="pbNote">Booster de test (admin) : gratuit, il ne prend pas de booster à ton stock. Les cartes vont dans ta vraie collection Pop-Culture.</p>
    </section>
    <section class="ph-pane" data-pane="binder" hidden></section>
    <section class="ph-pane" data-pane="studio" hidden></section>
    <section class="ph-pane" data-pane="rates" hidden></section>
    <section class="ph-pane" data-pane="anims" hidden></section>
  </div>`;
  document.body.appendChild(hub);
  const z=document.createElement("div");z.id="popZoom";z.hidden=true;z.innerHTML=`<canvas width="1060" height="1484"></canvas><button class="zb l" type="button" aria-label="Carte précédente">‹</button><button class="zb r" type="button" aria-label="Carte suivante">›</button><button class="zx" type="button" aria-label="Fermer">×</button><div class="zc"></div>`;
  document.body.appendChild(z);
  $$(".ph-tabs button",hub).forEach(b=>b.addEventListener("click",()=>show(b.dataset.tab)));
  $("#phClose",hub).addEventListener("click",close);
  $("#phSw",hub).addEventListener("click",e=>{const b=e.target.closest("[data-sw]");if(b&&b.dataset.sw==="classic")toClassic();});
  {let sx=null,sy=0;const top=$(".ph-top",hub);top.addEventListener("pointerdown",e=>{sx=e.clientX;sy=e.clientY;});
    top.addEventListener("pointerup",e=>{if(sx==null)return;const dx=e.clientX-sx,dy=e.clientY-sy;sx=null;if(tab==="binder"&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))toClassic();});}
  z.querySelector(".zx").addEventListener("click",zoomClose);z.querySelector(".l").addEventListener("click",()=>zoomGo(-1));z.querySelector(".r").addEventListener("click",()=>zoomGo(1));
  z.addEventListener("click",e=>{if(e.target===z)zoomClose();});
  {let sx=null;z.addEventListener("pointerdown",e=>{sx=e.clientX;});z.addEventListener("pointerup",e=>{if(sx!=null&&Math.abs(e.clientX-sx)>50)zoomGo(e.clientX<sx?1:-1);sx=null;});}
  document.addEventListener("keydown",e=>{if(hub.hidden)return;
    if(!z.hidden){if(e.key==="Escape")zoomClose();else if(e.key==="ArrowLeft")zoomGo(-1);else if(e.key==="ArrowRight")zoomGo(1);return;}
    if(e.key==="Escape")close();});
  boosterInit();
}
let revealCb=null;
function open(t){if(typeof t!=="string")t="";if(t==="binder"||(!ADMIN&&!revealCb)){if(window.MF_OPEN_BINDER){if(hub)close();window.MF_OPEN_BINDER("pop");return;}}
  if(!hub)build();if(t)tab=t;if(tab==="booster"&&!revealCb)tab="studio";hub.hidden=false;document.documentElement.style.overflow="hidden";show(tab);}
function close(){hub.hidden=true;document.documentElement.style.overflow="";zoomClose();cancelAnimationFrame(pbRaf);
  if(revealCb){const f=revealCb;revealCb=null;pb={phase:"done",cards:[],i:0};try{f();}catch(e){}}}
function toClassic(){close();if(window.MF_OPEN_BINDER)window.MF_OPEN_BINDER();}
function show(t){
  /* le classeur s'ouvre dans le livre du jeu : on ne le retient pas comme onglet, sinon le bouton admin renverrait toujours au classeur */
  if(t==="binder"&&window.MF_OPEN_BINDER){if(tab==="binder")tab="studio";close();window.MF_OPEN_BINDER("pop");return;}
  tab=t;{const sw=$("#phSw",hub);if(sw)sw.hidden=t!=="binder";const nt=$("#pbNote",hub);if(nt)nt.hidden=!!revealCb;}$$(".ph-tabs button",hub).forEach(b=>b.setAttribute("aria-selected",b.dataset.tab===t));
  $$(".ph-pane",hub).forEach(p=>p.hidden=p.dataset.pane!==t);
  if(t==="binder"){if(window.MF_OPEN_BINDER){close();window.MF_OPEN_BINDER("pop");return;}renderBinder();}else if(t==="studio")renderStudio();else if(t==="rates")renderRates();else if(t==="anims")renderAnims();else boosterIdle();}
let artT=0;
function onArt(){clearTimeout(artT);artT=setTimeout(()=>{if(!hub||hub.hidden)return;if(tab==="binder")renderBinder(true);else if(tab==="studio"){renderList();edPaint();}},150);}

/* ----- booster ----- */
let pb=null;
/* ----- booster en 3D (WebGL, three.js déjà chargé par le jeu) : paquet gonflé, soudures crantées, reflets métallisés ----- */
const PB3=(function(){
  const api={ok:false,start(){},flip(){},reset(){},tear(cb){cb();}};
  const T=window.THREE;if(!T)return api;
  const cv=document.createElement("canvas");cv.className="pb-gl";cv.tabIndex=0;cv.setAttribute("role","button");cv.setAttribute("aria-label","Booster Pop-Culture : glisse pour le tourner, touche pour l'ouvrir");
  let renderer;
  try{renderer=new T.WebGLRenderer({canvas:cv,antialias:(window.devicePixelRatio||1)<1.5,alpha:true});}catch(e){return api;}
  if(!renderer.getContext())return api;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,window.innerWidth<700?1.5:2));
  renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.1,100);camera.position.set(0,0,8);
  /* studio : bandes lumineuses que l'emballage reflète */
  const pm=new T.PMREMGenerator(renderer),es=new T.Scene();es.background=new T.Color(0x120a1e);
  [[0xffffff,6,1.2,0,5,6],[0xffe3a0,1.5,8,-7,0,3],[0xd9b8ff,1.5,8,7,1,3],[0xff7ad9,8,1,0,-5,5],[0x8fd4ff,3,3,-4,4,-6],[0xffffff,2,6,5,-1,-6]].forEach(([c,w,h,x,y,z])=>{
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m);});
  scene.environment=pm.fromScene(es,.03).texture;pm.dispose();
  scene.add(new T.AmbientLight(0xffffff,.35));
  const key=new T.DirectionalLight(0xffffff,1.1);key.position.set(3,4,6);scene.add(key);
  const rim=new T.PointLight(0xc58bff,1.6,20);rim.position.set(-4,2,-3);scene.add(rim);
  const glint=new T.PointLight(0xfff1c4,1,14);scene.add(glint);
  /* forme : coussin gonflé, soudures en haut et en bas (bande dorée = 5 % de la hauteur) */
  const W=2,H=W*1210/692,SEAL=.05,PUFF=.17;
  const shape=(u,v)=>{const ax=Math.abs(u),ay=Math.abs(v),st=1-SEAL*2;
    const ex=Math.pow(Math.max(0,1-Math.pow(ax,2.4)),.55),ey=ay>=st?0:Math.pow(Math.max(0,1-Math.pow(ay/st,6)),.5);
    let z=PUFF*ex*ey+.004*ex*ey*Math.sin(v*5+u*1.5)
      +.007*ex*ey*Math.sin(v*9+Math.sin(u*2.2)*1.6)*Math.cos(u*3.2+v*1.3); /* quelques plis larges et doux */
    if(ay<st){const near=Math.exp(-(st-ay)*16); /* fronces qui partent des soudures, comme un vrai sachet */
      z+=near*ex*(.009*Math.sin(u*19+Math.sin(u*5)*.8)-.004);}
    if(ay>=st-.01)z+=.006*Math.min(1,(ay-(st-.01))/.02)*(.5+.5*Math.cos(u*Math.PI*36));
    return z;};
  const geo=new T.PlaneGeometry(W,H,120,200),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setZ(i,shape(pos.getX(i)/(W/2),pos.getY(i)/(H/2))+.0015);
  geo.computeVertexNormals();
  /* visuels : on ne garde que le paquet (le reflet violet sous la bande du bas est recadré) */
  const loader=new T.TextureLoader(),aniso=renderer.capabilities.getMaxAnisotropy();
  const mat=(src,iw,ih,x0,x1,y0,y1)=>{const t=loader.load(src,()=>draw());t.encoding=T.sRGBEncoding;t.anisotropy=aniso;
    t.repeat.set((x1-x0)/iw,(y1-y0)/ih);t.offset.set(x0/iw,(ih-y1)/ih);
    return new T.MeshPhysicalMaterial({map:t,transparent:true,alphaTest:.45,metalness:.42,roughness:.32,clearcoat:1,clearcoatRoughness:.18,envMapIntensity:1.15});};
  const front=new T.Mesh(geo,mat("packs/pop-front.webp",720,1271,15,707,6,1216));
  const back=new T.Mesh(geo,mat("packs/pop-back.webp",720,1266,15,707,6,1217));back.rotation.y=Math.PI;
  const pack=new T.Group();pack.add(front,back);scene.add(pack);
  const mats=[front.material,back.material];
  /* ombre douce */
  const sc=document.createElement("canvas");sc.width=sc.height=128;{const x=sc.getContext("2d"),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,"rgba(0,0,0,.55)");g.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=g;x.fillRect(0,0,128,128);}
  const shadow=new T.Mesh(new T.PlaneGeometry(2.6,.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(sc),transparent:true,depthWrite:false}));
  shadow.position.y=-H/2-.4;shadow.rotation.x=-Math.PI/2.2;scene.add(shadow);

  let rotY=-.35,rotX=.05,tY=-.35,tX=.05,vel=0,drag=false,moved=0,lx=0,ly=0,idle=0,raf=0,last=0,t0=performance.now();
  let anim=null; // {k:"tear",t,cb}
  const nearest=a=>Math.round((rotY-a)/(2*Math.PI))*2*Math.PI+a;
  function fit(){const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;
    const tn=Math.tan(T.MathUtils.degToRad(camera.fov/2));camera.position.z=Math.max(H*1.28/.9/2/tn,(W*1.5)/2/tn/camera.aspect);camera.updateProjectionMatrix();draw();}
  new ResizeObserver(fit).observe(cv);
  function visible(){return cv.isConnected&&!document.getElementById("popHub").hidden&&!cv.parentElement.hidden&&cv.clientWidth>0;}
  function draw(){if(visible())renderer.render(scene,camera);}
  function loop(now){
    if(!visible()){raf=0;return;}
    const dt=Math.min((now-last)/1000||0,.05);last=now;const t=(now-t0)/1000;
    if(!drag){idle+=dt;if(Math.abs(vel)>.0005){tY+=vel;vel*=.93;}if(idle>1.5&&!anim){tY+=reduce?0:dt*.35;tX+=(0-tX)*.02;}}
    rotY+=(tY-rotY)*.12;rotX+=(tX-rotX)*.12;
    let bob=reduce?0:Math.sin(t*1.6)*.06,sh=0,dy=0,op=1,rz=0;
    if(anim){anim.t+=dt;const a=anim.t;
      if(a<.6)sh=Math.sin(a*48)*.1*(1-a/.6);
      else{const k=Math.min(1,(a-.6)/.42);dy=-k*k*5;rz=k*.35;op=1-k;}
      if(a>=1.02){const cb=anim.cb;anim=null;cb();}}
    pack.rotation.set(rotX+(reduce?0:Math.sin(t*.9)*.03),rotY,sh*.6+rz);
    pack.position.set(sh*.25,bob+.05+dy,0);
    mats.forEach(m=>{m.opacity=op;});
    shadow.material.opacity=(.9-bob*2)*op;shadow.scale.setScalar(1-bob*.8);
    glint.position.set(Math.sin(t*.8)*3.5,Math.cos(t*.6)*2.5,3.5);
    renderer.render(scene,camera);raf=requestAnimationFrame(loop);
  }
  cv.addEventListener("pointerdown",e=>{if(anim)return;drag=true;moved=0;lx=e.clientX;ly=e.clientY;vel=0;cv.classList.add("drag");try{cv.setPointerCapture(e.pointerId);}catch(_){}});
  cv.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-lx,dy=e.clientY-ly;lx=e.clientX;ly=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
    tY+=dx*.011;vel=dx*.011;tX=Math.max(-.6,Math.min(.6,tX+dy*.006));idle=0;});
  const up=e=>{if(!drag)return;drag=false;cv.classList.remove("drag");if(e.type==="pointerup"&&moved<8){vel=0;api.onTap&&api.onTap();}};
  cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);
  cv.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();api.onTap&&api.onTap();}
    else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();tY+=e.key==="ArrowLeft"?-.4:.4;idle=0;}});
  cv.addEventListener("webglcontextlost",e=>{e.preventDefault();api.ok=false;const s=cv.parentElement;if(s)s.classList.remove("is3d");cv.remove();},false);
  Object.assign(api,{ok:true,
    mount(el){if(cv.parentElement!==el){el.appendChild(cv);el.classList.add("is3d");}fit();},
    start(){if(!raf&&visible()){last=performance.now();raf=requestAnimationFrame(loop);}},
    flip(){tY=nearest(Math.round(rotY/Math.PI)*Math.PI+Math.PI);idle=0;vel=0;},
    reset(){anim=null;tY=nearest(0)-.35;tX=.05;idle=0;vel=0;mats.forEach(m=>{m.opacity=1;});},
    tear(cb){if(reduce||!visible()){cb();return;}tY=nearest(0);tX=0;vel=0;anim={t:0,cb};api.start();}});
  return api;
})();
function boosterInit(){
  const pack=$("#pbPack"),card=$("#pbCard");
  card.querySelector(".back").style.backgroundImage="url(packs/pop-cover.webp)";
  if(PB3.ok){PB3.mount($("#pbScene"));PB3.onTap=()=>{if(pb&&pb.phase==="pack")tear();};}
  pack.addEventListener("click",e=>{if(pb&&pb.phase==="pack")tear();});
  pack.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();if(pb&&pb.phase==="pack")tear();}});
  card.addEventListener("click",()=>{if(!pb)return;if(pb.phase==="card"&&!pb.up)flipUp();else if(pb.phase==="card")nextCard();});
}
function setAct(btns){const a=$("#pbAct");a.innerHTML="";btns.forEach(([l,f,p])=>{const b=document.createElement("button");b.type="button";b.className="ph-btn"+(p?" primary":"");b.textContent=l;b.addEventListener("click",f);a.appendChild(b);});}
function setRc(R){const s=$("#pbStage");s.style.setProperty("--rc",R?(R.rainbow||R.crystal?"#ffffff":R.b):"#c799ff");s.classList.toggle("rainbow",!!(R&&R.rainbow));}
function boosterIdle(){
  if(pb&&pb.phase!=="pack"&&pb.phase!=="done")return;
  cancelAnimationFrame(pbRaf);
  pb={phase:"pack",cards:[],i:0,up:false};
  const pack=$("#pbPack");pack.className="pb-pack";$("#pbScene").hidden=false;$("#pbCard").hidden=true;$("#pbRecap").hidden=true;
  if(PB3.ok){PB3.reset();requestAnimationFrame(()=>PB3.start());}
  $("#pbStage").classList.remove("lit");setRc(null);
  $("#pbText").textContent=CARDS.length?(PB3.ok?"Fais tourner le booster du doigt · touche-le pour l'ouvrir":"Touche le booster pour l'ouvrir"):"Aucune carte dans l'extension pour le moment.";
  $("#pbCount").textContent=`${COL.opened||0} booster${(COL.opened||0)>1?"s":""} ouvert${(COL.opened||0)>1?"s":""} · ${Object.keys(COL.owned).filter(id=>cardById(id)).length}/${CARDS.length} cartes`;
  if(!ADMIN){setAct([]);return;}
  setAct([["Retourner le booster",()=>{if(PB3.ok)PB3.flip();else $("#pbPack").classList.toggle("flipped");}],["Ouvrir",()=>{if(pb.phase==="pack")tear();},true]]);
}
async function tear(){
  if(!CARDS.length||!pb||pb.phase!=="pack")return;
  pb.phase="tearing";setAct([]);$("#pbText").textContent="Ouverture…";
  const opening=pb;
  let res;try{res=await rpc("mf_pop_open",{p_free:true});}catch(e){
    if(pb===opening){pb.phase="pack";boosterIdle();$("#pbText").textContent=/pop_open_in_progress/.test(String(e?.message||e))?"Une ouverture Pop-Culture est déjà en cours.":"Résultat incertain : reprends le même booster depuis l’écran principal.";}return;}
  if(pb!==opening||hub.hidden){if(window.MF_APPLY)window.MF_APPLY(res.state);else applyState(res.state);window.MF_POP_ACK?.(res);if(pb===opening)pb.phase="done";return;}
  if(!setFromRes(res)){pb.phase="pack";boosterIdle();$("#pbText").textContent="Booster enregistré côté serveur, mais catalogue incomplet. Vérifie ton classeur.";return;}
  $("#pbText").textContent="";
  if(PB3.ok){PB3.tear(()=>{$("#pbScene").hidden=true;pb.i=0;showCard();});return;}
  const pack=$("#pbPack");pack.classList.remove("flipped");pack.classList.add("shake");
  setTimeout(()=>{pack.classList.add("gone");setTimeout(()=>{$("#pbScene").hidden=true;pb.i=0;showCard();},reduce?0:420);},reduce?0:600);
}
function setFromRes(res){
  const fresh=new Set(res.fresh||[]);const cards=(res.cards||[]).map(cardById).filter(Boolean);if(!cards.length||cards.length!==(res.cards||[]).length){if(window.MF_APPLY)window.MF_APPLY(res.state);else applyState(res.state);window.MF_POP_ACK?.(res);return false;}
  cards.sort((a,b)=>RI[a.rarity]-RI[b.rarity]);pb.cards=cards.map(c=>({c,fresh:fresh.has(c.id)}));
  if(window.MF_APPLY)window.MF_APPLY(res.state);else applyState(res.state);window.MF_POP_ACK?.(res);return true;}
/* le booster a été déchiré sur l'écran principal : on montre ses cartes ici, puis on revient */
function reveal(res,onClose){
  if(!hub)build();revealCb=onClose||null;
  pb={phase:"pack",cards:[],i:0,up:false};if(!setFromRes(res)){const f=revealCb;revealCb=null;f&&f();return false;}
  tab="booster";hub.hidden=false;document.documentElement.style.overflow="hidden";
  $$(".ph-tabs button",hub).forEach(b=>b.setAttribute("aria-selected",b.dataset.tab==="booster"));$$(".ph-pane",hub).forEach(p=>p.hidden=p.dataset.pane!=="booster");
  {const sw=$("#phSw",hub);if(sw)sw.hidden=true;const nt=$("#pbNote",hub);if(nt)nt.hidden=true;}
  if(PB3.ok)PB3.reset();$("#pbScene").hidden=true;$("#pbRecap").hidden=true;pb.i=0;showCard();return true;}
let pbRaf=0;
function showCard(){
  const e=pb.cards[pb.i];if(!e){return recap();}
  pb.phase="card";pb.up=false;const card=$("#pbCard");card.hidden=false;card.classList.remove("up","enter");void card.offsetWidth;card.classList.add("enter");
  card.querySelector(".pb-new").style.display=e.fresh?"":"none";
  $("#pbStage").classList.remove("lit");setRc(null);
  $("#pbCount").textContent=`Carte ${pb.i+1} / ${pb.cards.length}`;
  $("#pbText").textContent="Touche la carte pour la retourner";
  const cv=card.querySelector("canvas");cancelAnimationFrame(pbRaf);draw(cv,e.c,{phase:0});
  setAct([["Tout révéler",revealAll]]);
}
function flipUp(){
  const e=pb.cards[pb.i];pb.up=true;const card=$("#pbCard");card.classList.add("up");
  const R=e.c.R;setTimeout(()=>{setRc(R);$("#pbStage").classList.add("lit");},reduce?0:280);
  const t=$("#pbText");t.innerHTML="";const b=document.createElement("b");b.textContent=R.name;t.append(b,document.createTextNode(e.c.name+(e.fresh?" · nouvelle !":` · ×${nOwned(e.c.id)}`)));
  const cv=card.querySelector("canvas");cancelAnimationFrame(pbRaf);
  if((R.sheen||R.rainbow||formList(e.c))&&!reduce){const t0=performance.now();const loop=()=>{draw(cv,e.c,{phase:((performance.now()-t0)/40)%360,fx:true});pbRaf=requestAnimationFrame(loop);};loop();}
  else draw(cv,e.c,{fx:true});
  setAct([[pb.i<pb.cards.length-1?"Carte suivante":"Voir le récap",nextCard,true]]);
}
function nextCard(){cancelAnimationFrame(pbRaf);pb.i++;if(pb.i>=pb.cards.length)recap();else showCard();}
function revealAll(){cancelAnimationFrame(pbRaf);recap();}
function recap(){
  pb.phase="done";cancelAnimationFrame(pbRaf);$("#pbCard").hidden=true;$("#pbScene").hidden=true;
  const best=pb.cards.reduce((m,e)=>RI[e.c.rarity]>RI[m.c.rarity]?e:m,pb.cards[0]);setRc(best&&best.c.R);$("#pbStage").classList.add("lit");
  $("#pbCount").textContent="Récap du booster";$("#pbText").textContent="";
  const rc=$("#pbRecap");rc.hidden=false;rc.innerHTML="";
  pb.cards.forEach((e,i)=>{const b=document.createElement("button");b.type="button";b.style.animationDelay=(i*.08)+"s";b.setAttribute("aria-label",e.c.name+", "+e.c.R.name);
    const im=document.createElement("img");im.alt="";b.appendChild(im);if(e.fresh){const n=document.createElement("span");n.className="pb-new";n.textContent="NOUVELLE";b.appendChild(n);}
    thumbURL(e.c).then(u=>{im.src=u;});b.addEventListener("click",()=>zoomOpen(pb.cards.map(x=>x.c),i));rc.appendChild(b);});
  if(revealCb){setAct([["Voir le classeur",()=>{const f=revealCb;revealCb=null;try{f();}catch(e){}show("binder");}],["Terminer",close,true]]);return;}
  setAct([["Voir le classeur",()=>show("binder")],["Ouvrir un autre booster",()=>{pb.phase="done";boosterIdle();},true]]);
}

/* ----- classeur ----- */
let binderSig="";
function renderBinder(soft){
  const pane=$('[data-pane="binder"]',hub);
  const owned=CARDS.filter(c=>nOwned(c.id));
  const sig=CARDS.length+"|"+catF+"|"+JSON.stringify(COL.owned);
  if(soft&&sig===binderSig){$$("img[data-id]",pane).forEach(im=>{const c=cardById(im.dataset.id);if(c)lazy(im,c);});return;}
  binderSig=sig;
  const bars=[["Toutes",CARDS],...CATS.map(k=>[k,CARDS.filter(c=>c.cat===k)])].map(([k,l])=>{const n=l.filter(c=>nOwned(c.id)).length;
    return `<div class="pc-bar"><span>${k==="Toutes"?"<b>Total</b>":CAT_ICO[k]+" "+esc(k)}</span><i><s style="width:${l.length?n/l.length*100:0}%"></s></i><span>${n}/${l.length}</span></div>`;}).join("");
  const list=CARDS.filter(c=>!catF||c.cat===catF);
  let html=`<div class="pc-head"><img src="packs/pop-cover.webp" alt="Couverture du classeur ${EXT_NAME}"><div><p class="pc-big">${owned.length} / ${CARDS.length}</p><p class="ph-note">cartes de l'extension dans ta collection</p><div class="pc-bars">${bars}</div></div></div>
    <div class="pc-chips">${[["","Tout"],...CATS.map(k=>[k,CAT_ICO[k]+" "+k])].map(([k,l])=>`<button type="button" data-cat="${esc(k)}" aria-pressed="${catF===k}">${esc(l)}</button>`).join("")}</div>
    <div class="pc-grid">`;
  let last="";
  list.forEach(c=>{if(!catF&&c.cat!==last){last=c.cat;html+=`<p class="pc-sec">${CAT_ICO[c.cat]} ${esc(c.cat)}</p>`;}
    const n=nOwned(c.id);
    html+=n?`<button class="pc-cell" type="button" data-z="${c.id}" aria-label="${esc(c.name)}"><img data-id="${c.id}" alt="">${n>1?`<span class="cnt">×${n}</span>`:""}</button>`
           :`<div class="pc-cell" aria-label="Carte ${c.id} non obtenue"><div class="lock"><b>?</b>${c.id}</div></div>`;});
  const dbl=RAR.map(R=>{let n=0;CARDS.forEach(c=>{if(c.rarity===R.key&&nOwned(c.id)>1)n+=nOwned(c.id)-1;});return {R,n,v:n*POPVAL[R.key]};}).filter(x=>x.n);
  const tot=dbl.reduce((a,x)=>a+x.v,0),totN=dbl.reduce((a,x)=>a+x.n,0);
  html+=`</div><section class="pc-rec"><h3>Doubles</h3>${totN?`<p class="ph-note">Tu as ${totN} carte${totN>1?"s":""} en double. Recycle-les en bananes (tu gardes toujours un exemplaire de chaque carte) ou mets-les aux enchères.</p>
    <div class="ph-row">${dbl.map(x=>`<button class="ph-btn" type="button" data-rec="${x.R.key}">${esc(x.R.name)} ×${x.n} · +${x.v} 🍌</button>`).join("")}<button class="ph-btn primary" type="button" data-rec="">Tout recycler · +${tot} 🍌</button></div>`
    :`<p class="ph-note">Pas de double pour l'instant. Valeur d'un double : ${RAR.map(R=>`${esc(R.name)} ${POPVAL[R.key]} 🍌`).join(" · ")}.</p>`}<p class="ph-note" id="pcRecMsg" role="status"></p></section>
    <p class="ph-note">Le classeur de l'extension est séparé du classeur classique.</p>`;
  pane.innerHTML=html;
  $$(".pc-chips button",pane).forEach(b=>b.addEventListener("click",()=>{catF=b.dataset.cat;renderBinder();}));
  $$("img[data-id]",pane).forEach(im=>lazy(im,cardById(im.dataset.id)));
  $$("[data-z]",pane).forEach(b=>b.addEventListener("click",()=>{const l=list.filter(c=>nOwned(c.id));zoomOpen(l,l.findIndex(c=>c.id===b.dataset.z));}));
  $$("[data-rec]",pane).forEach(b=>b.addEventListener("click",async()=>{
    if(b.dataset.sure!=="1"){b.dataset.sure="1";const t=b.textContent;b.textContent="Confirmer ?";setTimeout(()=>{if(b.isConnected&&b.dataset.sure==="1"){b.dataset.sure="";b.textContent=t;}},4000);return;}
    $$("[data-rec]",pane).forEach(x=>x.disabled=true);
    try{const res=await rpc("mf_pop_recycle",{p_rarity:b.dataset.rec||null});if(window.MF_APPLY)window.MF_APPLY(res.state);else applyState(res.state);
      binderSig="";renderBinder();const m=$("#pcRecMsg",pane);if(m)m.textContent=`Doubles recyclés : +${+res.gain||0} 🍌`;}
    catch(e){const m=$("#pcRecMsg",pane);if(m)m.textContent=errMsg(e);$$("[data-rec]",pane).forEach(x=>x.disabled=false);}}));
}

/* ----- zoom ----- */
function zoomOpen(list,i){zoomList=list;zoomI=Math.max(0,i);$("#popZoom").hidden=false;zoomPaint();}
function zoomClose(){const z=$("#popZoom");if(z)z.hidden=true;cancelAnimationFrame(zoomRaf);}
function zoomGo(d){if(zoomList.length<2)return;zoomI=(zoomI+d+zoomList.length)%zoomList.length;zoomPaint();}
function zoomPaint(){
  const z=$("#popZoom"),cv=z.querySelector("canvas"),c=zoomList[zoomI];if(!c)return;cancelAnimationFrame(zoomRaf);
  const R=c.R;z.querySelector(".zc").textContent=`${c.name} · ${R.name} · ${zoomI+1}/${zoomList.length}`;
  z.querySelectorAll(".zb").forEach(b=>b.hidden=zoomList.length<2);
  if((R.sheen||R.rainbow||formList(c))&&!reduce){const t0=performance.now();const loop=()=>{draw(cv,c,{phase:((performance.now()-t0)/40)%360,fx:true});zoomRaf=requestAnimationFrame(loop);};loop();}
  else draw(cv,c,{fx:true});
}

/* ----- studio ----- */
let sQ="",sCat="",sRar="",sImg="",sPote="",ed=null;
function renderStudio(){
  const pane=$('[data-pane="studio"]',hub);
  if(!pane.dataset.built){pane.dataset.built=1;
    pane.innerHTML=`<p class="ph-note">Ajoute l'illustration de chaque carte et règle son cadrage. Le nom, l'œuvre (sous-titre) et la rareté s'affichent en bas de la carte. Les cartes de départ viennent de l'onglet « Extension 1 » du Google Sheet.</p>
    <div class="ps-ed" id="psEd" hidden></div>
    <div class="ps-bar"><input type="search" id="psQ" placeholder="Chercher un nom, une œuvre, un pote…" aria-label="Chercher">
      <select id="psCat" aria-label="Catégorie"><option value="">Toutes les catégories</option>${CATS.map(k=>`<option>${esc(k)}</option>`).join("")}</select>
      <select id="psRar" aria-label="Rareté"><option value="">Toutes les raretés</option>${RAR.map(R=>`<option value="${R.key}">${R.name}</option>`).join("")}<option value="todo">Rareté à définir</option></select>
      <select id="psPote" aria-label="Pote incarné"><option value="">Tous les potes</option>${POTES.map(([pr,ps])=>`<option value="${esc(pr)}">${esc(ps)}${ps!==pr?` (${esc(pr)})`:""}</option>`).join("")}</select>
      <select id="psImg" aria-label="Illustration"><option value="">Avec ou sans image</option><option value="no">Sans image</option><option value="yes">Avec image</option></select>
      <button class="ph-btn primary" type="button" id="psNew">+ Nouvelle carte</button><button class="ph-btn" type="button" id="psImp">📋 Importer du Google Sheet</button></div>
    <div class="ps-imp" id="psImpBox" hidden>
      <p class="ph-note">Dans l'onglet « Extension 1 », sélectionne les colonnes A à H (de « N° » à « Statut »), copie (Ctrl+C) puis colle ici. Les noms, œuvres, catégories, prénoms et raretés remplis sont mis à jour ; les illustrations et cadrages déjà faits sont gardés. Une ligne sans N° reçoit le numéro suivant.</p>
      <textarea id="psImpTxt" rows="6" placeholder="Colle ici les lignes copiées du Google Sheet"></textarea>
      <div class="ph-row"><button class="ph-btn primary" type="button" id="psImpGo">Importer</button><button class="ph-btn" type="button" id="psImpX">Fermer</button></div>
      <p class="ps-msg" id="psImpMsg" role="status"></p>
    </div>
    <p class="ph-note" id="psCount"></p>
    <div class="ps-list" id="psList"></div>`;
    $("#psQ").addEventListener("input",e=>{sQ=e.target.value;renderList();});
    $("#psCat").addEventListener("change",e=>{sCat=e.target.value;renderList();});
    $("#psRar").addEventListener("change",e=>{sRar=e.target.value;renderList();});
    $("#psImg").addEventListener("change",e=>{sImg=e.target.value;renderList();});
    $("#psPote").addEventListener("change",e=>{sPote=e.target.value;renderList();});
    $("#psImp").addEventListener("click",()=>{const x=$("#psImpBox");x.hidden=!x.hidden;if(!x.hidden)$("#psImpTxt").focus();});
    $("#psImpX").addEventListener("click",()=>{$("#psImpBox").hidden=true;});
    $("#psImpGo").addEventListener("click",importSheet);
    $("#psNew").addEventListener("click",()=>{const n=Math.max(0,...CARDS.map(c=>+(c.id.match(/\d+$/)||[0])[0]),...SEED.map(c=>+(c.id.match(/\d+$/)||[0])[0]))+1;
      edit({id:"PC-"+String(n).padStart(3,"0"),cat:sCat||CATS[0],sub:"",perso:"",name:"",pote:sPote,rarity:"rare",custom:true,isNew:true});});
  }
  renderList();
}
const norm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
function renderList(){
  const box=$("#psList");if(!box)return;
  const q=norm(sQ);
  const list=CARDS.filter(c=>(!sCat||c.cat===sCat)&&(!sRar||(sRar==="todo"?c.todo:c.rarity===sRar&&!c.todo))&&(!sImg||(sImg==="yes")===!!c.asset)&&(!sPote||c.pote===sPote)
    &&(!q||norm([c.id,c.name,c.sub,c.perso,c.pote,PSEUDO[c.pote]].join(" ")).includes(q)));
  $("#psCount").textContent=`${list.length} carte${list.length>1?"s":""} · ${CARDS.filter(c=>c.asset).length}/${CARDS.length} avec illustration · ${CARDS.filter(c=>c.todo).length} rareté${CARDS.filter(c=>c.todo).length>1?"s":""} à définir`;
  const have=new Map($$(".ps-item",box).map(b=>[b.dataset.id,b]));
  box.innerHTML="";
  list.forEach(c=>{let b=have.get(c.id);
    if(!b){b=document.createElement("button");b.type="button";b.className="ps-item";b.dataset.id=c.id;b.innerHTML=`<img alt=""><span></span><small></small>`;
      b.addEventListener("click",()=>edit(cardById(b.dataset.id)));}
    b.querySelector("span").textContent=c.name;
    b.querySelector("small").innerHTML=`${esc(c.id)} · ${esc(c.R.name)}${c.todo?' <span class="warn">à définir</span>':""}${c.asset?"":' · <span class="warn">sans image</span>'}`;
    box.appendChild(b);lazy(b.querySelector("img"),c);});
}
function edit(c){
  if(!c)return;stopFade();
  ed={...c,file:null,localImg:null,R:RAR[RI[c.rarity]],fi:0,forms:(c.forms||[]).map(f=>({asset:f.asset,zoom:f.zoom,fx:f.fx,fy:f.fy,img:f.img,localImg:null}))};
  const box=$("#psEd");box.hidden=false;
  box.innerHTML=`<canvas width="636" height="890" aria-label="Aperçu de la carte (glisse l'image pour la recadrer)"></canvas>
  <div class="ps-form">
    <label>Nom de la carte<input id="peName" maxlength="40" value="${esc(ed.name)}"></label>
    <label>Œuvre / sous-titre<input id="peSub" maxlength="50" value="${esc(ed.sub)}" placeholder="Ex. : Star Wars"></label>
    <div class="two"><label>Catégorie<select id="peCat">${CATS.map(k=>`<option ${k===ed.cat?"selected":""}>${esc(k)}</option>`).join("")}</select></label>
      <label>Rareté<select id="peRar">${RAR.map(R=>`<option value="${R.key}" ${R.key===ed.rarity?"selected":""}>${R.name}</option>`).join("")}</select></label></div>
    <div class="two"><label>Pote incarné<select id="pePote"><option value="">— Aucun —</option>${POTES.map(([p,ps])=>`<option value="${esc(p)}" ${p===ed.pote?"selected":""}>${esc(ps)}${p!==ps&&p!=="Groupe"?" ("+esc(p)+")":""}</option>`).join("")}</select></label>
      <label>Personnage<input id="pePerso" maxlength="60" value="${esc(ed.perso||"")}"></label></div>
    <div class="pe-forms" id="peForms" role="group" aria-label="Images de la carte"></div>
    <p class="ph-note">Carte évolutive : ajoute d'autres images avec « + », elles défilent en fondu (${FORM_T/1000} s chacune). Une seule image suffit pour une carte normale.</p>
    <label><span id="peFileLab">Illustration</span><input type="file" id="peFile" accept="image/*"></label>
    <label>Zoom <input type="range" id="peZoom" min="40" max="400" value="${Math.round((ed.zoom||1)*100)}"></label>
    <div class="ph-row"><button class="ph-btn" type="button" id="peFill">Remplir</button><button class="ph-btn" type="button" id="peFit">Image entière</button><button class="ph-btn" type="button" id="peFade" aria-pressed="false">▶ Voir le fondu</button><button class="ph-btn" type="button" id="peDrop" hidden>Retirer cette image</button></div>
    <p class="ph-note">Glisse l'image sur l'aperçu pour la recadrer, molette ou curseur pour zoomer. Tu peux aussi coller une image (Ctrl+V).</p>
    <div class="ph-row"><button class="ph-btn primary" type="button" id="peSave">Enregistrer</button><button class="ph-btn" type="button" id="peCancel">Fermer</button>${ed.isNew?"":`<button class="ph-btn" type="button" id="peDel">Supprimer la carte</button>`}</div>
    <p class="ps-msg" id="peMsg" role="status">${ed.todo?"Rareté pas encore choisie dans le Google Sheet : « Rare » par défaut.":""}</p>
  </div>`;
  const f=k=>$("#pe"+k);
  const sync=()=>{ed.name=f("Name").value;ed.sub=f("Sub").value;ed.cat=f("Cat").value;ed.rarity=f("Rar").value;ed.R=RAR[RI[ed.rarity]];ed.pote=f("Pote").value;ed.perso=f("Perso").value;edPaint();};
  ["Name","Sub","Perso"].forEach(k=>f(k).addEventListener("input",sync));["Cat","Rar","Pote"].forEach(k=>f(k).addEventListener("change",sync));
  f("File").addEventListener("change",e=>{loadFile(e.target.files[0]);e.target.value="";});
  f("Zoom").addEventListener("input",e=>{edForm().zoom=+e.target.value/100;clampPan();edPaint();});
  f("Fill").addEventListener("click",()=>{const F=edForm();F.zoom=1;F.fx=F.fy=0;f("Zoom").value=100;edPaint();});
  f("Fit").addEventListener("click",()=>{const im=edImg(),F=edForm();if(!ok(im))return;const z=Math.min(ART.w/im.naturalWidth,ART.h/im.naturalHeight)/Math.max(ART.w/im.naturalWidth,ART.h/im.naturalHeight);F.zoom=z;F.fx=F.fy=0;f("Zoom").value=Math.round(z*100);edPaint();});
  f("Fade").addEventListener("click",()=>{if(fadeRaf){stopFade();edPaint();return;}startFade();});
  f("Drop").addEventListener("click",()=>{if(ed.fi<1)return;ed.forms.splice(ed.fi-1,1);ed.fi=Math.min(ed.fi,ed.forms.length);renderForms();msg("Image retirée : enregistre pour valider.");});
  f("Save").addEventListener("click",saveEdit);f("Cancel").addEventListener("click",()=>{stopFade();box.hidden=true;ed=null;});
  const del=f("Del");if(del)del.addEventListener("click",()=>{if(!del.dataset.sure){del.dataset.sure=1;del.textContent="Confirmer la suppression";return;}removeCard();});
  const cv=box.querySelector("canvas");let drag=null;
  cv.addEventListener("pointerdown",e=>{if(!ok(edImg()))return;stopFade();cv.setPointerCapture(e.pointerId);const r=cv.getBoundingClientRect(),F=edForm();drag={x:e.clientX,y:e.clientY,fx:F.fx||0,fy:F.fy||0,k:W/r.width};});
  cv.addEventListener("pointermove",e=>{if(!drag)return;const F=edForm();F.fx=drag.fx+(e.clientX-drag.x)*drag.k/ART.w;F.fy=drag.fy+(e.clientY-drag.y)*drag.k/ART.h;clampPan();edPaint();});
  const end=()=>{drag=null;};cv.addEventListener("pointerup",end);cv.addEventListener("pointercancel",end);
  cv.addEventListener("wheel",e=>{if(!ok(edImg()))return;e.preventDefault();stopFade();const F=edForm();F.zoom=Math.min(4,Math.max(.4,(F.zoom||1)-Math.sign(e.deltaY)*.06));f("Zoom").value=Math.round(F.zoom*100);clampPan();edPaint();},{passive:false});
  renderForms();box.scrollIntoView({behavior:reduce?"auto":"smooth",block:"start"});
}
/* image en cours de réglage : 0 = image principale (champs de la carte), 1… = images en plus de la carte évolutive */
const edForm=()=>ed&&(ed.fi>0?ed.forms[ed.fi-1]:ed);
function renderForms(){if(!ed)return;const box=$("#peForms");if(!box)return;stopFade();
  const n=1+ed.forms.length;
  box.innerHTML=`<span>Images</span>`+Array.from({length:n},(_,i)=>`<button type="button" data-fi="${i}" aria-pressed="${i===ed.fi}" aria-label="Image ${i+1}">${i+1}</button>`).join("")
    +(n<FORM_MAX&&(ed.asset||ed.localImg)?`<button type="button" data-add="1" aria-label="Ajouter une image">+</button>`:"");
  box.querySelectorAll("[data-fi]").forEach(b=>b.addEventListener("click",()=>{ed.fi=+b.dataset.fi;renderForms();}));
  const add=box.querySelector("[data-add]");if(add)add.addEventListener("click",()=>{ed.forms.push({asset:null,zoom:1,fx:0,fy:0,img:null,localImg:null});ed.fi=ed.forms.length;renderForms();msg("Choisis l'image "+(ed.fi+1)+" (fichier ou Ctrl+V).");});
  const F=edForm();$("#peZoom").value=Math.round((F.zoom||1)*100);$("#peFileLab").textContent=ed.fi?`Image ${ed.fi+1}`:"Illustration (image 1)";
  $("#peDrop").hidden=!ed.fi;$("#peFade").hidden=n<2;edPaint();}
let fadeRaf=0;
function stopFade(){if(fadeRaf){cancelAnimationFrame(fadeRaf);fadeRaf=0;}const b=$("#peFade");if(b){b.setAttribute("aria-pressed","false");b.textContent="▶ Voir le fondu";}}
function edCard(){for(const f of [ed,...ed.forms])if(!f.localImg)ensurePopArt(f,false);return {...ed,img:ed.localImg||ed.img,forms:ed.forms.map(f=>({...f,img:f.localImg||f.img}))};}
function startFade(){const cv=$("#psEd canvas");if(!cv||!ed)return;const b=$("#peFade");b.setAttribute("aria-pressed","true");b.textContent="■ Arrêter le fondu";
  const t0=performance.now(),loop=()=>{if(!ed||!cv.isConnected){fadeRaf=0;return;}draw(cv,edCard(),{phase:((performance.now()-t0)/40)%360,fx:true,hi:true});fadeRaf=requestAnimationFrame(loop);};loop();}
document.addEventListener("paste",e=>{if(!ed||!hub||hub.hidden||tab!=="studio")return;const it=[...(e.clipboardData&&e.clipboardData.items||[])].find(x=>x.type.startsWith("image/"));if(it){e.preventDefault();loadFile(it.getAsFile());}});
const edImg=()=>{const F=edForm();if(F&&!F.localImg)ensurePopArt(F,false);return F&&(F.localImg||F.img);};
function clampPan(){const im=edImg(),F=edForm();if(!ok(im))return;const {dw,dh}=imgSize(im,F.zoom||1);const mx=Math.max(0,(dw-ART.w)/2)/ART.w,my=Math.max(0,(dh-ART.h)/2)/ART.h;
  F.fx=Math.min(mx,Math.max(-mx,F.fx||0));F.fy=Math.min(my,Math.max(-my,F.fy||0));}
function edPaint(){if(!ed||fadeRaf)return;const cv=$("#psEd canvas");if(!cv)return;const F=edForm();draw(cv,{...ed,asset:F.asset,img:edImg(),zoom:F.zoom,fx:F.fx,fy:F.fy},{still:true,noLoad:true,hi:true});}
function msg(t,k){const m=$("#peMsg");if(m){m.textContent=t;m.className="ps-msg"+(k?" "+k:"");}}
function loadFile(file){if(!file||!/^image\//.test(file.type)){msg("Ce fichier n'est pas une image.","err");return;}
  const F=edForm(),im=new Image();im.onload=()=>{F.localImg=im;F.file=file;F.zoom=1;F.fx=F.fy=0;$("#peZoom").value=100;msg("Image prête : règle le cadrage puis enregistre.");renderForms();};
  im.onerror=()=>msg("Impossible de lire cette image.","err");im.src=URL.createObjectURL(file);}
/* l'image est réduite avant l'envoi (1500 px de haut au plus) : moins de stockage, chargement plus rapide */
function shrink(im){return new Promise(res=>{const k=Math.min(1,1500/im.naturalHeight,1500/im.naturalWidth),w=Math.round(im.naturalWidth*k),h=Math.round(im.naturalHeight*k);
  const cv=document.createElement("canvas");cv.width=w;cv.height=h;cv.getContext("2d").drawImage(im,0,0,w,h);cv.toBlob(b=>res(b),"image/webp",.9);});}
async function upAsset(F){if(!F.localImg)return F.asset||null;if(!ASSETS)throw new Error("envoi d'images réservé à l'admin");
  const blob=await shrink(F.localImg);const r=await ASSETS.upload(blob);IMGS.set(r.id,F.localImg);return r.id;}
async function saveEdit(){
  if(!ed)return;const name=(ed.name||"").trim();if(!name){msg("Donne un nom à la carte.","err");return;}
  stopFade();const btn=$("#peSave");btn.disabled=true;msg("Enregistrement…");
  try{
    if(!DB)throw new Error("connexion");
    const asset=await upAsset(ed);
    const forms=[];for(const F of ed.forms){const a=await upAsset(F);if(a)forms.push({asset:a,zoom:+(F.zoom||1).toFixed(3),fx:+(F.fx||0).toFixed(4),fy:+(F.fy||0).toFixed(4)});}
    const data={name,sub:(ed.sub||"").trim(),cat:ed.cat,rarity:ed.rarity,pote:ed.pote||"",perso:(ed.perso||"").trim(),asset,zoom:+(ed.zoom||1).toFixed(3),fx:+(ed.fx||0).toFixed(4),fy:+(ed.fy||0).toFixed(4),t:Date.now()};
    if(forms.length)data.forms=forms;
    await DB.doc("popcards/"+ed.id).set(data);
    EDITS[ed.id]=data;rebuild();THUMBS.delete(ed.id);
    const fi=Math.min(ed.fi,forms.length),c=cardById(ed.id);
    ed={...c,file:null,localImg:null,fi,forms:(c.forms||[]).map(f=>({asset:f.asset,zoom:f.zoom,fx:f.fx,fy:f.fy,img:f.img,localImg:null}))};ed.isNew=false;
    msg(forms.length?`Carte enregistrée (${forms.length+1} images en fondu).`:"Carte enregistrée.","ok");renderList();renderForms();
  }catch(e){msg("Enregistrement impossible : "+String(e&&e.message||e),"err");}
  btn.disabled=false;
}
async function removeCard(){
  try{const isSeed=SEED.some(s=>s.id===ed.id);
    if(isSeed){await DB.doc("popcards/"+ed.id).set({del:true,t:Date.now()});EDITS[ed.id]={del:true};}
    else{await DB.doc("popcards/"+ed.id).delete();delete EDITS[ed.id];}
    rebuild();$("#psEd").hidden=true;ed=null;renderList();
  }catch(e){msg("Suppression impossible : "+String(e&&e.message||e),"err");}
}

/* import : lignes copiées depuis le Google Sheet (colonnes A à H, séparées par des tabulations) */
const catOf=t=>{const n=norm(t).replace(/s$/,"");return CATS.find(k=>norm(k).replace(/s$/,"")===n)||(/jeu/.test(n)?"Jeux vidéo":/film|serie/.test(n)?"Film / Série":/bd|manga/.test(n)?"BD / Manga":/anim/.test(n)?"Animé":"");};
async function importSheet(){
  const out=$("#psImpMsg"),say=(t,k)=>{out.textContent=t;out.className="ps-msg"+(k?" "+k:"");};
  const rows=$("#psImpTxt").value.split(/\r?\n/).map(l=>l.split("\t").map(x=>x.trim())).filter(r=>r.length>=4&&r.some(Boolean));
  if(!rows.length){say("Rien à importer : colle des lignes copiées du Google Sheet (colonnes A à H).","err");return;}
  if(!DB){say("Connexion impossible pour le moment.","err");return;}
  let next=Math.max(0,...CARDS.map(c=>+(c.id.match(/\d+$/)||[0])[0]),...SEED.map(c=>+(c.id.match(/\d+$/)||[0])[0]));
  const todo=[],noNum=[];let same=0,skip=0;
  rows.forEach(r=>{let [num,cat,sub,nom,rar,perso,pote]=r;if(/^n°?$/i.test(num)||norm(cat)==="categorie"){return;}
    const name=(nom||perso||"").trim();if(!name){skip++;return;}
    let id=/^PC-\d+$/i.test(num)?num.toUpperCase():"";if(!id){next++;id="PC-"+String(next).padStart(3,"0");noNum.push(id+" : "+name);}
    const rk=rar?RNAME[norm(rar)]:"";const cur=cardById(id)||SEED.find(x=>x.id===id)||{};
    const data={...(EDITS[id]||{}),name,sub:sub||"",cat:catOf(cat)||cur.cat||CATS[0],perso:perso||"",pote:pote||""};
    if(rk)data.rarity=rk;else if(EDITS[id]&&EDITS[id].rarity)data.rarity=EDITS[id].rarity;
    delete data.del;
    const cmp=k=>(cur[k]||"")===(data[k]||"");
    if(cur.id&&!cur.del&&["name","sub","cat","perso","pote"].every(cmp)&&(!rk||cur.rarity===rk)&&!(EDITS[id]&&EDITS[id].del)){same++;return;}
    todo.push([id,{...data,t:Date.now()}]);});
  const btn=$("#psImpGo");btn.disabled=true;let done=0,fail=0;
  for(const [id,data] of todo){try{await DB.doc("popcards/"+id).set(data);EDITS[id]=data;done++;}catch(e){fail++;}if((done+fail)%10===0)say(`Import… ${done+fail}/${todo.length}`);}
  btn.disabled=false;rebuild();THUMBS.clear();renderList();
  say(`${done} carte${done>1?"s":""} ajoutée${done>1?"s":""} ou mise${done>1?"s":""} à jour, ${same} déjà à jour${skip?`, ${skip} ligne${skip>1?"s":""} sans nom ignorée${skip>1?"s":""}`:""}${fail?`, ${fail} échec${fail>1?"s":""}`:""}.`+(noNum.length?` Lignes sans N° : pense à écrire ces numéros dans le Google Sheet → ${noNum.join(" ; ")}`:""),fail?"err":"ok");
}

/* ----- animations d'ouverture par rareté ----- */
function renderAnims(){
  const pane=$('[data-pane="anims"]',hub);
  const list=window.MF_ANIM_LIST?window.MF_ANIM_LIST():[{v:"Commune",name:"Aucune animation (simple retournement)"}];
  const cnt=k=>CARDS.filter(c=>c.rarity===k).length;
  const curA=k=>{const v=String(ANIMCFG[k]||"Commune");if(list.some(o=>o.v===v))return v;const f=list.find(o=>o.v.split(":")[0]===v.split(":")[0]);return f?f.v:"Commune";};
  pane.innerHTML=`<p class="ph-note">Pour chaque rareté de l'extension, choisis l'animation jouée à l'ouverture d'un booster. Tu peux prendre une animation Pop-Culture (atelier) ou une animation des boosters classiques ; la bannière affiche le nom de la rareté Pop-Culture. Les cinématiques Blender disponibles sont jouées avant la révélation et leur fond reste affiché. Les autres choix gardent leur animation existante.</p>
  <div style="overflow-x:auto"><table class="pt-tab"><thead><tr><th>Rareté</th><th>Cartes</th><th>Animation</th><th></th></tr></thead><tbody>
  ${RAR.map(R=>`<tr><td><span class="pt-dot" style="background:${rarCss(R)}"></span>${R.name}</td><td>${cnt(R.key)}</td>
    <td><select data-an="${R.key}" style="font:500 15px var(--ui);padding:6px 8px;border-radius:6px;background:var(--field);color:var(--fg);border:1px solid var(--line);max-width:260px">${list.map(o=>`<option value="${esc(o.v)}" ${curA(R.key)===o.v?"selected":""}>${esc(o.name)}</option>`).join("")}</select></td>
    <td><button class="ph-btn" type="button" data-test="${R.key}">Tester</button></td></tr>`).join("")}
  </tbody></table></div>
  <div class="ph-row"><button class="ph-btn" type="button" data-test-pack="A">Tester 5 cartes (A)</button><button class="ph-btn" type="button" data-test-pack="B">Tester 5 cartes (B)</button></div><p class="ph-note">Aperçus sans tirage ni attribution de cartes.</p><div class="ph-row"><button class="ph-btn" type="button" id="paReset">Revenir aux animations de départ</button></div>
  <p class="ph-note" id="paMsg" role="status"></p>`;
  $$("[data-an]",pane).forEach(sel=>sel.addEventListener("change",()=>{ANIMCFG[sel.dataset.an]=sel.value;saveAnim();$("#paMsg",pane).textContent="Enregistré.";}));
  $$("[data-test]",pane).forEach(b=>b.addEventListener("click",()=>{close();let n=0;const go=()=>{const ok=window.MF_TEST_POP_ANIM&&window.MF_TEST_POP_ANIM(b.dataset.test);if(ok)return;if(++n<60)setTimeout(go,300);else open("anims");};setTimeout(go,300);}));
  $$("[data-test-pack]",pane).forEach(b=>b.addEventListener("click",()=>{const kind=b.dataset.testPack;close();if(!window.MF_TEST_POP_PACK?.(kind)){open("anims");$("#paMsg",hub).textContent="Aperçu indisponible : vérifie que le catalogue est chargé et qu’aucune ouverture n’est en cours.";}}));
  $("#paReset",pane).addEventListener("click",()=>{ANIMCFG={...DEF_ANIM};saveAnim();renderAnims();});
}

/* ----- taux ----- */
function renderRates(){
  const pane=$('[data-pane="rates"]',hub);
  const tot=t=>RAR.reduce((s,R)=>s+Math.max(0,+t[R.key]||0),0);
  const cnt=k=>CARDS.filter(c=>c.rarity===k).length;
  pane.innerHTML=`<p class="ph-note">Chaque booster contient ${PACK_SIZE} cartes, tirées en trois groupes : les cartes 1 et 2, la carte 3, puis les cartes 4 et 5. Les nombres sont des poids (le pourcentage réel est affiché à côté). Si une rareté n'a encore aucune carte, le tirage prend la rareté juste en dessous.</p>
  <div style="overflow-x:auto"><table class="pt-tab"><thead><tr><th>Rareté</th><th>Cartes</th>${RGROUPS.map(g=>`<th>${g[1]}</th>`).join("")}</tr></thead><tbody>
  ${RAR.map(R=>`<tr><td><span class="pt-dot" style="background:${rarCss(R)}"></span>${R.name}</td><td>${cnt(R.key)}</td>
    ${RGROUPS.map(([g])=>`<td><input type="number" min="0" step="0.5" data-g="${g}" data-k="${R.key}" value="${+RATES[g][R.key]||0}"> <small data-p="${g}-${R.key}"></small></td>`).join("")}</tr>`).join("")}
  </tbody></table></div>
  <p class="ph-note" id="ptOdds"></p>
  <div class="ph-row"><button class="ph-btn" type="button" id="ptReset">Revenir aux taux validés</button><button class="ph-btn" type="button" id="ptSim">Simuler 100 boosters</button></div>
  <p class="ph-note" id="ptOut"></p>`;
  const pr=(g,k)=>{const t=tot(RATES[g]);return t?(+RATES[g][k]||0)/t:0;};
  const odds=()=>{ /* chance d'avoir au moins une carte de la rareté dans un booster */
    const at=k=>1-RGROUPS.reduce((m,[g,,n])=>m*Math.pow(1-pr(g,k),n),1);
    const avg=k=>RGROUPS.reduce((s,[g,,n])=>s+pr(g,k)*n,0);
    $("#ptOdds",pane).textContent="Par booster : "+RAR.map(R=>`${R.name} ${Math.round(avg(R.key)*100)/100} en moyenne (au moins une : ${Math.round(at(R.key)*1000)/10} %)`).join(" · ");};
  const pct=()=>{RGROUPS.forEach(([g])=>RAR.forEach(R=>{const el=pane.querySelector(`[data-p="${g}-${R.key}"]`);el.textContent=tot(RATES[g])?Math.round(pr(g,R.key)*1000)/10+" %":"";}));odds();};pct();
  $$("input[data-g]",pane).forEach(i=>i.addEventListener("input",()=>{RATES[i.dataset.g][i.dataset.k]=Math.max(0,+i.value||0);pct();saveRates();}));
  $("#ptReset",pane).addEventListener("click",()=>{RATES=JSON.parse(JSON.stringify(DEF_RATES));saveRates();renderRates();});
  $("#ptSim",pane).addEventListener("click",()=>{const by={};for(let i=0;i<100;i++)rollPack().forEach(c=>by[c.rarity]=(by[c.rarity]||0)+1);
    $("#ptOut",pane).textContent="Sur 100 boosters (sans rien ajouter à ta collection) : "+RAR.map(R=>`${R.name} ${by[R.key]||0}`).join(" · ");});
}

/* ---------- démarrage : admin seulement ---------- */
async function boot(){
  if(!window.claude||!window.claude.use)return;
  let user=null;try{user=await window.claude.use("user");}catch(e){}
  let admin=false;try{admin=user?await user.isOwner():false;}catch(e){}
  ADMIN=admin;
  try{ASSETS=await window.claude.use("assets");}catch(e){}
  try{DB=await window.claude.use("db");}catch(e){}
  try{UID=user?await user.id():null;}catch(e){}
  rebuild();loadStatic();
  // bouton d'accès dans la barre admin
  const bar=document.querySelector(".adminbar");
  if(admin&&bar&&!document.getElementById("popBtn")){const b=document.createElement("button");b.className="btn";b.id="popBtn";b.type="button";b.textContent="🍿 Extension Pop-Culture";b.addEventListener("click",()=>open());bar.appendChild(b);}
  if(!DB)return;
  DB.collection("popcards").onSnapshot(snap=>{const e={};snap.docs.forEach(d=>{const v=d.data();if(v&&typeof v==="object")e[d.id]=v;});EDITS=e;rebuild();THUMBS.clear();
    if(hub&&!hub.hidden){if(tab==="studio")renderList();else if(tab==="binder")renderBinder();}LISTEN.forEach(f=>{try{f();}catch(e){}});},()=>{});
  try{const s=await DB.doc("popconfig/anim").get();const v=s.exists&&s.data();if(v&&typeof v==="object"){Object.keys(DEF_ANIM).forEach(k=>{if(typeof v[k]==="string")ANIMCFG[k]=v[k];});lsSet("mf-pop-anim-v2",ANIMCFG);}}catch(e){}
  try{const s=await DB.doc("popconfig/rates").get();const v=s.exists&&s.data();if(v&&v.s12&&v.s3&&v.s45){RATES={s12:v.s12,s3:v.s3,s45:v.s45};lsSet(LS_RATES,RATES);}  /* les taux du serveur font foi */}catch(e){}
}
/* ce que le reste du jeu utilise (écran principal, classeur, enchères, fil d'actu) */
const rpillOf=c=>MF_POP.rarityPill(c.rarity);
window.MF_POP={open,reveal,applyState,
  enabled:()=>ENABLED&&CARDS.length>0,admin:()=>ADMIN,
  // avant-première (boosters offerts par le calendrier) : extension fermée, mais le joueur a déjà des cartes à regarder
  teaser:()=>!ENABLED&&CARDS.length>0&&Object.keys(COL.owned||{}).length>0,
  anim:r=>ANIMCFG[r]||DEF_ANIM[r]||"Commune",cats:()=>CATS.slice(),
  onChange:f=>{LISTEN.push(f);},
  isKey:k=>/^PC-\d+$/.test(String(k||"")),
  card:k=>cardById(k)||null,
  owned:k=>nOwned(k),
  value:k=>{const c=cardById(k);return c?POPVAL[c.rarity]||1:1;},
  pill:k=>{const c=cardById(k);return c?rpillOf(c):"";},
  rarityName:r=>{const R=RAR[RI[r]];return R?R.name:String(r||"");},
  rarityPill:r=>{const R=RAR[RI[r]];return R?`<span class="rpill" style="background:${R.rainbow?"linear-gradient(90deg,#f55,#fd5,#5f8,#5cf,#a6f)":R.crystal?"linear-gradient(90deg,#ffffff,#bfe6ff,#dcc8ff,#ffd3ee,#c8fff0);color:#1b2440":R.b}">${esc(R.name)}</span><span class="popbadge">Pop-Culture</span>`:"";},
  rarities:()=>RAR.map(R=>({key:R.key,name:R.name,color:R.rainbow?"#c06bff":R.b,bg:R.rainbow?"conic-gradient(#f55,#fd5,#5f8,#5cf,#a6f,#f55)":R.crystal?CRYSTAL_CSS:R.b})),
  draw:(cv,id,o)=>{const c=cardById(id);if(c)draw(cv,c,o||{});},
  forms:id=>{const c=cardById(id);return c&&c.asset?1+(c.forms||[]).filter(f=>f.asset).length:0;},
  prepareArt:preparePopArt,
  zoom:id=>{const c=cardById(id);if(!c)return;if(!hub)build();zoomOpen([c],0);},
  cards:()=>CARDS,seed:SEED};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
