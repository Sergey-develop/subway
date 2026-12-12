(() => {
  'use strict';
  const T = window.THREE;
  const actors = window.KGActors;
  const {loadAlternateAsset,loadRunnerModels,runnerSkin}=window.KGCharacterSource;
  const alternateRunners=new Map();
  const runnerModels=new Map();
  const boneName=name=>name.replace(':','');

  function inPlaceClip(template){
    const clip=template.clone();
    const hips=clip.tracks.find(track=>track.name.endsWith('Hips.position'));
    if(!hips)return clip;
    // These are the heroine's source axes. The game controls forward travel
    // and jump height, so remove that translation before changing skeleton bases.
    const [side,height,forward]=hips.values;
    for(let i=0;i<hips.values.length;i+=3){
      hips.values[i+2]=clip.name==='surf'?forward:0;
      if(clip.name==='surf')hips.values[i]=side;
      if(clip.name==='jump'){
        hips.values[i]=side;
        hips.values[i+1]=height;
      }
    }
    return clip;
  }

  function armJointTip(bone,name){
    const arm=name.match(/^mixamorig(Left|Right)(Shoulder|Arm|ForeArm|Hand)$/);
    if(arm){
      const endpoint={Shoulder:'Arm',Arm:'ForeArm',ForeArm:'Hand',Hand:'HandMiddle1'}[arm[2]];
      return bone.children.find(child=>boneName(child.name)==='mixamorig'+arm[1]+endpoint);
    }
    if(/^mixamorig(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(name)){
      return bone.children.find(child=>child.isBone);
    }
  }

  function retargetClips(source, target, heightRatio){
    source.scene.updateMatrixWorld(true);
    target.updateMatrixWorld(true);
    const sourceBones=new Map(), basis=new Map();
    source.scene.traverse(bone=>{if(bone.isBone)sourceBones.set(boneName(bone.name),bone);});
    target.traverse(bone=>{
      if(!bone.isBone)return;
      const name=boneName(bone.name),template=sourceBones.get(name);
      if(!template)return;
      const after=template.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(bone.getWorldQuaternion(new T.Quaternion()));
      const sourceTip=armJointTip(template,name);
      const targetTip=sourceTip&&bone.children.find(child=>boneName(child.name)===boneName(sourceTip.name));
      if(targetTip&&sourceTip.position.lengthSq()>0&&targetTip.position.lengthSq()>0){
        // The new character's arms start in a T-pose. Align each limb's
        // direction in the source joint's frame, while retaining its own length and roll.
        const sourceAxis=sourceTip.position.clone().normalize();
        const targetAxis=targetTip.position.clone().normalize().applyQuaternion(after);
        after.premultiply(new T.Quaternion().setFromUnitVectors(targetAxis,sourceAxis));
      }
      const parent=basis.get(boneName(bone.parent.name));
      const before=parent?.source===template.parent?parent.after.clone().invert():
        bone.parent.getWorldQuaternion(new T.Quaternion()).invert()
          .multiply(template.parent.getWorldQuaternion(new T.Quaternion()));
      basis.set(name,{before,after,source:template,target:bone});
    });
    return source.animations.map(template=>{
      const clip=inPlaceClip(template),tracks=[];
      for(const track of clip.tracks){
        const binding=T.PropertyBinding.parseTrackName(track.name);
        const name=boneName(binding.nodeName),frame=basis.get(name);
        if(!frame)continue;
        if(binding.propertyName==='quaternion'){
          const mapped=new Float32Array(track.values.length),rotation=new T.Quaternion();
          for(let offset=0;offset<mapped.length;offset+=4){
            rotation.fromArray(track.values,offset).premultiply(frame.before).multiply(frame.after).normalize().toArray(mapped,offset);
          }
          tracks.push(new T.QuaternionKeyframeTrack(frame.target.name+'.quaternion',track.times.slice(),mapped));
        }else if(name==='mixamorigHips'&&binding.propertyName==='position'){
          const mapped=new Float32Array(track.values.length),offsetFromBind=new T.Vector3();
          for(let offset=0;offset<mapped.length;offset+=3){
            offsetFromBind.fromArray(track.values,offset).sub(frame.source.position).applyQuaternion(frame.before)
              .multiplyScalar(heightRatio).add(frame.target.position).toArray(mapped,offset);
          }
          tracks.push(new T.VectorKeyframeTrack(frame.target.name+'.position',track.times.slice(),mapped));
        }
      }
      return new T.AnimationClip(clip.name,clip.duration,tracks);
    });
  }

  function loadAlternateRunner(skin){
    if(!alternateRunners.has(skin)){
      const task=Promise.all([runnerSource,loadAlternateAsset(skin)])
        .then(([[runSource,slideSource],asset])=>{
          const model=T.cloneSkeleton(asset.scene), slider=T.cloneSkeleton(asset.scene);
          const height=new T.Box3().setFromObject(model,true).getSize(new T.Vector3()).y;
          if(height<=0 || !model.getObjectByName('mixamorigHips'))throw Error('Не удалось найти скелет персонажа.');
          const running={scene:model,animations:retargetClips(runSource,model,height/.97992)};
          const sliding={scene:slider,animations:retargetClips(slideSource,slider,height/.97992)};
          const character=createRunner(running,sliding,height,skin);
          character.name=skin===2?'GopnikRunner':'MadkidRunner';
          runnerModels.set(skin,character);
        }).catch(error=>{alternateRunners.delete(skin);throw error;});
      alternateRunners.set(skin,task);
    }
    return alternateRunners.get(skin);
  }
  const auraLight = {
    auraUpper: {value:new T.Color(0)},
    auraLower: {value:new T.Color(0)},
    auraHeights: {value:new T.Vector2(0,1)}
  };

  function prepareRunnerMesh(node) {
    if (!node.isSkinnedMesh) return;
    node.castShadow = true;
    node.frustumCulled = false;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material.isMeshStandardMaterial) continue;
      // Soft fabric sheen picks up the actual street or station lights.
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,auraLight);
        shader.fragmentShader = `uniform vec3 auraUpper, auraLower;
          uniform vec2 auraHeights;
        `+shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          #if NUM_DIR_LIGHTS >= 2
            float edge = 1.0 - clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
            float shoulder = smoothstep(-.8,.4,normal.y);
            vec3 lightTint = mix(directionalLights[0].color,directionalLights[1].color,
                                 smoothstep(-.45,.45,normal.x));
            outgoingLight += lightTint * (.014 + edge*edge*(.09+.25*shoulder));
          #endif
          // Give illuminated cloth and skin a soft, view-dependent grazing reflection.
          float worldY=cameraPosition.y-dot(vViewPosition,viewMatrix[1].xyz);
          float heightMix=smoothstep(auraHeights.x,auraHeights.y,worldY);
          float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          vec3 spill=mix(auraLower,auraUpper,heightMix);
          outgoingLight+=spill*(.045+.40*grazing*grazing+.12*diffuseColor.rgb);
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
          float edge=1.-smoothstep(.83,.99,d);
          float split=abs(vEdge+.40-.23*t);
          float slit=smoothstep(.04,.10,split)+1.-smoothstep(.24,.38,t);
          float fade=(1.-smoothstep(.66,1.,t))*smoothstep(0.,.06,t);
          float alpha=edge*min(slit,1.)*fade*intensity*mix(.76,.94,shoulder);
          vec3 dye=mix(vec3(.025,.75,.90),vec3(.94,.048,.20),side);
          vec3 paint=mix(dye,vec3(1.,.90,.64),smoothstep(.28,.35,vEdge));
          paint=mix(paint,vec3(.026,.015,.045),smoothstep(.66,.79,d));
          gl_FragColor=vec4(paint,alpha);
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
          const width=(shoulder?.17:.077)*(1-.92*age)*(.78+1.6*spread);
          const x=src[base]+side*(.06*age*age+.066*spread);
          const y=src[base+1]-.076*age*age+.12*spread;
          const z=src[base+2]+(fresh?0:(distance-distanceAt[sample])*.47);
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
  function makeSoleEcho(holder,shoes,slider){
    // The worn outsole and its afterimages carry the same tread. Cut channels
    // through the rubber pads so the pattern still reads at running distance.
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=256;
    const ctx=canvas.getContext('2d');
    const outsole=new Path2D('M61 8 C89 4 111 24 113 55 C116 80 105 111 91 137 C83 152 85 167 88 185 C93 214 85 242 64 247 C43 251 29 234 28 213 C26 193 35 171 31 153 C26 130 14 107 12 77 C9 43 23 13 61 8 Z');
    ctx.fillStyle='rgba(90,245,232,.09)';ctx.fill(outsole);
    ctx.strokeStyle='#c2fff3';ctx.lineWidth=5;ctx.stroke(outsole);
    ctx.save();ctx.clip(outsole);ctx.lineJoin='round';ctx.lineCap='round';
    for(let row=0;row<8;row++){
      const y=21+row*29,mid=61+4*Math.sin(row*.7);
      for(const side of [-1,1]){
        ctx.strokeStyle=row%3===0?'#d4fff4':'#81f5df';ctx.lineWidth=7;
        ctx.setLineDash([16,6]);ctx.beginPath();
        ctx.moveTo(mid+side*6,y+9);ctx.lineTo(mid+side*25,y-7);
        ctx.lineTo(mid+side*44,y-1);ctx.stroke();
      }
    }
    ctx.restore();
    const tread=new T.CanvasTexture(canvas);tread.colorSpace=T.SRGBColorSpace;tread.anisotropy=4;
    const outsoleMat=new T.MeshBasicMaterial({map:tread,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
    const solePlane=new T.PlaneGeometry(.192,.357);
    const weltMaterials=new Map(),brightness={value:0};
    for(const shoe of shoes){
      shoe.traverse(part=>{
        const base=part.material;
        if(!base?.bumpMap || !base.map)return;
        if(!weltMaterials.has(base)){
          const mat=base.clone();
          mat.onBeforeCompile=shader=>{
            shader.uniforms.soleBrightness=brightness;
            shader.fragmentShader='uniform float soleBrightness;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
              #include <emissivemap_fragment>
              float rim=1.-smoothstep(.012,.065,abs(vMapUv.y-.29));
              totalEmissiveRadiance+=soleBrightness*rim*vec3(.11,.87,.75);
            `);
          };weltMaterials.set(base,mat);
        }
        part.material=weltMaterials.get(base);
      });
      const print=new T.Mesh(solePlane,outsoleMat);
      print.rotation.x=Math.PI/2;print.position.set(0,-.222,.034);
      shoe.add(print);
    }
    // Sample the outsole in route coordinates. Once emitted, an impression
    // belongs to the street, even when the runner jumps or changes lanes.

    const echoPlane=new T.PlaneGeometry(.17,.30);
    const soleBasis=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2);
    const heel=new T.Vector3(),rotation=new T.Quaternion();
    const toe=new T.Vector3(),tilt=new T.Euler(0,0,0,'ZXY');
    const echoes=Array.from({length:2},()=>{
      const group=new T.Group();group.name='SoleEcho';group.visible=false;
      group.matrixAutoUpdate=false;holder.add(group);
      const slots=Array.from({length:3},()=>{
        const mat=new T.MeshBasicMaterial({map:tread,color:0x9ffff4,transparent:true,opacity:0,
          depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
        const mesh=new T.Mesh(echoPlane,mat);
        mesh.name='TreadImpression';mesh.visible=false;group.add(mesh);
        return {mesh,anchor:new T.Vector3(),born:-Infinity,at:-Infinity,life:1};
      });
      // The light filaments follow the same recorded points as the tread.
      const positions=new T.BufferAttribute(new Float32Array(24),3).setUsage(T.DynamicDrawUsage);
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',positions);
      geom.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1/3,1,1/3,0,2/3,1,2/3,0,1,1,1],2));
      geom.setIndex([0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7]);
      const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
        uniforms:{strength:{value:0}},vertexShader:`varying vec2 cell;
          void main(){cell=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 cell;uniform float strength;
          void main(){float x=abs(cell.x*2.-1.);
            float lines=exp(-abs(x-.85)*46.)+.46*exp(-abs(x-.63)*62.);
            float a=(.055*(1.-x*x)+.27*lines)*(1.-smoothstep(.30,1.,cell.y))*strength;
            gl_FragColor=vec4(.19,.91,.86,a);
            #include <colorspace_fragment>
          }`});
      const shaft=new T.Mesh(geom,mat);shaft.frustumCulled=false;group.add(shaft);
      return {group,slots,positions,shaft,previous:new T.Vector3(),previousRotation:new T.Quaternion(),
        cursor:0,next:0};
    });
    let lastTime=-Infinity,lastDistance=-Infinity,active=false;
    return (time,amount,motion,distance)=>{
      brightness.value=outsoleMat.opacity=amount;
      const enabled=amount>.001;
      if(!enabled&&!active)return;
      const dt=time-lastTime,travel=distance-lastDistance;
      const reset=!active || !enabled || dt<0 || dt>.26 || travel<-.01 || travel>6;
      const world=window.KGWorld;
      const origin=world.roadLine(distance);
      const spacing=.50+.010*Math.min(30,dt>0 && !reset?travel/dt:10);
      for(let i=0;i<2;i++){
        const e=echoes[i];
        e.group.visible=enabled;
        if(reset){
          e.cursor=0;e.next=distance+(i?.23:.08);
          for(const slot of e.slots){slot.at=-Infinity;slot.mesh.visible=false;}
        }
        if(!enabled)continue;
        const shoe=shoes[(slider.visible?2:0)+i];
        heel.set(0,-.224,.034);shoe.localToWorld(heel);
        shoe.getWorldQuaternion(rotation).multiply(soleBasis);
        e.group.matrix.copy(holder.matrixWorld).invert();e.group.matrixWorldNeedsUpdate=true;
        const shaftPoints=e.positions;
        shaftPoints.setXYZ(0,heel.x-.11,heel.y+.016,heel.z);
        shaftPoints.setXYZ(1,heel.x+.11,heel.y+.016,heel.z);
        heel.x+=origin;heel.z=distance-heel.z;
        while(travel>0 && !reset && e.next<=distance){
          const f=T.MathUtils.clamp((e.next-lastDistance)/travel,0,1);
          const slot=e.slots[e.cursor],shoeMark=slot.mesh;
          slot.anchor.lerpVectors(e.previous,heel,f);
          const laneX=slot.anchor.x-world.roadLine(slot.anchor.z);
          shoeMark.quaternion.slerpQuaternions(e.previousRotation,rotation,f);
          // Keep the sole readable from behind even when the real shoe turns
          // edge-on. Its bank is chosen at emission and held until it fades.
          const floor=world.ground(slot.anchor.z,laneX);
          toe.set(0,1,0).applyQuaternion(shoeMark.quaternion);
          const pitch=1.29-.82*T.MathUtils.smoothstep(slot.anchor.y-floor,.09,.55);
          tilt.set(-pitch,toe.x*.18,T.MathUtils.clamp(-toe.x*.57,-.38,.38),'ZXY');
          shoeMark.quaternion.setFromEuler(tilt);
          slot.anchor.y=Math.max(slot.anchor.y,floor+.015+.15*Math.cos(pitch));
          slot.at=e.next;slot.born=lastTime+dt*f;slot.life=spacing*(motion?3:1.55);
          e.cursor=(e.cursor+1)%e.slots.length;e.next+=spacing;
        }
        let visible=0;
        for(let j=0;j<3;j++){
          const slot=e.slots[(e.cursor+2-j)%3],mark=slot.mesh;
          const age=Math.max((distance-slot.at)/slot.life,(time-slot.born)/.29);
          mark.visible=age<1;
          if(!mark.visible)continue;
          const z=distance-slot.anchor.z;
          mark.position.set(slot.anchor.x-origin,slot.anchor.y,z);
          mark.material.opacity=amount*.82*(1.-T.MathUtils.smoothstep(age,0,1));
          mark.scale.setScalar(1.-.15*age);
          visible++;
          const k=2*visible,width=.11*(1.-.27*age);
          shaftPoints.setXYZ(k,mark.position.x-width,mark.position.y+.016,z);
          shaftPoints.setXYZ(k+1,mark.position.x+width,mark.position.y+.016,z);
        }
        e.shaft.visible=visible>0 && motion;
        e.shaft.geometry.setDrawRange(0,visible*6);shaftPoints.needsUpdate=true;
        e.shaft.material.uniforms.strength.value=amount;
        e.previous.copy(heel);e.previousRotation.copy(rotation);
      }
      lastTime=time;lastDistance=distance;active=enabled;
    };

  }

  function makeHeldMagnet(holder,model,slider){
    const magnet=actors.pickup('magnet');magnet.name='WornMagnet';
    magnet.scale.setScalar(.76);magnet.rotation.z=-.12;magnet.visible=false;holder.add(magnet);
    const hands=[model,slider].map(rig=>rig.getObjectByName('mixamorigRightHand'));
    holder.userData.magnetTarget=magnet.position;
    return active=>{
      magnet.visible=active;
      if(!active)return;
      hands[slider.visible?1:0].getWorldPosition(magnet.position);
      holder.worldToLocal(magnet.position);magnet.position.x+=.052;magnet.position.z+=.076;
    };
  }
  function makeBuffEffects(holder,model,slider,shoes) {
    // Radial light scattering in two overlapping volumes, one around the
    // shoulders and one around the legs. The mesh picks up the same light.
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const ctx=canvas.getContext('2d');
    const falloff=ctx.createRadialGradient(48,48,0,48,48,48);
    falloff.addColorStop(0,'rgba(255,255,255,.82)');
    falloff.addColorStop(.24,'rgba(255,255,255,.62)');
    falloff.addColorStop(.51,'rgba(255,255,255,.27)');
    falloff.addColorStop(.78,'rgba(255,255,255,.05)');
    falloff.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=falloff;ctx.fillRect(0,0,96,96);
    const map=new T.CanvasTexture(canvas);
    function glow(name){
      const sprite=new T.Sprite(new T.SpriteMaterial({map,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));
      sprite.name=name;sprite.visible=false;holder.add(sprite);return sprite;
    }
    const upper=glow('Свечение плеч'),lower=glow('Свечение ног');
    const palette=[
      {type:'hooves',color:new T.Color(0x71e8da),upper:.61,lower:.72},
      {type:'energy',color:new T.Color(0x86d7ce),upper:.84,lower:.68},
      {type:'double',color:new T.Color(0xe4cf8a),upper:.78,lower:.55}
    ];
    const anchors=[model,slider].map(rig=>['Spine2','LeftFoot','RightFoot'].map(name=>rig.getObjectByName('mixamorig'+name)));
    const otherFoot=new T.Vector3(),weighted=new T.Color();
    const soleEcho=makeSoleEcho(holder,shoes,slider),heldMagnet=makeHeldMagnet(holder,model,slider);
    function shade(sprite,color,weight,width,height){
      // Limit the combined luminance when several buffs overlap.
      color.multiplyScalar(1/Math.max(weight,1));
      sprite.material.color.copy(color);
      sprite.material.opacity=.60;
      sprite.scale.set(width,height,1);
    }
    return (buffs,durations,time,arrested,motion,distance)=>{
      const top=auraLight.auraUpper.value,bottom=auraLight.auraLower.value;
      top.setRGB(0,0,0);bottom.setRGB(0,0,0);
      soleEcho(time,arrested?0:T.MathUtils.smoothstep(buffs.hooves,0,.42),motion,distance);
      heldMagnet(!arrested && buffs.magnet>0);
      let upperWeight=0,lowerWeight=0;
      if(!arrested)for(const effect of palette){
        const left=buffs[effect.type];
        if(!(left>0))continue;
        const age=durations[effect.type]-left;
        const enter=T.MathUtils.smoothstep(age,0,.24);
        const leave=T.MathUtils.smoothstep(left,0,1.3);
        const intensity=enter*leave*(motion?1+.045*Math.sin(time*2.7):1);
        const u=effect.upper*intensity,l=effect.lower*intensity;
        top.add(weighted.copy(effect.color).multiplyScalar(u));
        bottom.add(weighted.copy(effect.color).multiplyScalar(l));
        upperWeight+=u;lowerWeight+=l;
      }
      upper.visible=upperWeight>.001;lower.visible=lowerWeight>.001;
      if(!upper.visible&&!lower.visible)return;
      const [chest,leftFoot,rightFoot]=anchors[slider.visible?1:0];
      chest.getWorldPosition(upper.position);
      leftFoot.getWorldPosition(lower.position);
      lower.position.lerp(rightFoot.getWorldPosition(otherFoot),.5);
      lower.position.y+=slider.visible?.13:.26;
      auraLight.auraHeights.value.set(lower.position.y,Math.max(lower.position.y+.18,upper.position.y));
      holder.worldToLocal(upper.position);holder.worldToLocal(lower.position);
      upper.position.z-=.16;lower.position.z-=.10;
      shade(upper,top,upperWeight,1.50,slider.visible?1.12:1.88);
      shade(lower,bottom,lowerWeight,1.40,slider.visible?.89:1.36);
    };
  }
  // Sampled once from each shipped skinned mesh and the retargeted surf clip, in metres.
  const alternateSlideLift={
    2:[0,-.11852,-.11495,-.11430,-.11483,-.11398,-.11004,-.10613,-.10422,-.10479,
      -.10737,-.11030,-.11226,-.11221,-.11040,-.10848,-.10792,-.10867,-.11015,-.11129,
      -.11121,-.11058,-.11005,-.10954,-.11006,-.11165,-.11368,-.11471,-.11351,-.11052,
      -.10695,-.10545,-.10582,-.10724,-.10934,-.11141,-.11232,-.11217,-.11105,-.10875,
      -.10599,-.10384,-.10282,-.10339,-.10645,-.11018,-.11370,-.11646,-.11777],
    3:[0,-.10935,-.10533,-.10402,-.10349,-.10150,-.09619,-.09093,-.08804,-.08843,
      -.09152,-.09505,-.09718,-.09683,-.09456,-.09222,-.09149,-.09234,-.09408,-.09536,
      -.09531,-.09462,-.09402,-.09357,-.09428,-.09616,-.09850,-.09974,-.09861,-.09578,
      -.09261,-.09168,-.09278,-.09502,-.09790,-.10041,-.10144,-.10102,-.09944,-.09671,
      -.09366,-.09150,-.09070,-.09173,-.09542,-.09970,-.10338,-.10593,-.10674],
    4:[0,-.08261,-.07785,-.07401,-.06924,-.06200,-.05155,-.04200,-.03637,-.03612,
      -.04043,-.04579,-.04911,-.04886,-.04585,-.04270,-.04163,-.04278,-.04526,-.04697,
      -.04700,-.04612,-.04529,-.04508,-.04646,-.04935,-.05279,-.05471,-.05286,-.04871,
      -.04421,-.04272,-.04454,-.04841,-.05335,-.05778,-.06000,-.05974,-.05742,-.05325,
      -.04850,-.04524,-.04420,-.04607,-.05169,-.05802,-.06316,-.06633,-.06661]
  };
  function createRunner(bundle,slideBundle,height,skin=1){
    const retargeted=skin!==1;
    const slider = slideBundle.scene;
    slider.name = 'SlideModel';
    slider.rotation.y = Math.PI;
    slider.scale.setScalar(1.76/height);
    slider.visible = false;
    slider.traverse(prepareRunnerMesh);
    const surfTemplate=slideBundle.animations.find(clip=>clip.name==='surf');
    const surf=retargeted?surfTemplate.clone():inPlaceClip(surfTemplate);
    const slideMixer = new T.AnimationMixer(slider);
    const slideAction = slideMixer.clipAction(surf);
    slideAction.play();
    // Ground offsets sampled from the skinned mesh across the supplied clip.
    const slideLift=alternateSlideLift[skin]??[-0.0629,-0.0624,-0.0632,-0.0642,-0.0651,-0.0648,-0.0642,-0.0639,-0.0636,-0.064,-0.0644,-0.0643,-0.0636,-0.0627,-0.062,-0.0618,-0.062,-0.0624,-0.0627,-0.0626,-0.0625,-0.0625,-0.0623,-0.0623,-0.0626,-0.0629,-0.063,-0.0631,-0.0632,-0.0636,-0.0648,-0.0656,-0.0658,-0.0662,-0.0663,-0.0656,-0.0649,-0.0644,-0.0641,-0.0642,-0.0646,-0.065,-0.0652,-0.0656,-0.066,-0.0663,-0.0663,-0.066,-0.0657];

    if(retargeted){
      // The alternate shoes are mounted at the end pose used for the height samples.
      slideAction.time=surf.duration-.00001;
      slideMixer.update(0);
    }

    const model = bundle.scene;
    model.rotation.y = Math.PI;
    model.scale.setScalar(1.76 / height);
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
    holder.userData.updateBuffEffects=makeBuffEffects(holder,model,slider,wornHooves);
    const mixer = new T.AnimationMixer(model);
    const actions = {};
    for (const template of bundle.animations.filter(c => c.name !== 'slide')) {
      const clip=retargeted?template.clone():inPlaceClip(template);
      if(clip.name==='run')closeRunCycle(clip);
      actions[clip.name] = mixer.clipAction(clip);
    }
    // Each ribbon starts at its animated heel; both use one mesh and draw call.
    const leftHeel=slider.getObjectByName('mixamorigLeftFoot');
    const rightHeel=slider.getObjectByName('mixamorigRightFoot');
    const contact=new T.Vector3();
    const skateMaterial=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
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
      slider.visible = pose === 'slide';
      model.visible = !slider.visible;
      // Three updates bone matrices even under invisible groups. Keep only the rendered rig attached.
      const activeRig=slider.visible?slider:model, hiddenRig=slider.visible?model:slider;
      if(hiddenRig.parent)holder.remove(hiddenRig);
      if(!activeRig.parent)holder.add(activeRig);
      trail.visible = slider.visible;
      if(model.visible){
        const action=pose==='jump'?actions.jump:actions.run;
        if(action!==previous){
          previous?.stop();
          action.reset().play();
          previous=action;
        }
        const duration=action.getClip().duration;
        const airborne=Math.max(0,Math.min(1,(1-amount)/2));
        action.time=pose==='jump'?Math.min(duration-.0001,duration*airborne)
          :pose==='caught'?duration*.18:time%duration;
        mixer.update(0);
      }else{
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
    return holder;
  }

  const runnerSource=loadRunnerModels();
  actors.runnerReady=runnerSource.then(([runSource,slideSource])=>{
    const running={scene:T.cloneSkeleton(runSource.scene),animations:runSource.animations};
    const sliding={scene:T.cloneSkeleton(slideSource.scene),animations:slideSource.animations};
    runnerModels.set(1,createRunner(running,sliding,.97992));
  });
  actors.prepareRunner=variant=>{
    const skin=runnerSkin(variant);
    return skin===1?actors.runnerReady:loadAlternateRunner(skin);
  };
  actors.shopModel=window.KGCharacterSource.shopModel;
  const person = actors.person, pose = actors.pose;
  actors.person = (role, variant) => role === 'runner'
    ? runnerModels.get(runnerSkin(variant)) : person(role,variant);
  actors.pose = (actor,t,state,amount) => actor?.userData.animateRunner
    ? actor.userData.animateRunner(t,state,amount) : pose(actor,t,state,amount);
})();
