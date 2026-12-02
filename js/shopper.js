(() => {
  'use strict';
  const T = window.THREE;
  const actors = window.KGActors;
  let template;
  const strideLength=1.28;
  const raw = Uint8Array.from(atob(window.KGShopperGLB), c => c.charCodeAt(0));
  delete window.KGShopperGLB;
  actors.shopperReady = new T.GLTFLoader().parseAsync(raw.buffer, '').then(bundle => {
    template = bundle.scene;
  });

  function makeWalker(variant) {
    const holder = new T.Group();
    const model = T.cloneSkeleton(template);
    const bones = {};
    model.traverse(node => {
      if (node.isBone) bones[node.name.replace(/^mixamorig:?/, '')] = node;
      if (node.isSkinnedMesh) {
        node.frustumCulled = false;
        node.castShadow = node.receiveShadow = true;
      }
    });
    const pos = bone => bone.getWorldPosition(new T.Vector3());
    const toe = pos(bones.LeftToeBase).sub(pos(bones.LeftFoot))
      .add(pos(bones.RightToeBase).sub(pos(bones.RightFoot)));
    model.rotation.y -= Math.atan2(toe.x, toe.z) + Math.PI;
    model.scale.setScalar(1.68 / .9796);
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
        leg.elbow(.04 * Math.cos(p));
      });
      model.position.y = .012 * Math.cos(2 * phase) - .025;
    };
    holder.userData.walk(0);
    return holder;
  }
  const person = actors.person, pose = actors.pose;
  actors.person = (role, variant = 0) => role === 'walkingShopper' && template
    ? makeWalker(variant) : person(role === 'walkingShopper' ? 'shopper' : role, variant);
  actors.pose = (actor, time, ...args) => actor?.userData.walk
    ? actor.userData.walk(time) : pose(actor, time, ...args);
})();
