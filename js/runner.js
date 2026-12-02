(() => {
  'use strict';
  const T = window.THREE;
  const actors = window.KGActors;
  let runner;
  function loadModel(key) {
    const bytes = Uint8Array.from(atob(window[key]), c => c.charCodeAt(0));
    delete window[key];
    return new T.GLTFLoader().parseAsync(bytes.buffer,'');
  }
  function prepareRunnerMesh(node) {
    if (!node.isSkinnedMesh) return;
    node.castShadow = true;
    node.frustumCulled = false;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material.isMeshStandardMaterial) continue;
      // Soft fabric sheen picks up the actual street or station lights.
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          #if NUM_DIR_LIGHTS >= 2
            float edge = 1.0 - clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
            float shoulder = smoothstep(-.8,.4,normal.y);
            vec3 lightTint = mix(directionalLights[0].color,directionalLights[1].color,
                                 smoothstep(-.45,.45,normal.x));
            outgoingLight += lightTint * (.014 + edge*edge*(.09+.25*shoulder));
          #endif
          #include <opaque_fragment>`);
      };
    }
  }
  function closeRunCycle(clip) {
    // The export ends one sample before the next downstroke. Finish that motion
    // using the first pose, so wrists and ankles interpolate across the repeat.
    const end=clip.duration+1/32;
    for(const track of clip.tracks) {
      if(track.times.length<2)continue;
      const size=track.getValueSize();
      const times=new Float32Array(track.times.length+1);
      const values=new Float32Array(track.values.length+size);
      times.set(track.times);times[times.length-1]=end;
      values.set(track.values);
      values.set(track.values.subarray(0,size),track.values.length);
      track.times=times;track.values=values;
    }
    clip.resetDuration();
  }
  function makeSpeedTrail(holder,model) {
    const strips=4, rows=19, interval=1/78;
    const positions=new Float32Array(strips*rows*2*3);
    const ages=new Float32Array(strips*rows*2);
    const edges=[],types=[],indices=[];
    for(let strip=0;strip<strips;strip++)for(let j=0;j<rows;j++){
      const v=(strip*rows+j)*2;
      edges.push(-1,1);types.push(strip,strip);
      if(j+1<rows)indices.push(v,v+1,v+2,v+2,v+1,v+3);
    }
    const geometry=new T.BufferGeometry();
    const coords=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
    const elapsed=new T.BufferAttribute(ages,1).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',coords);geometry.setAttribute('age',elapsed);
    geometry.setAttribute('edge',new T.Float32BufferAttribute(edges,1));
    geometry.setAttribute('strip',new T.Float32BufferAttribute(types,1));geometry.setIndex(indices);
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      uniforms:{intensity:{value:0}},
      vertexShader:`
        attribute float age,edge,strip;
        varying float vAge,vEdge,vStrip;
        void main(){
          vAge=age;vEdge=edge;vStrip=strip;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform float intensity;
        varying float vAge,vEdge,vStrip;
        void main(){
          float t=clamp(vAge,0.,1.), shoulder=1.-step(1.5,vStrip);
          float side=mod(vStrip,2.), d=abs(vEdge);
          float velvet=(1.-smoothstep(.08,.99,d))*(1.-smoothstep(.20,.93,t));
          float seam=.30+.12*sin(5.*t+vStrip);
          float thread=1.-smoothstep(.045,.19,abs(vEdge-seam));
          float fringe=1.-smoothstep(.04,.18,abs(vEdge+.47));
          float fade=(1.-smoothstep(.49,1.,t))*smoothstep(0.,.065,t);
          float alpha=(.32*velvet+.27*thread+.055*fringe)*fade*intensity*mix(.71,1.,shoulder);
          vec3 dye=mix(vec3(.32,.43,.70),vec3(.69,.31,.20),side);
          vec3 glint=mix(vec3(.58,.78,.96),vec3(.99,.68,.44),side);
          gl_FragColor=vec4(mix(dye,glint,.75*thread),alpha);
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.Mesh(geometry,material);
    mesh.name='SpeedTrail';mesh.frustumCulled=false;mesh.visible=false;
    mesh.matrixAutoUpdate=false;holder.add(mesh);

    const bone=name=>model.getObjectByName('mixamorig'+name);
    const arms=[bone('LeftArm'),bone('RightArm')];
    const elbows=[bone('LeftForeArm'),bone('RightForeArm')];
    const hands=[bone('LeftHand'),bone('RightHand')];
    const point=new T.Vector3(),end=new T.Vector3();
    const current=new Float32Array(strips*3),previous=new Float32Array(strips*3);
    const history=new Float32Array(rows*strips*3);
    const stamps=new Float64Array(rows),distanceAt=new Float64Array(rows);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let head=0,count=0,time=0,nextStamp=0,lastDistance=0,lastCapture=0,live=false;

    function capture(){
      for(let i=0;i<2;i++){
        // Matrix updates follow the animated sleeve from the upper arm to the cuff.
        hands[i].updateWorldMatrix(true,false);
        const side=i===0?-1:1;
        point.setFromMatrixPosition(arms[i].matrixWorld);
        end.setFromMatrixPosition(elbows[i].matrixWorld);point.lerp(end,.39);
        point.x+=side*.069;point.z+=.039;point.toArray(current,i*3);
        point.copy(end);end.setFromMatrixPosition(hands[i].matrixWorld);point.lerp(end,.82);
        point.x+=side*.032;point.z+=.025;point.toArray(current,(i+2)*3);
      }
    }
    function record(at,distance,mix){
      head=(head+1)%rows;count=Math.min(rows,count+1);
      stamps[head]=at;distanceAt[head]=distance;
      const base=head*strips*3;
      for(let k=0;k<current.length;k++)history[base+k]=previous[k]+mix*(current[k]-previous[k]);
    }
    return function updateSpeedTrail(dt,pace,active,reset,routeDistance){
      const step=Math.max(0,Math.min(.10,dt||0));
      const distance=Number.isFinite(routeDistance)?routeDistance:lastDistance+(8+20*pace)*step;
      time+=step;
      if(reset||reduced.matches||distance<lastDistance-.3||distance-lastDistance>4){
        count=0;live=false;mesh.visible=false;material.uniforms.intensity.value=0;
        lastDistance=distance;
        return;
      }
      const ramp=T.MathUtils.smoothstep(pace,.27,.76);
      const emitting=active&&ramp>.002;
      if(emitting){
        capture();
        if(!live){
          previous.set(current);lastCapture=time;nextStamp=time;
          count=0;
        }
        while(nextStamp<=time){
          const ratio=lastCapture===time?1:(nextStamp-lastCapture)/(time-lastCapture);
          record(nextStamp,lastDistance+(distance-lastDistance)*ratio,ratio);
          nextStamp+=interval;
        }
        previous.set(current);lastCapture=time;
      }
      live=emitting;lastDistance=distance;
      const weight=material.uniforms.intensity;
      weight.value+=( (emitting?ramp:0)-weight.value )*(1-Math.exp(-step*(emitting?15:23)));
      mesh.visible=count>1&&weight.value>.006&&time-stamps[head]<.22;
      if(!mesh.visible)return;
      if(!emitting)holder.updateWorldMatrix(true,false);
      mesh.matrix.copy(holder.matrixWorld).invert();mesh.matrixWorldNeedsUpdate=true;
      for(let strip=0;strip<strips;strip++){
        const shoulder=strip<2,side=strip%2===0?-1:1;
        const life=shoulder?.192:.134, idx=strip*3;
        for(let j=0;j<rows;j++){
          const fresh=emitting&&j===0;
          const lag=Math.min(count-1,Math.max(0,j-(emitting?1:0)));
          const sample=(head-lag+rows)%rows;
          const at=fresh?time:stamps[sample];
          const age=Math.min(1,Math.max(0,(time-at)/life));
          const src=fresh?current:history,base=fresh?idx:sample*strips*3+idx;
          const spread=age*(1-age);
          const width=(shoulder?.128:.064)*(1-.86*age)*(.78+1.6*spread);
          const x=src[base]+side*(.06*age*age+.066*spread);
          const y=src[base+1]-.076*age*age+.12*spread;
          const z=src[base+2]+(fresh?0:(distance-distanceAt[sample])*.31);
          for(let e=0;e<2;e++){
            const v=(strip*rows+j)*2+e, offset=(e*2-1)*width;
            positions[v*3]=x+offset*.47*side;
            positions[v*3+1]=y+offset*(shoulder?.88:.76);
            positions[v*3+2]=z;
            ages[v]=age;
          }
        }
      }
      coords.needsUpdate=true;elapsed.needsUpdate=true;
    };
  }
  actors.runnerReady = Promise.all([loadModel('KGRunnerGLB'),loadModel('KGSliderGLB')]).then(([bundle,slideBundle]) => {
    const slider = slideBundle.scene;
    slider.name = 'SlideModel';
    slider.rotation.y = Math.PI;
    slider.scale.setScalar(1.76/.97992);
    slider.visible = false;
    slider.traverse(prepareRunnerMesh);
    const surf = slideBundle.animations.find(clip => clip.name === 'surf');
    const hips = surf.tracks.find(track => track.name.endsWith('Hips.position'));
    for (let i=0; i<hips.values.length; i+=3) {
      hips.values[i] = hips.values[0];
      hips.values[i+2] = hips.values[2];
    }
    const slideMixer = new T.AnimationMixer(slider);
    const slideAction = slideMixer.clipAction(surf);
    slideAction.play();
    // Ground offsets sampled from the skinned mesh across the supplied clip.
    const slideLift = [-0.0629,-0.0624,-0.0632,-0.0642,-0.0651,-0.0648,-0.0642,-0.0639,-0.0636,-0.064,-0.0644,-0.0643,-0.0636,-0.0627,-0.062,-0.0618,-0.062,-0.0624,-0.0627,-0.0626,-0.0625,-0.0625,-0.0623,-0.0623,-0.0626,-0.0629,-0.063,-0.0631,-0.0632,-0.0636,-0.0648,-0.0656,-0.0658,-0.0662,-0.0663,-0.0656,-0.0649,-0.0644,-0.0641,-0.0642,-0.0646,-0.065,-0.0652,-0.0656,-0.066,-0.0663,-0.0663,-0.066,-0.0657];

    const model = bundle.scene;
    model.rotation.y = Math.PI;
    model.scale.setScalar(1.76 / .97992);
    model.traverse(prepareRunnerMesh);
    const holder = new T.Group();
    holder.add(model,slider);
    // Both clips use a separate skeleton. Align each shoe with the sole in the bind pose.
    const wornHooves=[];
    for(const rig of [model,slider]){
      rig.updateMatrixWorld(true);
      for(const side of [-1,1]){
        const bone=rig.getObjectByName(side<0?'mixamorigLeftFoot':'mixamorigRightFoot');
        const shoe=actors.hoofShoe(side),scale=bone.getWorldScale(new T.Vector3()).y;
        const basis=bone.getWorldQuaternion(new T.Quaternion()).invert()
          .multiply(rig.getWorldQuaternion(new T.Quaternion()));
        shoe.quaternion.copy(basis);
        shoe.position.set(0,0,.023).applyQuaternion(basis).divideScalar(scale);
        shoe.scale.set(.90,.75,1.06).divideScalar(scale);
        shoe.visible=false;bone.add(shoe);wornHooves.push(shoe);
      }
    }
    holder.userData.setHooves=active=>{
      if(wornHooves[0].visible!==active)for(const shoe of wornHooves)shoe.visible=active;
    };
    const mixer = new T.AnimationMixer(model);
    const actions = {};
    for (const clip of bundle.animations.filter(c => c.name !== 'slide')) {
      // The game advances the runner and supplies the vertical jump trajectory.
      const hips = clip.tracks.find(track => track.name.endsWith('Hips.position'));
      for (let i=0; i<hips.values.length; i+=3) {
        hips.values[i+2] = 0;
        if (clip.name === 'jump') { hips.values[i] = hips.values[0]; hips.values[i+1] = hips.values[1]; }
      }
      if(clip.name==='run')closeRunCycle(clip);
      actions[clip.name] = mixer.clipAction(clip);
    }
    // Each ribbon starts at its animated heel; both use one mesh and draw call.
    const leftHeel=slider.getObjectByName('mixamorigLeftFoot');
    const rightHeel=slider.getObjectByName('mixamorigRightFoot');
    const contact=new T.Vector3();
    const skateMaterial=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{elapsed:{value:0},visibility:{value:0},lengthMeters:{value:0},
        leftStart:{value:new T.Vector2()},rightStart:{value:new T.Vector2()}},
      vertexShader:`
        attribute float shoe;
        uniform vec2 leftStart,rightStart;
        uniform float lengthMeters;
        varying vec2 trailUv;
        varying float side;
        void main(){
          trailUv=uv;side=shoe;
          vec2 heel=mix(rightStart,leftStart,step(0.,shoe));
          float t=uv.y;
          float width=mix(.17,.032,t);
          float drift=side*(.14*t*t+.023*sin(5.*t)*t);
          vec3 point=vec3(heel.x+drift+(uv.x-.5)*width,.013,heel.y+t*lengthMeters);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        }`,
      fragmentShader:`
        uniform float elapsed,visibility;
        varying vec2 trailUv;
        varying float side;
        void main(){
          float t=trailUv.y,d=abs(trailUv.x-.5);
          float core=1.-smoothstep(.045,.15,d);
          float edge=1.-smoothstep(.10,.30,d);
          float glow=.24*(1.-smoothstep(.12,.49,d));
          float glint=.5+.5*cos(t*18.-elapsed*19.+side);
          float fade=smoothstep(0.,.025,t)*(1.-smoothstep(.5,1.,t));
          vec3 tint=mix(vec3(.82,.43,.28),vec3(.18,.65,.90),step(0.,side));
          vec3 color=mix(tint,vec3(1.,.96,.89),core*(.65+.35*glint));
          gl_FragColor=vec4(color,clamp((edge*.67+core*.27*glint+glow)*fade*visibility,0.,1.));
          #include <colorspace_fragment>
        }`
    });
    const trailGeometry=new T.BufferGeometry();
    const points=[],uvs=[],shoes=[],indices=[];
    for(const side of [-1,1]){
      const first=shoes.length;
      for(let i=0;i<=12;i++){
        for(const u of [0,1]){
          points.push(0,0,i/12);uvs.push(u,i/12);shoes.push(side);
        }
        const idx=first+2*i;
        if(i<12)indices.push(idx,idx+2,idx+1,idx+1,idx+2,idx+3);
      }
    }
    trailGeometry.setIndex(indices);
    trailGeometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    trailGeometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    trailGeometry.setAttribute('shoe',new T.Float32BufferAttribute(shoes,1));
    const trail=new T.Mesh(trailGeometry,skateMaterial);
    trail.name='SlideTrail';
    trail.frustumCulled=false;
    function anchor(uniform,bone) {
      holder.worldToLocal(bone.getWorldPosition(contact));
      uniform.value.set(contact.x,contact.z+.045);
    }
    trail.visible = false;
    holder.add(trail);
    let previous;
    holder.userData.animateRunner = (time, pose, amount) => {
      const action = pose === 'jump' ? actions.jump : actions.run;
      if (action !== previous) {
        previous?.stop();
        action.reset().play();
        previous = action;
      }
      const duration = action.getClip().duration;
      const airborne = Math.max(0, Math.min(1, (1-amount)/2));
      action.time = pose === 'jump' ? Math.min(duration-0.0001,duration*airborne)
        : pose === 'caught' ? duration*.18
        : time%duration;
      mixer.update(0);
      slider.visible = pose === 'slide';
      model.visible = !slider.visible;
      trail.visible = slider.visible;
      if (trail.visible) {
        const progress = Math.max(0, Math.min(1, amount));
        slideAction.time = Math.min(surf.duration-.00001, progress*surf.duration);
        slideMixer.update(0);
        const sample = progress*(slideLift.length-1);
        const i = Math.min(Math.floor(sample),slideLift.length-2);
        slider.position.y = T.MathUtils.lerp(slideLift[i],slideLift[i+1],sample-i);
        const rise = Math.min(1,progress*8);
        skateMaterial.uniforms.elapsed.value = time;
        skateMaterial.uniforms.visibility.value = rise*Math.min(1,(1-progress)*8);
        anchor(skateMaterial.uniforms.leftStart,leftHeel);
        anchor(skateMaterial.uniforms.rightStart,rightHeel);
        skateMaterial.uniforms.lengthMeters.value = .38+1.6*rise;

      }
    };
    holder.userData.updateSpeedTrail=makeSpeedTrail(holder,model);
    runner = holder;
  });
  const person = actors.person, pose = actors.pose;
  actors.person = (role, variant) => role === 'runner' ? runner : person(role, variant);
  actors.pose = (actor, t, state, amount) => actor === runner
    ? runner.userData.animateRunner(t,state,amount) : pose(actor,t,state,amount);
})();
