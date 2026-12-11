(() => {
  'use strict';
  const T = window.THREE;
  const actors = window.KGActors;
  let template,manWalker,womanWalker;
  const strideLength=1.28;
  actors.shopperReady = window.KGModelBytes('KGShopperGLB').then(bytes => new T.GLTFLoader().parseAsync(bytes.buffer,'')).then(bundle => {
    template = bundle.scene;
    prepareWalker(template);
  });

  const boneName=name=>name.replace(/^mixamorig:?/,'');
  const worldRotation=node=>node.getWorldQuaternion(new T.Quaternion());
  const worldPoint=node=>node.getWorldPosition(new T.Vector3());
  const limbTips={Shoulder:'Arm',Arm:'ForeArm',ForeArm:'Hand',Hand:'HandMiddle1'};

  function prepareWalker(scene){
    const bones=new Map();
    scene.traverse(node=>{
      // Some unweighted fingertip/end nodes in the male export are Object3Ds.
      if(node.name.startsWith('mixamorig'))bones.set(boneName(node.name),node);
    });
    const direction=(from,to)=>worldPoint(bones.get(to)).sub(worldPoint(bones.get(from)));
    const toe=direction('LeftFoot','LeftToeBase').add(direction('RightFoot','RightToeBase'));
    scene.rotation.y-=Math.atan2(toe.x,toe.z)+Math.PI;
    scene.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(scene,true);
    // Keep room for the arms and feet over a full stride. The cloned rigs
    // retain these local bounds for both camera culling and shadow passes.
    const strideBounds=bounds.getBoundingSphere(new T.Sphere());
    strideBounds.radius+=(bounds.max.y-bounds.min.y)*.4;
    scene.traverse(node=>{
      if(node.isSkinnedMesh){
        node.boundingSphere=strideBounds.clone().applyMatrix4(node.matrixWorld.clone().invert());
        node.frustumCulled=true;
      }
    });
    scene.scale.setScalar(1.68/(bounds.max.y-bounds.min.y));
    scene.position.y=-bounds.min.y*scene.scale.y;
    scene.updateMatrixWorld(true);
    return {scene,bones,direction};
  }

  // Express one anatomical frame in each joint's local coordinates. The long
  // axis sets where the next joint goes; the second axis preserves arm/palm roll.
  function localFrame(rig,name,bone){
    const frame=worldRotation(bone).invert();
    const limb=/^(Left|Right)(Shoulder|Arm|ForeArm|Hand)$/.exec(name);
    const finger=/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([1-3])$/.exec(name);
    if(!limb&&!finger)return frame;
    const side=(limb||finger)[1];
    const tip=limb?side+limbTips[limb[2]]:side+'Hand'+finger[2]+(Number(finger[3])+1);
    if(!rig.bones.has(tip))return frame;
    const along=rig.direction(name,tip).normalize();
    const thumb=rig.direction(side+'Hand',side+'HandThumb1');
    let across;
    if(finger)across=rig.direction(side+'Hand',side+'HandMiddle1').cross(thumb);
    else if(limb[2]==='Shoulder')across=new T.Vector3(0,1,0);
    else if(limb[2]==='Arm')across=new T.Vector3(0,0,-1);
    else across=thumb;
    across.projectOnPlane(along);
    if(across.lengthSq()<1e-10)return frame;
    across.normalize();
    const basis=new T.Matrix4().makeBasis(across,along,new T.Vector3().crossVectors(across,along));
    return frame.multiply(new T.Quaternion().setFromRotationMatrix(basis));
  }

  function transferWalk(source,target,clip){
    const axes=new Map();
    for(const [name,bone] of target.bones){
      const original=source.bones.get(name);
      if(original)axes.set(name,localFrame(source,name,original).multiply(localFrame(target,name,bone).invert()));
    }
    const tracks=clip.tracks.map(original=>{
      const name=boneName(original.name.slice(0,-'.quaternion'.length));
      const from=source.bones.get(name),to=target.bones.get(name);
      const parent=axes.get(boneName(to.parent.name));
      // The hips have different non-bone parents in these GLBs. Include their
      // actual transforms after facing both meshes down the same street axis.
      const before=parent?parent.clone().invert():worldRotation(to.parent).invert().multiply(worldRotation(from.parent));
      const after=axes.get(name),sample=new T.Quaternion(),track=original.clone();
      track.name=to.name+'.quaternion';
      for(let i=0;i<track.values.length;i+=4){
        sample.fromArray(original.values,i).premultiply(before).multiply(after).normalize().toArray(track.values,i);
      }
      return track;
    });
    return new T.AnimationClip('street-man-walk',clip.duration,tracks);
  }

  const loader=new T.GLTFLoader();
  const streetWalkers=Promise.all([
    loader.loadAsync('assets/media/street-man.glb?v=character-lod-v2'),
    loader.loadAsync('assets/media/street-woman.glb?v=character-lod-v2')
  ]).then(([man,woman])=>{
    const walk=woman.animations.find(clip=>clip.name==='walk');
    if(!walk)throw Error('Missing woman walk clip');
    const source=prepareWalker(woman.scene),target=prepareWalker(man.scene);
    const clip=new T.AnimationClip('street-woman-walk',walk.duration,walk.tracks.filter(t=>t.name.endsWith('.quaternion')));
    womanWalker={scene:source.scene,clip};
    manWalker={scene:target.scene,clip:transferWalk(source,target,clip)};
  });
  actors.shopperReady=Promise.all([actors.shopperReady,streetWalkers]);

  function animatedWalker(walker,variant){
    const holder=new T.Group(),model=T.cloneSkeleton(walker.scene);
    const mixer=new T.AnimationMixer(model);mixer.clipAction(walker.clip).play();
    holder.add(model);holder.userData.role='walkingShopper';holder.userData.variant=variant;
    holder.userData.walk=time=>mixer.setTime(time);
    holder.userData.walk(variant*.23);
    return holder;
  }
  function makeWalker(variant) {
    const holder = new T.Group();
    const model = T.cloneSkeleton(template);
    const bones = {};
    model.traverse(node => {
      if (node.isBone) bones[node.name.replace(/^mixamorig:?/, '')] = node;
      if (node.isSkinnedMesh) {
        node.castShadow = node.receiveShadow = true;
      }
    });
    const pos = bone => bone.getWorldPosition(new T.Vector3());
    model.updateMatrixWorld(true);
    function hinge(name) {
      const bone = bones[name];
      const axis = new T.Vector3(1, 0, 0).applyQuaternion(
        bone.getWorldQuaternion(new T.Quaternion()).invert());
      const rest = bone.quaternion.clone();
      const delta = new T.Quaternion();
      return angle => bone.quaternion.copy(rest).multiply(delta.setFromAxisAngle(axis, angle));
    }
    function pitch(start, end) {
      const d = pos(bones[end]).sub(pos(bones[start]));
      return Math.atan2(-d.z, -d.y);
    }
    const legs = ['Left', 'Right'].map(side => ({
      thigh: hinge(side + 'UpLeg'), knee: hinge(side + 'Leg'), foot: hinge(side + 'Foot'),
      arm: hinge(side + 'Arm'), elbow: hinge(side + 'ForeArm'),
      thighRest: pitch(side + 'UpLeg', side + 'Leg'),
      shinRest: pitch(side + 'Leg', side + 'Foot')
    }));
    holder.add(model);
    holder.userData.role = 'walkingShopper';
    holder.userData.variant = variant;
    holder.userData.walk = distance => {
      const phase = distance * Math.PI * 2 / strideLength;
      legs.forEach((leg, i) => {
        const p = phase + i * Math.PI;
        const thigh = .34 * Math.sin(p);
        const bend = .07 + .57 * Math.max(0, Math.cos(p));
        leg.thigh(thigh - leg.thighRest);
        leg.knee(leg.thighRest - leg.shinRest - bend);
        leg.foot(leg.shinRest - thigh + bend + .12 * Math.sin(p));
        leg.arm(-.15 * Math.sin(p));
        leg.elbow(.04*Math.cos(p));
      });
      model.position.y = .012 * Math.cos(2 * phase) - .025;
    };
    holder.userData.walk(0);
    return holder;
  }
  const person = actors.person, pose = actors.pose;
  actors.person = (role, variant = 0) => role === 'streetWoman' && womanWalker ? animatedWalker(womanWalker,variant) : role === 'streetMan' && manWalker ? animatedWalker(manWalker,variant) : role === 'walkingShopper' && template
    ? makeWalker(variant) : person(role === 'walkingShopper' ? 'shopper' : role, variant);
  actors.pose = (actor, time, ...args) => actor?.userData.walk
    ? actor.userData.walk(time) : pose(actor, time, ...args);
})();
