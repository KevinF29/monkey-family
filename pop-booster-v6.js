/* V6: geometry and 27 authored Blender morph poses, loaded only when selected. */
(function(root){
  "use strict";
  const BASE="packs/pop-v6/",HALF_W=1.075,MOUTH=1.48;
  // 128 : dernière image avant que le premier pixel de la carte soit visible (129).
  const EXIT_START=128/60,EXIT_END=3.05,PREVIEW_MAX=.84;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
  const tearProgress=(dx,width)=>clamp(Math.abs(dx)/Math.max(1,width*.72));
  const spinStep=(...a)=>root.MF_POP_BOOSTER_V5.spinStep(...a),pixelRatio=(...a)=>root.MF_POP_BOOSTER_V5.pixelRatio(...a);
  let payload=null;
  function loadScript(name){return new Promise((resolve,reject)=>{const s=root.document.createElement("script");s.src=BASE+name;s.async=true;s.onload=()=>{s.remove();resolve();};s.onerror=()=>{s.remove();reject(Error("fichier "+name));};root.document.head.appendChild(s);});}
  function loadPayload(){
    if(!payload)payload=(async()=>{
      if(typeof root.DecompressionStream!=="function")throw Error("décompression non disponible");
      await Promise.all(["meta.js",...Array.from({length:5},(_,i)=>"geometry-"+i+".js"),...Array.from({length:5},(_,i)=>"texture-"+i+".js")].map(loadScript));
      const parts=root.MF_V6_PARTS,meta=root.MF_V6_META,timing=root.MF_V6_TIMING,images=root.MF_V6_TEXTURES;
      if(!meta||!timing||timing.samples.length!==216||parts?.length!==5||!images)throw Error("données V6 incomplètes");
      const bytes=Uint8Array.from(atob(parts.join("")),c=>c.charCodeAt(0));
      const binary=await new Response(new Blob([bytes]).stream().pipeThrough(new root.DecompressionStream("gzip"))).arrayBuffer();
      delete root.MF_V6_PARTS;delete root.MF_V6_META;delete root.MF_V6_TIMING;delete root.MF_V6_TEXTURES;
      return {meta,timing,binary,images};
    })().catch(e=>{payload=null;throw e;});
    return payload;
  }
  function view(binary,d){
    const Type=d.kind==="i8"?Int8Array:d.kind==="u16"?Uint16Array:Int16Array;
    if(!Number.isInteger(d.offset)||!Number.isInteger(d.count)||d.offset<0||d.count<0||d.offset+d.count*Type.BYTES_PER_ELEMENT>binary.byteLength)throw Error("buffer V6 invalide");
    return new Type(binary,d.offset,d.count);
  }
  function decode(binary,d){const a=view(binary,d);return d.scale===1?a.slice():Float32Array.from(a,x=>x/d.scale);}
  function sample(table,t){const u=clamp(t*60,0,215),i=Math.floor(u);return {a:table.samples[i],b:table.samples[Math.min(i+1,215)],i,k:u-i};}
  function morphWeights({a,b,k}){
    const w={};for(const [n,v] of Object.entries(a.morph))w[n]=v*(1-k);
    for(const [n,v] of Object.entries(b.morph))w[n]=(w[n]||0)+v*k;
    return Object.entries(w).filter(([,v])=>v>1e-6);
  }
  function blend(out,base,terms,scale){
    out.set(base);for(const [d,w] of terms){const f=w/scale;for(let i=0;i<out.length;i++)out[i]+=d[i]*f;}
  }
  function cardFrame(table,t,w,h){
    if(!table||t<119/60)return null;
    const {a,b,k}=sample(table,t),mix=(x,y)=>x+(y-x)*k,quad=a.quad.map((p,i)=>p.map((v,j)=>mix(v,b.quad[i][j])));
    const fit=w/h<=.8?Math.max(w/1080,h/1920):Math.min(w/1080,h/1920),left=w/2-540*fit,top=h/2-960*fit;
    const x=(quad[0][0]+quad[2][0])/2,y=(quad[0][1]+quad[2][1])/2;
    const lip=a.lip?.length?a.lip.map((p,i)=>b.lip?.length===a.lip.length?p.map((v,j)=>mix(v,b.lip[i][j])):p):null;
    const visible=!lip||lip.some(p=>p[0]>=quad[0][0]&&p[0]<=quad[2][0]&&p[1]>quad[0][1]+1);
    const clipPath=lip?"polygon(0px 0px,"+lip.map(p=>`${left+p[0]*fit}px ${top+p[1]*fit}px`).join(",")+",100% 0px)":"";
    return {x:(x-540)*fit,y:(y-960)*fit,scaleX:(quad[1][0]-quad[0][0])/599.83,scaleY:(quad[2][1]-quad[1][1])/862.18,clipPath,clip:visible?0:1,visible};
  }
  function present(stage,{onOpen,onCancel,onFallback,reduced=()=>false,sound=()=>{},engine=null,canOpen=()=>true}){
    const doc=stage.ownerDocument,host=doc.createElement("div");
    host.className="mf-v6-host";host.style.cssText="position:absolute;inset:0;z-index:5;touch-action:none;overflow:hidden";
    const canvas=doc.createElement("canvas");canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;touch-action:none";canvas.setAttribute("aria-label","Booster Pop-Culture 3D : tourne-le ou glisse sur la couture supérieure pour l’ouvrir");canvas.setAttribute("role","img");
    const seam=doc.createElement("div");seam.style.cssText="position:absolute;pointer-events:none;border-top:2px dashed #fff8cc;filter:drop-shadow(0 1px 3px #000);transform-origin:left center;display:none";
    const loading=doc.createElement("div");loading.textContent="Chargement du booster 3D…";loading.style.cssText="position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:white;font:600 16px system-ui";
    const exit=doc.createElement("button");exit.className="mf-pop-exit";exit.type="button";exit.textContent="×";exit.setAttribute("aria-label","Revenir aux boosters");exit.onclick=()=>onCancel?.();
    host.append(canvas,seam,loading,exit);stage.appendChild(host);
    let T,renderer,scene,camera,rotor,intact,body,band,env,lease,renderCanvas=canvas,ready=false,removed=false,committed=false,pendingLaunch=false,locked=false,animating=false,raf=0,timeout=0,observer,angle=0,tilt=0,drag=null,progress=0,dir=1,finishOpening=null;
    let tearRaf=0,pendingTear=null,waitMotion=null,tearDone=false,queuedExit=null;
    let spinRaf=0,spinTime=0,spin=null,moving=false,table=null,cameraHeight=5.38;
    const morphParts=[];
    const geos=[],mats=[],textures=[],bandMeshes=[];
    function stopSpin(){cancelAnimationFrame(spinRaf);spinRaf=0;spinTime=0;spin=null;}
    function setMoving(next){if(moving===next)return;moving=next;resize();}
    function runSpin(){
      if(spinRaf)return;
      const frame=now=>{
        spinRaf=0;if(removed||!spin||committed||locked)return;
        const held=!!drag&&!drag.cut;
        const dt=spinTime?Math.min(.05,(now-spinTime)/1000):1/60;spinTime=now;
        spin=spinStep(spin,dt,held);angle=spin.angle;tilt=spin.tilt;
        const target=Math.round(angle/(Math.PI*2))*Math.PI*2;
        if(!held&&Math.abs(spin.vx)<.025&&Math.abs(spin.vy)<.025&&Math.abs(angle-target)<.006&&Math.abs(tilt)<.006){
          angle=target;tilt=0;stopSpin();setMoving(false);draw();return;
        }
        draw();spinRaf=requestAnimationFrame(frame);
      };spinRaf=requestAnimationFrame(frame);
    }
    const lost=e=>{e.preventDefault();fail("contexte WebGL perdu");};
    const api={version:6,cardFrame:(t)=>cardFrame(table,t,stage.clientWidth,stage.clientHeight),remove,launch:()=>{if(removed||committed||locked||!canOpen())return;try{sound("unlock");}catch(_){}if(!ready){pendingLaunch=true;return;}autoTear();},startOpening,skip:()=>finishOpening?.(),get animating(){return animating;},get ready(){return ready;}};
    function dispose(){
      renderCanvas.removeEventListener("webglcontextlost",lost);
      geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());env?.dispose();if(lease)lease.release();else{renderer?.dispose();renderer?.forceContextLoss?.();}
    }
    function remove(){if(removed)return;removed=true;clearTimeout(timeout);cancelAnimationFrame(raf);cancelAnimationFrame(tearRaf);waitMotion?.cancel();queuedExit=null;stopSpin();observer?.disconnect();dispose();host.remove();}
    function fail(reason="chargement trop long"){if(removed)return;const msg=String(reason?.message||reason);console.warn("Booster V6 :",msg); if(animating){finishOpening?.();return;} if(committed){remove();return;}remove();onFallback?.(msg);}
    function resize(){
      if(!renderer||removed)return;
      const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight),s=root.MF_POP_CINEMA.metrics(w,h).scale;
      const unit=1280*s/cameraHeight;const dpr=pixelRatio(root.devicePixelRatio,w,h,moving);if(Math.abs(renderer.getPixelRatio()-dpr)>.01)renderer.setPixelRatio(dpr);camera.left=-w/(2*unit);camera.right=w/(2*unit);camera.top=h/(2*unit);camera.bottom=-h/(2*unit);camera.updateProjectionMatrix();renderer.setSize(w,h,false);draw();
    }
    function project(x,y,z=0){const v=new T.Vector3(x,y,z);rotor.localToWorld(v);v.project(camera);return {x:(v.x+1)*stage.clientWidth/2,y:(1-v.y)*stage.clientHeight/2};}
    function draw(){
      if(!ready||removed)return;
      const w=stage.clientWidth,h=stage.clientHeight,unit=1280*root.MF_POP_CINEMA.metrics(w,h).scale/cameraHeight;
      camera.left=-w/(2*unit);camera.right=w/(2*unit);camera.top=h/(2*unit);camera.bottom=-h/(2*unit);camera.updateProjectionMatrix();
      rotor.rotation.set(tilt,angle,0);renderer.render(scene,camera);
      if(committed){seam.style.display="none";return;}
      const a=project(-HALF_W*.94,MOUTH),b=project(HALF_W*.94,MOUTH);
      const width=Math.hypot(b.x-a.x,b.y-a.y);
      if(!committed&&!progress&&!drag?.cut&&width>stage.clientWidth*.17){
        seam.style.display="block";seam.style.left=a.x+"px";seam.style.top=a.y+"px";seam.style.width=width+"px";seam.style.transform="rotate("+Math.atan2(b.y-a.y,b.x-a.x)+"rad)";
      }else seam.style.display="none";
    }
    function pose(t){
      const f=sample(table,t),{a,b,k,i}=f;cameraHeight=a.height+(b.height-a.height)*k;
      for(const [obj,key] of [[intact,"root"],[body,"body"],[band,"strip"],[camera,"camera"]]){
        const v=a[key],w=b[key];obj.position.set(v[0]+(w[0]-v[0])*k,v[1]+(w[1]-v[1])*k,v[2]+(w[2]-v[2])*k);
        obj.quaternion.fromArray(v,3).slerp(new T.Quaternion().fromArray(w,3),k);
      }
      intact.visible=i<48;body.visible=band.visible=i>=48;
      if(i<48)return;
      const weights=morphWeights(f);
      for(const m of morphParts){
        const terms=weights.map(([name,w])=>[m.targets[name],w]).filter(([d])=>!!d);
        blend(m.geo.attributes.position.array,m.position,terms.map(([d,w])=>[d.position,w]),10000);
        blend(m.geo.attributes.normal.array,m.normal,terms.map(([d,w])=>[d.normal,w]),63);
        m.geo.attributes.position.needsUpdate=true;m.geo.attributes.normal.needsUpdate=true;
      }
    }
    function setTear(p,d){
      progress=p;dir=d;pose(p<=0?47/60:(48+67*p)/60);draw();
    }
    function tween(ms,fn,done){
      cancelAnimationFrame(raf);const start=performance.now();
      const step=now=>{if(removed)return;const p=clamp((now-start)/Math.max(1,ms));try{fn(p);if(p<1)raf=requestAnimationFrame(step);else done?.();}catch(e){fail();}};
      raf=requestAnimationFrame(step);
    }
    // Attente réelle du serveur/artwork : mouvement du sachet en composition CSS,
    // sans recalcul de géométrie ni rendu WebGL, et sans révéler de carte.
    function waitForCards(){
      if(reduced()||typeof host.animate!=="function")return;
      try{waitMotion=host.animate([
        {transform:"translateY(0px) rotate(0deg)"},
        {transform:"translateY(-2px) rotate(.3deg)"},
        {transform:"translateY(0px) rotate(0deg)"},
        {transform:"translateY(2px) rotate(-.3deg)"},
        {transform:"translateY(0px) rotate(0deg)"}
      ],{duration:1100,iterations:Infinity,easing:"ease-in-out"});}catch(_){}
    }
    function confirmTear(ms){
      if(committed||removed||!canOpen())return;
      // Le geste est définitivement accepté : le RPC part maintenant, pas à la fin de l'animation.
      committed=true;locked=true;drag=null;exit.remove();host.style.pointerEvents="none";seam.style.display="none";
      stopSpin();setMoving(true);
      const from=progress<=0?47/60:(48+67*progress)/60,fromAngle=angle,fromTilt=tilt,targetAngle=Math.round(angle/(Math.PI*2))*Math.PI*2;
      try{sound("tear");}catch(_){}
      tween(reduced()?1:ms,p=>{
        // La bande se soulève et disparaît vers le haut, pendant que le serveur prépare le tirage.
        const turn=smooth(Math.min(1,p*2));angle=fromAngle+(targetAngle-fromAngle)*turn;tilt=fromTilt*(1-turn);
        pose(from+(EXIT_START-from)*p);draw();
      },()=>{
        tearDone=true;progress=1;
        if(queuedExit){const run=queuedExit;queuedExit=null;run();}
        else waitForCards();
      });
      onOpen?.({cut:true,model:api});
    }
    function autoTear(){if(drag||committed||locked||!canOpen())return;confirmTear(650);}
    canvas.addEventListener("pointerdown",e=>{
      if(!ready||committed||locked||drag||!e.isPrimary||e.button!==0)return;
      cancelAnimationFrame(raf);stopSpin();try{sound("unlock");}catch(_){}const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      rotor.updateMatrixWorld(true);const a=project(-HALF_W,MOUTH),b=project(HALF_W,MOUTH),dy=b.y-a.y,dx=b.x-a.x;
      const w=Math.abs(dx),u=clamp((x-a.x)/(Math.abs(dx)<1?1:dx)),distance=Math.abs(y-(a.y+u*dy));
      const cut=canOpen()&&w>stage.clientWidth*.17&&distance<Math.max(24,w*.10)&&x>=Math.min(a.x,b.x)-25&&x<=Math.max(a.x,b.x)+25;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,tilt,cut,width:Math.max(w,stage.clientWidth*.5),progress:0,samples:[{t:performance.now(),x:e.clientX,y:e.clientY}]};
      if(cut)setMoving(true);
      if(!cut&&!reduced()){spin={angle,tilt,vx:0,vy:0,targetAngle:angle,targetTilt:tilt};setMoving(true);runSpin();}
      canvas.setPointerCapture?.(e.pointerId);e.stopPropagation();
    });
    canvas.addEventListener("pointermove",e=>{
      if(!drag||drag.id!==e.pointerId||committed)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(drag.cut){
        drag.progress=tearProgress(dx,drag.width);
        const facing=Math.cos(angle)>=0?1:-1;pendingTear=[drag.progress*PREVIEW_MAX,Math.sign(dx||1)*facing];
        if(!tearRaf)tearRaf=requestAnimationFrame(()=>{tearRaf=0;if(!removed&&pendingTear){setTear(...pendingTear);pendingTear=null;}});
      }else if(!reduced()&&spin){
        const events=e.getCoalescedEvents?.()||[],last=events.length?events[events.length-1]:e,now=performance.now();
        spin.targetAngle=drag.angle+(last.clientX-drag.x)*.011;spin.targetTilt=clamp(drag.tilt-(last.clientY-drag.y)*.005,-.40,.40);
        drag.samples.push({t:now,x:last.clientX,y:last.clientY});
        while(drag.samples.length>2&&now-drag.samples[0].t>90)drag.samples.shift();
      }
      e.stopPropagation();
    });
    const release=(e,cancel=false)=>{
      if(!drag||e.pointerId!==drag.id)return;cancelAnimationFrame(tearRaf);tearRaf=0;if(pendingTear){setTear(...pendingTear);pendingTear=null;}const s=drag;drag=null;e.stopPropagation();try{sound("unlock");}catch(_){}
      if(s.cut){if(canOpen()&&!cancel&&s.progress>=.67&&Math.abs(e.clientY-s.y)<Math.max(70,s.width*.45)){
          confirmTear(560);
        }else{const from=progress;tween(160,x=>setTear(from*(1-smooth(x)),dir),()=>setMoving(false));}}
      else if(spin){
        const a=s.samples[0],b=s.samples[s.samples.length-1],dt=Math.max(16,b.t-a.t)/1000;
        const fresh=!cancel&&performance.now()-b.t<80;
        spin.vx=fresh?clamp((b.x-a.x)*.011/dt,-22,22):0;
        spin.vy=fresh?clamp(-(b.y-a.y)*.005/dt,-6,6):0;
        if(Math.hypot(e.clientX-s.x,e.clientY-s.y)<5&&e.pointerType==="mouse"&&!cancel){autoTear();return;}
        runSpin();
      }
    };
    canvas.addEventListener("pointerup",e=>release(e));canvas.addEventListener("pointercancel",e=>release(e,true));
    
    function startOpening({onFrame,onEnd,fast=false}){
      if(!ready||removed||!committed||animating)return false;
      animating=true;host.style.pointerEvents="none";
      let ended=false;
      finishOpening=()=>{if(ended)return;ended=true;animating=false;finishOpening=null;remove();onEnd?.();};
      if(reduced()){finishOpening();return true;}
      const run=()=>{
        if(removed||ended)return;
        waitMotion?.cancel();waitMotion=null;
        // Même frame Blender que la fin de la déchirure : pas de palier de rotation ou de second départ.
        const duration=1450*.88*(EXIT_END-EXIT_START)/(EXIT_END-115/60)/(fast?2.5:1);
        tween(duration,p=>{
          const t=EXIT_START+(EXIT_END-EXIT_START)*p;
          pose(t);draw();onFrame?.(t);
        },finishOpening);
      };
      if(tearDone)run();else queuedExit=run;
      return true;
    }
    async function init(){
      // Même contexte graphique que le booster de base si disponible.
      lease=engine?.borrowV5?.(host)||null;
      T=lease?.T||root.THREE;if(!T)throw Error("Three.js absent");
      const modern=Number(T.REVISION)>=152;
      if(lease){renderer=lease.renderer;renderCanvas=renderer.domElement;}
      else{try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:"high-performance"});}catch(e){throw Error("WebGL indisponible sur ce navigateur");}}
      renderCanvas.addEventListener("webglcontextlost",lost,{once:true});
      renderer.setPixelRatio(pixelRatio(root.devicePixelRatio,stage.clientWidth,stage.clientHeight));
      if(!modern)renderer.outputEncoding=T.sRGBEncoding;
      renderer.setClearColor(0,0);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
      const {meta,binary,images,timing}=await loadPayload();table=timing;if(removed)return;
      const srgb=tex=>{if(modern)tex.colorSpace=T.SRGBColorSpace;else tex.encoding=T.sRGBEncoding;};
      scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,.1,30);camera.position.set(0,0,8);
      rotor=new T.Group();scene.add(rotor);
      // Printed faces already contain the highlights: use the base booster's lighting, not a second strong exposure.
      const LI=modern?Math.PI:1,light=new T.HemisphereLight(0xffffff,0x8c79b6,.65*LI);scene.add(light);
      [[0xffffff,1.05*LI,[-3,4,5]],[0xd8c6ff,.55*LI,[4,1,-5]],[0xffd18a,.35*LI,[0,-3,4]]].forEach(([c,i,pos])=>{const l=new T.DirectionalLight(c,i);l.position.set(...pos);scene.add(l);});
      const c=doc.createElement("canvas");c.width=512;c.height=256;const ctx=c.getContext("2d");ctx.fillStyle="#33304c";ctx.fillRect(0,0,512,256);
      [[80,80,90,"#ffffff"],[330,90,80,"#daaeff"],[220,35,55,"#fff9e8"],[470,180,83,"#fff1c4"]].forEach(([x,y,r,col])=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,"#ffffff00");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);});
      const et=new T.CanvasTexture(c);et.mapping=T.EquirectangularReflectionMapping;srgb(et);
      const pm=new T.PMREMGenerator(renderer);env=pm.fromEquirectangular(et);scene.environment=env.texture;et.dispose();pm.dispose();
      const loader=new T.TextureLoader();if(!meta.images.every(n=>images[n]))throw Error("textures V6 manquantes");
      const loaded=await Promise.all(meta.images.map(name=>loader.loadAsync(images[name]).then(tex=>{tex.flipY=false;tex.anisotropy=Math.min(name.startsWith("v6-skin")?8:2,renderer.capabilities.getMaxAnisotropy());if(removed){tex.dispose();return null;}textures.push(tex);return tex;})));
      if(removed)return;
      const mt=i=>loaded[meta.textures[i]];
      meta.materials.forEach(m=>{
        const p=m.pbrMetallicRoughness||{};
        const color=p.baseColorFactor?new T.Color(...p.baseColorFactor.slice(0,3)):new T.Color(0xffffff);
        const map=p.baseColorTexture?mt(p.baseColorTexture.index):null;if(map)srgb(map);
        const mr=p.metallicRoughnessTexture?mt(p.metallicRoughnessTexture.index):null;
        // Standard PBR retains the metallic reflection while avoiding the expensive clearcoat pass on mobile.
        const props=map?{color,map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.32,metalness:.18,roughness:.48,metalnessMap:mr,roughnessMap:mr,toneMapped:false,envMapIntensity:.35}:{color,metalness:p.metallicFactor??.9,roughness:.48,metalnessMap:mr,roughnessMap:mr,envMapIntensity:.75};
        const mat=new T.MeshStandardMaterial({...props,side:T.DoubleSide});mats.push(mat);
      });
      intact=new T.Group();body=new T.Group();band=new T.Group();rotor.add(intact,body,band);
      for(const g of meta.groups){
        const group=g.name.includes("intacte")?intact:g.name.includes("bande")?band:body;
        for(const part of g.parts){
          const geo=new T.BufferGeometry();geos.push(geo);
          const positions=decode(binary,part.position),normals=decode(binary,part.normal);
          geo.setAttribute("position",new T.BufferAttribute(positions,3));geo.setAttribute("normal",new T.BufferAttribute(normals,3));geo.setAttribute("uv",new T.BufferAttribute(decode(binary,part.uv),2));geo.setIndex(new T.BufferAttribute(decode(binary,part.indices),1));
          const mesh=new T.Mesh(geo,mats[part.material]);mesh.name=g.name;group.add(mesh);
          if(part.targets.length){
            mesh.frustumCulled=false;const targets={};
            part.targets.forEach((v,i)=>{targets[g.targets[i]]={position:view(binary,v.position),normal:view(binary,v.normal)};});
            morphParts.push({geo,position:positions.slice(),normal:normals.slice(),targets});
          }
        }
      }
      if(!intact.children.length||!body.children.length||!band.children.length)throw Error("groupes V6 incomplets");
      pose(47/60);ready=true;loading.remove();clearTimeout(timeout);
      observer=new ResizeObserver(resize);observer.observe(stage);resize();if(pendingLaunch)autoTear();
    }
    timeout=setTimeout(()=>fail("chargement supérieur à 20 s"),20000);init().catch(fail);return api;
  }
  const api={present,view,decode,sample,morphWeights,blend,cardFrame,EXIT_START,PREVIEW_MAX};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.MF_POP_BOOSTER_V6=api;
})(typeof window!=="undefined"?window:globalThis);
