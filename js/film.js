// All spatial effects are drawn behind the HTML HUD, in linear scene light.
(function(global){
  'use strict';
  const vertex=`
    varying vec2 uvScreen;
    void main(){
      uvScreen=position.xy*.5+.5;
      gl_Position=vec4(position.xy,0.,1.);
    }`;
  const sampleLight=`
    uniform sampler2D source;
    uniform vec2 stepUV;
    varying vec2 uvScreen;
    vec3 highlights(vec2 p){
      vec3 c=texture2D(source,p).rgb;
      float light=dot(c,vec3(.2126,.7152,.0722));
      float peak=mix(light,max(c.r,max(c.g,c.b)),.22);
      float knee=smoothstep(.43,1.42,peak);
      return min(c,vec3(6.))*knee;
    }
    void main(){
      vec3 c=highlights(uvScreen-stepUV)+highlights(uvScreen+stepUV);
      c+=highlights(uvScreen+vec2(stepUV.x,-stepUV.y))+highlights(uvScreen+vec2(-stepUV.x,stepUV.y));
      gl_FragColor=vec4(c*.25,1.);
    }`;
  const diffuseLight=`
    uniform sampler2D source;
    uniform vec2 stepUV;
    varying vec2 uvScreen;
    void main(){
      vec3 c=texture2D(source,uvScreen).rgb*.227027;
      c+=(texture2D(source,uvScreen+stepUV*1.384615).rgb+texture2D(source,uvScreen-stepUV*1.384615).rgb)*.316216;
      c+=(texture2D(source,uvScreen+stepUV*3.230769).rgb+texture2D(source,uvScreen-stepUV*3.230769).rgb)*.070270;
      gl_FragColor=vec4(c,1.);
    }`;
  const finish=`
    uniform sampler2D sceneLight, nearGlow, farGlow;
    uniform vec2 inkStep;
    uniform float underground, daylight, speedEffect, speedHorizon, energyBoost, effectClock;
    varying vec2 uvScreen;
    vec3 boostTrails(vec3 sharp){
      vec2 ray=uvScreen-vec2(.5,speedHorizon);
      float radius=length(ray*vec2(2.,1.24));
      float edge=speedEffect*smoothstep(.40,.98,radius);
      if(edge<.006)return sharp;
      float angle=atan(ray.y,ray.x);
      float lane=floor((angle+3.141593)*48.);
      float seed=fract(sin(lane*127.1)*43758.5453);
      float thin=pow(max(0.,cos(angle*96.)),28.);
      float dash=smoothstep(.72,.93,fract(radius*1.7-effectClock*(1.8+seed)));
      float trails=thin*dash*smoothstep(.42,1.05,radius)*energyBoost;
      return sharp+vec3(.62,.79,1.)*trails*.65;

    }
    void main(){
      vec3 c=texture2D(sceneLight,uvScreen).rgb;
      float ink=0.;
      if(daylight>.01){
        // Ink the shadow side of high-contrast shapes. Smooth gradients (especially the sky)
        // and fine grain in the scanned pavement fall below the contrast threshold.
        const vec3 luma=vec3(.2126,.7152,.0722);
        float base=dot(c,luma);
        #ifdef CITY_BLOOM
        float across=dot(texture2D(sceneLight,uvScreen+vec2(inkStep.x,0.)).rgb,luma);
        float above=dot(texture2D(sceneLight,uvScreen+vec2(0.,inkStep.y)).rgb,luma);
        float bright=max(across,above);
        ink=smoothstep(.12,.48,(bright-base)/(.22+bright))*daylight;
        #elif __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
        // The mobile preset reuses the neighboring pixels in the rasterizer's quad.
        float contrast=fwidth(base)/(.35+base);
        ink=smoothstep(.2,.8,contrast)*daylight*.64;
        #endif
      }
      if(energyBoost>0. && speedEffect>.006)c=boostTrails(c);
      #ifdef CITY_BLOOM
      if(daylight<.999){
        vec3 tight=texture2D(nearGlow,uvScreen).rgb;
        vec3 broad=texture2D(farGlow,uvScreen).rgb;
        c+=(1.-daylight)*(tight*mix(.09,.19,underground)+broad*mix(.085,.16,underground))*vec3(1.05,1.,.965);
      }
      #endif
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      c=gl_FragColor.rgb;
      #ifdef CITY_BLOOM
      float l=dot(c,vec3(.2126,.7152,.0722));
      float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
      // Favour muted surfaces. Already saturated cans and signage need less lift.
      c=mix(vec3(l),c,1.+mix(.025,.14,underground)*(1.-smoothstep(.2,.8,chroma)));
      c+=mix(.07,.28,underground)*(c-.45)*c*(1.-c);
      float shadows=(1.-smoothstep(.12,.56,l))*smoothstep(.015,.16,l);
      float sun=smoothstep(.32,.68,l)*(1.-smoothstep(.81,1.,l));
      c+=mix(vec3(-.002,.001,.004),vec3(.003,-.002,.015),underground)*shadows;
      c+=vec3(.008,.002,-.004)*sun;
      vec2 edge=uvScreen*(1.-uvScreen);
      float corners=1.-clamp(16.*edge.x*edge.y,0.,1.);
      c*=1.-(.078-.05*daylight)*corners*corners;
      #endif
      c=mix(c,c*vec3(.39,.36,.48)+vec3(.018,.014,.026),ink*.74);
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
    }`;

  function create(T,renderer){
    const canBloom=renderer.extensions.has('EXT_color_buffer_float');
    let worldTarget,bright,across,soft,wide,triangle,quad,postCamera,postScene;
    let pre,blur,grade,quality='auto',lastW=0,lastH=0,lastSamples=-1;
    const stats={calls:0,triangles:0},size=new T.Vector2();
    const gl=renderer.getContext();
    const samples=canBloom?Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[]):[];
    function material(fragment,uniforms,toneMapped=false){
      return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,
        depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped});
    }
    const useBloom=()=>canBloom&&quality!=='low';
    function target(depth=false){
      return new T.WebGLRenderTarget(1,1,{type:canBloom?T.HalfFloatType:T.UnsignedByteType,depthBuffer:depth,stencilBuffer:false,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
    }
    function prepare(){
      if(worldTarget)return;
      worldTarget=target(true);
      if(useBloom()){
        bright=target();across=target();soft=target();wide=target();
        const inputs=()=>({source:{value:null},stepUV:{value:new T.Vector2()}});
        pre=material(sampleLight,inputs());blur=material(diffuseLight,inputs());
      }
      grade=material(finish,{sceneLight:{value:worldTarget.texture},nearGlow:{value:soft?.texture||null},
        farGlow:{value:wide?.texture||null},underground:{value:0},
        daylight:{value:0},speedEffect:{value:0},speedHorizon:{value:.65},energyBoost:{value:0},effectClock:{value:0},inkStep:{value:new T.Vector2()}},true);
      if(useBloom())grade.defines={CITY_BLOOM:1};
      triangle=new T.BufferGeometry();
      triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
      quad=new T.Mesh(triangle,grade);quad.frustumCulled=false;
      postScene=new T.Scene();postScene.add(quad);postCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    }
    function resize(){
      renderer.getDrawingBufferSize(size);
      const scale=Math.min(1,renderer.capabilities.maxTextureSize/Math.max(1,size.x,size.y),
        Math.sqrt((quality==='high'?3200000:2200000)/Math.max(1,size.x*size.y)));
      const w=Math.max(1,Math.round(size.x*scale)),h=Math.max(1,Math.round(size.y*scale));
      const msaa=useBloom()?(samples.find(n=>n>0&&n<=4&&(quality==='high'||w*h<=1350000))||0):0;
      if(w===lastW&&h===lastH&&msaa===lastSamples)return;
      if(msaa!==lastSamples){worldTarget.dispose();worldTarget.samples=msaa;}
      worldTarget.setSize(w,h);
      const inkWidth=Math.min(1.7,Math.max(1,Math.min(w,h)/600));
      grade.uniforms.inkStep.value.set(inkWidth/w,inkWidth/h);
      const qw=Math.max(1,Math.ceil(w/4)),qh=Math.max(1,Math.ceil(h/4));
      if(bright)for(const t of [bright,across,soft])t.setSize(qw,qh);
      wide?.setSize(Math.max(1,Math.ceil(w/8)),Math.max(1,Math.ceil(h/8)));
      lastW=w;lastH=h;lastSamples=msaa;
    }
    function setQuality(value){
      const oldBloom=useBloom();
      quality=value;
      if(oldBloom!==useBloom()&&worldTarget){
        for(const t of [worldTarget,bright,across,soft,wide])t?.dispose();
        for(const m of [pre,blur,grade])m?.dispose();
        triangle.dispose();worldTarget=bright=across=soft=wide=quad=postScene=postCamera=pre=blur=grade=triangle=null;
        lastW=lastH=0;lastSamples=-1;
      }
    }
    function pass(mat,into){
      quad.material=mat;renderer.setRenderTarget(into);renderer.render(postScene,postCamera);
    }
    function soften(from,into,x,y){
      blur.uniforms.source.value=from.texture;
      blur.uniforms.stepUV.value.set(x/from.width,y/from.height);
      pass(blur,into);
    }
    function draw(scene,camera,underground,clock,motion,afterScene,daylight=0,speedEffect=0,speedHorizon=.65,energyBoost=0){
      prepare();resize();
      renderer.setRenderTarget(worldTarget);
      renderer.render(scene,camera);
      afterScene?.(renderer,scene,camera);
      const renderBloom=useBloom()&&daylight<.999;
      const extraPasses=renderBloom?6:1;
      stats.calls=renderer.info.render.calls+extraPasses;stats.triangles=renderer.info.render.triangles+extraPasses;
      if(renderBloom){
        const spread=Math.max(.65,Math.min(1.85,Math.min(lastW,lastH)/620));
        pre.uniforms.source.value=worldTarget.texture;pre.uniforms.stepUV.value.set(1/lastW,1/lastH);
        pass(pre,bright);
        soften(bright,across,1.2*spread,0);
        soften(across,soft,0,1.2*spread);
        // The broad exposure around street lanterns needs a larger two-axis kernel.
        soften(soft,across,3.8*spread,0);
        soften(across,wide,0,3.8*spread);
      }
      grade.uniforms.underground.value=underground;
      grade.uniforms.daylight.value=daylight;
      grade.uniforms.speedEffect.value=motion?speedEffect:0;
      grade.uniforms.speedHorizon.value=speedHorizon;
      grade.uniforms.energyBoost.value=motion?energyBoost:0;
      grade.uniforms.effectClock.value=clock;
      pass(grade,null);
    }
    function sceneTarget(){
      prepare();resize();return worldTarget;
    }
    return {draw,setQuality,sceneTarget,stats};
  }
  global.KGFilm={create};
})(window);

