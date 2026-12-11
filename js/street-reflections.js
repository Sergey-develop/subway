/* A small planar light buffer for wet outdoor asphalt. Render only the actual
   strip, lamp glass and window panes; their meshes share the main pass geometry. */
(function(global){
  'use strict';
  function create(T,scene,blocks,materials){
    let target=null;
    const mirror=new T.PerspectiveCamera();
    const mirrorLayer=19;
    mirror.layers.set(mirrorLayer);
    const black=new T.Color(0);
    const direction=new T.Vector3(), planeNormal=new T.Vector3(), look=new T.Vector3();
    const screen=new T.Vector2(), savedViewport=new T.Vector4();
    const projection=new T.Matrix4(), pixel=new T.Vector2();
    const lampBlocks=blocks.filter(block=>block.group.userData.roadLamps?.length);
    const glints=Array.from({length:4},()=>new T.Vector4());
    const params={wetLights:{value:null},mirrorProjection:{value:projection},
      roadGlints:{value:glints},mirrorPixel:{value:pixel},mirrorStrength:{value:0}};
    const emitters=new Map();
    const proxies=[];
    function attachLights(block){
      const parts=[];
      block.group.traverse(node=>{
        const mat=node.material;
        if(!node.isMesh||!mat||Array.isArray(mat))return;
        if(mat===materials.curbNeon||mat.userData.windowGlow||mat.userData.lampGlow)parts.push(node);
      });
      for(const node of parts){
        const source=node.material;
        let material=emitters.get(source);
        if(!material){
          const windowPane=Boolean(source.userData.windowGlow);
          material=new T.MeshBasicMaterial({map:windowPane?source.emissiveMap:null,
            color:windowPane?source.emissive:source.color,vertexColors:!windowPane&&source.vertexColors,
            side:T.DoubleSide,toneMapped:false,fog:false});
          // Leave headroom for the lit glass itself in the final display transform.
          if(source.userData.lampGlow)material.color.multiplyScalar(.48);
          emitters.set(source,material);
        }
        const proxy=new T.Mesh(node.geometry,material);
        proxy.layers.set(mirrorLayer);
        proxy.matrixAutoUpdate=false;
        node.add(proxy);
        proxies.push(proxy);
      }
    }
    function setQuality(quality){
      const detailed=quality==='high';
      if(detailed===Boolean(target))return;
      if(detailed){
        target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,
          generateMipmaps:false,depthBuffer:true,stencilBuffer:false});
        params.wetLights.value=target.texture;
        blocks.forEach(attachLights);
        materials.wetRoad.defines.KG_STREET_MIRROR=1;
      }else{
        for(const mesh of proxies)mesh.removeFromParent();
        proxies.length=0;
        for(const material of emitters.values())material.dispose();
        emitters.clear();target.dispose();target=null;
        params.wetLights.value=null;
        delete materials.wetRoad.defines.KG_STREET_MIRROR;
      }
      materials.wetRoad.needsUpdate=true;
    }

    materials.wetRoad.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,params);
      shader.vertexShader=`attribute vec4 curbLight; varying vec4 vCurbLight; varying vec3 vRoad;
        #ifdef KG_STREET_MIRROR
          uniform mat4 mirrorProjection; varying vec4 vMirror;
        #endif
      `+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
        `#include <project_vertex>
         vCurbLight=curbLight;
         vec3 roadWorld=(modelMatrix*vec4(transformed,1.)).xyz;
         vec3 toEye=cameraPosition-roadWorld;
         vRoad=vec3(roadWorld.xz,clamp(-sign(uv.x)*toEye.x/max(.4,toEye.y),0.,4.));
         #ifdef KG_STREET_MIRROR
           vMirror=mirrorProjection*modelMatrix*vec4(transformed,1.);
         #endif
        `);
      shader.fragmentShader=`uniform float mirrorStrength; varying vec4 vCurbLight; varying vec3 vRoad;
        #ifdef KG_STREET_MIRROR
          uniform sampler2D wetLights; uniform vec2 mirrorPixel; varying vec4 vMirror;
        #else
          uniform vec4 roadGlints[4];
        #endif
      `+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float water=1.-smoothstep(.19,.84,roughnessFactor);
        vec2 slope=clamp(normal.xy-nonPerturbedNormal.xy,vec2(-.45),vec2(.45));
        float railDist=max(0.,vCurbLight.a+(roughnessFactor-.4)*.26+slope.y*.28);
        float railFalloff=1.-smoothstep(.035,.48,railDist);
        // A faint contact light beside the lens leaves the playable lanes dark.
        // This uses the road's existing normals and roughness on every preset.
        outgoingLight+=vCurbLight.rgb*mirrorStrength*railFalloff*(.008+water*(.052+.035*slope.x));
        // Reflect the low lens at its grazing angle. Only puddles catch this broken band.
        float lensOffset=.12*vRoad.z;
        float lensDelta=abs(railDist-lensOffset-.08*slope.x);
        float ribbon=1.-smoothstep(.025,.19+.045*vRoad.z,lensDelta);
        outgoingLight+=vCurbLight.rgb*mirrorStrength*ribbon*water*.082;
        #ifdef KG_STREET_MIRROR
        float wet=water*mirrorStrength;
        if(wet>.015 && vMirror.w>0.){
          float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          vec2 uv=vMirror.xy/vMirror.w*.5+.5;
          uv+=slope*vec2(.032,.085)*(.48+roughnessFactor);
          float border=smoothstep(0.,.025,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
          vec2 blur=mirrorPixel*vec2(.55,1.5+6.*roughnessFactor);
          blur.y+=(1.-grazing)*(.013+.022*roughnessFactor);
          vec3 shine=texture2D(wetLights,uv).rgb*.5;
          shine+=(texture2D(wetLights,uv+blur).rgb+texture2D(wetLights,uv-blur).rgb)*.25;
          outgoingLight+=shine*wet*border*(.025+.075*grazing*grazing);
        }
        #else
        // The small presets project four real lanterns directly onto the water film.
        // Outside a wet shoulder their contribution is zero. No scene or texture pass.
        if(water>.16 && vCurbLight.a<3.6){
          float trace=0.;
          for(int i=0;i<4;i++){
            vec4 source=roadGlints[i];
            vec2 d=vRoad.xy-source.xy+vec2(slope.x*.21,slope.y*.42);
            d*=vec2(4.6,source.z);
            trace+=max(0.,1.-dot(d,d))*source.w;
          }
          outgoingLight+=vec3(.060,.028,.011)*trace*water*water*mirrorStrength*(1.-smoothstep(2.4,3.6,vCurbLight.a));
        }
        #endif
        #include <opaque_fragment>`);
    };

    const stats={calls:0,triangles:0};
    function updateGlints(camera,floor){
      for(const glint of glints)glint.w=0;
      let n=0;
      const eye=camera.position;
      for(const {group} of lampBlocks){
        if(!group.parent||group.position.z>25||group.position.z< -34)continue;
        for(const lamp of group.userData.roadLamps){
          const x=group.position.x+lamp.x,z=group.position.z+lamp.z;
          const ahead=eye.z-z;
          if(ahead<=0||ahead>=32||Math.abs(x)>14)continue;
          // Intersect the eye-to-virtual-lamp ray with the asphalt plane.
          const t=(eye.y-floor)/Math.max(.01,eye.y+lamp.y-2*floor);
          if(t<=0||t>=1)continue;
          const fade=Math.min(1,ahead/4,(32-ahead)/7);
          glints[n++].set(eye.x+(x-eye.x)*t,eye.z+(z-eye.z)*t,1./(.48+.025*ahead),fade);
          if(n===glints.length)return;
        }
      }
    }
    function draw(renderer,camera,at,ground,amount){
      params.mirrorStrength.value=amount;
      stats.calls=stats.triangles=0;
      if(amount<.015)return;
      const height=ground(at);
      if(!target){updateGlints(camera,height);return;}
      const grade=(ground(at+2)-ground(at-2))*.25;
      renderer.getDrawingBufferSize(screen);
      const scale=Math.min(.4,320/Math.max(1,screen.x,screen.y));
      const w=Math.max(1,Math.round(screen.x*scale)),h=Math.max(1,Math.round(screen.y*scale));
      target.setSize(w,h);pixel.set(1/w,1/h);
      camera.updateWorldMatrix(true,false);
      planeNormal.set(0,1,grade).normalize();
      mirror.position.setFromMatrixPosition(camera.matrixWorld);
      const distance=planeNormal.dot(mirror.position)-height*planeNormal.y;
      mirror.position.addScaledVector(planeNormal,-2*distance);
      camera.getWorldDirection(direction).reflect(planeNormal);
      mirror.up.setFromMatrixColumn(camera.matrixWorld,1).reflect(planeNormal).negate();
      mirror.lookAt(look.copy(mirror.position).add(direction));
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirror.updateMatrixWorld();
      projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      const previous=renderer.getRenderTarget(),background=scene.background,shadow=renderer.shadowMap;
      const auto=shadow.autoUpdate,needsUpdate=shadow.needsUpdate;
      renderer.getViewport(savedViewport);
      try{
        shadow.autoUpdate=false;shadow.needsUpdate=false;
        scene.background=black;renderer.setRenderTarget(target);
        renderer.render(scene,mirror);
        stats.calls=renderer.info.render.calls;stats.triangles=renderer.info.render.triangles;
      }finally{
        renderer.setRenderTarget(previous);renderer.setViewport(savedViewport);
        shadow.autoUpdate=auto;shadow.needsUpdate=needsUpdate;scene.background=background;
      }
    }
    return {draw,stats,setQuality};
  }
  global.KGWetStreet={create};
})(window);
