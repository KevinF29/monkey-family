/* Monkey Family : connexion Supabase.
   Le jeu a été écrit pour un petit magasin de "documents" (db), un compte (user) et un stockage de fichiers (assets).
   Ce fichier fournit les mêmes fonctions au-dessus de Supabase, via window.claude.use(nom). */
(function(){
  const CFG = window.MF_CONFIG;
  const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x=>x.toString(16).padStart(2,"0")).join(""); };
  const lsGet = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
  const lsSet = (k, v) => { try{ if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }catch(e){} };

  /* ---------- plusieurs comptes sur le même appareil (ex. : admin + compte joueur) ----------
     Chaque compte garde sa propre session Supabase, rangée sous sa propre clé (« emplacement »).
     « mf-slots » liste les comptes déjà ouverts ici, « mf-slot » dit lequel est actif.
     Changer de compte = changer d'emplacement et recharger : on ne se déconnecte jamais
     (une déconnexion fermerait aussi la session sur les autres appareils). */
  const SLOTS_KEY = "mf-slots", ACTIVE_KEY = "mf-slot", DEF_SLOT = "mf-auth";
  const slotsGet = () => { try{ const l = JSON.parse(lsGet(SLOTS_KEY) || "[]"); return Array.isArray(l) ? l.filter(s => s && s.k) : []; }catch(e){ return []; } };
  const slotsSet = l => lsSet(SLOTS_KEY, JSON.stringify(l));
  let SLOT = lsGet(ACTIVE_KEY) || DEF_SLOT;
  if (SLOT !== DEF_SLOT && !slotsGet().some(s => s.k === SLOT)) SLOT = DEF_SLOT;
  // lien personnel ouvert alors qu'un compte est déjà connecté ici : le nouveau compte prend un nouvel emplacement
  const LINK_K = new URLSearchParams(location.search).get("k");
  if (LINK_K && lsGet(SLOT)) SLOT = "mf-auth-" + rnd(4);

  const sb = supabase.createClient(CFG.url, CFG.key, {auth:{persistSession:true, autoRefreshToken:true, storageKey:SLOT}});
  window.MF_SB = sb;
  const EMAIL_DOMAIN = "joueurs.monkey-family.app";
  const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/"))));
  const linkFor = (email, secret) => location.origin + location.pathname + "?k=" + b64u(JSON.stringify({e:email, p:secret}));

  /* ---------- session ---------- */
  let session = null, isAdmin = false, member = null, readyResolve;
  const ready = new Promise(r => readyResolve = r);

  async function loadMe(){
    const uid = session.user.id;
    const [{data:adm}, {data:mem}] = await Promise.all([
      sb.from("admins").select("uid").eq("uid", uid).maybeSingle(),
      sb.from("members").select("uid,pseudo,active").eq("uid", uid).maybeSingle()]);
    isAdmin = !!adm; member = mem || null;
  }

  async function boot(){
    const qs = new URLSearchParams(location.search);
    const k = qs.get("k");
    if (k){
      try{
        const {e, p} = JSON.parse(unb64u(k));
        const {data, error} = await sb.auth.signInWithPassword({email:e, password:p});
        if (error) throw error;
        session = data.session;
      }catch(err){ lsSet(SLOT, null); gate("badlink"); return; }
      qs.delete("k"); history.replaceState(null, "", location.pathname + (qs.toString() ? "?" + qs : "") + location.hash);
    }
    if (!session){ const {data} = await sb.auth.getSession(); session = data.session; }
    if (!session){
      // la session de ce compte a expiré : on passe sur un autre compte encore ouvert ici, s'il y en a un
      // (le compte reste dans la liste, marqué « à reconnecter » : il suffit de recoller son lien)
      const other = slotsGet().find(s => s.k !== SLOT && lsGet(s.k));
      if (other && !k){ lsSet(ACTIVE_KEY, other.k); location.replace(location.pathname); return; }
      gate(qs.has("setup") ? "setup" : "nolink"); return;
    }
    try{ await loadMe(); }catch(e){ gate("offline"); return; }
    rememberSlot(); lsSet(ACTIVE_KEY, SLOT);
    if (switchedAccount(session.user.id)) return;
    if (!isAdmin && !(member && member.active)){ gate("disabled"); return; }
    document.documentElement.classList.add("mf-in");
    hideGate();
    readyResolve();
  }

  /* l'emplacement actif est noté avec le pseudo du compte ; un même compte n'a qu'un emplacement */
  function rememberSlot(){
    const uid = session.user.id;
    const list = slotsGet();
    list.filter(s => s.uid === uid && s.k !== SLOT).forEach(s => lsSet(s.k, null));
    const me = {k:SLOT, uid, pseudo:(member && member.pseudo) || "Admin", admin:isAdmin};
    const others = list.filter(s => s.uid !== uid && s.k !== SLOT);
    const at = list.findIndex(s => s.k === SLOT);
    if (at >= 0 && at <= others.length) others.splice(at, 0, me); else others.push(me);
    slotsSet(others);
  }

  /* données de jeu gardées sur l'appareil pour le compte actif : vidées quand on change de compte
     (le serveur renvoie la vraie collection au chargement) */
  function clearLocalGame(){
    try{
      localStorage.removeItem("booster-proto-v1");
      const pr = JSON.parse(localStorage.getItem("mf-prefs") || "{}"); delete pr.pseudo; localStorage.setItem("mf-prefs", JSON.stringify(pr));
    }catch(e){}
  }

  /* Un autre compte s'ouvre sur cet appareil (ex. : tu testes le lien d'un pote) : la collection locale du compte
     précédent ne doit pas lui être donnée. On vide les données de jeu locales et on recharge. */
  function switchedAccount(uid){
    const last = lsGet("mf-uid");
    lsSet("mf-uid", uid);
    if (!last || last === uid) return false;
    clearLocalGame();
    location.replace(location.pathname);
    return true;
  }

  window.MF_ACCOUNTS = {
    // live = sa session est encore sur l'appareil ; sinon il faut recoller son lien pour le reconnecter
    list: () => slotsGet().map(s => Object.assign({}, s, {live: s.k === SLOT || !!lsGet(s.k)})),
    current: () => SLOT,
    switchTo(k){
      const s = slotsGet().find(x => x.k === k);
      if (!s || k === SLOT || !lsGet(k)) return false;
      lsSet(ACTIVE_KEY, k); lsSet("mf-uid", s.uid); clearLocalGame();
      location.replace(location.pathname);
      return true;
    },
    // retire un compte de cet appareil seulement (pas de déconnexion : les autres appareils restent connectés)
    forget(k){ if (k === SLOT) return; lsSet(k, null); slotsSet(slotsGet().filter(s => s.k !== k)); },
    // ajoute un compte à partir de son lien personnel (utile dans l'appli installée sur iPhone, où l'on ne peut pas ouvrir de lien)
    addFromLink(text){
      let k = null;
      try{ k = new URL(String(text).trim(), location.href).searchParams.get("k"); }catch(e){}
      if (!k) return false;
      location.replace(location.pathname + "?k=" + encodeURIComponent(k));
      return true;
    }
  };

  /* ---------- écran d'accueil (pas connecté) ---------- */
  function gate(kind){
    const g = document.getElementById("mfgate"); if (!g) return;
    const msg = {
      nolink: ["Monkey Family est un jeu privé.", "Ouvre le lien personnel que Kévin t'a envoyé pour entrer. Garde-le bien : il te permet de retrouver ta collection sur n'importe quel appareil."],
      badlink: ["Ce lien ne marche plus.", "Il a peut-être été remplacé. Demande un nouveau lien à Kévin."],
      disabled: ["Accès restreint.", "Merci d'avoir joué, le jeu reviendra... ou pas."],
      offline: ["Connexion impossible.", "Vérifie ta connexion internet puis recharge la page."],
      setup: ["Installation", "Crée le compte administrateur. Ce sera ton compte de joueur aussi."]}[kind];
    g.querySelector("h1").textContent = msg[0];
    { const p = g.querySelector("p"); p.textContent = msg[1]; p.hidden = !msg[1]; }
    if (kind === "disabled"){ const im = g.querySelector(".logo"); if (im){ im.src = "packs/pause-adieu.webp"; im.width = im.height = 260; im.classList.add("adieu"); } }
    const f = g.querySelector("form");
    f.hidden = kind !== "setup";
    if (kind === "offline"){ const b = g.querySelector(".retry"); b.hidden = false; b.onclick = () => location.reload(); }
    g.hidden = false;
    f.onsubmit = async ev => {
      ev.preventDefault();
      const pseudo = f.querySelector("input").value.trim(); if (!pseudo) return;
      const out = g.querySelector(".out"); out.textContent = "Création…";
      try{
        const email = rnd(10) + "@" + EMAIL_DOMAIN, secret = rnd(24);
        const {data, error} = await sb.auth.signUp({email, password:secret});
        if (error) throw error;
        if (!data.session) throw new Error("Désactive « Confirm email » dans Supabase puis réessaie.");
        session = data.session;
        const {data:ok, error:e2} = await sb.rpc("claim_first_admin", {p_pseudo:pseudo});
        if (e2) throw e2;
        if (!ok) throw new Error("Un administrateur existe déjà.");
        const link = linkFor(email, secret);
        out.innerHTML = "";
        const t = document.createElement("p"); t.textContent = "C'est fait. Voici TON lien personnel : garde-le précieusement (il sert à te reconnecter sur un autre appareil)."; out.appendChild(t);
        const i = document.createElement("input"); i.value = link; i.readOnly = true; i.className = "mflink"; out.appendChild(i);
        const go = document.createElement("button"); go.type = "button"; go.textContent = "Entrer dans le jeu"; go.className = "mfbtn";
        go.onclick = () => { location.href = location.pathname; }; out.appendChild(go);
        f.hidden = true;
      }catch(err){ out.textContent = "Erreur : " + (err.message || err); }
    };
  }
  function hideGate(){ const g = document.getElementById("mfgate"); if (g) g.hidden = true; }

  /* ---------- db : documents rangés par chemin ---------- */
  const parentOf = p => p.replace(/\/[^/]+$/, "");
  const idOf = p => p.split("/").pop();
  const snapDoc = (path, row) => ({id:idOf(path), exists:!!row, data:() => row ? row.data : undefined});

  function doc(path){
    return {
      path,
      async get(){ const {data, error} = await sb.from("docs").select("data").eq("path", path).maybeSingle(); if (error) throw error; return snapDoc(path, data); },
      async set(d){ const {error} = await sb.from("docs").upsert({path, coll:parentOf(path), data:JSON.parse(JSON.stringify(d))}); if (error) throw error; },
      async update(patch){
        const {data, error} = await sb.from("docs").select("data").eq("path", path).maybeSingle(); if (error) throw error;
        const merged = Object.assign({}, data ? data.data : {}, JSON.parse(JSON.stringify(patch)));
        Object.keys(merged).forEach(k => { if (merged[k] && merged[k].__delete__) delete merged[k]; });
        const {error:e2} = await sb.from("docs").upsert({path, coll:parentOf(path), data:merged}); if (e2) throw e2; },
      async delete(){ const {error} = await sb.from("docs").delete().eq("path", path); if (error) throw error; }
    };
  }
  let chanN = 0;
  function collection(coll, ord, lim){
    async function query(){
      let q = sb.from("docs").select("path,data").eq("coll", coll);
      if (lim) q = q.order("updated_at", {ascending:false}).limit(lim);
      const {data, error} = await q; if (error) throw error;
      let rows = data || [];
      if (ord){ const [f, dir] = ord; rows.sort((a,b) => ((+a.data[f]||0) - (+b.data[f]||0)) * (dir === "desc" ? -1 : 1)); }
      const docs = rows.map(r => snapDoc(r.path, r));
      return {docs, size:docs.length, empty:!docs.length, docChanges:() => []};
    }
    return {
      orderBy:(f, d) => collection(coll, [f, d || "asc"], lim),
      limit:n => collection(coll, ord, n),
      doc:id => doc(coll + "/" + id),
      get:query,
      onSnapshot(cb, onErr){
        let alive = true, t = 0, running = false, dirty = false, last = 0;
        const run = () => {
          if (!alive) return;
          if ((document.hidden && last > 0) || running) { dirty = true; return; }
          clearTimeout(t); t = 0; dirty = false; running = true;
          return query().then(s => { if (alive) { last = Date.now(); cb(s); } }, e => { if (alive && onErr) onErr(e); })
            .finally(() => { running = false; if (alive && dirty && !document.hidden) later(); });
        };
        const later = () => {
          if (!alive) return;
          dirty = true;
          if (document.hidden || running) return;
          clearTimeout(t); t = setTimeout(run, 350);
        };
        run();
        const ch = sb.channel("mf-" + coll.replace(/[^a-z0-9]/gi, "_") + "-" + (++chanN))
          .on("postgres_changes", {event:"*", schema:"public", table:"docs", filter:"coll=eq." + coll}, later)
          .subscribe(st => { if (st === "SUBSCRIBED") later(); });
        // filet de sécurité si le temps réel est coupé (mise en veille du téléphone…)
        const poll = setInterval(() => { if (!document.hidden && Date.now() - last >= 300000) run(); }, 300000 + Math.floor(Math.random()*20000));
        const visible = () => { if (!document.hidden && alive && (dirty || Date.now() - last >= 60000)) later(); };
        document.addEventListener("visibilitychange", visible);
        return () => { alive = false; clearTimeout(t); clearInterval(poll); document.removeEventListener("visibilitychange", visible); sb.removeChannel(ch); };
      }
    };
  }
  const DBAPI = {collection:c => collection(c), doc:p => doc(p)};

  /* ---------- user ---------- */
  const USERAPI = {
    isOwner: async () => isAdmin,
    canEdit: () => isAdmin,
    id: async () => session.user.id,
    me: async () => ({id:session.user.id, name:(member && member.pseudo) || ""}),
    async profiles(ids){
      const out = {}; ids.forEach(i => out[i] = {id:i, name:""});
      if (!ids.length) return out;
      const {data} = await sb.from("members").select("uid,pseudo").in("uid", ids);
      (data || []).forEach(m => out[m.uid] = {id:m.uid, name:m.pseudo});
      return out;
    }
  };

  /* ---------- médias : stockage privé + cache local (une image n'est téléchargée qu'une fois par appareil) ---------- */
  const MCACHE = "mf-media-v1", urls = new Map();
  // Diagnostics locaux à la session : aucun envoi de télémétrie.
  const mediaStats = {hits:0, misses:0, downloads:0, bytes:0, readErrors:0, writeErrors:0, downloadErrors:0, reused:0};
  async function mediaBlob(id){
    let cache = null;
    try{
      cache = await caches.open(MCACHE);
      const hit = await cache.match("/media/" + id);
      if (hit) { const blob = await hit.blob(); mediaStats.hits++; return blob; }
    }catch(e){ mediaStats.readErrors++; }
    mediaStats.misses++;
    let data;
    try{
      const result = await sb.storage.from("media").download(id);
      if (result.error) throw result.error;
      data = result.data;
      if (!data) throw new Error("Missing media response");
      mediaStats.downloads++; mediaStats.bytes += data.size;
    }catch(e){ mediaStats.downloadErrors++; throw e; }
    try{ if (cache) await cache.put("/media/" + id, new Response(data, {headers:{"Content-Type":data.type || "application/octet-stream"}})); }catch(e){ mediaStats.writeErrors++; }
    return data;
  }
  window.MF_MEDIA = {
    url(id){
      if (typeof id === "string" && id.startsWith("packs/")) return Promise.resolve(id);  // image livrée avec l'appli (pas dans le stockage)
      if (!urls.has(id)) urls.set(id, ready.then(() => mediaBlob(id)).then(b => URL.createObjectURL(b)).catch(e => { urls.delete(id); throw e; }));
      else mediaStats.reused++;
      return urls.get(id);
    },
    has: async id => { try{ const c = await caches.open(MCACHE); return !!(await c.match("/media/" + id)); }catch(e){ return false; } },
    // Miniature (classeur, vignettes) : la version allégée si elle existe, sinon l'image d'origine.
    thumb(id){
      return thumbsReady().then(set => {
        if (!set || !set.has(id)) return window.MF_MEDIA.url(id);
        mediaStats.thumbs++;
        return window.MF_MEDIA.url(id + THUMB_SUFFIX).catch(() => { mediaStats.thumbFallbacks++; return window.MF_MEDIA.url(id); });
      });
    },
    stats: () => ({...mediaStats, memoized:urls.size, thumbsKnown:THUMB_SET ? THUMB_SET.size : null}),
    resetStats: () => { Object.keys(mediaStats).forEach(k => mediaStats[k]=0); }
  };

  /* ---------- miniatures : images allégées pour le classeur, générées une fois par l'admin ----------
     Le manifeste « mediacfg/thumbs » liste les images qui ont une miniature (nommée <id>_t480).
     Il est gardé sur l'appareil ; à chaque session on ne relit que son numéro de version. */
  const THUMB_SUFFIX = "_t480", THUMB_W = 480, THUMB_DOC = "mediacfg/thumbs", THUMB_LS = "mf-thumbs-v1";
  let THUMB_SET = null, thumbsP = null;
  function thumbsReady(){
    if (thumbsP) return thumbsP;
    thumbsP = ready.then(async () => {
      let cached = null;
      try{ cached = JSON.parse(lsGet(THUMB_LS) || "null"); }catch(e){}
      try{
        const {data:head, error} = await sb.from("docs").select("v:data->v").eq("path", THUMB_DOC).maybeSingle();
        if (error) throw error;
        if (!head || head.v == null){ lsSet(THUMB_LS, null); THUMB_SET = new Set(); return THUMB_SET; }
        if (!cached || cached.v !== head.v){
          const {data:full, error:e2} = await sb.from("docs").select("data").eq("path", THUMB_DOC).maybeSingle();
          if (e2) throw e2;
          const d = full && full.data || {};
          cached = {v:d.v, ids:Array.isArray(d.ids) ? d.ids : []};
          lsSet(THUMB_LS, JSON.stringify(cached));
        }
      }catch(e){ /* hors ligne : on garde la dernière liste connue */ }
      THUMB_SET = new Set(cached && Array.isArray(cached.ids) ? cached.ids : []);
      return THUMB_SET;
    }).catch(() => (THUMB_SET = new Set()));
    return thumbsP;
  }
  mediaStats.thumbs = 0; mediaStats.thumbFallbacks = 0;

  // Réduit une image (Blob) à THUMB_W de large ; null si l'original est déjà petit ou si le gain est faible.
  async function makeThumb(blob){
    let src, w, h;
    try{ src = await createImageBitmap(blob); w = src.width; h = src.height; }
    catch(e){ src = await new Promise((res, rej) => { const im = new Image(); const u = URL.createObjectURL(blob); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error("image illisible")); }; im.src = u; }); w = src.naturalWidth; h = src.naturalHeight; }
    if (!w || !h) throw new Error("image vide");
    if (w <= THUMB_W * 1.2) { if (src.close) src.close(); return null; }
    const tw = THUMB_W, th = Math.round(h * THUMB_W / w);
    // réduction par paliers (meilleure netteté qu'un seul grand saut)
    let cur = src, cw = w, ch = h;
    while (cw / 2 >= tw){
      const c = document.createElement("canvas"); c.width = Math.round(cw / 2); c.height = Math.round(ch / 2);
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(cur, 0, 0, c.width, c.height);
      if (cur !== src) cur.width = cur.height = 0;
      cur = c; cw = c.width; ch = c.height;
    }
    const out = document.createElement("canvas"); out.width = tw; out.height = th;
    const x = out.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(cur, 0, 0, tw, th);
    if (src.close) src.close();
    let t = await new Promise(r => out.toBlob(r, "image/webp", 0.82));
    if (!t || t.type !== "image/webp") t = await new Promise(r => out.toBlob(r, "image/jpeg", 0.85)); // Safari n'encode pas le WebP
    out.width = out.height = 0;
    if (!t || t.size >= blob.size * 0.7) return null;
    return t;
  }

  // Admin : crée les miniatures manquantes. files = fichiers locaux nommés <id>.<ext> (évite de retélécharger).
  async function buildThumbs({files = [], allowDownload = false, dryRun = false, onProgress} = {}){
    if (!isAdmin) throw new Error("Réservé à l'admin");
    const {data:list, error} = await sb.storage.from("media").list("", {limit:10000});
    if (error) throw error;
    const objs = (list || []).filter(o => o && o.name && !o.name.endsWith(THUMB_SUFFIX) && /^image\//.test((o.metadata && o.metadata.mimetype) || ""));
    const names = new Set((list || []).map(o => o.name));
    const {data:cur} = await sb.from("docs").select("data").eq("path", THUMB_DOC).maybeSingle();
    const ids = new Set(cur && cur.data && Array.isArray(cur.data.ids) ? cur.data.ids.filter(id => names.has(id + THUMB_SUFFIX)) : []);
    const skip = new Set(cur && cur.data && Array.isArray(cur.data.skip) ? cur.data.skip.filter(id => names.has(id)) : []);  // déjà assez légères
    const local = new Map(); [...files].forEach(f => { const id = f.name.replace(/\.[^.]+$/, ""); if (/^image\//.test(f.type || "") || /\.(webp|png|jpe?g)$/i.test(f.name)) local.set(id, f); });
    const todo = [];
    for (const o of objs){
      if (ids.has(o.name) || skip.has(o.name)) continue;
      const source = local.has(o.name) ? "local" : (await window.MF_MEDIA.has(o.name)) ? "cache" : "download";
      todo.push({id:o.name, size:(o.metadata && o.metadata.size) || 0, source});
    }
    const plan = {total:objs.length, done:ids.size + skip.size, todo:todo.length,
      download:todo.filter(t => t.source === "download").length,
      downloadBytes:todo.filter(t => t.source === "download").reduce((s, t) => s + t.size, 0)};
    if (dryRun) return plan;
    const work = todo.filter(t => allowDownload || t.source !== "download");
    let n = 0, made = 0, small = 0; const failed = [];
    let i = 0;
    async function worker(){
      while (i < work.length){
        const t = work[i++];
        try{
          const blob = t.source === "local" ? local.get(t.id) : await mediaBlob(t.id);
          const th = await makeThumb(blob);
          if (!th){ small++; skip.add(t.id); }
          else{
            const {error:e} = await sb.storage.from("media").upload(t.id + THUMB_SUFFIX, th, {contentType:th.type, upsert:true, cacheControl:"31536000"});
            if (e) throw e;
            ids.add(t.id); made++;
            try{ const c = await caches.open(MCACHE); await c.put("/media/" + t.id + THUMB_SUFFIX, new Response(th, {headers:{"Content-Type":th.type}})); }catch(e2){}
          }
        }catch(e){ failed.push(t.id + " : " + (e.message || e)); }
        n++; onProgress && onProgress(n, work.length);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    if (made || small){
      const v = Date.now();
      const {error:e3} = await sb.from("docs").upsert({path:THUMB_DOC, coll:parentOf(THUMB_DOC), data:{v, w:THUMB_W, suffix:THUMB_SUFFIX, ids:[...ids].sort(), skip:[...skip].sort()}});
      if (e3) failed.push("liste des miniatures : " + e3.message);
      thumbsP = null; lsSet(THUMB_LS, null);
    }
    return {...plan, made, small, skipped:todo.length - work.length, failed};
  }
  window.MF_MEDIA.buildThumbs = buildThumbs;
  const ASSETAPI = {
    async upload(blob){
      const id = rnd(16);
      const {error} = await sb.storage.from("media").upload(id, blob, {contentType:blob.type || "application/octet-stream", upsert:false, cacheControl:"31536000"});
      if (error) throw error;
      return {id, url:"", sizeBytes:blob.size, contentType:blob.type};
    }
  };

  /* ---------- admin : joueurs ---------- */
  window.MF_ADMIN = {
    isAdmin: () => isAdmin,
    async list(){ const {data, error} = await sb.from("members").select("uid,pseudo,active,created_at").order("created_at"); if (error) throw error; return data; },
    async add(pseudo){
      // un second client sans session, pour ne pas déconnecter l'admin
      const tmp = supabase.createClient(CFG.url, CFG.key, {auth:{persistSession:false, autoRefreshToken:false, storageKey:"mf-tmp"}});
      const email = rnd(10) + "@" + EMAIL_DOMAIN, secret = rnd(24);
      const {data, error} = await tmp.auth.signUp({email, password:secret});
      if (error) throw error;
      if (!data.user) throw new Error("Compte non créé");
      const {error:e2} = await sb.from("members").insert({uid:data.user.id, pseudo});
      if (e2) throw e2;
      return {uid:data.user.id, link:linkFor(email, secret)};
    },
    async newLink(uid){
      const secret = rnd(24);
      const {data:ok, error} = await sb.rpc("reset_member_secret", {p_uid:uid, p_secret:secret});
      if (error) throw error; if (!ok) throw new Error("Joueur introuvable");
      const {data:u} = await sb.rpc("member_email", {p_uid:uid});
      return linkFor(u, secret);
    },
    async setActive(uid, active){ const {error} = await sb.from("members").update({active}).eq("uid", uid); if (error) throw error; },
    async rename(uid, pseudo){ const {error} = await sb.from("members").update({pseudo}).eq("uid", uid); if (error) throw error; },
    // envoi groupé des images/sons (fichiers nommés <id>.<ext>) et des réglages d'illustrations
    async importFiles(files, onProgress){
      const list = [...files]; let done = 0, sent = 0, skipped = 0, docs = 0, failed = [];
      const {data:existing} = await sb.storage.from("media").list("", {limit:10000});
      const have = new Set((existing || []).map(o => o.name));
      const json = list.find(f => /artworks\.json$/i.test(f.name));
      const media = list.filter(f => /\.(webp|png|jpe?g|gif|mp4|webm|mp3|m4a|ogg)$/i.test(f.name));
      let i = 0;
      async function worker(){
        while (i < media.length){
          const f = media[i++], id = f.name.replace(/\.[^.]+$/, "");
          if (have.has(id)){ skipped++; }
          else {
            const {error} = await sb.storage.from("media").upload(id, f, {contentType:f.type || "application/octet-stream", upsert:true, cacheControl:"31536000"});
            if (error) failed.push(f.name + " : " + error.message); else sent++;
          }
          done++; onProgress && onProgress(done, media.length);
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (json){
        const all = JSON.parse(await json.text());
        const rows = Object.entries(all).map(([path, data]) => ({path, coll:parentOf(path), data}));
        for (let k = 0; k < rows.length; k += 100){
          const {error} = await sb.from("docs").upsert(rows.slice(k, k + 100));
          if (error) failed.push("réglages : " + error.message); else docs += rows.slice(k, k + 100).length;
        }
      }
      return {sent, skipped, docs, failed};
    }
  };

  /* ---------- erreurs : les dernières erreurs du jeu sont jointes à la fiche du joueur, visibles dans l'écran admin ---------- */
  const ERRS = [];let errT = 0;
  function report(msg, where){
    msg = String(msg || "").slice(0, 300); if (!msg || /ResizeObserver loop|Script error\.?$/.test(msg)) return;
    if (ERRS.some(e => e.m === msg)) return;
    ERRS.push({m:msg, w:String(where || "").slice(0, 160), t:Date.now(), ua:navigator.userAgent.slice(0, 160), v:document.documentElement.dataset.v || ""});
    while (ERRS.length > 8) ERRS.shift();
    clearTimeout(errT);
    errT = setTimeout(async () => {
      try{ await ready; const p = "data/users/" + session.user.id + "/errs"; const {data} = await sb.from("docs").select("data").eq("path", p).maybeSingle();
        const old = (data && data.data && data.data.errs) || []; const all = old.concat(ERRS.splice(0)).slice(-10);
        await sb.from("docs").upsert({path:p, coll:"data/users/" + session.user.id, data:{errs:all}}); }catch(e){}
    }, 4000);
  }
  window.addEventListener("error", e => report(e.message, (e.filename || "").split("/").pop() + ":" + e.lineno));
  window.addEventListener("unhandledrejection", e => report(e.reason && (e.reason.message || e.reason), "promesse"));
  window.MF_REPORT = report;

  window.claude = {use: async name => {
    await ready;
    if (name === "db") return DBAPI;
    if (name === "user") return USERAPI;
    if (name === "assets") return isAdmin ? ASSETAPI : null;
    return null;
  }};
  window.MF_READY = ready;
  /* fonctions côté serveur (boosters, bananes, achats) : le résultat fait foi */
  const rpcOne = async (name, args) => {
    await ready;
    let t; const late = new Promise((_, no) => t = setTimeout(() => no(new Error("timeout")), 20000));
    const {data, error} = await Promise.race([sb.rpc(name, args || {}), late]).finally(() => clearTimeout(t));
    if (error) throw new Error(error.message || String(error));
    return data;
  };
  /* Lectures d'état sans argument (mf_<jeu>_status…) : celles lancées dans les mêmes 25 ms partent
     en un seul appel mf_batch (supabase-v20-batch-status.sql) au lieu d'une requête par jeu.
     Deux demandes identiques en cours partagent la même réponse. Si mf_batch échoue, on repasse
     aux appels un par un. */
  const BATCHABLE = n => /^mf_[a-z0-9]+_status$/.test(n) || n === "mf_state" || n === "mf_auctions" || n === "mf_notif_get";
  let queue = null; const pending = new Map();
  const flush = async () => {
    const q = queue; queue = null;
    const names = [...q.keys()];
    const one = n => rpcOne(n, {}).then(q.get(n).ok, q.get(n).no);
    if (names.length === 1) return one(names[0]);
    let res = null;
    try { res = await rpcOne("mf_batch", {p_calls: names}); } catch (e) { res = null; }
    for (const n of names) {
      const r = res && res[n], w = q.get(n);
      if (!r) one(n);
      else if ("err" in r) w.no(new Error(r.err));
      else w.ok(r.ok);
    }
  };
  // Une ouverture Pop-Culture garde son UUID jusqu'à application du résultat serveur.
  // Une coupure, un rechargement ou un second onglet rejoue cette demande, jamais un nouveau tirage.
  let popOpening=false;
  const popKey=()=>session?.user?.id?"mf-pop-pending-v1:"+CFG.url+":"+session.user.id:null;
  function readPopPending(){
    const key=popKey();if(!key)throw new Error("not_member");
    const raw=localStorage.getItem(key);if(!raw)return null;
    const p=JSON.parse(raw);
    if(!p||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.id)||typeof p.p_free!=="boolean"||typeof p.p_gift!=="boolean")throw new Error("pop_pending_invalid");
    return p;
  }
  window.MF_POP_PENDING=()=>{try{return readPopPending();}catch(e){return null;}};
  window.MF_POP_ACK=res=>{
    try{const p=readPopPending();if(p&&res?.request_id===p.id)localStorage.removeItem(popKey());}catch(e){}
  };
  async function popOpenOnce(args){
    if(popOpening)throw new Error("pop_open_in_progress");
    popOpening=true;
    try{
      await ready;
      const go=async()=>{
        const key=popKey(),flags={p_free:!!args?.p_free,p_gift:!!args?.p_gift};
        let p=readPopPending();
        if(p&&(p.p_free!==flags.p_free||p.p_gift!==flags.p_gift))throw new Error("pop_pending_other");
        if(!p){
          p={id:crypto.randomUUID(),...flags};
          // Si le stockage local est bloqué, ne pas effectuer un tirage impossible à reprendre.
          localStorage.setItem(key,JSON.stringify(p));
          if(readPopPending()?.id!==p.id)throw new Error("pop_open_in_progress");
        }
        try{
          const res=await rpcOne("mf_pop_open_safe",{p_request:p.id,p_free:p.p_free,p_gift:p.p_gift});
          if(res?.request_id!==p.id||!Array.isArray(res.cards)||res.cards.length!==5||new Set(res.cards).size!==5||!res.state)throw new Error("pop_result_uncertain");
          return res; // le client confirme uniquement après application de l'état.
        }catch(e){
          // Ces erreurs ne peuvent survenir que pour une demande non enregistrée (transaction annulée).
          if(["no_pack","no_gift","pop_closed","no_cards","pop_incomplete"].includes(String(e?.message||e).trim())){
            if(readPopPending()?.id===p.id)localStorage.removeItem(key);
          }
          throw e;
        }
      };
      if(navigator.locks?.request)return await navigator.locks.request("mf-pop-open:"+popKey(),{ifAvailable:true},lock=>{
        if(!lock)throw new Error("pop_open_in_progress");
        return go();
      });
      return await go();
    }finally{popOpening=false;}
  }
  window.MF_RPC = (name, args) => {
    if(name==="mf_pop_open")return popOpenOnce(args);
    if (!BATCHABLE(name) || (args && Object.keys(args).length)) return rpcOne(name, args);
    if (pending.has(name)) return pending.get(name);
    const p = new Promise((ok, no) => {
      if (!queue) { queue = new Map(); setTimeout(flush, 25); }
      queue.set(name, {ok, no});
    }).finally(() => pending.delete(name));
    pending.set(name, p);
    return p;
  };

  /* ---------- notifications (booster prêt, événements) ---------- */
  const b64ToU8 = s => { const p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...b].map(ch => ch.charCodeAt(0))); };
  /* « Toutes les notifications » coupé = on retire l'abonnement du serveur et on le note sur l'appareil,
     sans désabonner le navigateur : le réactiver est alors immédiat et fiable (iPhone compris). */
  const PUSH_OFF = "mf-push-off";
  const pushOff = () => { try{ return localStorage.getItem(PUSH_OFF) === "1"; }catch(e){ return false; } };
  const setPushOff = v => { try{ if (v) localStorage.setItem(PUSH_OFF, "1"); else localStorage.removeItem(PUSH_OFF); }catch(e){} };
  const within = (p, ms, fallback) => Promise.race([p, new Promise((res, rej) => setTimeout(() => fallback === undefined ? rej(new Error("timeout")) : res(fallback), ms))]);
  /* Un navigateur n'a qu'un abonnement aux notifications : il appartient à un seul compte (« mf-push-uid »).
     Passer sur un autre compte de l'appareil ne le lui prend pas ; il faut les réactiver depuis ce compte. */
  const PUSH_UID = "mf-push-uid";
  const pushMine = () => { const o = lsGet(PUSH_UID); return !o || (!!session && o === session.user.id); };
  window.MF_PUSH = {
    supported: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!CFG.vapid,
    ios: () => /iphone|ipad|ipod/i.test(navigator.userAgent),
    standalone: () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
    async current(){ try{ const r = await within(navigator.serviceWorker.ready, 6000, null); return r ? await within(r.pushManager.getSubscription(), 6000, null) : null; }catch(e){ return null; } },
    async isOn(){ await ready; return Notification.permission === "granted" && !pushOff() && pushMine() && !!(await this.current()); },
    async enable(){
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error(perm === "denied" ? "denied" : "dismissed");
      const reg = await within(navigator.serviceWorker.ready, 10000);
      let sub = await within(reg.pushManager.getSubscription(), 10000);
      if (!sub) sub = await within(reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64ToU8(CFG.vapid)}), 15000);
      await within(window.MF_RPC("mf_push_save", {p_sub:sub.toJSON()}), 10000);
      setPushOff(false); lsSet(PUSH_UID, session.user.id);
      return true;
    },
    async disable(){
      await ready;
      if (!pushMine()) return;  // elles appartiennent à un autre compte de l'appareil : on n'y touche pas
      setPushOff(true);
      const sub = await this.current(); if (!sub) return;
      try{ await within(window.MF_RPC("mf_push_delete", {p_endpoint:sub.endpoint}), 10000); }catch(e){}
    }
  };
  // keeps the server copy up to date (a browser can renew the subscription), unless notifications were turned off on this device
  // or belong to another account of this device. First time (no owner noted yet): the admin account never takes them.
  ready.then(async () => { try{
    if (!window.MF_PUSH.supported() || Notification.permission !== "granted" || pushOff()) return;
    const o = lsGet(PUSH_UID);
    if (o ? o !== session.user.id : isAdmin) return;
    const s = await window.MF_PUSH.current(); if (!s) return;
    await window.MF_RPC("mf_push_save", {p_sub:s.toJSON()}); lsSet(PUSH_UID, session.user.id);
  }catch(e){} });

  /* ---------- Réglages → « Compte » : passer d'un compte de l'appareil à l'autre ---------- */
  function accountRow(){
    const box = document.querySelector("#settings .sheetbox"); if (!box || document.getElementById("mfAcc")) return;
    const st = document.createElement("style");
    st.textContent = "#mfAcc{display:grid;gap:8px}#mfAcc .sl{display:grid}#mfAcc .sl small{color:var(--muted);font-size:13px}#mfAcc .acchead{display:flex;align-items:center;justify-content:space-between;gap:12px}"
      + "#mfAcc .acclist{display:flex;flex-wrap:wrap;gap:8px}#mfAcc .accgo{flex:1 1 auto;min-width:0;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.06);color:var(--fg);font:600 14px var(--ui);cursor:pointer;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
      + "#mfAcc .accgo:hover{background:rgba(255,255,255,.12)}#mfAcc .accgo.off{color:var(--muted);border-style:dashed}"
      + "#mfAcc .accadd{background:none;border:0;padding:0;color:var(--muted);font:13px var(--ui);text-decoration:underline;cursor:pointer;justify-self:start}"
      + "#mfAcc form{display:flex;gap:8px}#mfAcc form input{flex:1;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(0,0,0,.25);color:var(--fg);font:14px var(--ui)}"
      + "#mfAcc form button{padding:8px 12px;border-radius:10px;border:0;background:var(--acc,#f5c542);color:#1b1b1b;font:600 14px var(--ui);cursor:pointer}#mfAcc .accmsg{color:var(--muted);font-size:13px}";
    document.head.appendChild(st);
    const row = document.createElement("div"); row.id = "mfAcc";
    const first = box.querySelector(".srow");
    box.insertBefore(row, first || null);
    const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
    const label = s => esc(s.pseudo || "Compte") + (s.admin ? " · admin" : "");
    function render(){
      const all = window.MF_ACCOUNTS.list(), me = all.find(s => s.k === SLOT), others = all.filter(s => s.k !== SLOT);
      row.innerHTML = `<div class="acchead"><span class="sl"><b>Compte</b><small>Connecté : ${me ? label(me) : "—"}</small></span></div>`
        + (others.length ? `<div class="acclist">${others.map(s => s.live
            ? `<button type="button" class="accgo" data-k="${esc(s.k)}">⇄ Passer sur ${label(s)}</button>`
            : `<button type="button" class="accgo off" data-re="1">↻ Reconnecter ${label(s)} (colle son lien)</button>`).join("")}</div>` : "")
        + `<button type="button" class="accadd">+ Ajouter un compte sur cet appareil</button>`
        + `<form hidden><input type="text" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="Colle le lien personnel du compte" autocomplete="off" aria-label="Lien personnel"><button type="submit">Ajouter</button></form><span class="accmsg" hidden></span>`;
      row.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { b.disabled = true; b.textContent = "Changement…"; window.MF_ACCOUNTS.switchTo(b.dataset.k) || render(); });
      const f = row.querySelector("form"), msg = row.querySelector(".accmsg");
      const openForm = () => { f.hidden = false; f.querySelector("input").focus(); };
      row.querySelector(".accadd").onclick = () => { if (f.hidden) openForm(); else f.hidden = true; };
      row.querySelectorAll("[data-re]").forEach(b => b.onclick = openForm);
      f.onsubmit = ev => { ev.preventDefault();
        if (!window.MF_ACCOUNTS.addFromLink(f.querySelector("input").value)){ msg.hidden = false; msg.textContent = "Ce n'est pas un lien personnel Monkey Family."; } };
    }
    render();
  }
  ready.then(accountRow);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
