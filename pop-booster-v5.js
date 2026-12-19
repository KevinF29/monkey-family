/* Booster Pop-Culture V5 : maillages Blender, animation de présentation exclusivement.
   Le tirage appartient au flux existant, jamais au moteur 3D. */
(function(root){
  "use strict";
  const BASE="packs/pop-cinema-v1/", PIXELS=235, HALF_W=1.075, MOUTH=1.48;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
  // Same damped inertial rotation as the base booster. Time in seconds.
  function spinStep(state,dt,held=false){
    dt=clamp(dt,0,.05);
    const {angle,tilt,vx,vy,targetAngle,targetTilt}=state;
    if(held){const k=1-Math.exp(-dt*35);return {...state,angle:angle+(targetAngle-angle)*k,tilt:tilt+(targetTilt-tilt)*k};}
    const a=angle+vx*dt,t=tilt+vy*dt;
    let x=vx*Math.exp(-dt*2.4),y=vy*Math.exp(-dt*6);
    if(Math.abs(x)<2.2)x+=(-(a-Math.round(a/(Math.PI*2))*Math.PI*2)*38-x*8.5)*dt;
    y+=(-t*45-y*10)*dt;
    return {...state,angle:a,tilt:clamp(t,-.45,.45),vx:x,vy:y};
  }
  function pixelRatio(dpr,w,h,moving=false){
    return Math.max(1,Math.min(dpr||1,moving?1.5:2.25,Math.sqrt((moving?850000:1550000)/Math.max(1,w*h))));
  }
  // Soften the small surface wrinkles, keeping the original mesh, UVs and welded edges.
  function smoothBody(positions,side,inner=false){
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      const edge=smooth((HALF_W-Math.abs(x))/.18),ends=smooth((1.42-Math.abs(y))/.35);
      const blend=.76*edge*ends;
      const profile=.124*Math.sqrt(Math.max(0,1-(x/HALF_W)**2));
      const target=side*(profile-(inner?.003:0));
      positions[i+2]=z+(target-z)*blend;
    }
    return positions;
  }
  function tearProgress(dx,width){return clamp(Math.abs(dx)/Math.max(1,width*.72));}
  function tearLift(x,p,dir){return smooth((p*1.22-(dir>0?(x+HALF_W):(HALF_W-x))/(2*HALF_W))/.22);}
  function mouthPosition(t,f){
    if(t<98/60)return -.10-(.463-.10)*smooth((t-1.48)/(98/60-1.48));
    if(f&&f.clip>0){const bottom=f.y+640+280-f.clip*560;return (640-bottom)/PIXELS-MOUTH;}
    return -2.29-3.06*smooth((t-115/60)/(2.55-115/60));
  }
  let payload=null;
  function loadScript(name){
    return new Promise((resolve,reject)=>{
      const s=root.document.createElement("script");s.src=BASE+name;s.async=true;
      s.onload=()=>{s.remove();resolve();};s.onerror=()=>{s.remove();reject(Error("fichier "+name));};
      root.document.head.appendChild(s);
    });
  }
  function loadPayload(){
    if(!payload)payload=(async()=>{
      await Promise.all(["v5-geometry-0.js","v5-geometry-1.js","v5-geometry-2.js","v5-textures-0.js","v5-textures-1.js"].map(loadScript));
      const parts=root.MF_V5_GEOMETRY_PARTS,meta=root.MF_V5_GEOMETRY_META,images=root.MF_V5_TEXTURES;
      if(!meta||!parts||parts.length!==3||!parts.every(p=>typeof p==="string")||!images)throw Error("données V5 incomplètes");
      const data=atob(parts.join("")),bytes=new Uint8Array(data.length);
      for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
      delete root.MF_V5_GEOMETRY_PARTS;delete root.MF_V5_GEOMETRY_META;delete root.MF_V5_TEXTURES;
      return {meta,binary:bytes.buffer,images};
    })().catch(e=>{payload=null;throw e;});
    return payload;
  }
  // Les données sont quantifiées au 1/10000 de l'unité Blender ; aucun maillage recréé.
  function decode(binary,d,signed=true){
    if(!Number.isInteger(d.offset)||!Number.isInteger(d.count)||d.offset<0||d.count<0||d.offset+2*d.count>binary.byteLength||!Number.isFinite(d.scale)||d.scale<=0)throw Error("buffer invalide");
    const a=signed?new Int16Array(binary,d.offset,d.count):new Uint16Array(binary,d.offset,d.count);
    if(d.scale===1)return a.slice();const f=new Float32Array(a.length);
    for(let i=0;i<a.length;i++)f[i]=a[i]/d.scale;return f;
  }
  function present(stage,{onOpen,onCancel,onFallback,reduced=()=>false,sound=()=>{},engine=null,canOpen=()=>true}){
    const doc=stage.ownerDocument,host=doc.createElement("div");
    host.className="mf-v5-host";host.style.cssText="position:absolute;inset:0;z-index:5;touch-action:none;overflow:hidden";
    const canvas=doc.createElement("canvas");canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;touch-action:none";canvas.setAttribute("aria-label","Booster Pop-Culture 3D : tourne-le ou glisse sur la couture supérieure pour l’ouvrir");canvas.setAttribute("role","img");
    const seam=doc.createElement("div");seam.style.cssText="position:absolute;pointer-events:none;border-top:2px dashed #fff8cc;filter:drop-shadow(0 1px 3px #000);transform-origin:left center;display:none";
    const loading=doc.createElement("div");loading.textContent="Chargement du booster 3D…";loading.style.cssText="position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:white;font:600 16px system-ui";
    const exit=doc.createElement("button");exit.className="mf-pop-exit";exit.type="button";exit.textContent="×";exit.setAttribute("aria-label","Revenir aux boosters");exit.onclick=()=>onCancel?.();
    host.append(canvas,seam,loading,exit);stage.appendChild(host);
    let T,renderer,scene,camera,rotor,intact,body,band,env,lease,renderCanvas=canvas,ready=false,removed=false,committed=false,pendingLaunch=false,locked=false,animating=false,raf=0,timeout=0,observer,angle=0,tilt=0,drag=null,progress=0,dir=1,finishOpening=null;
    let spinRaf=0,spinTime=0,spin=null,moving=false;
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
    const api={remove,launch:()=>{if(removed||committed||locked||!canOpen())return;try{sound("unlock");}catch(_){}if(!ready){pendingLaunch=true;return;}autoTear();},startOpening,skip:()=>finishOpening?.(),get animating(){return animating;},get ready(){return ready;}};
    function dispose(){
      renderCanvas.removeEventListener("webglcontextlost",lost);
      geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());env?.dispose();if(lease)lease.release();else{renderer?.dispose();renderer?.forceContextLoss?.();}
    }
    function remove(){if(removed)return;removed=true;clearTimeout(timeout);cancelAnimationFrame(raf);stopSpin();observer?.disconnect();dispose();host.remove();}
    function fail(reason="chargement trop long"){if(removed)return;const msg=String(reason?.message||reason);console.warn("Booster V5 :",msg); if(animating){finishOpening?.();return;} if(committed){remove();return;}remove();onFallback?.(msg);}
    function resize(){
      if(!renderer||removed)return;
      const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight),s=root.MF_POP_CINEMA.metrics(w,h).scale;
      const unit=PIXELS*s;const dpr=pixelRatio(root.devicePixelRatio,w,h,moving);if(Math.abs(renderer.getPixelRatio()-dpr)>.01)renderer.setPixelRatio(dpr);camera.left=-w/(2*unit);camera.right=w/(2*unit);camera.top=h/(2*unit);camera.bottom=-h/(2*unit);camera.updateProjectionMatrix();renderer.setSize(w,h,false);draw();
    }
    function project(x,y,z=0){const v=new T.Vector3(x,y,z);rotor.localToWorld(v);v.project(camera);return {x:(v.x+1)*stage.clientWidth/2,y:(1-v.y)*stage.clientHeight/2};}
    function draw(){
      if(!ready||removed)return;
      rotor.rotation.set(tilt,angle,0);renderer.render(scene,camera);
      const a=project(-HALF_W*.94,MOUTH),b=project(HALF_W*.94,MOUTH);
      const width=Math.hypot(b.x-a.x,b.y-a.y);
      if(!committed&&!progress&&!drag?.cut&&width>stage.clientWidth*.17){
        seam.style.display="block";seam.style.left=a.x+"px";seam.style.top=a.y+"px";seam.style.width=width+"px";seam.style.transform="rotate("+Math.atan2(b.y-a.y,b.x-a.x)+"rad)";
      }else seam.style.display="none";
    }
    function deformBand(p,d,weight=1){
      for(const m of bandMeshes){
        const attr=m.geometry.attributes.position,arr=attr.array,orig=m.userData.rest;
        for(let i=0;i<arr.length;i+=3){const s=tearLift(orig[i],p,d)*weight;arr[i]=orig[i]+d*.14*s;arr[i+1]=orig[i+1]+(.28+.09*Math.sin(orig[i]*2))*s;arr[i+2]=orig[i+2]+.16*s;}
        attr.needsUpdate=true;
      }
    }
    function setTear(p,d){
      progress=p;dir=d;intact.visible=p<=0;body.visible=band.visible=p>0;
      body.position.set(0,0,0);band.position.set(0,0,0);band.rotation.set(0,0,0);deformBand(p,d);draw();
    }
    function tween(ms,fn,done){
      cancelAnimationFrame(raf);const start=performance.now();
      const step=now=>{if(removed)return;const p=clamp((now-start)/Math.max(1,ms));try{fn(p);if(p<1)raf=requestAnimationFrame(step);else done?.();}catch(e){fail();}};
      raf=requestAnimationFrame(step);
    }
    function commit(){
      if(committed||removed)return;committed=true;drag=null;exit.remove();host.style.pointerEvents="none";seam.style.display="none";onOpen?.({cut:true,model:api});
    }
    function autoTear(){if(drag||committed||locked||!canOpen())return;stopSpin();setMoving(true);locked=true;const p=progress;tween(reduced()?1:450,x=>setTear(p+(1-p)*smooth(x),1),commit);}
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
        const facing=Math.cos(angle)>=0?1:-1;setTear(drag.progress,Math.sign(dx||1)*facing);
      }else if(!reduced()&&spin){
        const events=e.getCoalescedEvents?.()||[],last=events.length?events[events.length-1]:e,now=performance.now();
        spin.targetAngle=drag.angle+(last.clientX-drag.x)*.011;spin.targetTilt=clamp(drag.tilt-(last.clientY-drag.y)*.005,-.40,.40);
        drag.samples.push({t:now,x:last.clientX,y:last.clientY});
        while(drag.samples.length>2&&now-drag.samples[0].t>90)drag.samples.shift();
      }
      e.stopPropagation();
    });
    const release=(e,cancel=false)=>{
      if(!drag||e.pointerId!==drag.id)return;const s=drag;drag=null;e.stopPropagation();try{sound("unlock");}catch(_){}
      if(s.cut){if(canOpen()&&!cancel&&s.progress>=.67&&Math.abs(e.clientY-s.y)<Math.max(70,s.width*.45)){
          setMoving(true);locked=true;const from=progress;tween(reduced()?1:120,x=>setTear(from+(1-from)*smooth(x),dir),commit);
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
      stopSpin();setMoving(true);animating=true;host.style.pointerEvents="none";
      let ended=false;
      finishOpening=()=>{if(ended)return;ended=true;animating=false;finishOpening=null;remove();onEnd?.();};
      if(reduced()){finishOpening();return true;}
      const fromAngle=angle,fromTilt=tilt,duration=1720/(fast?2.5:1);
      try{sound("tear");}catch(_){}
      tween(duration,p=>{
        // Raccord avec les positions de sortie mesurées image par image dans le MP4 Blender V5.
        const turn=smooth(p/.17);angle=fromAngle+(Math.round(fromAngle/(Math.PI*2))*Math.PI*2-fromAngle)*turn;tilt=fromTilt*(1-turn);
        const t=1.48+1.52*clamp((p-.17)/.83),f=root.MF_POP_CINEMA.boosterFrame(t);
        body.position.y=mouthPosition(t,f)+.10;
        const u=smooth(clamp((t-1.48)/.7));band.position.set(dir*(.05+2.9*u),3.49*u,.53*u);band.rotation.z=-dir*.29*u;
        deformBand(1,dir,1-u);
        if(t>=2.55){body.visible=false;band.visible=false;}
        draw();if(f)onFrame?.(t);
      },finishOpening);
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
      const {meta,binary,images}=await loadPayload();if(removed)return;
      const srgb=tex=>{if(modern)tex.colorSpace=T.SRGBColorSpace;else tex.encoding=T.sRGBEncoding;};
      scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,.1,30);camera.position.set(0,0,8);
      rotor=new T.Group();rotor.position.y=-.10;scene.add(rotor);
      // Printed faces already contain the highlights: use the base booster's lighting, not a second strong exposure.
      const LI=modern?Math.PI:1,light=new T.HemisphereLight(0xffffff,0x8c79b6,.65*LI);scene.add(light);
      [[0xffffff,1.05*LI,[-3,4,5]],[0xd8c6ff,.55*LI,[4,1,-5]],[0xffd18a,.35*LI,[0,-3,4]]].forEach(([c,i,pos])=>{const l=new T.DirectionalLight(c,i);l.position.set(...pos);scene.add(l);});
      const c=doc.createElement("canvas");c.width=512;c.height=256;const ctx=c.getContext("2d");ctx.fillStyle="#33304c";ctx.fillRect(0,0,512,256);
      [[80,80,90,"#ffffff"],[330,90,80,"#daaeff"],[220,35,55,"#fff9e8"],[470,180,83,"#fff1c4"]].forEach(([x,y,r,col])=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,"#ffffff00");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);});
      const et=new T.CanvasTexture(c);et.mapping=T.EquirectangularReflectionMapping;srgb(et);
      const pm=new T.PMREMGenerator(renderer);env=pm.fromEquirectangular(et);scene.environment=env.texture;et.dispose();pm.dispose();
      const loader=new T.TextureLoader();if(!meta.images.every(n=>images[n]))throw Error("textures V5 manquantes");
      const loaded=await Promise.all(meta.images.map(name=>loader.loadAsync(images[name]).then(tex=>{tex.flipY=false;tex.anisotropy=Math.min(name.startsWith("v5-skin")?8:2,renderer.capabilities.getMaxAnisotropy());if(removed){tex.dispose();return null;}textures.push(tex);return tex;})));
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
          // Interior aluminium is hidden when sealed; the original inner meshes remain for the tear.
          if(group===intact&&!meta.materials[part.material].pbrMetallicRoughness?.baseColorTexture)continue;
          const geo=new T.BufferGeometry();geos.push(geo);
          const positions=smoothBody(decode(binary,part.position),g.name.startsWith("Verso")?-1:1,!meta.materials[part.material].pbrMetallicRoughness?.baseColorTexture);
          geo.setAttribute("position",new T.BufferAttribute(positions,3));geo.setAttribute("normal",new T.BufferAttribute(decode(binary,part.normal),3));geo.setAttribute("uv",new T.BufferAttribute(decode(binary,part.uv,false),2));geo.setIndex(new T.BufferAttribute(decode(binary,part.indices,false),1));
          if(group!==band)geo.computeVertexNormals();
          const mesh=new T.Mesh(geo,mats[part.material]);mesh.name=g.name;group.add(mesh);
          if(group===band){mesh.frustumCulled=false;mesh.userData.rest=geo.attributes.position.array.slice();bandMeshes.push(mesh);}
        }
      }
      if(!intact.children.length||!body.children.length||!band.children.length)throw Error("groupes V5 incomplets");
      ready=true;body.visible=band.visible=false;loading.remove();clearTimeout(timeout);
      observer=new ResizeObserver(resize);observer.observe(stage);resize();if(pendingLaunch)autoTear();
    }
    timeout=setTimeout(()=>fail("chargement supérieur à 20 s"),20000);init().catch(fail);return api;
  }
  const api={present,tearProgress,tearLift,mouthPosition,decode,spinStep,pixelRatio,smoothBody};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.MF_POP_BOOSTER_V5=api;
})(typeof window!=="undefined"?window:globalThis);
