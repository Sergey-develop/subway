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
      next.time=.30+(duration-.30001)*Math.max(0,Math.min(1,amount));
    }else if(state==='warn'){
      next.time=Math.min(duration-.00001,Math.max(0,t-rig.changed));
    }else{
      next.time=(t+actor.userData.variant*.23)%duration;
    }
    rig.mixer.update(0);rig.last=t;
  };
})();
