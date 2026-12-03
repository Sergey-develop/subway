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
    uniform float underground, grainFrame;
    varying vec2 uvScreen;
    void main(){
      vec3 c=texture2D(sceneLight,uvScreen).rgb;
      vec3 tight=texture2D(nearGlow,uvScreen).rgb;
      vec3 broad=texture2D(farGlow,uvScreen).rgb;
      c+=(tight*mix(.09,.19,underground)+broad*mix(.085,.16,underground))*vec3(1.05,1.,.965);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      c=gl_FragColor.rgb;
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
      c*=1.-.078*corners*corners;
      float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy+grainFrame,vec2(.06711056,.00583715))))-.5;
      c+=grain*.005*(1.-smoothstep(.68,1.,l));
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
    }`;

  function create(T,renderer){
    const canvas=renderer.domElement;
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
    function target(depth=false){
      return new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:depth,stencilBuffer:false,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
    }
    function prepare(){
      if(worldTarget)return;
      worldTarget=target(true);bright=target();across=target();soft=target();wide=target();
      const inputs=()=>({source:{value:null},stepUV:{value:new T.Vector2()}});
      pre=material(sampleLight,inputs());blur=material(diffuseLight,inputs());
      grade=material(finish,{sceneLight:{value:worldTarget.texture},nearGlow:{value:soft.texture},
        farGlow:{value:wide.texture},underground:{value:0},grainFrame:{value:0}},true);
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
      const msaa=samples.find(n=>n>0&&n<=4&&(quality==='high'||w*h<=1350000))||0;
      if(w===lastW&&h===lastH&&msaa===lastSamples)return;
      if(msaa!==lastSamples){worldTarget.dispose();worldTarget.samples=msaa;}
      worldTarget.setSize(w,h);
      const qw=Math.max(1,Math.ceil(w/4)),qh=Math.max(1,Math.ceil(h/4));
      for(const t of [bright,across,soft])t.setSize(qw,qh);
      wide.setSize(Math.max(1,Math.ceil(w/8)),Math.max(1,Math.ceil(h/8)));
      lastW=w;lastH=h;lastSamples=msaa;
    }
    function setQuality(value){
      quality=value;
      const economy=quality==='low'||!canBloom;
      canvas.style.filter='';
      if(economy&&worldTarget){
        for(const t of [worldTarget,bright,across,soft,wide])t.dispose();
        for(const m of [pre,blur,grade])m.dispose();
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
    function draw(scene,camera,underground,clock,motion,afterScene){
      if(quality==='low'||!canBloom){
        renderer.render(scene,camera);
        afterScene?.(renderer,scene,camera);
        stats.calls=renderer.info.render.calls;stats.triangles=renderer.info.render.triangles;
        return;
      }
      prepare();resize();
      renderer.setRenderTarget(worldTarget);
      renderer.render(scene,camera);
      afterScene?.(renderer,scene,camera);
      stats.calls=renderer.info.render.calls+6;stats.triangles=renderer.info.render.triangles+6;
      const spread=Math.max(.65,Math.min(1.85,Math.min(lastW,lastH)/620));
      pre.uniforms.source.value=worldTarget.texture;pre.uniforms.stepUV.value.set(1/lastW,1/lastH);
      pass(pre,bright);
      soften(bright,across,1.2*spread,0);
      soften(across,soft,0,1.2*spread);
      // The broad exposure around street lanterns needs a larger two-axis kernel.
      soften(soft,across,3.8*spread,0);
      soften(across,wide,0,3.8*spread);
      grade.uniforms.underground.value=underground;
      grade.uniforms.grainFrame.value=quality==='high'&&motion?Math.floor(clock*20)%128:0;
      pass(grade,null);
    }
    function sceneTarget(){
      if(quality==='low'||!canBloom)return null;
      prepare();resize();return worldTarget;
    }
    return {draw,setQuality,sceneTarget,stats};
  }
  global.KGFilm={create};
})(window);
