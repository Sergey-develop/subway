// The employees on the playable metro lanes have their own rig and motions.
(() => {
  'use strict';
  const actors=window.KGActors,T=window.THREE;
  const bytes=Uint8Array.from(atob(window.KGMetroCatcherGLB),c=>c.charCodeAt(0));
  delete window.KGMetroCatcherGLB;
  let template,clips;
  actors.metroReady=new T.GLTFLoader().parseAsync(bytes.buffer,'').then(bundle=>{
    template=bundle.scene;
    clips=Object.fromEntries(bundle.animations.map(clip=>[clip.name,clip]));
    for(const name of ['idle','walk','warn','dive']){
      if(!clips[name])throw new Error('В модели сотрудника метро отсутствует анимация '+name);
    }
    // Bake the small stance correction once. Imported arm bones have different
    // local axes on the two sides, so express the adjustment in model space.
    for(const clip of [clips.idle,clips.warn]){
      const sample=new T.AnimationMixer(template);
      sample.clipAction(clip).play();
      sample.setTime(0);template.updateMatrixWorld(true);
      for(const track of clip.tracks){
        if(!/(Left|Right)(Fore)?Arm\.quaternion$/.test(track.name))continue;
        const bone=template.getObjectByName(track.name.split('.')[0]);
        const sign=Math.sign(bone.getWorldPosition(new T.Vector3()).x);
        const elbow=track.name.includes('ForeArm');
        const axis=elbow?new T.Vector3(1,0,0):new T.Vector3(0,0,1);
        axis.applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
        const offset=new T.Quaternion().setFromAxisAngle(axis,elbow?-.18:sign*.24);
        const rotation=new T.Quaternion();
        for(let i=0;i<track.values.length;i+=4){
          rotation.fromArray(track.values,i).premultiply(offset).normalize().toArray(track.values,i);
        }
      }
      sample.stopAllAction();sample.uncacheRoot(template);
    }
    // Horizontal travel belongs to the lane simulation. Keep the vertical
    // movement of the recorded jump and remove its baked forward displacement.
    const root=clips.dive.tracks.find(track=>track.name.endsWith('Hips.position'));
    for(let i=3;i<root.values.length;i+=3){
      root.values[i]=root.values[0];root.values[i+2]=root.values[2];
    }
  });

  const person=actors.person,pose=actors.pose;
  actors.person=(role,variant=0)=>{
    if(role!=='metro')return person(role,variant);
    const holder=new T.Group(),model=T.cloneSkeleton(template);
    model.scale.setScalar(1.77/.97931);
    model.traverse(node=>{
      if(node.isSkinnedMesh){node.frustumCulled=false;node.castShadow=node.receiveShadow=true;}
    });
    holder.name='Сотрудник метро';holder.add(model);
    const mixer=new T.AnimationMixer(model),actions={};
    for(const [name,clip] of Object.entries(clips)){
      const action=mixer.clipAction(clip).play();
      action.enabled=false;
      actions[name]=action;
    }
    holder.userData={role,variant,metroCatcher:{mixer,actions,current:null,previous:null,changed:0,last:-Infinity}};
    return holder;
  };
  actors.pose=(actor,t,state,amount)=>{
    const rig=actor?.userData.metroCatcher;
    if(!rig)return pose(actor,t,state,amount);
    const next=rig.actions[state==='catch'?'dive':state]||rig.actions.idle;
    // Pooled employees can return several seconds later, or at time zero on replay.
    const reset=t<rig.last||t-rig.last>.45;
    if(next!==rig.current||reset){
      if(rig.previous)rig.previous.enabled=false;
      rig.previous=reset?null:rig.current;
      if(reset&&rig.current)rig.current.enabled=false;
      rig.current=next;rig.changed=t;
    }
    const blend=rig.previous?Math.min(1,(t-rig.changed)/.14):1;
    if(rig.previous){
      rig.previous.setEffectiveWeight(1-blend);
      if(blend>=1){rig.previous.enabled=false;rig.previous=null;}
    }
    next.enabled=true;next.setEffectiveWeight(blend);
    const duration=next.getClip().duration;
    if(state==='catch'){
      next.time=Math.max(0,Math.min(duration-.00001,amount));
    }else if(state==='warn'){
      next.time=Math.min(duration-.00001,Math.max(0,t-rig.changed));
    }else{
      next.time=(t+actor.userData.variant*.23)%duration;
    }
    rig.mixer.update(0);rig.last=t;
  };
})();
