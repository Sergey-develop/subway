(() => {
  'use strict';
  const T=window.THREE;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const fightUrl='assets/media/94bd3264f0055ed7e653c3c4.glb?v=character-lod-v2';
  const heartUrl='assets/media/8fc8c27b498da9f48800cba2.glb';
  const previewLoads=new Map();

  function loadShowcase(skin){
    if(!previewLoads.has(skin)){
      const task=(async()=>{
        let source,animations,height,ground,name;
        if(skin===3||skin===4){
          if(skin===3)({source,animations,height,ground}=await window.KGCharacterSource.shopModel(skin));
          name=skin===4?'afraid':'scratch';
          if(skin===4){
            const animated=await new T.GLTFLoader().loadAsync('assets/media/anime-afraid.glb?v=character-lod-v2');
            source=animated.scene;animations=animated.animations;
            const bounds=new T.Box3().setFromObject(source,true);
            height=bounds.max.y-bounds.min.y;ground=bounds.min.y;
          }
        }else{
          const isGopnik=skin===2;
          const [asset,original]=await Promise.all([
            new T.GLTFLoader().loadAsync(isGopnik?fightUrl:heartUrl),
            isGopnik?null:window.KGCharacterSource.shopModel()
          ]);
          source=original?.source??asset.scene;
          animations=asset.animations;
          name=isGopnik?'box_02':'heart_pose';
        }
        const clip=animations.find(item=>item.name===name);
        if(!clip&&skin!==4)throw Error('Клип для витрины не найден.');
        return {source,clip:clip||null,height:height??.97992,ground:ground??0};
      })().catch(error=>{previewLoads.delete(skin);throw error;});
      previewLoads.set(skin,task);
    }
    return previewLoads.get(skin);
  }

  function create(canvas){
    const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setClearColor(0,0);
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.2;
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
    camera.position.set(0,1.04,-4);camera.lookAt(0,.88,0);
    const key=new T.DirectionalLight('#ffdda5',2.55),rim=new T.DirectionalLight('#a5d6e0',1.45);
    key.position.set(-2,3,-4);rim.position.set(1,2,3);
    scene.add(new T.HemisphereLight('#fff8e4','#463b32',1.50),key,rim);
    const shadowCanvas=document.createElement('canvas');
    shadowCanvas.width=shadowCanvas.height=128;
    const shadowContext=shadowCanvas.getContext('2d');
    const gradient=shadowContext.createRadialGradient(64,64,5,64,64,62);
    gradient.addColorStop(0,'rgba(0,0,0,.62)');
    gradient.addColorStop(.45,'rgba(0,0,0,.30)');
    gradient.addColorStop(1,'rgba(0,0,0,0)');
    shadowContext.fillStyle=gradient;shadowContext.fillRect(0,0,128,128);
    const shadowTexture=new T.CanvasTexture(shadowCanvas);
    const shadowGeometry=new T.PlaneGeometry(1.45,.85);
    const shadowMaterial=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false});
    const shadow=new T.Mesh(shadowGeometry,shadowMaterial);
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.008;scene.add(shadow);

    let model,mixer,action,subjectVersion=0,raf=0,last=0,disposed=false;

    function removeModel(){
      if(!model)return;
      mixer?.stopAllAction();mixer?.uncacheRoot(model);
      model.removeFromParent();
      const skeletons=new Set();
      model.traverse(part=>{
        if(part.isSkinnedMesh)skeletons.add(part.skeleton);
        if(part.userData.shopMaterials)for(const material of part.userData.shopMaterials)material.dispose();
      });
      for(const skeleton of skeletons)skeleton.dispose();
      model=mixer=action=null;
    }
    function draw(){if(model&&!disposed)renderer.render(scene,camera);}
    function fit(){
      const {clientWidth:w,clientHeight:h}=canvas;
      if(!w||!h||disposed)return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1,440/w,620/h));
      renderer.setSize(w,h,false);
      const halfHeight=Math.max(.96,.57*h/w);
      camera.top=halfHeight;camera.bottom=-halfHeight;
      camera.right=halfHeight*w/h;camera.left=-camera.right;
      camera.updateProjectionMatrix();
      draw();
    }
    const observer=new ResizeObserver(fit);
    observer.observe(canvas);

    function stop(){if(raf)cancelAnimationFrame(raf);raf=last=0;}
    function frame(stamp){
      raf=0;
      if(disposed||document.hidden||reduced.matches||!action)return;
      if(!last||stamp-last>=1000/30-1){
        mixer.update(last?Math.min((stamp-last)/1000,.065):0);
        last=stamp;
        draw();
        if(action.paused)return;
      }
      raf=requestAnimationFrame(frame);
    }
    function updateMotion(){
      stop();
      if(disposed||document.hidden||!action)return;
      if(reduced.matches){action.time=.32;mixer.update(0);draw();}
      else raf=requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange',updateMotion);
    reduced.addEventListener('change',updateMotion);

    return {
      async show(skin){
        const version=++subjectVersion;
        stop();removeModel();
        const asset=await loadShowcase(skin);
        if(disposed||version!==subjectVersion)return false;
        model=T.cloneSkeleton(asset.source);
        if(skin===1)model.traverse(part=>{
          if(!part.isMesh)return;
          const materials=(Array.isArray(part.material)?part.material:[part.material]).map(original=>{
            const material=original.clone();
            material.onBeforeCompile=()=>{};
            material.customProgramCacheKey=()=> 'shop-standard';
            return material;
          });
          part.material=Array.isArray(part.material)?materials:materials[0];
          part.userData.shopMaterials=materials;
        });
        model.rotation.y=Math.PI;
        model.scale.setScalar(1.76/asset.height);
        model.position.y=-asset.ground*model.scale.y;
        scene.add(model);
        if(asset.clip){
          mixer=new T.AnimationMixer(model);
          action=mixer.clipAction(asset.clip);
          action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
          action.play();
          action.time=.14;mixer.update(0);
        }
        canvas.hidden=false;
        fit();
        if(renderer.compileAsync)await renderer.compileAsync(scene,camera);
        if(disposed||version!==subjectVersion)return false;
        updateMotion();
        return true;
      },
      dispose(){
        if(disposed)return;
        disposed=true;subjectVersion++;
        stop();observer.disconnect();
        document.removeEventListener('visibilitychange',updateMotion);
        reduced.removeEventListener('change',updateMotion);
        removeModel();shadowGeometry.dispose();shadowMaterial.dispose();shadowTexture.dispose();renderer.dispose();renderer.forceContextLoss();
      }
    };
  }

  window.KGShopPreview={create};
})();
