/* Character rigs and street props. All distances are in metres, feet at y=0, forward is -Z. */
(() => {
  'use strict';
  const T = window.THREE;

  let inflateFallback;
  function base64Bytes(text){
    if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(text);
    const raw=atob(text),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    return bytes;
  }
  async function inflateModel(bytes){
    if(typeof DecompressionStream==='function'){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if(!inflateFallback){
      inflateFallback=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=()=>resolve(window.pako);
        script.onerror=()=>reject(new Error('Не удалось загрузить распаковщик моделей'));
        script.src='assets/vendor/pako_inflate.min.js';
        document.head.appendChild(script);
      });
    }
    return (await inflateFallback).ungzip(bytes);
  }
  // The slide rig shares mesh and texture byte ranges with the running rig.
  // Its own skeleton, animations and binary headers are kept in the patch.
  window.KGModelBytes=async function modelBytes(key,base){
    const asset=window[key];
    delete window[key];
    if(typeof asset==='string')return base64Bytes(asset);
    const literal=await inflateModel(base64Bytes(asset.gzip));
    if(!asset.copies)return literal;
    const source=await base, output=new Uint8Array(asset.length);
    let dest=0,read=0;
    for(const [to,from,length] of asset.copies){
      const count=to-dest;
      output.set(literal.subarray(read,read+count),dest);
      output.set(source.subarray(from,from+length),to);
      read+=count;dest=to+length;
    }
    output.set(literal.subarray(read),dest);
    return output;
  };

  const PI = Math.PI;
  const assets = new Map(), props = new Map(), materials = new Map(), characters = new Map();
  const paint = new T.MeshStandardMaterial({vertexColors:true, roughness:0.87, metalness:0.04});
  const fixtures = new T.MeshBasicMaterial({vertexColors:true});
  const unitBox = new T.BoxGeometry(1,1,1);
  const ellipsoid = new T.SphereGeometry(1,12,8);
  const simpler = new T.SphereGeometry(1,8,5);
  const tube = new T.CylinderGeometry(1,1,1,10);
  const taper = new T.ConeGeometry(1,1,8);
  const tmp = new T.Object3D(), up = new T.Vector3(0,1,0);
  const white='#e1ddd6', ink='#191b28', iron='#687178';

  function group(parent,name,x=0,y=0,z=0) {
    const node=new T.Group();
    node.name=name; node.position.set(x,y,z);
    if(parent) parent.add(node);
    return node;
  }
  function shade(value) {
    if(!materials.has(value)) materials.set(value,new T.Color(value));
    return materials.get(value);
  }
  // Bake each rigid joint into one vertex-coloured mesh, sharing its finished buffer across clones.
  function primitive(node,geometry,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,material=paint) {
    tmp.position.set(x,y,z); tmp.rotation.set(rx,ry,rz);tmp.scale.set(w,h,d);tmp.updateMatrix();
    if(!node.parts) node.parts=[];
    node.parts.push({geometry,color,matrix:tmp.matrix.clone(),material});
  }
  function box(n,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,m=paint){primitive(n,unitBox,c,x,y,z,w,h,d,rx,ry,rz,m);}
  function oval(n,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){primitive(n,ellipsoid,c,x,y,z,w,h,d,rx,ry,rz);}
  function cylinder(n,c,x,y,z,rx,h,rz,rotX=0,rotZ=0,m=paint){primitive(n,tube,c,x,y,z,rx,h,rz,rotX,0,rotZ,m);}
  function rod(n,c,a,b,r,m=paint) {
    const delta=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]); const length=delta.length();
    if(!length) return;
    tmp.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    tmp.quaternion.setFromUnitVectors(up,delta.normalize());tmp.scale.set(r,length,r);tmp.updateMatrix();
    if(!n.parts)n.parts=[]; n.parts.push({geometry:tube,color:c,matrix:tmp.matrix.clone(),material:m});
  }
  function stitch(n,c,pts,r=0.007) { for(let i=1;i<pts.length;i++)rod(n,c,pts[i-1],pts[i],r); }
  function bake(n) {
    if(!n.parts)return;
    const by=new Map();
    for(const part of n.parts){
      if(!by.has(part.material))by.set(part.material,{pos:[],norm:[],col:[],idx:[],uv:[]});
      const store=by.get(part.material),g=part.geometry, p=g.attributes.position, normal=g.attributes.normal;
      const mat=new T.Matrix3().getNormalMatrix(part.matrix),v=new T.Vector3(),k=store.pos.length/3, tint=shade(part.color);
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(part.matrix);store.pos.push(v.x,v.y,v.z);
        store.uv.push((v.x+.61*v.z)*5.2,(v.y+.34*v.z)*5.2);
        v.fromBufferAttribute(normal,i).applyMatrix3(mat).normalize();store.norm.push(v.x,v.y,v.z);
        const tone=g.attributes.color?.getX(i)??1;
        store.col.push(tint.r*tone,tint.g*tone,tint.b*tone);
      }
      if(g.index){for(let i=0;i<g.index.count;i++)store.idx.push(k+g.index.getX(i));}
      else {for(let i=0;i<p.count;i++)store.idx.push(k+i);}
    }
    for(const [m,data] of by){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(data.pos,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(data.norm,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(data.col,3));g.setIndex(data.idx);
      g.computeBoundingSphere(); const mesh=new T.Mesh(g,m);n.add(mesh);
    }
    delete n.parts;
  }
  function finish(g) {
    const nodes=[]; g.traverse(n=>{if(n.parts)nodes.push(n);});nodes.forEach(bake);return g;
  }
  // Sewn forms with independently shaped cross-sections, slightly fuller at the front or back.
  function cloth(n,c,rows,sides=14) {
    const positions=[],indices=[],tones=[];
    for(let j=0;j<rows.length;j++){
      const [y,rx,rz,z=0,x=0]=rows[j];
      for(let i=0;i<sides;i++){
        const a=i*2*PI/sides,fold=Math.cos(5*a+j*.59)*.025+.021*Math.sin(3*a-j*.88);
        positions.push(x+rx*(1+fold)*Math.cos(a),y+.008*Math.sin(2*a+j*.32),z+rz*(1+fold)*Math.sin(a));
        const t=.95+fold*2.35+.035*Math.cos(a+j*.8);tones.push(t,t,t);
      }
    }
    for(let j=1;j<rows.length;j++)for(let i=0;i<sides;i++){
      const a=(j-1)*sides+i,b=(j-1)*sides+(i+1)%sides,c1=a+sides,d=b+sides;
      indices.push(a,c1,b,b,c1,d);
    }
    for(let i=1;i<sides-1;i++){indices.push(0,i,i+1);const t=(rows.length-1)*sides;indices.push(t,t+i+1,t+i);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    g.setIndex(indices);g.computeVertexNormals();primitive(n,g,c,0,0,0,1,1,1);
  }
  function shadow(node,w,d) {
    if(!assets.has('shadow')){
      const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');
      const wash=ctx.createRadialGradient(32,32,1,32,32,31);
      wash.addColorStop(0,'rgba(9,8,22,.58)');wash.addColorStop(.4,'rgba(13,10,26,.42)');wash.addColorStop(1,'rgba(14,12,28,0)');
      ctx.fillStyle=wash;ctx.fillRect(0,0,64,64);
      const material=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false});
      assets.set('shadow',material);
    }
    if(!assets.has('shadowplane'))assets.set('shadowplane',new T.PlaneGeometry(1,1));
    const s=new T.Mesh(assets.get('shadowplane'),assets.get('shadow'));s.rotation.x=-PI/2;s.scale.set(w,d,1);s.position.y=.012;s.renderOrder=1;node.add(s);
  }
  function crown(n,c,cx,cy,cz,scale){
    const p=[[-1,.5],[-.65,-.55],[.72,-.55],[1.04,.62],[.25,.04],[.02,.92],[-.36,.1],[-1,.5]];
    stitch(n,c,p.map(([x,y])=>[cx+x*scale,cy+y*scale,cz]),.009);
  }
  const palettes=[
    {coat:'#35303d',trim:'#504a55',pants:'#3f4149',hair:'#e0bd85',skin:'#d59a81'},
    {coat:'#433540',trim:'#6c4558',pants:'#34303a',hair:'#2c222e',skin:'#bc816e'},
    {coat:'#bb8647',trim:'#d7aa69',pants:'#313b4b',hair:'#493736',skin:'#d1a183'},
    {coat:'#435463',trim:'#6a777d',pants:'#45454e',hair:'#55483d',skin:'#ae856d'},
    {coat:'#6d615b',trim:'#938579',pants:'#313845',hair:'#b39b89',skin:'#d5b29b'},
    {coat:'#557062',trim:'#708577',pants:'#393541',hair:'#473338',skin:'#a47a67'}
  ];
  function uniform(role,variant){
    if(role==='guard'||role==='police')return {coat:'#252e3c',trim:'#3e4c59',pants:'#282e38',hair:'#222632',skin:'#bf9279'};
    if(role==='metro')return {coat:'#bcbf49',trim:'#e2eaac',pants:'#303846',hair:'#343541',skin:'#bf937e'};
    return palettes[variant%palettes.length];
  }
  function shag(n,variant){
    const hair=variant===0?['#92704f','#b18c64','#c4a175','#d0b181','#dac094','#b29a73']:
               variant===1?['#27232d','#352b39','#4d3a4b','#b43978','#d64c89','#453546']:
               ['#423137','#614948','#755a50','#866b5b','#94745c','#513d3c'];
    const pts=[],idx=[];
    function point(a,b,r=0){
      return [(.138+r)*Math.cos(a)*Math.sin(b),.184+(.124+r)*Math.cos(b),.008+(.128+r)*Math.sin(a)*Math.sin(b)];
    }
    for(let j=0;j<=7;j++){
      for(let i=0;i<32;i++){
        const a=2*PI*i/32,edge=1.71+.28*Math.sin(a)+.065*Math.cos(3*a);
        pts.push(...point(a,.035+edge*j/7));
      }
    }
    for(let j=0;j<7;j++)for(let i=0;i<32;i++){const a=j*32+i,b=j*32+(i+1)%32;idx.push(a,b,a+32,b,b+32,a+32);}
    function piece(pos,ind,tones,col){
      // Consistent outward normals across overlapping locks, including the underside of flipped tips.
      for(let i=0;i<ind.length;i+=3){
        const v=ind.slice(i,i+3).map(k=>new T.Vector3().fromArray(pos,k*3));
        const radial=v[0].clone().sub(new T.Vector3(0,.184,.008));
        if(v[1].sub(v[0]).cross(v[2].sub(v[0])).dot(radial)<0)[ind[i+1],ind[i+2]]=[ind[i+2],ind[i+1]];
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      if(tones)g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
      g.setIndex(ind);g.computeVertexNormals();primitive(n,g,col,0,0,0,1,1,1);
    }
    piece(pts,idx,null,hair[0]);
    // Layer broad roots under pointed, individually curved locks. The fringe parts off-centre.
    for(let layer=0;layer<3;layer++){
      const count=[22,25,19][layer];
      for(let i=0;i<count;i++){
        const a=2*PI*(i+.33*layer)/count, seed=Math.sin(i*12.98+layer*7.09), rear=Math.sin(a);
        const from=[.99,.53,.095][layer]+.09*seed;
        const to=[2.09,1.81,1.4][layer]+.31*rear+.27*Math.sin(i*4.06+layer)+.10*Math.sin(2*a);
        const sweep=(.19+.27*Math.cos(a+.50)+.115*seed)*(layer===2?1.38:1);
        const width=[.125,.164,.18][layer]*(1+.23*seed);
        const vertices=[],colors=[],indices=[];
        for(let j=0;j<=5;j++){
          const t=j/5,b=from+(to-from)*t,angle=a+sweep*(t*t-.15);
          const radius=.004+layer*.003+(.012+.006*seed)*Math.sin(t*PI)+(.009+.008*seed)*t*t;
          const widthAt=width*(j===5?.035:(.63+.59*Math.sin(PI*t))*(1-.46*t));
          for(let k=-1;k<=1;k++){
            const v=point(angle+k*widthAt,b+(k===0?.016:0),radius+(k===0?.010*(1-t*.76):0));
            if(t>.75){v[1]-=(.026+Math.max(0,seed)*.023)*(t-.75)*4;v[0]+=.026*seed*t;v[2]+=.016*(.4+rear)*t;}
            vertices.push(...v);const tint=k===0?1.035:.78+.07*k;colors.push(tint,tint,tint);
          }
          if(j){const start=(j-1)*3;for(let q=0;q<2;q++)indices.push(start+q,start+q+1,start+q+3,start+q+1,start+q+4,start+q+3);}
        }
        const shadeIndex=variant===1?(Math.cos(a+.45)>.56&&i%3!==0?3+(i%2):(i+layer)%3):(layer===0?1+i%3:2+(i*7+layer)%4);
        piece(vertices,indices,colors,hair[shadeIndex]);
      }
    }
    for(let i=0;i<17;i++){
      const a=i*2.39996, b=.32+(i%5)*.24;
      const root=point(a,b,.012), peak=point(a+.12,b+.18,.027), tip=point(a+.29,b+.38,.038);
      tip[1]+=.011*Math.sin(i*3.1);tip[0]+=.015*Math.cos(a);
      const offset=[-.008*Math.sin(a),.002,.008*Math.cos(a)];
      const side=(p,k)=>p.map((v,j)=>v+offset[j]*k);
      piece([...side(root,-1),...side(root,1),...side(peak,-.56),...side(peak,.56),...tip],[0,2,1,1,2,3,2,4,3],null,hair[variant===1?i%3:2+i%4]);
    }
  }
  function drawHead(head,p,hero,variant,role){
    if(hero){
      cloth(head,p.skin,[[-.008,.046,.054,-.039],[.021,.075,.082,-.034],[.064,.101,.098,-.021],[.129,.119,.110,-.015],[.179,.122,.103,-.012],[.237,.106,.090],[.267,.065,.060]],20);
      oval(head,p.skin,0,.112,-.113,.023,.052,.025,.09);
      oval(head,p.skin,0,.079,-.128,.025,.017,.024);
      stitch(head,'#92685e',[[-.035,.037,-.107],[-.006,.032,-.114],[.012,.033,-.113],[.034,.036,-.104]],.004);
    }else{
      oval(head,p.skin,0,.112,-.018,.126,.159,.112);
      oval(head,p.skin,0,.07,-.108,.028,.029,.045);
    }
    for(const k of [-1,1]){
      oval(head,p.skin,k*.12,.105,-.006,.026,.043,.027);
      if(hero){oval(head,'#e1cfc1',k*.13,.09,.003,.012,.014,.012);}
      if(hero){
        oval(head,'#c7aca0',k*.049,.137,-.111,.023,.008,.007,0,0,k*.06);
        oval(head,'#45383b',k*.047,.136,-.117,.009,.007,.003);
        stitch(head,'#705a51',[[k*.028,.154,-.118],[k*.051,.159,-.111],[k*.078,.153,-.099]],.006);
      }else oval(head,'#44323a',k*.050,.138,-.115,.023,.007,.006);
    }
    if(role==='guard'||role==='police'||role==='metro'){
      oval(head,role==='police'?'#272f36':'#313947',0,.21,0,.142,.077,.124);
      box(head,'#30363f',0,.190,-.113,.20,.018,.112);
    }else if(hero){shag(head,variant);}
    else{
      oval(head,p.hair,0,.206,.003,.139,.108,.13);
      oval(head,p.hair,0,.13,.057,.127,.1,.078);
      const hairColors=variant===0&&hero?['#b49470','#ebcf9d','#d5b383','#b89b78','#f0dab2']:[p.hair,p.hair,hero?'#c73c82':p.hair];
      for(let i=0;i<(hero?30:8);i++){
        const a=i*2.39996,u=(i*13%19)/18,x=Math.cos(a)*(.09+u*.036),z=Math.sin(a)*(.079+u*.034);
        const y=.207+Math.cos(i*1.72)*.045;
        oval(head,hairColors[i%hairColors.length],x,y,z,.036+(i%3)*.008,.076+(i%4)*.009,.035,.28*Math.cos(a),a,.44*Math.sin(a));
      }
    }
  }
  function fold(n,col,y,rx,rz,a,b,slope,depth,cz=0,cx=0){
    const positions=[],indices=[],tones=[];
    for(let i=0;i<=7;i++){
      const t=i/7,theta=a+(b-a)*t, weight=Math.sin(t*PI);
      for(const [dy,rad,bright] of [[-.011,0,.72],[0,depth,1.10],[.017,.002,.96]]){
        const w=weight*(rad+.004);
        positions.push(cx+(rx+w)*Math.cos(theta),y+slope*(t-.5)+dy*weight+.006*Math.sin(t*PI),cz+(rz+w)*Math.sin(theta));
        tones.push(bright,bright,bright);
      }
      if(i){const o=3*(i-1);for(let k=0;k<2;k++)indices.push(o+k,o+k+1,o+k+3,o+k+1,o+k+4,o+k+3);}
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tones,3));geo.setIndex(indices);geo.computeVertexNormals();primitive(n,geo,col,0,0,0,1,1,1);
  }
  function textileMaterial(){
    if(assets.has('textile'))return assets.get('textile');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d'),im=ctx.createImageData(128,128);
    let seed=127;
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const base=231+(seed>>>29)*2+((x+2*y)%4===0?8:0);
      const i=4*(y*128+x);im.data[i]=im.data[i+1]=im.data[i+2]=base;im.data[i+3]=255;
    }
    ctx.putImageData(im,0,0);
    const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
    const m=paint.clone();m.map=map;assets.set('textile',m);return m;
  }
  // Share vertices between neighbouring joints at bent elbows and knees. Baking all rigid
  // decorations into the same skin also keeps the close-up runner to one draw call.
  function skinClothing(template,material){
    const root=group(null,'character'),boneMap=new Map(),indexMap=new Map(),bones=[];
    template.updateMatrixWorld(true);
    template.traverse(node=>{
      if(node===template||!node.isGroup)return;
      const b=new T.Bone();b.name=node.name;b.position.copy(node.position);b.quaternion.copy(node.quaternion);
      (boneMap.get(node.parent)||root).add(b);indexMap.set(node.name,bones.length);bones.push(b);boneMap.set(node,b);
    });
    const positions=[],normals=[],uv=[],rgb=[],indices=[],weights=[],jointIds=[];
    const pos=new T.Vector3(),normal=new T.Vector3(),nm=new T.Matrix3(),clamp=v=>Math.min(1,Math.max(0,v));
    function influences(name,x,y){
      let neighbor=name,fraction=0;const side=name.slice(-1);
      if(name.startsWith('arm')){
        if(y<-.177){neighbor='elbow'+side;fraction=clamp(.5-(y+.265)/.17);}
        else if(y>-.059){neighbor='body';fraction=clamp(.47+y/.155);}
      }else if(name.startsWith('elbow')){
        neighbor='arm'+side;fraction=clamp(.5+y/.17);
      }else if(name.startsWith('leg')){
        if(y<-.313){neighbor='knee'+side;fraction=clamp(.5-(y+.405)/.18);}
        else if(y>-.107){neighbor='hips';fraction=clamp(.50+y/.23);}
      }else if(name.startsWith('knee')){
        if(y>-.09){neighbor='leg'+side;fraction=clamp(.5+y/.18);}
        else if(y<-.329){neighbor='ankle'+side;fraction=clamp(.45-(y+.397)/.15);}
      }else if(name.startsWith('ankle')){
        neighbor='knee'+side;fraction=clamp(.45+y/.13)*.75;
      }else if(template.name==='commuter'&&name==='body'&&y<-.015){
        // The free panels of a long coat follow the thigh beneath them as
        // the wearer takes a stride. Keep the centre seam near the pelvis.
        neighbor=x<0?'legL':'legR';
        fraction=clamp((-y-.015)/.21)*clamp(Math.abs(x)/.066)*.94;
      }else if(name==='body'&&y>.31&&y<.49&&Math.abs(x)>.15){
        neighbor=x<0?'armL':'armR';fraction=clamp((Math.abs(x)-.15)/.1)*.52;
      }else if(name==='hips'&&y<.02&&Math.abs(x)>.035){
        neighbor=x<0?'legL':'legR';fraction=clamp((.02-y)/.15)*.64;
      }
      return [indexMap.get(neighbor),fraction];
    }
    template.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const name=mesh.parent.name,attr=mesh.geometry.attributes,base=positions.length/3,owner=indexMap.get(name);
      nm.getNormalMatrix(mesh.matrixWorld);
      for(let i=0;i<attr.position.count;i++){
        pos.fromBufferAttribute(attr.position,i);
        const [other,weight]=influences(name,pos.x,pos.y);
        weights.push(1-weight,weight,0,0);jointIds.push(owner,other,0,0);
        pos.applyMatrix4(mesh.matrixWorld);positions.push(pos.x,pos.y,pos.z);
        normal.fromBufferAttribute(attr.normal,i).applyMatrix3(nm).normalize();normals.push(normal.x,normal.y,normal.z);
        rgb.push(attr.color.getX(i),attr.color.getY(i),attr.color.getZ(i));uv.push(attr.uv.getX(i),attr.uv.getY(i));
      }
      const idx=mesh.geometry.index;for(let i=0;i<idx.count;i++)indices.push(base+idx.getX(i));
      mesh.geometry.dispose();
    });
    const g=new T.BufferGeometry();
    for(const [key,input,size] of [['position',positions,3],['normal',normals,3],['color',rgb,3],['uv',uv,2],['skinWeight',weights,4]])g.setAttribute(key,new T.Float32BufferAttribute(input,size));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(jointIds,4));g.setIndex(indices);g.computeBoundingSphere();
    const skin=new T.SkinnedMesh(g,material);root.add(skin);root.updateMatrixWorld(true);skin.bind(new T.Skeleton(bones));
    skin.frustumCulled=false;return root;
  }
  function riggedCharacter(role,variant) {
    const hero=role==='runner', p=uniform(role,variant),base=group(null,'character');
    const hips=group(base,'hips',0,.92,0),body=group(hips,'body',0,.04,0),head=group(body,'head',0,.54,-.022);
    const loose=hero?1:.92;
    cloth(body,p.coat,[[.005,.19,.12,.02],[.052,.224,.141,.024],[.083,.241,.15,.014],[.18,.229,.149],[.27,.232,.145],[.39,.245,.132,-.009],[.45,.218,.120,-.014],[.494,.163,.105,-.016],[.52,.092,.079,-.014]],18);
    cloth(body,p.trim,[[.006,.192,.124,.021],[.055,.221,.145,.024]]);
    if(hero){
      cloth(body,'#cac1bd',[[-.044,.18,.123,.009],[-.012,.21,.134,.015],[.014,.197,.133,.018]]);
      cloth(hips,p.pants,[[-.087,.130,.079,.011],[-.050,.190,.114,.010],[.02,.191,.130,.003],[.066,.173,.108]]);
      oval(body,'#77707a',0,.429,.023,.174,.075,.137,-.21);
      oval(body,'#504a55',0,.454,.047,.162,.042,.118);
      fold(body,p.trim,.081,.224,.145,.2,2.85,.042,.012,.014);
      fold(body,p.coat,.106,.227,.14,2.22,4.76,-.07,.008,.012);
      for(const k of [-1,1]){
        stitch(body,'#24252d',[[k*.145,.44,.03],[k*.186,.40,.083],[k*.173,.13,.114],[k*.172,.075,.05]],.023);
        stitch(body,'#524951',[[k*.177,.37,-.061],[k*.193,.27,-.112],[k*.163,.05,-.08]],.014);
        stitch(body,'#59535b',[[k*.19,.435,.048],[k*.226,.394,.021],[k*.236,.336,-.027]],.0046);
        stitch(body,'#574d58',[[k*.16,.16,-.106],[k*.103,.11,-.133],[k*.095,.074,-.134]],.006);
        stitch(body,'#988991',[[k*.064,.469,-.082],[k*.068,.390,-.129],[k*.076,.353,-.14]],.003);
      }
      const pack=group(body,'pack',0,.258,.141);
      cloth(pack,'#232531',[[-.185,.095,.047,.035],[-.159,.131,.066,.054],[-.032,.137,.084,.057],[.111,.126,.072,.044],[.155,.097,.046,.026],[.169,.065,.028,.022]]);
      oval(pack,'#30323d',0,-.077,.119,.118,.089,.030);
      stitch(pack,'#71636d',[[-.11,.092,.096],[-.08,.129,.102],[.073,.129,.105],[.114,.09,.099],[.127,-.07,.099]],.006);
      stitch(pack,'#b9a2a3',[[.128,-.045,.102],[.134,-.086,.11]],.005);
      box(pack,'#ce788e',.036,.06,.134,.070,.023,.008,0,0,-.05);
      oval(pack,'#e2dac7',-.072,.029,.138,.027,.027,.007);
      for(const k of [-1,1]) oval(pack,'#37323a',-.072+k*.01,.034,.145,.004,.004,.002);
      stitch(pack,'#544959',[[-.086,.025,.146],[-.074,.018,.148],[-.061,.026,.146]],.003);
      crown(pack,'#e167a4',.031,-.084,.146,.054);
      stitch(body,'#a8a2a6',[[.185,.014,.054],[.222,-.073,.079],[.209,-.119,.10],[.170,-.125,.109],[.142,-.068,.116]],.009);
    } else if(role==='metro'){
      cloth(body,p.trim,[[.18,.246,.158],[.22,.247,.160]]);
      for(const k of [-1,1])box(body,p.trim,k*.139,.32,.113,.038,.216,.018,0,0,-k*.18);
      box(body,'#313b4b',0,.34,.134,.124,.047,.012);
    } else if(role==='police'||role==='guard'){
      oval(body,'#202633',0,.26,.067,.213,.205,.099);
      box(body,'#a7acb4',0,.33,.164,.149,.032,.006);
    }
    cylinder(body,p.skin,0,.502,-.021,.067,.112,.063);
    drawHead(head,p,hero,variant,role);
    for(const side of [-1,1]){
      const s=side<0?'L':'R';
      const arm=group(body,'arm'+s,side*.222,.403,0);
      const elbow=group(arm,'elbow'+s,side*.028,-.265,.01);
      cloth(arm,p.coat,[[-.278,.071,.071,.008,side*.027],[-.237,.082,.084,.013,side*.027],[-.19,.097*loose,.09,.010,side*.015],[-.124,.105*loose,.102,.008,side*.011],[-.065,.109*loose,.108,0,side*.006],[-.006,.095,.105,0],[.043,.064,.078,0,-side*.021],[.068,.035,.046,-.002,-side*.049]]);
      oval(elbow,p.coat,0,-.015,.008,.074,.068,.075);
      cloth(elbow,p.coat,[[-.224,.061,.061],[-.192,.076,.074],[-.167,.075,.076,.006],[-.138,.085,.081,.013],[-.077,.085,.087,.013],[-.019,.078,.079,.014],[.033,.061,.057,.006]]);
      cylinder(elbow,p.trim,0,-.209,0,.065,.047,.065);
      oval(elbow,p.skin,0,-.251,-.006,.039,.068,.042,-.13);
      if(hero){
        oval(elbow,p.skin,-side*.029,-.25,-.029,.021,.036,.023,-.37);
        for(let i=0;i<3;i++)oval(elbow,p.skin,side*(.004+i*.008),-.28+(i-1)*.003,-.026+i*.014,.021,.030,.013,.28);
        fold(arm,p.trim,-.187,.085,.085,.22,2.79,side*.048,.008,.011,side*.022);
        fold(arm,p.coat,-.217,.081,.079,1.0,3.55,-side*.03,.011,.011,side*.022);
        fold(elbow,p.trim,-.155,.076,.076,.30,2.9,side*.044,.008,.01);
        fold(elbow,p.coat,-.124,.078,.082,1.18,3.76,-side*.035,.010,.01);
      }
      const leg=group(hips,'leg'+s,side*.103,-.012,0);
      const knee=group(leg,'knee'+s,side*.018,-.405,0);
      const ankle=group(knee,'ankle'+s,0,-.397,0);
      cloth(leg,p.pants,[[-.421,.088,.091,0,side*.018],[-.385,.106,.103,-.012,side*.013],[-.354,.104,.101,-.010,side*.011],[-.304,.116,.112,-.004,side*.006],[-.226,.119*loose,.121,.005],[-.119,.135*loose,.132,.007],[-.042,.131*loose,.132,.004],[.041,.105,.115]],16);
      oval(knee,p.pants,0,-.008,-.009,.09,.086,.097);
      cloth(knee,p.pants,[[-.398,.087,.092,.005],[-.372,.101,.105,.008],[-.349,.096,.101,.006],[-.321,.109,.111,.013],[-.297,.106,.109,.01],[-.25,.100,.105,.009],[-.173,.11,.103,.011],[-.099,.105,.105,.005],[-.051,.095,.096,.001],[.016,.087,.090,-.004]],16);
      if(hero){
        const seam=side*.095;
        stitch(leg,'#62616a',[[seam,.007,.041],[seam+side*.021,-.11,.065],[seam+side*.024,-.23,.066],[seam,-.391,.044]],.005);
        oval(leg,'#494852',side*.102,-.200,.036,.032,.085,.089,-.08);
        stitch(leg,'#55545d',[[side*.108,-.14,.095],[side*.129,-.149,.043],[side*.128,-.154,-.03]],.006);
        stitch(knee,'#5e5e68',[[side*.089,-.09,.041],[side*.098,-.244,.053],[side*.087,-.337,.065]],.005);
        fold(leg,p.pants,-.312,.111,.106,.04,2.94,side*.075,.012,-.003,side*.012);
        fold(leg,'#57565e',-.352,.098,.1,.84,3.01,-side*.040,.005,-.008,side*.012);
        fold(knee,p.pants,-.10,.099,.10,.46,3.12,side*.071,.012,.008);
        fold(knee,p.pants,-.293,.099,.100,.17,3.28,-side*.062,.008,.010);
        fold(knee,'#55565f',-.335,.094,.1,.60,3.42,side*.040,.005,.009);
        fold(knee,p.pants,-.365,.093,.098,-.31,2.35,-side*.03,.009,.006);
      }
      oval(ankle,'#c9c4c0',0,-.059,-.039,.094,.044,.155);
      oval(ankle,hero?'#52515b':'#363844',0,-.023,-.043,.089,.062,.141);
      oval(ankle,'#343541',0,.006,.003,.083,.067,.087);
      if(hero){
        for(let i=0;i<3;i++)rod(ankle,'#c1baca',[-.044,.024-i*.008,-.064-i*.021],[.043,.024-i*.008,-.07-i*.021],.006);
        box(ankle,'#b0a7b3',0,-.026,.092,.093,.026,.012);
      }
      if(side===1&&role==='passenger') {
        rod(elbow,'#514047',[-.035,-.273,0],[.035,-.33,0],.014);
        box(elbow,'#8e6e52',.035,-.407,.01,.16,.163,.092,0,0,.07);
      }
    }
    finish(base);
    return skinClothing(base,hero?textileMaterial():paint);
  }
  function crowdCharacter(role,variant){
    const p=uniform(role,variant),base=group(null,'crowd'),torso=group(base,'torso',0,.91,0), gesture=group(torso,'gesture',.219,.385,0);
    for(const k of [-1,1]){
      const x=k*.106;
      rod(base,p.pants,[x,.91,0],[x+k*.011,.48,-k*.021],.103);
      rod(base,p.pants,[x+k*.011,.48,-k*.021],[x+k*.026,.109,k*.032],.079);
      oval(base,'#30323d',x+k*.026,.067,-.036+k*.032,.088,.067,.145);
    }
    cloth(torso,p.coat,[[0,.18,.115],[.11,.208,.136],[.35,.221,.128],[.461,.179,.10],[.481,.098,.074]],10);
    cylinder(torso,p.skin,0,.49,-.009,.061,.09,.06);
    // Head position is baked into the torso to keep background figures to three draws.
    const h=group(null,'head');drawHead(h,p,false,variant,role);
    if(role!=='guard'){
      if(variant%3===0){
        oval(h,p.trim,0,.225,.006,.145,.095,.134);
        cylinder(h,p.trim,0,.187,.005,.14,.048,.128);
      }else if(variant%3===1){
        oval(h,p.hair,0,.071,.104,.074,.092,.057);
        oval(h,p.hair,0,-.013,.115,.049,.063,.043);
      }else{
        oval(torso,p.trim,0,.46,.012,.132,.052,.109);
        box(torso,p.trim,-.064,.356,-.120,.065,.16,.020,-.10,0,.13);
      }
    }
    for(const part of h.parts||[]){part.matrix.premultiply(new T.Matrix4().makeTranslation(0,.485,-.014));torso.parts.push(part);}
    rod(torso,p.coat,[-.186,.375,0],[-.24,.146,.035],.079);rod(torso,p.coat,[-.24,.146,.035],[-.242,-.029,-.03],.065);
    oval(torso,p.skin,-.242,-.05,-.034,.046,.066,.046);
    rod(gesture,p.coat,[0,0,0],[.044,-.19,.02],.078);rod(gesture,p.coat,[.044,-.19,.02],[.02,-.312,-.11],.06);
    oval(gesture,p.skin,.02,-.322,-.128,.045,.068,.046);
    if(role==='crowdFilm'||variant===1)box(gesture,'#232832',.025,-.30,-.164,.061,.117,.012);
    return finish(base);
  }
  const streetRoles=new Set(['barista','shopper','cyclist']);
  function streetPerson(role,variant){
    const base=group(null,'character'),p=uniform('pedestrian',variant);
    const hips=group(base,'hips',0,.92,0),body=group(hips,'body',0,.04,0),head=group(body,'head',0,.54,-.022);
    const seller=role==='barista',buyer=role==='shopper';
    const clothColor=seller?'#c2af93':buyer?['#926c53','#5f6b72','#6e5959'][variant%3]:['#77978d','#ac6a49','#596d86'][variant%3];
    const scarf=['#b08260','#905562','#898974'][variant%3];
    const pants=seller?'#393e43':buyer?p.pants:'#373f4a';
    cloth(body,clothColor,[[0,.184,.12],[.08,.22,.14],[.32,.224,.139],[.429,.228,.122],[.492,.143,.090]],12);
    cylinder(body,p.skin,0,.503,-.010,.061,.092,.064);
    oval(head,p.skin,0,.12,-.008,.119,.151,.105);
    oval(head,p.skin,0,.089,-.096,.028,.030,.037);
    for(const k of [-1,1]){
      oval(head,p.skin,k*.113,.111,.004,.021,.036,.023);
      box(head,'#553e39',k*.049,.14,-.098,.041,.013,.008,0,0,k*.04);
    }
    oval(head,p.hair,0,.208,.018,.126,.088,.119);
    if(seller){
      oval(head,'#646348',0,.221,.006,.137,.074,.126);
      box(head,'#55533e',0,.198,-.110,.188,.021,.092,-.10);
      cloth(hips,'#4e615c',[[-.273,.231,.175,-.012],[-.206,.227,.170,-.01],[.053,.214,.147],[.098,.19,.132]],12);
      box(body,'#52695f',0,.199,-.132,.309,.341,.025,-.03);
      for(const k of [-1,1])stitch(body,'#627567',[[k*.118,.322,-.135],[k*.114,.445,-.097],[k*.084,.49,-.050]],.014);
      box(body,'#78887a',-.058,.132,-.150,.144,.069,.007);
      box(body,'#e1d4b8',.065,.287,-.151,.062,.025,.007,0,0,-.06);
    }else if(buyer){
      cloth(hips,clothColor,[[-.27,.247,.192,.005],[-.217,.244,.183,.005],[.005,.222,.150],[.115,.207,.134]],12);
      for(const k of [-1,1])stitch(body,scarf,[[k*.107,.46,-.085],[k*.095,.395,-.127],[k*.052,.30,-.141]],.033);
      for(const y of [.205,.10,.043])oval(body,'#52483f',.03,y,-.144,.012,.013,.006);
      oval(head,p.hair,0,.105,.075,.119,.12,.064);
      for(const k of [-1,1])oval(head,p.hair,k*.102,.148,-.004,.030,.097,.063,-.08);
      if(variant%2){oval(head,scarf,0,.222,.005,.135,.087,.123);cylinder(head,scarf,0,.184,.006,.132,.038,.12);}
    }else{
      oval(head,'#d7c8a9',0,.221,.008,.147,.097,.149);
      for(const k of [-1,0,1])oval(head,'#4b504f',k*.054,.286,.007,.013,.022,.063,-.11);
      for(const k of [-1,1])stitch(head,'#42464a',[[k*.128,.192,-.027],[k*.104,.074,.016],[k*.062,.008,-.017]],.008);
      box(body,'#c7c78c',0,.28,-.132,.39,.051,.011);
      oval(body,'#474d54',0,.252,.129,.15,.152,.073);
      stitch(body,'#535658',[[-.14,.443,-.050],[-.095,.34,-.143],[.146,.09,-.119]],.018);
    }
    for(const k of [-1,1]){
      const suffix=k<0?'L':'R';
      const arm=group(body,'arm'+suffix,k*.205,.397,0), elbow=group(arm,'elbow'+suffix,k*.022,-.256,0);
      cloth(arm,clothColor,[[-.27,.063,.069],[-.160,.079,.086],[.012,.077,.089],[.041,.051,.058]],10);
      oval(elbow,clothColor,0,-.015,.002,.060,.055,.066);
      cloth(elbow,clothColor,[[-.181,.05,.054],[-.155,.067,.067],[-.024,.071,.070],[.028,.051,.053]],10);
      oval(elbow,p.skin,0,-.206,-.009,.041,.057,.044,-.08);
      const leg=group(hips,'leg'+suffix,k*.10,-.005,0),knee=group(leg,'knee'+suffix,0,-.412,0),ankle=group(knee,'ankle'+suffix,0,-.402,0);
      cloth(leg,pants,[[-.427,.078,.082],[-.248,.092,.089],[-.06,.105,.115],[.026,.091,.102]],10);
      oval(knee,pants,0,-.013,.002,.076,.073,.079);
      cloth(knee,pants,[[-.397,.060,.062],[-.285,.073,.076],[-.095,.085,.083],[.023,.074,.072]],10);
      oval(ankle,seller?'#3e4144':'#4a4546',0,-.029,-.042,.078,.061,.129);
      if(k===1&&buyer){
        const bag=group(elbow,'paperBag',.021,-.228,-.013);
        for(const z of [-.034,.037])stitch(bag,'#745a3d',[[-.081,-.135,z],[-.068,-.054,z],[-.025,-.004,z],[.045,-.012,z],[.086,-.136,z]],.008);
        box(bag,'#b98b59',.006,-.272,.003,.258,.304,.125);
        box(bag,'#9b7952',.006,-.123,.003,.253,.010,.12);
        box(bag,'#cc9f6b',.006,-.183,-.062,.244,.017,.007);
        oval(bag,'#6a745e',.019,-.247,-.068,.047,.046,.006);
      }
      if(k===1&&seller){
        const cup=group(elbow,'takeawayCup',0,-.225,-.021);
        cylinder(cup,'#d8c4a4',0,.030,0,.038,.087,.038);
        cylinder(cup,'#74563e',0,.029,0,.040,.034,.039);
        cylinder(cup,'#e6ddc9',0,.08,0,.043,.012,.043);
      }
    }
    return skinClothing(finish(base),paint);
  }
  function poseStreet(j,role,t,action,variant){
    const walking=action==='walk'||action==='stroll',pedal=role==='cyclist'&&['ride','cycle','pedal'].includes(action);
    const serve=role==='barista'&&['serve','film','wave'].includes(action),swing=Math.sin(t*5.25+variant);
    const reach=serve?(1-Math.cos(t*2.35+variant))*.5:0;
    j.hips.position.y=pedal?.99:walking?.895+.017*Math.abs(Math.cos(t*5.25+variant)):.92;
    j.hips.rotation.y=walking?.060*swing:0;
    j.body.rotation.set(pedal?-.41:serve?-.110*reach:walking?-.04:0,walking?-.100*swing:serve?.13*reach:0,0);
    j.head.rotation.x=pedal?.30:serve?-.075*reach:0;
    j.head.rotation.y=action==='look'?.65*Math.sin(t*.83+variant):0;
    for(const k of [-1,1]){
      const s=k<0?'L':'R',step=swing*k,phase=t*5.3+variant+(k<0?Math.PI:0);
      j['leg'+s].rotation.x=pedal?.78+.43*Math.sin(phase):walking?.45*step:0;
      j['knee'+s].rotation.x=pedal?-1.27+.70*Math.cos(phase):walking?-.23-.20*Math.cos(phase):-.045;
      j['ankle'+s].rotation.x=pedal?.31:walking?.10*Math.max(0,-step):0;
      const bagSide=k===1&&role==='shopper',cupSide=k===1&&role==='barista';
      j['arm'+s].rotation.set(pedal?1.00:cupSide?.43+.51*reach:bagSide?.04-.09*step:walking?.30*-step:.025,0,k*(pedal?.075:bagSide?.20:.09));
      j['elbow'+s].rotation.x=pedal?.57:cupSide?.92-.59*reach:bagSide?.11:.13;
    }
    // Pivot the hand-held objects independently, so the cup stays upright and the bag swings.
    const carried=j.takeawayCup||j.paperBag;
    if(carried)carried.rotation.set(-j.body.rotation.x-j.armR.rotation.x-j.elbowR.rotation.x+(walking?.065*swing:0),0,-j.armR.rotation.z);
  }
  const commuterRoles=new Set(['passenger','metro','stationPassenger','stationShopper','stationPhone','stationWorker']);
  const commuterWardrobes=[
    {coat:'#34424b',shade:'#475762',pants:'#666871',shoe:'#3e3938',hair:'#554237',skin:'#bd8e74',accent:'#aa785c'},
    {coat:'#988574',shade:'#af9a83',pants:'#434747',shoe:'#493c39',hair:'#49382f',skin:'#dbaf94',accent:'#786773'},
    {coat:'#535e50',shade:'#647260',pants:'#354758',shoe:'#515252',hair:'#393234',skin:'#c49c83',accent:'#696573'}
  ];
  function commuterPerson(role,variant){
    const v=variant%3,staff=role==='metro'||role==='stationWorker',p=commuterWardrobes[v];
    const shopping=role==='stationShopper',phone=role==='stationPhone'||(!staff&&!shopping&&v===0);
    const tote=!staff&&!phone&&(shopping||v===1),longCoat=!staff&&(shopping||v===1);
    const coat=staff?'#303b49':p.coat,trim=staff?'#495463':p.shade;
    const base=group(null,'commuter'),hips=group(base,'hips',0,.91,0),body=group(hips,'body',0,.036,0);
    const head=group(body,'head',0,.535,-.018),width=v===1&&!staff?.94:1.04;
    const detail=(node,col,x,y,z,w,h,d,rx=0)=>primitive(node,simpler,col,x,y,z,w,h,d,rx);
    const hem=longCoat?[[-.258,.247,.192,.002],[-.213,.242,.190,.001],[-.09,.222,.168,.002]]:
      [[-.100,.184*width,.124],[-.071,.198*width,.138]];
    cloth(body,coat,[...hem,[.026,.196*width,.131],[.116,.195*width,.136],
      [.247,.212*width,.143,-.005],[.372,.218*width,.130,-.009],[.442,.196*width,.114],
      [.488,.120,.087],[.495,.078,.073]],14);
    if(staff){
      cloth(body,'#afb94f',[[.064,.216,.150],[.095,.223,.155],[.197,.228,.158],
        [.328,.242,.158,-.008],[.419,.230,.137],[.446,.201,.123]],14);
      cloth(body,'#cbd2ad',[[.148,.233,.162],[.172,.233,.163]],14);
      for(const k of [-1,1]){
        stitch(body,'#d7dcbd',[[k*.126,.16,-.136],[k*.159,.33,-.135],[k*.126,.433,-.103]],.012);
        stitch(body,'#d7dcbd',[[k*.128,.17,.140],[k*.148,.34,.126],[k*.119,.439,.101]],.014);
      }
      box(body,'#34414a',-.115,.316,-.149,.055,.091,.029,-.10);
      rod(body,'#38434a',[-.127,.349,-.144],[-.130,.398,-.131],.005);
      box(body,'#c7c7b9',.092,.295,-.156,.047,.061,.006);
    }else{
      stitch(body,trim,[[0,.437,-.103],[0,.32,-.154],[0,.10,-.145],[0,-.063,-.139]],.0040);
      for(const k of [-1,1])stitch(body,trim,[[k*.151,.144,-.088],[k*.119,.068,-.126]],.007);
      if(longCoat){
        cloth(body,p.accent,[[.411,.126,.112],[.458,.140,.116],[.501,.106,.099]],12);
        stitch(body,p.accent,[[.076,.447,-.083],[.070,.358,-.137],[.084,.218,-.141]],.026);
        for(const y of [.29,.17,.055])detail(body,'#574e48',.019,y,-.145,.009,.009,.004);
      }else if(v===0){
        // The quilting follows the torso in narrow raised bands.
        for(const [y,rx,rz] of [[.11,.207,.142],[.224,.226,.155],[.324,.230,.153]])
          fold(body,trim,y,rx,rz,.06,3.04,.008,.0015,.002);
        cloth(body,coat,[[.415,.161,.136,.019],[.45,.160,.130,.016],[.495,.107,.099,.009]],12);
      }else{
        oval(body,'#3b3a43',0,.238,.130,.139,.205,.082,-.08);
        box(body,'#5c5260',0,.168,.198,.170,.111,.032,-.09);
        for(const k of [-1,1])stitch(body,'#4d4651',[[k*.110,.411,.086],[k*.149,.446,.013],[k*.167,.339,-.105],[k*.132,.069,-.119]],.014);
      }
    }
    cylinder(body,p.skin,0,.501,-.006,.055,.114,.054);
    cloth(head,p.skin,[[.004,.052,.061,-.024],[.032,.081,.083,-.021],[.079,.096,.095,-.014],
      [.138,.106,.101],[.185,.106,.096],[.231,.091,.084],[.257,.058,.056]],14);
    detail(head,p.skin,0,.119,-.099,.015,.037,.019,-.14);
    detail(head,p.skin,0,.093,-.117,.021,.015,.016);
    stitch(head,'#915f58',[[-.026,.058,-.104],[-.011,.056,-.113],[.005,.057,-.117],[.026,.059,-.106]],.0033);
    detail(head,v===1?'#bd8376':'#b98374',0,.052,-.110,.019,.004,.004);
    for(const k of [-1,1]){
      detail(head,p.skin,k*.103,.115,0,.018,.033,.019);
      stitch(head,p.hair,[[k*.024,.151,-.099],[k*.045,.154,-.095],[k*.063,.150,-.087]],.0037);
      detail(head,'#c4b8aa',k*.045,.136,-.096,.016,.006,.006);
      detail(head,'#4b403b',k*.045,.136,-.102,.006,.005,.002);
    }
    if(staff){
      oval(head,'#303a47',0,.212,.005,.116,.061,.112);
      oval(head,'#28323f',0,.192,-.084,.084,.012,.074,-.07);
    }else if(v===0){
      oval(head,p.accent,0,.213,.012,.118,.089,.111,-.07);
      cloth(head,'#936d55',[[.166,.117,.11],[.196,.118,.109],[.204,.116,.108]],14);
    }else{
      oval(head,p.hair,0,.202,.013,.112,.082,.107,-.09);
      oval(head,p.hair,0,.148,.070,.104,.073,.065);
      if(v===1)oval(head,p.hair,0,.154,.116,.060,.057,.048);
      for(const k of [-1,1])oval(head,p.hair,k*.087,.163,.006,.022,.058,.062,-.14);
    }
    for(const k of [-1,1]){
      const suffix=k<0?'L':'R';
      const arm=group(body,'arm'+suffix,k*.205*width,.396,0),elbow=group(arm,'elbow'+suffix,k*.021,-.258,.003);
      cloth(arm,coat,[[-.274,.064,.067,.006,k*.022],[-.188,.078,.081,.006,k*.013],[-.09,.080,.084],
        [.006,.074,.081],[.048,.043,.049,0,-k*.016]],10);
      cloth(elbow,coat,[[-.204,.052,.057],[-.165,.064,.065,.003],[-.089,.066,.071],
        [-.015,.068,.071],[.024,.047,.050]],10);
      cylinder(elbow,trim,0,-.187,0,.055,.028,.054);
      const hand=group(elbow,'palm'+suffix,0,-.214,-.004);
      oval(hand,p.skin,0,-.025,-.004,.033,.044,.022,-.09);
      detail(hand,p.skin,-k*.026,-.019,-.017,.012,.026,.012,-.30);
      for(let f=0;f<3;f++)detail(hand,p.skin,k*(-.016+f*.016),-.061+(f===2?.007:0),-.004,.009,.023,.012);
      if(k===1&&phone){
        const mobile=group(elbow,'phone',-.010,-.246,-.022);
        box(mobile,'#292d31',0,.015,-.015,.066,.129,.011,-.18,0,.02);
        box(mobile,'#829b9a',0,.017,-.008,.057,.109,.002,-.18,0,.02);
        oval(mobile,'#4d5255',-.020,.060,-.029,.006,.006,.002);
      }
      if(k===1&&tote){
        const bag=group(elbow,'commuterBag',.013,-.241,-.012);
        for(const z of [-.044,.044])stitch(bag,'#69584c',[[-.082,-.112,z],[-.053,-.017,z],[.026,0,z],[.070,-.110,z]],.008);
        cloth(bag,shopping?'#ab8968':'#74554a',[[-.363,.143,.066,.006],[-.330,.151,.078],
          [-.155,.145,.074],[-.102,.125,.061]],12);
        stitch(bag,shopping?'#8a6e53':'#63493e',[[-.115,-.119,-.046],[0,-.112,-.067],[.119,-.119,-.042]],.004);
      }
      const leg=group(hips,'leg'+suffix,k*.090,-.009,0),knee=group(leg,'knee'+suffix,k*.008,-.400,0),ankle=group(knee,'ankle'+suffix,0,-.399,0);
      const upperLeg=longCoat?[[-.211,.082,.080],[-.148,.063,.065]]:
        [[-.211,.092,.100],[-.091,.102,.107],[.033,.095,.098]];
      cloth(leg,p.pants,[[-.417,.072,.077,.003,k*.009],[-.336,.081,.086],...upperLeg],10);
      cloth(knee,p.pants,[[-.395,.064,.069,.004],[-.357,.071,.074,.004],[-.251,.076,.084,.011],[-.08,.084,.084],[.019,.071,.076]],10);
      oval(ankle,'#858076',0,-.071,-.042,.075,.025,.134);
      oval(ankle,staff?'#333941':p.shoe,0,-.042,-.043,.075,.049,.133,-.04);
    }
    return skinClothing(finish(base),textileMaterial());
  }
  function poseCommuter(g,t,action,direction){
    const j=g.userData.joints,v=g.userData.variant%3;
    const staff=g.userData.role==='metro'||g.userData.role==='stationWorker';
    const walk=action==='walk'||action==='stroll',looking=action==='look';
    const st=g.userData.commuterPose||(g.userData.commuterPose={time:t,walk:0,warn:0,side:-1});
    const elapsed=t-st.time;
    const blend=elapsed<0||elapsed>.65?1:1-Math.exp(-Math.max(.001,elapsed)*12);
    st.time=t;st.walk+=((walk?1:0)-st.walk)*blend;st.warn+=((action==='warn'?1:0)-st.warn)*blend;
    if(action==='warn')st.side=direction<0?1:-1; // facing the approaching player, local X is reversed
    const w=st.walk, warn=st.warn;
    const phase=t*(5.2+v*.17)+v*2.15,step=Math.sin(phase),breath=Math.sin(t*1.52+v);
    const shift=Math.sin(t*.76+v*1.91), glancing=Math.sin(t*.88+v*2.7);
    const phone=j.phone?Math.max(0,Math.min(1,(glancing+.7)*1.5))*(1-warn):0;
    const look=looking?.46*Math.sin(t*.62+v):.12*Math.sin(t*.51+v);
    const bias=(v===1?-.7:.7)*(1-w)+Math.sin(t*.51+v)*.24;
    j.hips.position.set(.021*bias*(1-w)+.015*w*step,.91+.009*w*Math.cos(2*phase)-.012*warn,0);
    j.hips.rotation.set(.013, .053*w*step-.065*warn*st.side,.039*bias*(1-w)+.021*w*step);
    j.body.rotation.set(-.018-.049*w-.046*phone+breath*.009,
      -.085*w*step+.059*shift*(1-w)+warn*st.side*.21,-.032*bias+.009*w*step);
    j.head.rotation.set(.042-.32*phone+.017*breath,-.24*phone+.70*look*(1-phone)-warn*st.side*.39,
      (j.commuterBag?.025:-.015)*(1-w)+.012*shift);
    for(const k of [-1,1]){
      const s=k<0?'L':'R',a=phase+(k<0?PI:0),sine=Math.sin(a),cos=Math.cos(a);
      const freeLeg=k*bias<0?1:0;
      j['leg'+s].rotation.set(w*(.43*sine+.035)+(1-w)*(.036+.056*freeLeg)+warn*.055*(k===st.side?1:-1),0,-k*.022);
      j['knee'+s].rotation.set(-w*(.09+.54*Math.max(0,cos)+.07*Math.max(0,-sine))-(1-w)*(.065+.087*freeLeg),0,0);
      j['ankle'+s].rotation.set(w*(.12*cos+.065*Math.max(0,-sine))+.042*(1-w),0,k*.018);
      const read=k===1?phone:0,carry=k===1&&j.commuterBag,signal=k===st.side?warn:0;
      const swing=-.32*w*sine*(carry?.28:1);
      j['arm'+s].rotation.set(.045+swing*(1-read)+.41*read+.69*signal,
        -k*.065-k*.25*read, k*((carry?.175:.063)+1.03*signal)-k*.18*read);
      j['elbow'+s].rotation.set((carry?.105:.16)+.10*w*(1-sine)+1.32*read+.34*signal,
        k*.18*signal,-k*.06-k*.38*read);
      j['palm'+s].rotation.set(.08-.25*read+.80*signal,k*(.17+.55*signal),-k*.12*signal);
    }
    if(j.commuterBag)j.commuterBag.rotation.set(-j.body.rotation.x-j.armR.rotation.x-j.elbowR.rotation.x+.096*w*Math.cos(phase-.49),
      .026*shift,-j.armR.rotation.z*.80);
    if(j.phone)j.phone.rotation.set(-.63*phone+.09*Math.sin(t*2.2)*phone,0,.08*phone);
  }
  const lowRoles=new Set(['crowd','clubber','worker','guard','resident','crowdFilm','pedestrian']);
  function cloneRig(template){
    const g=template.children.some(n=>n.isSkinnedMesh)?T.cloneSkeleton(template):template.clone(true);
    const joints={};g.traverse(n=>{if(n.name)joints[n.name]=n;});g.userData.joints=joints;
    return g;
  }
  let officerAsset=null,officerFailure=null;
  const pendingOfficers=new Set();
  function mountOfficer(holder){
    if(!officerAsset)return;
    const model=T.cloneSkeleton(officerAsset.scene);
    model.name='officerGLB';model.scale.setScalar(1.87/.9802247);
    model.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=true;}});
    const mixer=new T.AnimationMixer(model), clip=officerAsset.animations.find(c=>c.name==='run')||officerAsset.animations[0];
    const action=mixer.clipAction(clip);action.play();
    for(const child of holder.children.slice())holder.remove(child);
    holder.add(model);holder.userData.officer={model,mixer,action,duration:clip.duration};delete holder.userData.joints;
    pendingOfficers.delete(holder);
  }
  const ready=new Promise(resolve=>{
    if(!window.KGOfficerGLB||!T.GLTFLoader||!T.cloneSkeleton){officerFailure='Missing police data or GLTF support';resolve(false);return;}
    window.KGModelBytes('KGOfficerGLB').then(bytes=>new T.GLTFLoader().parseAsync(bytes.buffer,'')).then(bundle=>{
      officerAsset=bundle;for(const holder of [...pendingOfficers])mountOfficer(holder);resolve(true);
    },error=>{officerFailure=String(error);console.error('Не удалось загрузить модель полицейского',error);resolve(false);});
  });
  function person(role='pedestrian',variant=0){
    variant=Number.isFinite(variant)?Math.abs(Math.floor(variant))%6:0;
    const key=role+'/'+variant;let result;
    if(role==='police'&&officerAsset){result=group(null,'officer');mountOfficer(result);}
    else {
      if(!characters.has(key))characters.set(key,commuterRoles.has(role)?commuterPerson(role,variant):streetRoles.has(role)?streetPerson(role,variant):lowRoles.has(role)?crowdCharacter(role,variant):riggedCharacter(role,variant));
      result=cloneRig(characters.get(key));if(role==='police')pendingOfficers.add(result);
    }
    if(commuterRoles.has(role))result.scale.set(variant%3===1?.96:1,variant%3===0?1.035:variant%3===1?.97:1.01,1);
    result.traverse(o=>{if(o.isMesh&&!o.material?.transparent){o.castShadow=true;o.receiveShadow=true;}});
    result.userData.role=role;result.userData.variant=variant;return result;
  }
  function pose(g,t,action='idle',amount=1){
    if(!g||!g.userData)return;
    if(!Number.isFinite(t))t=0;
    const officer=g.userData.officer, variant=g.userData.variant||0;
    if(officer){
      const phase=t*(action==='walk'?.57:1.55)+variant*.37;
      // Arrest pose holds a later reaching stride while the gameplay controller closes the gap.
      officer.mixer.setTime((action==='catch'?Math.min(.33,Math.max(0,amount)*.33):phase%officer.duration));
      return;
    }
    const j=g.userData.joints;if(!j)return;
    if(commuterRoles.has(g.userData.role)){poseCommuter(g,t,action,amount);return;}
    if(streetRoles.has(g.userData.role)){poseStreet(j,g.userData.role,t,action,variant);return;}
    const phase=t*(action==='walk'?5.0:10.8)+variant*.81, s=Math.sin(phase),c=Math.cos(phase);
    const sway=Math.sin(t*2.1+variant), wave=action==='wave'||action==='warn', film=action==='film';
    if(j.gesture){
      j.torso.rotation.set(.016*sway,action==='look'?.62*Math.sin(t*.85+variant):.037*sway,0);
      j.gesture.rotation.set(film?1.95:wave?2.45+.16*Math.sin(t*6):.061*sway,film?-.34:0,wave?-.30+.18*Math.sin(t*7):film?.26:.03);
      return;
    }
    const run=action==='run'||action==='walk'||action==='catch',slide=action==='slide',jump=action==='jump',caught=action==='caught';
    const pace=action==='walk'?.42:1;
    j.hips.position.set(0,.92+(run?-.043+.051*Math.abs(c)*pace:slide?-.55:jump?-.08:caught?-.62:sway*.009),0);
    j.hips.rotation.set(0,run?s*.105*pace:0,run?.032*s*pace:0);
    j.body.rotation.set(run?-.20*pace:slide?.44:jump?-.31:caught?-1.05:0,run?-s*.2*pace:0,slide?.12:caught?.30:0);
    j.head.rotation.set(run?.15*pace:slide?-.32:jump?.12:caught?.77:0,action==='look'?.66*sway:0,run?-.024*s:0);
    if(j.pack)j.pack.rotation.x=run?.045*Math.sin(phase*2):0;
    for(const side of [-1,1]){
      const k=side<0?'L':'R',step=s*side;
      // A positive hip angle lifts the knee forwards; flexion folds the lower leg towards +Z.
      j['leg'+k].rotation.set(run?step*.85*pace+.11:jump?(side<0?.98:.32):slide?(side<0?1.25:.22):caught?.91:0,0,run?-side*.039:0);
      j['knee'+k].rotation.set(run?-Math.max(.09,.43+.70*Math.cos(phase+(side<0?PI:0)))*pace:jump?(side<0?-.95:-1.38):slide?(side<0?-.24:-1.79):caught?-1.55:0,0,0);
      j['ankle'+k].rotation.set(run?.20*Math.max(0,-step)*pace:0,0,0);
      j['arm'+k].rotation.set(run?-step*.72*pace-.09:jump?(side<0?.93:-.66):slide?(side<0?.42:-.65):caught?.97:wave&&side===1?2.55:film&&side===1?1.1:.04*sway,0,side*(run?.14:wave?.24+.13*sway:.082));
      j['elbow'+k].rotation.set(run?1.1*pace+.23*step:jump?.94:slide?.8:caught?1.04:film&&side===1?1.34:.1,0,0);
    }
  }
  function curvedPanel(n,c,x,y,z,w,h,d){
    const corners=[[-.43,-.50],[.43,-.50],[.50,-.40],[.50,.38],[.43,.50],[-.43,.50],[-.50,.38],[-.50,-.40]];
    const shape=new T.Shape();corners.forEach(([a,b],i)=>{if(!i)shape.moveTo(a*w,b*h);else shape.lineTo(a*w,b*h);});shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,steps:1});
    primitive(n,g,c,x,y,z-d/2,1,1,1);
  }
  function wheel(n,x,z,y=.54,r=.47){
    const sign=Math.sign(x);
    cylinder(n,'#27262b',x,y,z,r,.165,r,0,PI/2);cylinder(n,'#535358',x+sign*.089,y,z,r*.58,.020,r*.58,0,PI/2);
    cylinder(n,'#37373d',x+sign*.105,y,z,r*.29,.028,r*.29,0,PI/2);
    for(let i=0;i<6;i++)cylinder(n,'#8e8b88',x+sign*.11,y+Math.cos(i*PI/3)*r*.389,z+Math.sin(i*PI/3)*r*.389,.024,.021,.024,0,PI/2);
  }
  // Both the parked van and pooled roof obstacles clone the same GPU buffers.
  const busGeometry=new T.BufferGeometry();
  const busMaterial=new T.MeshStandardMaterial();
  const busReady=new Promise((resolve,reject)=>{
    if(!window.KGBusGLB){reject(new Error('Отсутствует модель ПАЗика'));return;}
    window.KGModelBytes('KGBusGLB').then(bytes=>new T.GLTFLoader().parseAsync(bytes.buffer,'')).then(bundle=>{
      const source=bundle.scene.getObjectByName('PAZ_Police_Bus');
      if(!source?.isMesh){reject(new Error('В файле ПАЗика отсутствует кузов'));return;}
      busGeometry.copy(source.geometry);busGeometry.computeBoundingSphere();
      busMaterial.copy(source.material);
      if(busMaterial.map)busMaterial.map.anisotropy=4;
      busMaterial.needsUpdate=true;
      resolve(true);
    },reject);
  });
  busReady.catch(error=>console.error('Не удалось загрузить модель ПАЗика',error));
  function bus(node){
    const mesh=new T.Mesh(busGeometry,busMaterial);
    mesh.name='PAZ_Police_Bus';node.add(mesh);
  }
  function rampTimber() {
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=1024;
    const c=canvas.getContext('2d'),im=c.createImageData(256,1024),pixels=im.data;
    let seed=34181;
    const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const grain=Array.from({length:270},()=>noise());
    for(let y=0;y<1024;y++)for(let x=0;x<256;x++){
      const drift=4.5*Math.sin(y*.004+.6*Math.sin(x*.021))+2*Math.sin(y*.011+x*.019);
      const streak=grain[7+Math.floor(x+drift)], scuff=2.7*Math.sin(x*.091-y*.002);
      const v=138+25*(streak-.5)+9*(noise()-.5)+scuff;
      const i=4*(y*256+x);pixels[i]=v+13;pixels[i+1]=v+2;pixels[i+2]=v-12;pixels[i+3]=255;
    }
    c.putImageData(im,0,0);
    for(let i=0;i<6;i++){
      const x=noise()*256,y=noise()*1024;
      for(let j=1;j<5;j++){
        c.strokeStyle='rgba(68,53,39,'+(.065+(4-j)*.018)+')';
        c.beginPath();c.ellipse(x,y,1.3*j,6*j+3,-.05,0,PI*2);c.stroke();
      }
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
    return new T.MeshStandardMaterial({map,vertexColors:true,roughness:.92});
  }
  function pavementRamp(n,deck) {
    const {length,width,landing}=deck, crest=length-landing;
    const z=d=>length/2-d, y=d=>deck.rampHeight(d);
    const steel=new T.MeshStandardMaterial({vertexColors:true,metalness:.27,roughness:.68});
    const edge='#84908f',shadowSteel='#596361',bright='#abb1a9';
    const panel=(col,x,a,b,w,h,under,mat=steel)=>{
      const rise=y(b)-y(a),angle=Math.atan2(rise,b-a);
      box(n,col,x,(y(a)+y(b))/2-under,z((a+b)/2),w,h,Math.hypot(b-a,rise),angle,0,0,mat);
    };
    const tubeLine=(color,a,b,r)=>rod(n,color,a,b,r,steel);
    // Scaffold planks sit on transverse bearers. Separate boards leave an
    // actual narrow joint and stagger their butt joints over the bearers.
    const pos=[],uv=[],col=[],idx=[],tints=['#f1e7d6','#ddd2bb','#eae1d2','#ddd6c9','#efe2c9','#e5dac7'];
    const plankWidth=(width-.075)/6;
    for(let i=0;i<6;i++){
      const cx=-width/2+.0375+plankWidth*(i+.5),split=i%2?3.29:2.24,tint=shade(tints[i]);
      for(const [a,b] of [[.205,split-.008],[split+.008,crest-.006]]){
        const half=(plankWidth-.006)/2,k=pos.length/3,offset=(i*.382+a*.131)%1;
        panel('#8c7c67',cx,a,b,2*half,.041,.023,paint);
        for(const [x,d] of [[cx-half,a],[cx+half,a],[cx+half,b],[cx-half,b]]){
          pos.push(x,y(d)+.002,z(d));uv.push(x===cx-half?offset:offset+.79,i*.303+d/2.57);
          col.push(tint.r,tint.g,tint.b);
        }
        idx.push(k,k+1,k+2,k,k+2,k+3);
      }
    }
    const wood=new T.BufferGeometry();
    wood.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    wood.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    wood.setAttribute('color',new T.Float32BufferAttribute(col,3));wood.setIndex(idx);wood.computeVertexNormals();
    n.add(new T.Mesh(wood,rampTimber()));
    panel('#9b9d92',0,.01,.205,width-.026,.023,.009);
    panel(edge,0,crest,length,width-.026,.034,.015);
    // An embossed transition plate and rubber bearing pads seat the lip on
    // the curved roof. The last ground trestle stands clear of the bumper.
    for(let row=0;row<5;row++)for(let k=-5;k<=5;k++){
      box(n,bright,k*.123+row%2*.035,y(crest)+.004,z(crest+.065+row*.12),.048,.008,.013,0,(k+row)%2?.62:-.62,0,steel);
    }
    for(const side of [-1,1]){
      const x=side*(width/2-.022);
      panel(edge,x,.20,crest,.046,.115,.072);
      panel(edge,x,.20,crest,.074,.020,.023);
      panel(shadowSteel,x,crest,length,.047,.061,.044);
      box(n,'#474b46',side*.56,y(length)-.047,z(length-.052),.15,.050,.111);
      for(const d of [crest+.035,length-.067])
        cylinder(n,'#69716e',side*.54,y(d)+.005,z(d),.013,.009,.013,0,0,steel);
    }
    for(const d of [.39,.99,1.61,2.24,2.83,3.29,3.97,4.62,5.25,5.93,6.41]){
      panel(shadowSteel,0,d-.031,d+.031,width-.07,.072,.089);
      // Low traction battens are screwed through, rather than floating over the deck.
      if(d<crest-.18){
        panel('#92816a',0,d-.020,d+.020,width-.12,.022,-.009,paint);
        for(const side of [-1,1])cylinder(n,'#60605a',side*.54,y(d)+.019,z(d),.009,.006,.009,0,0,steel);
      }
    }
    const stands=[1.49,3.29,4.83,6.42];
    for(const [i,d] of stands.entries()){
      const top=y(d)-.099;
      for(const side of [-1,1]){
        const x=side*(width/2-.072),foot=side*(width/2+.028);
        box(n,'#5d655f',foot,.034,z(d),.195,.044,.27,0,0,0,steel);
        tubeLine(edge,[foot,.05,z(d)],[x,top,z(d)],.034);
        tubeLine(bright,[foot,.065,z(d)],[foot+(x-foot)*.35,top*.34,z(d)],.042);
        if(i>0){
          const prev=stands[i-1];
          tubeLine(shadowSteel,[side*(width/2-.063),.19,z(prev)],[x,top-.10,z(d)],.019);
          tubeLine(edge,[x,y(prev)-.19,z(prev)],[side*(width/2-.063),.19,z(d)],.016);
        }
      }
      tubeLine(shadowSteel,[-.72,top-.047,z(d)],[.72,top-.047,z(d)],.029);
      tubeLine(edge,[-.71,.19,z(d)],[.71,top-.19,z(d)],.019);
    }
    // Removable, socket-mounted rails on the elevated portion.
    for(const side of [-1,1]){
      const x=side*(width/2-.015),first=side<0?2.24:3.29,last=6.55;
      const h=.83,posts=side<0?[first,4.40,last]:[first,4.91,last];
      for(const d of posts){
        tubeLine(edge,[x,y(d)-.057,z(d)],[x,y(d)+h,z(d)],.022);
        tubeLine(shadowSteel,[x,y(d)-.043,z(d)],[x,y(d)+.097,z(d)],.032);
      }
      tubeLine(bright,[x,y(first)+h,z(first)],[x,y(last)+h,z(last)],.025);
      tubeLine(edge,[x,y(first)+.40,z(first)],[x,y(last)+.40,z(last)],.016);
    }
  }
  function fence(n) {
    for(const k of [-1,1]){
      box(n,'#4e5864',k*.965,.037,0,.17,.065,.51);
      rod(n,iron,[k*.967,.048,0],[k*.967,.946,0],.035);
      rod(n,'#9b9d9f',[k*.967,.946,0],[k*.878,1.036,0],.035);
    }
    rod(n,'#a9acae',[-.88,1.036,0],[.88,1.036,0],.036);
    rod(n,'#787f88',[-.968,.22,0],[.968,.22,0],.027);
    for(let i=-4;i<=4;i++)rod(n,'#92969b',[i*.189,.22,0],[i*.189,1.03,0],.019);
  }
  function reflectiveBarricadeSheet(){
    const canvas=document.createElement('canvas');canvas.width=960;canvas.height=148;
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(canvas.width,canvas.height);
    let seed=8129;
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    // Grime accumulates on the lower hem and in streaks below the four bolts.
    const runs=[42,59,96,358,557,724,884,918].map(x=>[x,2+random()*5,10+random()*37]);
    for(let y=0;y<148;y++)for(let x=0;x<960;x++){
      const i=(y*960+x)*4;
      const red=((x+y*.96+57)%242)<116 && x>31 && x<928;
      const color=red?[167,48,35]:[218,215,197];
      let dirt=6*Math.sin(x*.022+y*.014)+2.5*Math.sin(x*.041-y*.058);
      dirt+=Math.max(0,y-110)*(.48+.25*Math.sin(x*.04));
      for(const [cx,w,length] of runs){
        const from=red?23:18,dy=y-from;
        const dx=(x-cx)/w;
        if(dy>0&&dy<length&&Math.abs(dx)<3)dirt+=24*Math.exp(-dx*dx)*(1-dy/length);
      }
      const tone=(random()-.5)*12-dirt;
      for(let c=0;c<3;c++)image.data[i+c]=color[c]+tone;
      image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
    // Short, shallow scratches expose the aluminium mostly near the ends.
    for(let i=0;i<145;i++){
      const end=i%3!==0,x=end?(i%2?1-random()**3:random()**3)*960:random()*960;
      const y=random()*148,span=1+random()**3*16;
      ctx.strokeStyle=i%4?'rgba(147,142,125,.52)':'rgba(79,75,63,.48)';
      ctx.lineWidth=.5+random();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+span,y+span*(random()-.5)*.8);ctx.stroke();
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    return new T.MeshStandardMaterial({map,roughness:.48,metalness:.10,envMap:boostEnvironment(),
      envMapIntensity:.30,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.085});
  }
  function stationFoldingBarrier(n){
    const alloy=new T.MeshStandardMaterial({vertexColors:true,metalness:.69,roughness:.38,
      envMap:boostEnvironment(),envMapIntensity:.64});
    const width=1.88,bays=5,pitch=width/bays,low=.23,high=.89;
    for(const side of [-1,1]){
      const x=side*width/2;
      // Ballasted cross-feet, swivel forks and the guide slot for the sliding pivot.
      box(n,'#78807e',x,.128,0,.112,.072,.426,0,0,0,alloy);
      for(const z of [-.155,.155]){
        cylinder(n,'#323431',x,.058,z,.055,.061,.055,0,PI/2);
        for(const k of [-1,1])box(n,'#a4a8a2',x+k*.037,.088,z,.009,.071,.047,0,0,0,alloy);
      }
      box(n,'#abb1ac',x,.567,0,.076,.82,.086,0,0,0,alloy);
      box(n,'#535857',x,.335,.045,.016,.275,.005,0,0,0,alloy);
      for(const y of [.65,.78])box(n,'#aa3530',x,y,.046,.069,.069,.004);
      // A bent tube handle has a visible opening and two welded attachment points.
      for(const post of [-1,1])rod(n,'#b4b8af',[x,.94,post*.032],[x,1.04,post*.065],.015,alloy);
      rod(n,'#727a77',[x,1.04,-.065],[x,1.04,.065],.017,alloy);
    }
    function pivot(x,y,z){
      cylinder(n,'#444948',x,y,z,.035,.012,.035,PI/2,0,alloy);
      cylinder(n,'#c4c7bd',x,y,z+.009,.023,.013,.023,PI/2,0,alloy);
      box(n,'#5d6360',x,y,z+.017,.021,.004,.002,0,0,-.55);
    }
    for(let i=0;i<bays;i++){
      const x=-width/2+(i+.5)*pitch;
      for(const rise of [-1,1]){
        const z=rise>0?.051:.015,angle=-rise*Math.atan2(pitch,high-low);
        const mid=(low+high)/2,length=Math.hypot(pitch,high-low);
        box(n,rise>0?'#d1d1c5':'#919997',x,mid,z,.069,length+.032,.018,0,0,angle,alloy);
        // Reflective red bands are inset from the exposed rolled edges.
        for(const along of [-.25,.25]){
          box(n,'#ae3837',x-Math.sin(angle)*along,mid+Math.cos(angle)*along,z+.010,
            .058,.145,.003,0,0,angle);
        }
      }
      pivot(x,(low+high)/2,.070);
    }
    for(let i=0;i<=bays;i++)for(const y of [low,high])pivot(-width/2+i*pitch,y,.068);
  }
  function portableBarricade(n){
    const galvanized=new T.MeshStandardMaterial({vertexColors:true,metalness:.57,roughness:.46,
      envMap:boostEnvironment(),envMapIntensity:.57});
    const rubber=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:.01});
    const head=1.266,headX=.905;
    for(const side of [-1,1]){
      const x=side*headX,yaw=side*.49;
      // Cast rubber feet have lipped, tapered ends and sockets for the removable trestles.
      const foot=new T.Shape();
      foot.moveTo(-.112,-.229);foot.lineTo(-.084,-.254);foot.lineTo(.084,-.254);
      foot.lineTo(.112,-.229);foot.lineTo(.112,.229);foot.lineTo(.084,.254);
      foot.lineTo(-.084,.254);foot.lineTo(-.112,.229);foot.closePath();
      const block=new T.ExtrudeGeometry(foot,{depth:.054,bevelEnabled:true,bevelSize:.014,bevelThickness:.014,bevelSegments:1});
      block.rotateX(-PI/2);block.rotateY(yaw);
      primitive(n,block,'#393b38',x,.014,0,1,1,1,0,0,0,rubber);
      box(n,'#64655e',x,.095,0,.139,.043,.40,0,yaw,0,galvanized);
      // The folding legs spread both sideways and fore-and-aft. A pinned link locks the trestle open.
      const near=[x+side*.135,.101,.181],far=[x-side*.132,.101,-.203],pivot=[x,.943,-.027];
      for(const [footPoint,col] of [[far,'#7c857d'],[near,'#aeb2a6']]){
        rod(n,col,footPoint,pivot,.042,galvanized);
        box(n,'#636961',footPoint[0],.118,footPoint[2],.109,.065,.09,0,yaw,0,galvanized);
      }
      rod(n,'#986344',[x+side*.111,.251,.144],[x+side*.079,.440,.097],.044,galvanized);
      rod(n,'#83877a',[x-side*.09,.368,-.15],[x+side*.077,.402,.109],.016,galvanized);
      box(n,'#939a8e',x,1.065,-.028,.081,.319,.08,0,0,0,galvanized);
      box(n,'#707a72',x,.943,-.026,.146,.114,.104,0,0,0,galvanized);
      cylinder(n,'#b3b0a1',x,.943,.037,.032,.024,.032,PI/2,0,galvanized);
      for(const y of [1.01,1.058])cylinder(n,'#494c44',x,y,.014,.009,.005,.009,PI/2,0,galvanized);
      box(n,'#727970',x,head,-.065,.122,.288,.035,0,0,0,galvanized);
    }
    // Folded flanges surround a separately applied sheet, with rolled rather than square corners.
    function sheetShape(width,height,r){
      const a=width/2,b=height/2,s=new T.Shape();
      s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
      s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
      s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);return s;
    }
    const tray=new T.ExtrudeGeometry(sheetShape(2.086,.352,.037),
      {depth:.059,bevelEnabled:true,bevelSize:.005,bevelThickness:.005,bevelSegments:1,curveSegments:4});
    primitive(n,tray,'#abaea3',0,head,-.032,1,1,1,0,0,0,galvanized);
    const width=2.056,height=.323,film=new T.ShapeGeometry(sheetShape(width,height,.027),5);
    const p=film.getAttribute('position'),uv=film.getAttribute('uv');
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/width+.5,p.getY(i)/height+.5);
    const material=reflectiveBarricadeSheet();
    for(const side of [-1,1]){
      const face=new T.Mesh(film,material);face.rotation.y=side<0?PI:0;
      face.position.set(0,head,side<0?-.038:.033);n.add(face);
      for(const x of [-.957,.957]){
        const z=side<0?-.042:.039;
        cylinder(n,'#65665d',x,head,z,.049,.015,.049,PI/2,0,galvanized);
        cylinder(n,'#d7983d',x,head,z+side*.009,.038,.010,.038,PI/2,0,galvanized);
      }
      for(const x of [-.954,.954])for(const y of [head-.105,head+.103]){
        const z=side<0?-.040:.035;
        cylinder(n,'#827f72',x,y,z,.020,.006,.020,PI/2,0,galvanized);
        cylinder(n,'#c7c7b9',x,y,z+side*.005,.012,.010,.012,PI/2,0,galvanized);
      }
    }
  }
  function warningPanel(n,x,y,z,w,h,reverse=false){
    const sub=group(n,'panel',x,y,z);if(reverse)sub.rotation.y=PI;
    box(sub,'#d8cfc0',0,0,0,w,h,.032);
    // Clip diagonal stripes to the actual rectangular face.
    for(let offset=-w/2-h*.65;offset<w/2;offset+=.48){
      const bottom=Math.max(-w/2,offset), bottomEnd=Math.min(w/2,offset+.235);
      const points=[[offset,-h/2],[offset+.235,-h/2],[offset+.235+h*.65,h/2],[offset+h*.65,h/2]];
      let polygon=points;
      for(const [cut,inside] of [[-w/2,1],[w/2,-1]]){
        const clipped=[];
        for(let i=0;i<polygon.length;i++){
          const a=polygon[i],b=polygon[(i+1)%polygon.length],aIn=(a[0]-cut)*inside>=0,bIn=(b[0]-cut)*inside>=0;
          if(aIn)clipped.push(a);
          if(aIn!==bIn){const p=(cut-a[0])/(b[0]-a[0]);clipped.push([cut,a[1]+(b[1]-a[1])*p]);}
        }
        polygon=clipped;
      }
      if(polygon.length<3)continue;
      const geo=new T.BufferGeometry(),positions=polygon.flatMap(([px,py])=>[px,py,.018]);
      const indices=[];for(let i=1;i<polygon.length-1;i++)indices.push(0,i,i+1);
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();
      primitive(sub,geo,'#ab503c',0,0,0,1,1,1);
    }
  }
  function concreteRoadBlock(n){
    const art=window.KGRoadBlockArt,loader=new T.TextureLoader();
    const albedo=loader.load(art.concrete),normal=loader.load(art.relief),tape=loader.load(art.reflector);
    albedo.colorSpace=tape.colorSpace=T.SRGBColorSpace;
    albedo.anisotropy=normal.anisotropy=tape.anisotropy=4;
    const concrete=new T.MeshStandardMaterial({map:albedo,normalMap:normal,
      normalScale:new T.Vector2(.47,.47),vertexColors:true,roughness:.94});
    const pos=[],uv=[],colors=[],idx=[];
    function face(points,kind){
      const start=pos.length/3;
      for(const [x,y,z] of points){
        pos.push(x,y,z);
        if(kind==='front'||kind==='back'){
          const front=kind==='front',u=.5+(front?x:-x)/2.16;
          uv.push(u,1-((front?205:650)+(.755-y)*479)/1024);
        }else if(kind==='end'){
          uv.push(.72+z*.44,.88+y*.16);
        }else{
          uv.push(.5+x/2.16,.894+z*.24);
        }
        const toe=1-.12*Math.max(0,1-y/.17);
        colors.push(toe,toe,toe);
      }
      for(let j=1;j<points.length-1;j++)idx.push(start,start+j,start+j+1);
    }
    // A continuous Jersey casting. The fork apertures pass right through the toe.
    // The short rings at both ends break the sharp corners of the mould.
    const sections=[[-1.07,0],[-1.044,0],[-.721,0],[-.705,.065],[-.543,.065],[-.527,0],
      [-.234,0],[.273,0],[.538,0],[.553,.065],[.714,.065],[.729,0],[1.044,0],[1.07,0]];
    const rings=sections.map(([x,under])=>{
      const end=Math.abs(x)>1.05,cut=end?.021:0;
      const half=[[under+.002,.313],[under+.019,.330],[.115,.330],[.137,.321],
        [.328,.195],[.350,.180],[.724,.105],[.742,.098],[.755,.080]];
      const side=half.map(([y,z],i)=>[x,y-(i>5?cut*.63:0),z-cut]);
      return [...side,...side.slice().reverse().map(([sx,sy,sz])=>[sx,sy,-sz])];
    });
    for(let i=1;i<rings.length;i++)for(let j=0;j<18;j++){
      const k=(j+1)%18;
      const side=j<8?'front':j>8&&j<17?'back':'top';
      face([rings[i-1][j],rings[i][j],rings[i][k],rings[i-1][k]],side);
    }
    for(const [ring,reverse] of [[rings[0],false],[rings.at(-1),true]])for(let j=0;j<18;j++){
      const a=ring[j],b=ring[(j+1)%18];
      face([[a[0],.28,0],reverse?b:a,reverse?a:b],'end');
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();
    n.add(new T.Mesh(geo,concrete));

    // Screwed-on retroreflective sheeting follows the inclined upper face.
    // The exposed concrete between the two inserts stays visible at a distance.
    const w=.818,h=.264,r=.012,a=w/2,b=h/2,shape=new T.Shape();
    shape.moveTo(-a+r,-b);shape.lineTo(a-r,-b);shape.quadraticCurveTo(a,-b,a,-b+r);
    shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b);
    shape.lineTo(-a+r,b);shape.quadraticCurveTo(-a,b,-a,b-r);
    shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b);
    const insert=new T.ShapeGeometry(shape,3),verts=insert.attributes.position;
    for(let i=0;i<verts.count;i++)insert.attributes.uv.setXY(i,verts.getX(i)/w+.5,verts.getY(i)/h+.5);
    const reflector=new T.MeshStandardMaterial({map:tape,roughness:.40,metalness:.055});
    for(const side of [-1,1]){
      const mount=group(n,'reflectors');if(side<0)mount.rotation.y=PI;
      for(const x of [-.526,.526]){
        const mesh=new T.Mesh(insert,reflector);
        mesh.rotation.x=-Math.atan(.075/.374);mesh.position.set(x,.551,.144);
        mount.add(mesh);
      }
    }
    const ironwork=new T.MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.70});
    const loop=new T.TorusGeometry(.049,.009,7,18,PI);
    for(const x of [-.616,.616]){
      primitive(n,loop,'#675c4d',x,.753,0,1,1,1,0,0,0,ironwork);
      for(const foot of [-.049,.049])cylinder(n,'#635c51',x+foot,.754,0,.015,.007,.015,0,0,ironwork);
    }
  }
  let streetObstacleMaterials;
  function obstacleSurfaces(){
    if(streetObstacleMaterials)return streetObstacleMaterials;
    const images=window.KGStreetObstacleArt,loader=new T.TextureLoader();
    const surface=loader.load(images.surfaces),leaves=loader.load(images.plants);
    for(const tex of [surface,leaves]){tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;}
    const base={map:surface,vertexColors:true,side:T.DoubleSide};
    streetObstacleMaterials={
      matte:new T.MeshStandardMaterial({...base,roughness:.89}),
      steel:new T.MeshStandardMaterial({...base,roughness:.61,metalness:.37}),
      plants:new T.MeshStandardMaterial({map:leaves,vertexColors:true,alphaTest:.47,
        roughness:.84,side:T.DoubleSide})
    };
    return streetObstacleMaterials;
  }
  // Faces from the whole object share buffers. The atlas rectangles use top-left image coordinates.
  const streetRects={steel:[4,4,504,504],earth:[516,4,504,504],label:[4,826,504,184],
    reflector:[526,834,145,144],white:[992,990,24,24]};
  for(let i=0;i<4;i++)streetRects['board'+i]=[4,521+72*i,1016,64];
  const leafRects=[[5,5,243,103],[261,5,243,103],[5,125,243,125],[261,125,243,125],
    [8,270,218,222],[274,275,208,210]];
  function streetMesh(n,mat,size=1024){
    const pos=[],uv=[],col=[],idx=[];
    function point(p,rect,u,v,tint){
      const i=pos.length/3,c=shade(tint);
      pos.push(...p);uv.push((rect[0]+1+u*(rect[2]-2))/size,1-(rect[1]+1+v*(rect[3]-2))/size);
      col.push(c.r,c.g,c.b);return i;
    }
    function quad(points,rect,tint,cut=[0,0,1,1]){
      const [u,v,r,b]=cut,i=pos.length/3;
      point(points[0],rect,u,b,tint);point(points[1],rect,r,b,tint);
      point(points[2],rect,r,v,tint);point(points[3],rect,u,v,tint);
      idx.push(i,i+1,i+2,i,i+2,i+3);
    }
    function finishMesh(name){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);
      g.computeVertexNormals();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,mat);mesh.name=name;n.add(mesh);
    }
    return {point,quad,idx,finish:finishMesh};
  }
  function crate(n){
    const mats=obstacleSurfaces(),body=streetMesh(n,mats.matte),plants=streetMesh(n,mats.plants,512);
    const metal=streetMesh(n,mats.steel),woodTint=['#e6e3d9','#d6d3c7','#f2ebdd','#dad6ca'];
    const steel=streetRects.steel,whiteRect=streetRects.white;
    let seed=1277;
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    // Galvanised planting liner and raised skid feet let water drain below the treated timber.
    box(n,'#514c42',0,.315,0,1.763,.475,.824);
    for(const x of [-.635,.635])box(n,'#47423a',x,.04,0,.135,.08,.77);
    for(let i=0;i<4;i++)for(const side of [-1,1]){
      const lo=.083+i*.128,hi=lo+.12,w=.923,z=.466,rect=streetRects['board'+(i+(side<0?1:0))%4];
      const color=woodTint[(i+(side>0?2:0))%4];
      body.quad([[-w,lo,side*z],[w,lo,side*z],[w,hi,side*z],[-w,hi,side*z]],rect,color);
      body.quad([[-w,hi,side*z],[w,hi,side*z],[w,hi,side*(z-.044)],[-w,hi,side*(z-.044)]],rect,color,[0,.02,1,.28]);
      body.quad([[side*w,lo,-z],[side*w,lo,z],[side*w,hi,z],[side*w,hi,-z]],rect,color,[.14,0,.69,1]);
      body.quad([[side*w,hi,-z],[side*w,hi,z],[side*(w-.045),hi,z],[side*(w-.045),hi,-z]],rect,color,[.15,.42,.71,.67]);
    }
    for(const x of [-.923,.923])for(const z of [-.466,.466]){
      const sx=Math.sign(x),sz=Math.sign(z),x0=x+sx*.003,z0=z+sz*.003;
      metal.quad([[x0,.073,z0],[x0-sx*.061,.073,z0],[x0-sx*.061,.604,z0],[x0,.604,z0]],steel,'#696b62');
      metal.quad([[x0,.073,z0],[x0,.073,z0-sz*.055],[x0,.604,z0-sz*.055],[x0,.604,z0]],steel,'#707069');
      for(const y of [.136,.505])cylinder(n,'#969387',x-sx*.027,y,z0+sz*.003,.012,.007,.012,PI/2);
    }
    for(const side of [-1,1]){
      body.quad([[-.897,.595,side*.449],[.897,.595,side*.449],[.897,.595,side*.427],[-.897,.595,side*.427]],
        whiteRect,'#646057');
    }
    body.quad([[-.894,.559,.437],[.894,.559,.437],[.894,.559,-.437],[-.894,.559,-.437]],streetRects.earth,'#e3dbcf');
    function leaf(x,y,z,angle,length,width,rise,rectIndex,tint){
      const dx=Math.cos(angle),dz=Math.sin(angle),i=plants.idx,rect=leafRects[rectIndex];
      const ids=[];
      for(const u of [0,.5,1])for(const v of [0,.5,1]){
        const side=(v-.5)*width,arch=Math.sin(u*PI)*length*.21;
        ids.push(plants.point([x+dx*length*u-dz*side,y+rise*u+arch-(v===.5?0:width*.15),
          z+dz*length*u+dx*side],rect,u,v,tint));
      }
      for(const a of [0,1,3,4])i.push(ids[a],ids[a+1],ids[a+4],ids[a],ids[a+4],ids[a+3]);
    }
    function bloom(x,y,z,scale,angle,tilt,rect,tint){
      const dx=Math.cos(angle),dz=Math.sin(angle),ids=[];
      for(const u of [-1,0,1])for(const v of [-1,0,1]){
        const rim=Math.max(Math.abs(u),Math.abs(v))*.011;
        ids.push(plants.point([x+(dx*u-dz*v)*scale,y+rim+scale*tilt*v,
          z+(dz*u+dx*v)*scale],leafRects[rect],.5+.5*u,.5+.5*v,tint));
      }
      for(const a of [0,1,3,4])plants.idx.push(ids[a],ids[a+1],ids[a+4],ids[a],ids[a+4],ids[a+3]);
    }
    function stem(base,mid,tip){
      // Three rings form one continuous bent stalk. Hidden end caps are unnecessary at this width.
      const ids=[];
      for(const [center,r,tint] of [[base,.0032,'#50573a'],[mid,.0030,'#616b44'],[tip,.0017,'#707a50']]){
        for(let i=0;i<4;i++){
          const a=i*PI/2;
          ids.push(body.point([center[0]+r*Math.cos(a),center[1],center[2]+r*Math.sin(a)],
            whiteRect,.5,.5,tint));
        }
      }
      for(let j=0;j<2;j++)for(let i=0;i<4;i++){
        const a=j*4+i,b=j*4+(i+1)%4;
        body.idx.push(ids[a],ids[a+4],ids[b+4],ids[a],ids[b+4],ids[b]);
      }
    }
    // Opposite pairs on branching shoots leave some pockets of real soil between crowns.
    for(let plant=0;plant<16;plant++){
      const px=-.715+(plant%6)*.278+(random()-.5)*.084;
      const pz=-.267+Math.floor(plant/6)*.248+(random()-.5)*.077;
      const baseAngle=random()*PI*2,size=.71+.44*random();
      for(let branch=0;branch<4;branch++){
        const a=baseAngle+branch*1.72+(random()-.5)*.7;
        const reach=(.047+.094*random())*size,h=(.158+.143*random())*size;
        const cx=Math.cos(a)*reach,cz=Math.sin(a)*reach;
        const mid=[px+cx*.29,.558+h*.5,pz+cz*.29],tip=[px+cx,.558+h,pz+cz];
        stem([px,.557,pz],mid,tip);
        for(let node=0;node<3;node++){
          const t=.23+node*.28,angle=a+(node%2?.84:-.57);
          for(const flank of [0,1]){
            const len=(.076+random()*.049)*size*(1-node*.11);
            leaf(px+cx*t,.558+h*t,pz+cz*t,angle+flank*PI,len,len*(.43+.13*random()),
              len*(.36-random()*.55),Math.floor(random()*4),
              ['#e1e4c2','#f0efcf','#d0dab6','#efeaca'][Math.floor(random()*4)]);
          }
        }
        if(random()>.31){
          const rad=(.020+.010*random())*size;
          bloom(tip[0],tip[1],tip[2],rad,a,.22+random()*.87,4+Math.floor(random()*2),
            ['#f3dbe0','#fff3ec','#dcbdce','#f7cfd5'][Math.floor(random()*4)]);
        }
      }
    }
    body.finish('Wood slats and damp soil');metal.finish('Galvanised corner straps');
    plants.finish('Scanned periwinkle leaves and flowers');
  }
  function bin(n){
    const mats=obstacleSurfaces(),sheet=streetMesh(n,mats.steel),signs=streetMesh(n,mats.matte);
    const zinc=streetRects.steel,swatch=streetRects.white;
    function section(w,d,y,r){
      return [[-w+r,y,d],[w-r,y,d],[w,y,d-r],[w,y,-d+r],
        [w-r,y,-d],[-w+r,y,-d],[-w,y,-d+r],[-w,y,d-r]];
    }
    function skin(lo,hi,color,range){
      for(let i=0;i<8;i++){
        const j=(i+1)%8;
        sheet.quad([lo[i],lo[j],hi[j],hi[i]],zinc,color,range||[.025,.04,i%2?.113:.962,.973]);
      }
    }
    // Rolled lip above a tapered, pressed galvanized shell, with four independent swivel castors.
    const bottom=section(.558,.322,.232,.054),mid=section(.566,.339,.28,.05);
    const shoulder=section(.634,.412,.944,.046),lip=section(.654,.429,1.004,.044);
    skin(bottom,mid,'#a3a29d');skin(mid,shoulder,'#e9e9e7');skin(shoulder,lip,'#c8c9c7');
    skin(section(.659,.433,.989,.047),section(.659,.433,1.025,.047),'#d0d1d0',[.1,.12,.87,.20]);
    sheet.quad([[-.56,.232,.324],[.56,.232,.324],[.56,.232,-.324],[-.56,.232,-.324]],zinc,'#7c8079');
    function frontZ(y){return .339+(y-.28)*(.412-.339)/(.944-.28);}
    for(const dir of [-1,1]){
      for(const x of [-.472,-.27,.27,.472]){
        const y0=.318,y1=.791,dx=x*.065,zo=frontZ(y0),zt=frontZ(y1);
        const low=[x-dx,y0,dir*(zo+.002)],high=[x,y1,dir*(zt+.002)];
        const p=[low[0]-.030,y0+.034,dir*(zo+.009)],q=[high[0]-.029,y1-.025,dir*(zt+.008)];
        const r=[low[0],y0+.028,dir*(zo+.023)],s=[x,y1-.018,dir*(zt+.024)];
        const t=[low[0]+.030,y0+.034,dir*(zo+.009)],u=[x+.029,y1-.025,dir*(zt+.008)];
        sheet.quad([low,p,q,high],zinc,'#e4e4e1',[.13,.14,.18,.72]);
        sheet.quad([p,r,s,q],zinc,'#e6e6e4',[.18,.14,.22,.72]);
        sheet.quad([r,t,u,s],zinc,'#d1d1ce',[.22,.14,.25,.72]);
        sheet.quad([t,low,high,u],zinc,'#d9dad6',[.25,.14,.3,.72]);
      }
    }
    // Snap-strips on the upper corners and a small, weathered collection label.
    for(const x of [-.491,.491]){
      const y=.865,w=.064,h=.044;
      signs.quad([[x-w,y-h,frontZ(y-h)+.003],[x+w,y-h,frontZ(y-h)+.003],
        [x+w,y+h,frontZ(y+h)+.003],[x-w,y+h,frontZ(y+h)+.003]],streetRects.reflector,'#e0ddd0');
    }
    signs.quad([[-.183,.683,frontZ(.683)+.003],[.183,.683,frontZ(.683)+.003],
      [.183,.816,frontZ(.816)+.003],[-.183,.816,frontZ(.816)+.003]],streetRects.label,'#f2eee0');
    // Moulded hinged lid with rounded crown, rain channels and two open, graspable handles.
    const lidProfile=[[-.43,1.018],[-.432,1.055],[-.35,1.109],[-.18,1.163],
      [.02,1.177],[.213,1.153],[.372,1.09],[.444,1.056],[.444,1.018]];
    for(let i=0;i<lidProfile.length-1;i++){
      const [za,ya]=lidProfile[i],[zb,yb]=lidProfile[i+1];
      sheet.quad([[-.654,ya,za],[.654,ya,za],[.654,yb,zb],[-.654,yb,zb]],
        zinc,i%2?'#535c56':'#56615b',[.07,.2+i*.057,.89,.257+i*.057]);
      for(const x of [-.654,.654])sheet.quad([[x,1.016,za],[x,1.016,zb],[x,yb,zb],[x,ya,za]],
        zinc,'#525953',[.32,.09,.63,.17]);
    }
    for(const x of [-.51,-.196,.196,.51]){
      for(let i=2;i<6;i++){
        const [z0,y0]=lidProfile[i],[z1,y1]=lidProfile[i+1];
        sheet.quad([[x-.012,y0+.001,z0],[x+.009,y0+.012,z0],[x+.009,y1+.012,z1],[x-.012,y1+.001,z1]],
          zinc,'#707872',[.4,.15,.46,.64]);
        sheet.quad([[x+.009,y0+.012,z0],[x+.022,y0+.001,z0],[x+.022,y1+.001,z1],[x+.009,y1+.012,z1]],
          zinc,'#58635c',[.43,.2,.47,.66]);
      }
    }
    for(const x of [-.36,.36]){
      for(const xx of [x-.073,x+.073])rod(n,'#454e48',[xx,1.097,.349],[xx,1.141,.379],.012);
      rod(n,'#505852',[x-.074,1.14,.379],[x+.074,1.14,.379],.014);
      cylinder(n,'#7e8079',x,1.028,-.438,.026,.13,.026,0,PI/2);
    }
    for(const side of [-1,1]){
      // The collection lorry engages these cylindrical trunnions on the side plates.
      sheet.quad([[side*.632,.829,-.125],[side*.632,.829,.125],[side*.651,.966,.121],[side*.651,.966,-.121]],
        zinc,'#c0c3b9',[.05,.10,.53,.44]);
      cylinder(n,'#a8aca0',side*.677,.918,0,.043,.095,.043,0,PI/2);
      cylinder(n,'#a5a89e',side*.723,.918,0,.064,.021,.064,0,PI/2);
      for(const front of [-1,1]){
        const x=side*.473,z=front*.265;
        cylinder(n,'#727970',x,.221,z,.058,.031,.058);
        cylinder(n,'#899083',x,.193,z,.035,.041,.035);
        const axleZ=z+.028*side;
        for(const offset of [-.033,.033]){
          rod(n,'#9b9d91',[x+offset,.184,z],[x+offset,.107,axleZ],.012);
        }
        cylinder(n,'#363a39',x,.0894,axleZ,.094,.057,.094,0,PI/2);
        cylinder(n,'#777e78',x,.0894,axleZ,.052,.059,.052,0,PI/2);
        cylinder(n,'#a0a296',x,.0894,axleZ,.018,.069,.018,0,PI/2);
      }
    }
    sheet.finish('Pressed metal, lid and lifting plates');signs.finish('Municipal label and reflectors');
  }
  function bollard(n,x,z,h=.74){
    cylinder(n,'#666975',x,.04,z,.138,.08,.138);
    cylinder(n,'#666875',x,h*.51,z,.077,h-.07,.077);
    cylinder(n,'#a2a3a5',x,h*.82,z,.088,.047,.088);
    oval(n,'#8d8e94',x,h,z,.10,.092,.10);
  }
  function vehicle(n) {
    n.add(window.KGSedan.create());
  }
  function bench(n){
    for(const k of [-1,1]){
      for(const z of [-.25,.25])box(n,'#41474c',k*.778,.215,z,.071,.42,.074);
      box(n,'#454950',k*.778,.41,0,.092,.093,.65);
      rod(n,'#4c4e52',[k*.778,.38,-.235],[k*.778,.913,-.338],.036);
    }
    for(let i=0;i<4;i++)box(n,i%2?'#99745a':'#80604d',0,.47,-.227+i*.152,1.95,.069,.132);
    for(let i=0;i<2;i++)box(n,i?'#92705b':'#785a4c',0,.69+i*.154,-.289-i*.034,1.95,.118,.053,-.16);
  }
  // Cylindrical packaging shares a single atlas and draw call. The neck, cap and
  // shoulder remain distinct silhouettes even when the small type is mipmapped.
  function vendingStock(g){
    const labels=[
      ['#84aab5','#e3edf0','#235b80','РОДНИК'],['#3c2620','#a52b23','#fff5dc','КОЛА'],
      ['#315a37','#d1d6b1','#2c573c','ТАРХУН'],['#905d29','#e7c980','#654521','ЧАЙ'],
      ['#5b635b','#315647','#f2e5b3','ТОНИК'],['#b28e59','#eac35c','#34342e','ЛИМОН'],
      ['#aeafb0','#b54134','#fff1d2','МОРС'],['#9ba4a7','#41678b','#eeeae2','СОДА']
    ];
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
    const c=canvas.getContext('2d');
    labels.forEach(([drink,paper,print,word],i)=>{
      c.save();c.translate((i%4)*256,Math.floor(i/4)*256);
      c.fillStyle=drink;c.fillRect(0,0,256,256);
      const can=i>=4,top=can?11:97,bottom=can?246:174;
      c.fillStyle=paper;c.fillRect(0,top,256,bottom-top);
      c.fillStyle=print;c.globalAlpha=.35;
      c.beginPath();c.moveTo(0,bottom-10);c.bezierCurveTo(85,bottom-30,158,bottom+1,256,bottom-25);
      c.lineTo(256,bottom-3);c.lineTo(0,bottom-3);c.fill();c.globalAlpha=1;
      c.fillStyle=print;c.fillRect(0,top+3,256,3);c.fillRect(0,bottom-5,256,1);
      c.textAlign='center';c.font='bold 21px Arial';c.fillText(word,128,(top+bottom)/2);
      c.font='8px Arial';c.fillText(i%2?'БЕЗАЛКОГОЛЬНЫЙ НАПИТОК':'ГАЗИРОВАННЫЙ',128,(top+bottom)/2+15);
      for(let j=0;j<20;j++)c.fillRect(21+j*2,top+14,(j%3===0?2:1),18);
      const edge=c.createLinearGradient(0,0,256,0);
      edge.addColorStop(0,'rgba(0,0,0,.24)');edge.addColorStop(.37,'rgba(255,255,255,.03)');
      edge.addColorStop(.42,'rgba(255,255,255,.18)');edge.addColorStop(.49,'rgba(255,255,255,0)');
      edge.addColorStop(1,'rgba(0,0,0,.22)');c.fillStyle=edge;c.fillRect(0,0,256,256);
      if(!can){
        const tint=c.createLinearGradient(0,0,0,256);
        tint.addColorStop(0,'rgba(255,255,255,.32)');tint.addColorStop(.24,'rgba(255,255,255,.03)');
        tint.addColorStop(.76,'rgba(35,31,20,0)');tint.addColorStop(1,'rgba(27,29,25,.32)');
        c.fillStyle=tint;c.fillRect(0,0,256,256);
        for(const y of [64,68,186,192,226,230]){
          c.fillStyle='rgba(15,24,24,.23)';c.fillRect(0,y,256,2);
          c.fillStyle='rgba(245,253,249,.30)';c.fillRect(0,y+2,256,1);
        }
      }
      const shine=c.createLinearGradient(0,0,256,0);
      for(const [p,a] of [[0,0],[.18,0],[.21,.35],[.25,.04],[.34,0],[.7,0],[.72,.15],[.77,0],[1,0]])
        shine.addColorStop(p,'rgba(255,255,255,'+a+')');
      c.fillStyle=shine;c.fillRect(0,10,256,236);
      c.fillStyle=can?'#c3c6c2':print;c.fillRect(0,0,256,can?9:22);
      c.fillStyle='rgba(255,255,255,.3)';
      if(!can)for(let j=0;j<256;j+=5)c.fillRect(j,1,1,19);
      c.restore();
    });
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const mat=new T.MeshStandardMaterial({map,roughness:.36,metalness:.12,emissive:0xfff8eb,emissiveMap:map,emissiveIntensity:.54});
    const pos=[],uv=[],indices=[];
    const pet=[[0,.001],[.84,.002],[1,.055],[.95,.12],[.99,.23],[.98,.63],[1,.69],[.90,.755],[.48,.834],[.37,.871],[.40,.879],[.40,.982],[.34,1],[0,1]];
    const tin=[[0,.001],[.84,.002],[.97,.022],[1,.065],[1,.918],[.90,.971],[.99,.975],[.99,.992],[.86,1],[0,1]];
    const selection=[[7,7,5,4,6],[1,1,2,3,3],[0,0,3,2,1],[0,0,1,2,2]];
    for(let row=0;row<4;row++)for(let col=0;col<5;col++){
      const i=selection[row][col],can=i>=4,r=can?.048:.047,h=can?.184:.235;
      const front=(col+row)%3===0?.266:.278;
      const x=-.504+col*.177,y=.589+row*.296;
      const profile=can?tin:pet;
      // The second row sits deeper in each tray, visible from an oblique angle.
      for(const depth of [front,front-.149]){
        const first=pos.length/3,segments=12;
        profile.forEach(([rad,level],ring)=>{
          for(let side=0;side<=segments;side++){
            const t=side/segments,a=(t-.5)*2*PI;
            pos.push(x+Math.sin(a)*rad*r,y+h*level,depth+Math.cos(a)*rad*r);
            uv.push(((i%4)+(1+254*t)/256)/4,(1-Math.floor(i/4)+(1+254*level)/256)/2);
            if(ring&&side<segments){
              const j=first+ring*(segments+1)+side;
              indices.push(j-segments-1,j-segments,j,j,j-segments,j+1);
            }
          }
        });
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();g.add(new T.Mesh(geo,mat));
  }

  function vending(g){
    const steel=new T.MeshStandardMaterial({vertexColors:true,metalness:.25,roughness:.37,emissive:0x1b1e20});
    const bezel='#45494a',shell='#c1c4bd',trim='#d4d7cf';
    // The front door surrounds a genuine recessed cabinet. Keep the whole display
    // inside the collision volume, including the glass, keypad and delivery flap.
    box(g,'#252828',0,.055,-.02,1.22,.11,.73);
    box(g,'#656b6a',0,1.08,-.245,1.258,1.97,.35,0,0,0,steel);
    // One bent steel skin wraps over the top. Its corner radius continues down
    // the whole depth, catching the ceiling lights on approach and in profile.
    const skin=new T.Shape();
    skin.moveTo(-.663,.088);skin.lineTo(-.663,2.049);
    skin.quadraticCurveTo(-.663,2.104,-.608,2.104);skin.lineTo(.608,2.104);
    skin.quadraticCurveTo(.663,2.104,.663,2.049);skin.lineTo(.663,.088);
    skin.lineTo(.633,.088);skin.lineTo(.633,2.040);
    skin.quadraticCurveTo(.633,2.073,.600,2.073);skin.lineTo(-.600,2.073);
    skin.quadraticCurveTo(-.633,2.073,-.633,2.040);skin.lineTo(-.633,.088);skin.closePath();
    const folded=new T.ExtrudeGeometry(skin,{depth:.836,bevelEnabled:true,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:5});
    primitive(g,folded,shell,0,0,-.418,1,1,1,0,0,0,steel);
    for(const side of [-1,1]){
      box(g,'#575b59',side*.671,1.08,.354,.004,1.91,.012);
      box(g,trim,side*.649,1.07,.433,.026,1.95,.016,0,0,0,steel);
      // Recessed service cover and downward-facing compressor vents.
      box(g,'#777c78',side*.670,.445,-.022,.004,.58,.574,0,0,0,steel);
      box(g,'#b3b7af',side*.673,.445,-.022,.004,.569,.563,0,0,0,steel);
      for(let row=0;row<8;row++){
        const y=.32+row*.037;
        for(const z of [-.146,.10]){
          box(g,'#3b4141',side*.676,y,z,.004,.016,.205);
          box(g,trim,side*.677,y+.01,z,.008,.009,.208,0,0,side*.27,steel);
        }
      }
    }
    box(g,trim,0,2.064,.429,1.207,.018,.016,0,0,0,steel);
    box(g,bezel,0,1.958,.393,1.272,.186,.073);
    box(g,shell,0,.294,.10,1.284,.40,.65,0,0,0,steel);
    box(g,bezel,-.151,1.172,-.021,.975,1.37,.086);
    box(g,'#747d7d',.486,1.171,.187,.305,1.371,.46,0,0,0,steel);
    for(const x of [-.611,.311]){
      box(g,'#626b69',x,1.174,.173,.033,1.36,.41,0,0,0,steel);
      const ledX=x+(x<0?.028:-.028);
      box(g,'#c7ddd9',ledX,1.18,.342,.009,1.28,.016,0,0,0,fixtures);
      box(g,bezel,x,1.176,.409,.041,1.36,.055);
    }
    for(let row=0;row<4;row++){
      const y=.565+row*.296;
      box(g,'#899191',-.15,y,.157,.898,.038,.39,0,0,0,steel);
      box(g,'#40474a',-.15,y-.006,.351,.896,.034,.02);
      for(let col=0;col<5;col++){
        const x=-.504+col*.177;
        box(g,'#e2ddc7',x,y-.005,.363,.067,.017,.004,0,0,0,fixtures);
        if(col<4)box(g,'#9b9f99',x+.087,y+.036,.163,.006,.071,.32,0,0,0,steel);
      }
    }
    vendingStock(g);
    // Faint pane reflections leave the stock visible; the rails and products
    // behind the pane have their own parallax as the runner passes.
    const pane=document.createElement('canvas');pane.width=192;pane.height=256;
    const pc=pane.getContext('2d');
    const glare=pc.createLinearGradient(0,256,192,0);
    for(const [p,a] of [[0,.05],[.24,.015],[.28,.075],[.35,.03],[.68,.012],[.78,.09],[.83,.014],[1,.04]])
      glare.addColorStop(p,'rgba(196,216,218,'+a+')');
    pc.fillStyle=glare;pc.fillRect(0,0,192,256);
    for(let i=0;i<2;i++){
      pc.strokeStyle='rgba(231,239,238,'+(i?.09:.14)+')';pc.lineWidth=i?3:2;
      pc.beginPath();pc.moveTo(16+42*i,1);pc.lineTo(102+42*i,46);pc.stroke();
    }
    const glass=new T.Mesh(new T.PlaneGeometry(.881,1.316),new T.MeshBasicMaterial({map:new T.CanvasTexture(pane),transparent:true,depthWrite:false}));
    glass.position.set(-.148,1.18,.413);g.add(glass);
    box(g,'#161c1d',-.15,.373,.424,.82,.188,.012);
    box(g,'#59615f',-.15,.397,.431,.757,.107,.013,-.15,0,0,steel);
    box(g,'#a9afaa',-.15,.353,.437,.741,.012,.014,0,0,0,steel);
    for(let j=0;j<5;j++)box(g,'#575d5c',.48,.205+j*.022,.426,.205,.007,.006);
    box(g,'#696f6e',.486,1.48,.420,.198,.208,.023,0,0,0,steel);
    box(g,'#182729',.486,1.477,.434,.172,.177,.012);
    box(g,'#171c1e',.486,1.185,.426,.145,.263,.034);
    box(g,'#557474',.486,1.245,.447,.110,.065,.008,0,0,0,fixtures);
    for(let j=0;j<12;j++)box(g,j>8?'#999888':'#89908a',.453+j%3*.033,1.193-Math.floor(j/3)*.022,.447,.025,.014,.006);
    box(g,'#989e9c',.486,.952,.421,.16,.045,.02,0,0,0,steel);
    box(g,'#141a18',.486,.952,.434,.119,.012,.004);
    cylinder(g,'#949894',.586,.73,.427,.019,.016,.019,PI/2,0,steel);
    box(g,'#2b2f2e',.586,.731,.437,.004,.014,.003);
    for(const y of [.552,1.781])box(g,'#8d9291',-.632,y,.44,.016,.076,.013,0,0,0,steel);

    // All service markings share one thin decal, including the screen and keypad legends.
    const label=document.createElement('canvas');label.width=640;label.height=1024;
    const c=label.getContext('2d');
    const mark=(x,y,text,font,color,align='left')=>{
      c.font=font+'px Arial';c.textAlign=align;c.fillStyle=color;
      c.fillText(text,(x+.64)*500,(2.112-y)*500);
    };
    mark(-.562,1.925,'НАПИТКИ','bold 34','#f2f0e7');
    mark(.56,1.934,'24 / 7','bold 18','#b9ceca','right');
    mark(.486,1.49,'ВЫБЕРИТЕ',8,'#d7e8d1','center');
    mark(.486,1.463,'НАПИТОК',8,'#d7e8d1','center');
    mark(.486,1.356,'ОПЛАТА КАРТОЙ',7,'#c7c9bd','center');
    mark(-.15,.239,'ВЫДАЧА ТОВАРА',10,'#444947','center');
    const lettering=new T.CanvasTexture(label);lettering.colorSpace=T.SRGBColorSpace;lettering.anisotropy=4;
    const decal=new T.Mesh(new T.PlaneGeometry(1.28,2.048),new T.MeshBasicMaterial({map:lettering,transparent:true,depthWrite:false}));
    decal.position.set(0,1.088,.455);g.add(decal);
  }

  function cocktailTable(g){
    // Keep the cap's original planar UVs. Ordinary street props use projected vertex-colour UVs.
    const scan=window.KGClubSurfaces.oak,loader=new T.TextureLoader();
    const oak=loader.load(scan.map),grain=loader.load(scan.normal);
    for(const tex of [oak,grain]){
      tex.anisotropy=4;tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.repeat.set(.74,.74);tex.offset.set(.12,.19);
    }
    oak.colorSpace=T.SRGBColorSpace;
    const surface=new T.MeshStandardMaterial({map:oak,normalMap:grain,
      normalScale:new T.Vector2(.29,.29),roughness:.48,metalness:.015});
    surface.name='Cocktail table / oiled oak';
    const top=new T.Mesh(new T.CylinderGeometry(.455,.450,.048,48),surface);
    top.position.y=1.026;top.castShadow=true;top.receiveShadow=true;g.add(top);
    const brass=new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.36});
    const glass=new T.MeshStandardMaterial({vertexColors:true,metalness:.035,roughness:.12,
      transparent:true,opacity:.43,depthWrite:false,side:T.DoubleSide});
    const disc=new T.CylinderGeometry(1,1,1,36);
    function circle(c,x,y,z,r,h,mat=paint){
      primitive(g,disc,c,x,y,z,r,h,r,0,0,0,mat);
    }
    function turned(c,x,y,z,profile,mat=paint){
      const lathe=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),24);
      primitive(g,lathe,c,x,y,z,1,1,1,0,0,0,mat);
    }
    // Heavy flared base and cast upright, with spun brass at both ends.
    turned('#47433d',0,.014,0,[[.025,0],[.291,0],[.291,.021],[.277,.036],
      [.17,.056],[.096,.080],[.069,.113],[.061,.170],[.044,.194],[.042,.897],
      [.067,.920],[.074,.943],[.165,.968],[.16,.986],[.025,.986]],brass);
    circle('#9a8159',0,.187,0,.063,.024,brass);
    circle('#9d8053',0,.924,0,.070,.018,brass);
    circle('#886c48',0,.998,0,.448,.013,brass);
    // A tall stemmed glass and a second short drink have distinct silhouettes in a low camera.
    circle('#755440',-.166,1.052,.120,.059,.004);
    turned('#d2dfd8',-.166,1.055,.120,[[.001,0],[.042,0],[.042,.004],
      [.008,.011],[.006,.082],[.035,.104],[.054,.151],[.052,.152],[.032,.107],[.004,.088]],glass);
    turned('#aa6448',-.166,1.055,.120,[[.002,.087],[.032,.107],[.046,.137],[0,.137]]);
    circle('#82745d',.203,1.052,-.103,.054,.004);
    turned('#dae6e4',.203,1.055,-.103,[[.001,0],[.040,0],[.046,.111],
      [.042,.111],[.036,.012],[.001,.012]],glass);
    turned('#8a603e',.203,1.055,-.103,[[.001,.013],[.035,.013],[.040,.070],[0,.070]]);
    box(g,'#d7c6a9',.079,1.052,.164,.112,.004,.094,0,.36,0);
    box(g,'#b3a68e',.101,1.055,.163,.061,.003,.084,0,.36,0);
  }

  function obstacle(type,deck=window.KGRun?.busDeck){
    if(!props.has(type)){
      const g=group(null,type);
      switch(type){
        case 'bus': bus(g); break;
        case 'ramp': pavementRamp(g,deck); break;
        case 'fence': fence(g); break;
        case 'bar': portableBarricade(g); break;
        case 'block': concreteRoadBlock(g);break;
        case 'dome': {
          if(!assets.has('dome'))assets.set('dome',new T.SphereGeometry(1,18,8,0,PI*2,0,PI/2));
          primitive(g,assets.get('dome'),'#a9a09a',0,.055,0,.63,.54,.63);
          cylinder(g,'#8d8887',0,.038,0,.64,.074,.64);break;
        }
        case 'bin': bin(g);break;
        case 'planter':crate(g);break;
        case 'bollard':bollard(g,0,0);break;
        case 'chain':
          for(const k of [-1,1])bollard(g,k*.922,0);
          for(let i=0;i<19;i++){const x=-.907+i*.101; const y=.44+.24*(x/.92)**2;const p=[x,y,0],q=[x+.106,y+.026*(x/.92),0];
            rod(g,i%2?'#92939c':'#565969',p,q,.023); }break;
        case 'car':vehicle(g);break;
        case 'bench':bench(g);break;
        case 'vending':vending(g);break;
        case 'scissorGate':stationFoldingBarrier(g);break;
        case 'clubTable':cocktailTable(g);break;
        case 'soundCase': {
          // Plywood touring trunk, recessed latches, aluminium edging and four castors.
          box(g,'#343c3e',0,.438,0,1.12,.57,.67);
          for(const y of [.167,.536,.710]) {
            for(const z of [-.334,.334])box(g,'#a4a19a',0,y,z,1.14,.026,.027);
            for(const x of [-.558,.558])box(g,'#999a94',x,y,0,.026,.026,.676);
          }
          for(const x of [-.53,.53])for(const z of [-.31,.31]){
            box(g,'#a3a39c',x,.44,z,.048,.55,.048);
            box(g,'#858983',x,.725,z,.082,.046,.078);
            cylinder(g,'#322f30',x*.85,.084,z*.84,.074,.050,.074,0,PI/2);
            box(g,'#93938c',x*.85,.138,z*.84,.08,.08,.075);
          }
          for(const x of [-.38,.38]){
            box(g,'#545753',x,.52,.350,.109,.13,.014);
            box(g,'#c4c0a9',x,.53,.361,.070,.061,.012);
          }
          box(g,'#252629',0,.385,.348,.24,.093,.017);
          box(g,'#999d98',0,.386,.362,.17,.025,.02);
          box(g,'#ded1a6',-.35,.34,.352,.21,.062,.015,0,0,.042);
          break;
        }
        case 'wetFloor':{
          const yellow='#d9ad43',line='#4b4534';
          for(const k of [-1,1]){
            box(g,yellow,0,.305,k*.103,.355,.595,.041,-k*.29);
            for(const x of [-.143,.143])box(g,'#7f704b',x,.031,k*.182,.05,.056,.052);
          }
          box(g,'#b58c34',0,.596,0,.348,.039,.065);
          box(g,line,0,.551,.043,.115,.023,.013,-.28);
          for(const [a,b] of [[[-.105,.253,.139],[0,.442,.085]],[[0,.442,.085],[.105,.253,.139]],
            [[.105,.253,.139],[-.105,.253,.139]]])rod(g,line,a,b,.006);
          oval(g,line,-.006,.369,.111,.017,.017,.006);
          stitch(g,line,[[.040,.359,.116],[-.012,.338,.123],[-.036,.313,.130],[-.083,.326,.124]],.007);
          stitch(g,line,[[-.012,.338,.123],[.036,.302,.136],[.073,.302,.136]],.007);
          break;
        }
        case 'deliveryTrolley':{
          const steel='#7a8a89', enamel='#345858';
          for(const x of [-.32,.32]){
            cylinder(g,'#363734',x,.13,-.24,.13,.083,.13,0,PI/2);
            cylinder(g,'#9b9d91',x+Math.sign(x)*.044,.13,-.24,.064,.012,.064,0,PI/2);
            rod(g,enamel,[x,.14,-.24],[x,1.19,-.32],.024);
            rod(g,'#393c39',[x,1.19,-.32],[x,1.19,-.16],.031);
          }
          box(g,steel,0,.115,.045,.88,.042,.72);
          for(const y of [.36,.78,1.10])rod(g,steel,[-.32,y,-.28],[.32,y,-.28],.018);
          function carton(x,y,z,w,h,d,col){
            box(g,col,x,y,z,w,h,d);
            box(g,'#a88354',x,y+h/2+.001,z,.053,.003,d);
            box(g,'#ad8957',x,y+h*.34,z+d/2+.001,.053,h*.32,.003);
            const lx=x+w*.20,lz=z+d/2+.004;
            box(g,'#e4deca',lx,y,lz,w*.23,h*.28,.004);
            for(let i=0;i<7;i++)box(g,'#454640',lx+(i-3)*w*.024,y,lz+.004,.004+(i%3)*.002,h*.16,.002);
          }
          carton(0,.35,.052,.87,.42,.64,'#b8956a');
          carton(-.19,.725,.055,.46,.325,.56,'#c4a47b');
          carton(.238,.68,.06,.37,.23,.49,'#ae906b');
          carton(-.10,1.01,.018,.55,.24,.46,'#c7ae89');
          break;
        }
        case 'serviceCart':{
          box(g,'#50565a',0,.146,0,.67,.092,.89);
          for(const x of [-.263,.263])for(const z of [-.344,.344]){
            box(g,'#64676a',x,.096,z,.078,.073,.064);
            cylinder(g,'#35383b',x,.052,z,.064,.043,.064,0,PI/2);
          }
          for(const k of [-1,1]){
            const z=k*.199,col=k<0?'#ab8663':'#61828a';
            cloth(g,col,[[.184,.281,.191,z],[.205,.287,.194,z],[.488,.298,.205,z],[.519,.31,.215,z]],14);
            oval(g,'#485357',0,.518,z,.267,.009,.176);
            for(const x of [-.233,.233])rod(g,'#a5a7a4',[x,.477,z],[x,.631,z+.037],.009);
            rod(g,'#929895',[-.233,.631,z+.037],[.233,.631,z+.037],.011);
          }
          for(const k of [-1,1])rod(g,'#a4aaa9',[k*.259,.185,-.359],[k*.259,.86,-.409],.019);
          rod(g,'#546068',[-.275,.86,-.409],[.275,.86,-.409],.026);
          box(g,'#778387',0,.566,-.258,.412,.12,.19,.15);
          break;
        }
        default:throw new Error('Неизвестный тип препятствия '+type);
      }
      finish(g);props.set(type,g);
    }
    const instance=props.get(type).clone(true);
    instance.traverse(o=>{if(o.isMesh&&!o.material?.transparent){o.castShadow=true;o.receiveShadow=true;}});
    return instance;
  }
  const pickupMaps = new Map();
  for(const [name,src] of Object.entries(window.KGPickupImages||{})){
    const map=new T.TextureLoader().load(src);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;pickupMaps.set(name,map);
  }
  function roundedHousing(w,h,d,r,atlas=false,segments=7){
    const geo=new T.BoxGeometry(w,h,d,segments,segments,segments);
    const p=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv;
    const point=new T.Vector3(),core=new T.Vector3(),normal=new T.Vector3();
    const low=new T.Vector3(-w/2+r,-h/2+r,-d/2+r),high=low.clone().negate();
    // Spend vertices on the narrow rounded corners; a single span suffices
    // across each broad planar face.
    const refit=(v,size)=>{
      const step=Math.round((v/size+.5)*segments), edge=(segments-1)/2;
      return step<=edge?-size/2+step*r/edge:size/2-(segments-step)*r/edge;
    };
    for(let i=0;i<p.count;i++){
      point.set(refit(p.getX(i),w),refit(p.getY(i),h),refit(p.getZ(i),d));
      core.copy(point).clamp(low,high);
      normal.subVectors(point,core).normalize();
      point.copy(core).addScaledVector(normal,r);
      p.setXYZ(i,point.x,point.y,point.z);n.setXYZ(i,normal.x,normal.y,normal.z);
    }
    if(atlas){
      for(const face of geo.groups){
        const ids=new Set();
        for(let i=face.start;i<face.start+face.count;i++)ids.add(geo.index.getX(i));
        const half=face.materialIndex===4?0:.5;
        for(const i of ids){
          const u=face.materialIndex===4?p.getX(i)/w+.5:uv.getX(i);
          uv.setXY(i,half+.003+.494*u,(p.getY(i)/h+.5)*.995+.0025);
        }
      }
    }
    geo.clearGroups();geo.computeBoundingSphere();return geo;
  }
  // Keep the printed label visible inside a luminous, view-dependent edge.
  function pickupCoating(options,edgeColor){
    const material=new T.MeshStandardMaterial(options);
    const tint=new T.Color(edgeColor);
    material.onBeforeCompile=shader=>{
      shader.uniforms.pickupEdge={value:tint};
      shader.fragmentShader='uniform vec3 pickupEdge;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float grazing=1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
        outgoingLight+=pickupEdge*(.035+1.4*smoothstep(.48,.95,grazing));
        #include <opaque_fragment>`);
    };
    return material;
  }
  function makeGlaze(g,distant){
    const map=pickupMaps.get('pink');
    const coating=pickupCoating({map:map||null,color:map?'#ffffff':'#ab8fb8',
      roughness:.39,metalness:.23},0xff69bf);
    g.add(new T.Mesh(roundedHousing(.286,.543,.124,.049,true,distant?3:7),coating));
    primitive(g,roundedHousing(.100,.113,.083,.027,false,distant?3:5),'#222227',-.042,.298,0,1,1,1);
    if(distant)return;
    oval(g,'#101016',-.042,.355,-.002,.028,.0025,.013);
    box(g,'#5e5068',.006,-.272,.001,.030,.003,.012);
  }
  function makeLitCan(g,distant){
    const profile=distant?[[.115,-.314],[.147,-.267],[.147,.244],[.127,.306]]:
      [[.110,-.315],[.122,-.313],[.138,-.294],[.147,-.268],[.147,.240],
      [.146,.261],[.140,.273],[.130,.289],[.126,.303],[.130,.307]];
    const body=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),distant?12:36,PI,2*PI);
    const p=body.attributes.position,uv=body.attributes.uv;
    for(let i=0;i<p.count;i++)uv.setY(i,Math.max(0,Math.min(1,(p.getY(i)+.306)/.61)));
    const map=pickupMaps.get('energy');
    g.add(new T.Mesh(body,pickupCoating({map:map||null,color:map?'#ffffff':'#33c7c3',
      roughness:.36,metalness:.17},0xffbf55)));
    if(distant){cylinder(g,'#c7cecb',0,.306,0,.129,.006,.129);return;}
    const top=new T.Mesh(new T.CircleGeometry(.128,36),new T.MeshStandardMaterial({
      map:pickupMaps.get('lid')||null,color:'#dddeda',roughness:.35,metalness:.31}));
    top.rotation.x=-PI/2;top.position.y=.306;g.add(top);
    primitive(g,new T.TorusGeometry(.129,.005,7,36),'#e1e4e0',0,.308,0,1,1,1,PI/2);
    primitive(g,new T.TorusGeometry(.116,.004,6,36),'#bdc9c8',0,-.314,0,1,1,1,PI/2);
    primitive(g,new T.TorusGeometry(.108,.0016,5,32),'#7a8484',0,.307,0,1,1,1,PI/2);
    cylinder(g,'#9babab',0,-.313,0,.113,.004,.113);
  }
  // A small reflection probe for hand-sized props. Broad windows and ceiling
  // strips remain visible in polished metal, even in the direct-rendering mode.
  function boostEnvironment(){
    const key='streetPropReflections';
    if(assets.has(key))return assets.get(key);
    const w=256,h=128,data=new Uint16Array(w*h*4);
    const half=T.DataUtils.toHalfFloat;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=(x+.5)/w,v=(y+.5)/h;
      const sky=Math.max(0,(v-.50)*2);
      let r=.085+.34*sky,g=.084+.35*sky,b=.105+.52*sky;
      const add=(cx,cy,width,height,R,G,B)=>{
        const dx=Math.abs(u-cx),a=Math.min(dx,1-dx)/width,k=Math.abs(v-cy)/height;
        const fall=1/(1+a**8+k**8);
        r+=R*fall;g+=G*fall;b+=B*fall;
      };
      add(.16,.59,.041,.088,2.4,1.65,1.12);
      add(.35,.76,.105,.013,1.4,1.43,1.69);
      add(.76,.55,.067,.11,.73,.92,1.18);
      add(.94,.64,.016,.105,1.15,.88,.61);
      const i=4*(y*w+x);data[i]=half(r);data[i+1]=half(g);data[i+2]=half(b);data[i+3]=half(1);
    }
    const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
    map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.LinearSRGBColorSpace;
    map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
    assets.set(key,map);return map;
  }

  function soundCoinFinish(){
    const key='struckSoundCoin';
    if(assets.has(key))return assets.get(key);
    const size=384,height=448,c=size/2;
    function canvas(){
      const cv=document.createElement('canvas');cv.width=size;cv.height=height;return cv;
    }
    const die=canvas(),ink=die.getContext('2d');
    ink.fillStyle='black';ink.fillRect(0,0,size,height);
    ink.fillStyle='white';ink.strokeStyle='white';ink.translate(c,c);
    ink.lineWidth=2;ink.beginPath();ink.arc(0,0,158,0,2*PI);ink.stroke();
    for(let i=0;i<76;i++){
      const a=2*PI*i/76;
      ink.save();ink.rotate(a);ink.fillRect(-1.22,-173.5,2.44,6);ink.restore();
    }
    ink.textAlign='center';ink.textBaseline='middle';
    ink.font='600 17px Bahnschrift, Arial, sans-serif';
    const mint='SOUND COIN';
    for(let i=0;i<mint.length;i++){
      const a=(i-(mint.length-1)/2)*.128;
      ink.save();ink.rotate(a);ink.fillText(mint[i],0,-126);ink.restore();
    }
    ink.font='700 147px Bahnschrift, Arial, sans-serif';
    ink.fillText('SC',0,2);
    for(const [i,h] of [5,11,19,30,18,24,14,9,4].entries())ink.fillRect(-40+i*9,99-h*.5,5,h);
    for(const x of [-66,59])ink.fillRect(x,98,8,2);
    const glyph=ink.getImageData(0,0,size,size).data;
    const relief=new Float32Array(size*size),blurX=new Float32Array(size*size);
    // A soft die bevel gives the letters highlights that move with the light.
    const weights=[1,4,7,10,7,4,1];
    for(let y=3;y<size-3;y++)for(let x=3;x<size-3;x++){
      const i=y*size+x;let v=0;
      for(let d=-3;d<=3;d++)v+=weights[d+3]*glyph[(i+d)*4];
      blurX[i]=v/(34*255);
    }
    for(let y=3;y<size-3;y++)for(let x=3;x<size-3;x++){
      const i=y*size+x;let v=0;
      for(let d=-3;d<=3;d++)v+=weights[d+3]*blurX[i+d*size];
      relief[i]=v/34;
    }
    const cvA=canvas(),cvN=canvas(),cvP=canvas();
    const ac=cvA.getContext('2d'),nc=cvN.getContext('2d'),pc=cvP.getContext('2d');
    const A=ac.createImageData(size,height),N=nc.createImageData(size,height),P=pc.createImageData(size,height);
    let seed=58573;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const patina=new Float32Array(32*32);
    for(let i=0;i<patina.length;i++)patina[i]=random();
    function mottle(x,y){
      const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
      const a=patina[(iy&31)*32+(ix&31)],b=patina[(iy&31)*32+((ix+1)&31)];
      const d=patina[((iy+1)&31)*32+(ix&31)],e=patina[((iy+1)&31)*32+((ix+1)&31)];
      return (a+(b-a)*u)*(1-v)+(d+(e-d)*u)*v;
    }
    for(let y=0;y<height;y++)for(let x=0;x<size;x++){
      const px=y*size+x,i=px*4,face=y<size;
      const radial=Math.hypot(x-c,y-c),angle=Math.atan2(y-c,x-c);
      const raised=face?relief[px]:0,touch=raised>.6?raised:0;
      const roughPatch=mottle(x*.031+1,y*.031),grain=random()-.5;
      const ring=face&&radial>178;
      const metalWear=face?(ring?.85:touch):.48;
      const tarnish=(mottle(x*.012,y*.012)*.50+mottle(x*.07,y*.07)*.30+roughPatch*.2);
      const dieFlow=face?3*Math.sin(radial*.92+roughPatch*1.6)+2*Math.cos(angle*67+radial*.036):0;
      const pocket=face?Math.max(0,raised-(glyph[px*4]/255))*.95:0;
      const tone=(tarnish-.46)*(metalWear>.6?11:35)+grain*9+dieFlow-42*pocket;
      A.data[i]=171+44*metalWear+tone;A.data[i+1]=125+48*metalWear+tone*.91;
      A.data[i+2]=72+38*metalWear+tone*.73;A.data[i+3]=255;
      let dx=0,dy=0;
      if(face&&x>3&&x<size-4&&y>3&&y<size-4){
        dx=-2.3*(relief[px+1]-relief[px-1]);
        dy=2.3*(relief[px+size]-relief[px-size]);
      }
      if(!face)dx=.39*Math.sin(x*2*PI*48/size);
      const l=1/Math.hypot(dx,dy,1);
      N.data[i]=128+127*dx*l;N.data[i+1]=128+127*dy*l;N.data[i+2]=128+127*l;N.data[i+3]=255;
      P.data[i]=255;P.data[i+1]=131-51*metalWear+18*(roughPatch-.5)+grain*13;
      P.data[i+2]=167+37*metalWear;P.data[i+3]=255;
    }
    ac.putImageData(A,0,0);nc.putImageData(N,0,0);pc.putImageData(P,0,0);
    // A handful of broken hairlines, shorter on the protected inner field.
    for(let i=0;i<75;i++){
      const x=random()*size,y=random()*size;
      ac.strokeStyle=i%3?'rgba(246,219,168,.21)':'rgba(82,64,44,.25)';
      ac.lineWidth=.48+random()*.55;ac.beginPath();ac.moveTo(x,y);
      ac.lineTo(x+2+random()*11,y-1-random()*5);ac.stroke();
    }
    const map=new T.CanvasTexture(cvA),normalMap=new T.CanvasTexture(cvN),orm=new T.CanvasTexture(cvP);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=normalMap.anisotropy=orm.anisotropy=4;
    const material=new T.MeshStandardMaterial({map,normalMap,metalness:1,roughness:1,
      metalnessMap:orm,roughnessMap:orm,envMap:boostEnvironment(),envMapIntensity:.91});
    assets.set(key,material);return material;
  }
  function makeSoundCoin(g,distant){
    const r=.299,n=distant?32:144,p=[],normals=[],uv=[],indices=[];
    function vertex(x,y,z,nx,ny,nz,u,v){
      p.push(x,y,z);normals.push(nx,ny,nz);uv.push(u,v);return p.length/3-1;
    }
    for(const face of [-1,1]){
      function capPoint(rad,z,nr,nz,a){
        const x=rad*Math.cos(a),y=rad*Math.sin(a);
        return vertex(x,y,z*face,nr*Math.cos(a),nr*Math.sin(a),nz*face,
          .5+face*x/(2*r),(448-384/2+384/2*y/r)/448);
      }
      const pivot=capPoint(0,.021,0,1,0);
      const front=[[.274,.021,0,1],[.284,.026,-.20,.980],[.290,.026,.13,.991],[r,.019,.72,.694]];
      for(const [j,row] of front.entries()){
        const first=p.length/3;
        for(let i=0;i<=n;i++)capPoint(...row,2*PI*i/n);
        for(let i=0;i<n;i++){
          const b=first+i,a=b-n-1;
          if(!j){if(face>0)indices.push(pivot,b,b+1);else indices.push(pivot,b+1,b);}
          else if(face>0)indices.push(a,b,b+1,a,b+1,a+1);
          else indices.push(a,b+1,b,a,a+1,b+1);
        }
      }
    }
    const edgeStart=p.length/3;
    for(const z of [.019,.014,-.014,-.019])for(let i=0;i<=n;i++){
      const a=2*PI*i/n,notch=!distant&&Math.abs(z)<.015&&i%3===1?.0032:0;
      const rad=r-notch,x=Math.cos(a),y=Math.sin(a);
      vertex(rad*x,rad*y,z,x,y,0,i/n,.072+z*2.9);
    }
    for(let j=0;j<3;j++)for(let i=0;i<n;i++){
      const a=edgeStart+j*(n+1)+i,b=a+n+1;
      indices.push(a,b,b+1,a,b+1,a+1);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeBoundingSphere();g.add(new T.Mesh(geo,soundCoinFinish()));
  }

  function cassetteMaterials(){
    const key='fieldTapeMaterials';
    if(assets.has(key))return assets.get(key);
    const W=768,H=512;
    function canvas(){const c=document.createElement('canvas');c.width=W;c.height=H;return c;}
    const paper=canvas(),relief=canvas(),finishMap=canvas(),normalMap=canvas();
    const ink=paper.getContext('2d'),die=relief.getContext('2d');
    let seed=94271;
    function next(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    function rounded(c,x,y,w,h,r,fill){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();}
    function line(c,x,y,X,Y,width,color){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=width;c.strokeStyle=color;c.stroke();}
    ink.fillStyle='#35383b';ink.fillRect(0,0,W,H);
    die.fillStyle='#767676';die.fillRect(0,0,W,H);
    // Fine-grained injection-moulded shell, with a lowered bed under the paper.
    for(let i=0;i<33000;i++){
      const x=next()*W,y=next()*H;
      ink.fillStyle=i%2?'rgba(152,151,143,.10)':'rgba(12,13,16,.21)';
      ink.fillRect(x,y,.6+next()*2,.7+next());
    }
    rounded(ink,37,29,694,285,14,'#1c2022');rounded(die,37,29,694,285,14,'#666');
    rounded(ink,41,33,686,275,11,'#817f74');rounded(ink,43,35,682,271,10,'#d7cdb5');
    rounded(die,42,34,684,273,10,'#a2a2a2');
    ink.save();ink.beginPath();ink.roundRect(43,35,682,271,10);ink.clip();
    ink.fillStyle='#8c493d';ink.fillRect(40,143,688,7);ink.fillStyle='#444b50';ink.fillRect(40,154,688,4);
    ink.fillStyle='#4b4b42';ink.font='bold 17px Consolas, monospace';ink.fillText('КИТАЙ-ГОРОД',383,73);
    line(ink,369,82,637,82,1.3,'#9b9686');line(ink,367,116,637,116,1.3,'#9b9686');
    ink.font='italic 19px Georgia, serif';ink.fillStyle='#66645a';ink.fillText('полевая запись',384,107);
    rounded(ink,655,55,43,40,4,'#434842');ink.fillStyle='#e2d9c3';ink.font='bold 28px Arial';ink.fillText('A',665,84);
    // Broad felt-tip strokes. Slightly imperfect joins let the paper show through.
    ink.save();ink.transform(1,-.038,-.12,1,7,9);ink.lineCap='round';ink.lineJoin='round';
    function mark(dx,dy,width,colour){
      ink.save();ink.translate(dx,dy);ink.lineWidth=width;ink.strokeStyle=colour;
      ink.beginPath();ink.moveTo(100,77);ink.quadraticCurveTo(127,102,160,119);
      ink.moveTo(164,69);ink.quadraticCurveTo(127,97,96,124);
      ink.moveTo(202,74);ink.bezierCurveTo(230,40,302,40,281,73);
      ink.bezierCurveTo(268,90,231,103,198,122);ink.quadraticCurveTo(236,120,286,118);
      ink.stroke();ink.restore();
    }
    mark(0,0,17,'#292d2b');mark(1,-1.7,11,'rgba(39,44,41,.82)');
    ink.restore();
    for(let i=0;i<22500;i++){
      const x=next()*686+41,y=next()*272+35;
      ink.fillStyle=i%4?'rgba(91,74,46,.055)':'rgba(244,235,216,.17)';ink.fillRect(x,y,next()*2.2+.4,.55+next()*.8);
    }
    ink.restore();
    rounded(ink,115,171,538,120,53,'#79796b');rounded(ink,118,174,532,114,52,'#202322');
    rounded(die,116,172,536,118,53,'#666');
    rounded(ink,123,179,522,103,48,'#3b3e39');
    for(const cx of [222,546]){
      for(const [r,col] of [[56,'#1a1b1b'],[54,'#5b5e56'],[51,'#191a19']]){
        ink.beginPath();ink.arc(cx,239,r,0,2*PI);ink.fillStyle=col;ink.fill();
      }
    }
    // Hairline scratches and wear are sparse, and stay off the legible tape marking.
    for(let i=0;i<350;i++){
      const x=next()*W,y=next()*H;
      if(x>65&&x<320&&y<145)continue;
      line(ink,x,y,x+2+next()**3*23,y-1-next()*4,.6+next()*.5,'rgba(211,202,182,.18)');
    }
    for(const [cx,cy] of [[24,23],[744,23],[23,485],[745,485],[384,422]]){
      for(const [r,col,val] of [[9,'#171a1a',82],[7,'#737670',145],[5.7,'#7f8178',156]]){
        for(const [ctx,c] of [[ink,col],[die,'rgb('+[val,val,val]+')']]){
          ctx.beginPath();ctx.arc(cx,cy,r,0,2*PI);ctx.fillStyle=c;ctx.fill();
        }
      }
      for(const ctx of [ink,die]){
        ctx.save();ctx.translate(cx,cy);ctx.rotate(cx*.019);
        line(ctx,-4.8,0,4.8,0,2.1,ctx===ink?'#333735':'#444');
        line(ctx,0,-3.3,0,3.3,1.8,ctx===ink?'#383c39':'#505050');ctx.restore();
      }
    }
    for(let xx=48;xx<722;xx+=5){
      if(xx>135&&xx<633)continue;
      line(ink,xx,367,xx,452,1,'#494c4b');line(die,xx,367,xx,452,1.3,'#8e8e8e');
    }
    const height=die.getImageData(0,0,W,H).data,pixels=ink.getImageData(0,0,W,H).data;
    const normals=normalMap.getContext('2d'),finish=finishMap.getContext('2d');
    const ni=normals.createImageData(W,H),fi=finish.createImageData(W,H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=(y*W+x)*4,L=x>0?i-4:i,R=x<W-1?i+4:i,U=y>0?i-4*W:i,D=y<H-1?i+4*W:i;
      const j=next()-.5,dx=(height[L]-height[R])*.020+j*.048,dy=(height[D]-height[U])*.020;
      const inv=1/Math.hypot(dx,dy,1);
      ni.data[i]=128+127*dx*inv;ni.data[i+1]=128+127*dy*inv;ni.data[i+2]=128+127*inv;ni.data[i+3]=255;
      const printed=height[i]>158,metal=height[i]>138&&!printed&&pixels[i]>90;
      fi.data[i]=255;fi.data[i+1]=(metal?111:printed?194:144)+j*22;fi.data[i+2]=metal?183:3;fi.data[i+3]=255;
    }
    normals.putImageData(ni,0,0);finish.putImageData(fi,0,0);
    function texture(c,color=false){const t=new T.CanvasTexture(c);t.anisotropy=4;if(color)t.colorSpace=T.SRGBColorSpace;return t;}
    const orm=texture(finishMap),probe=boostEnvironment();
    const face=new T.MeshStandardMaterial({map:texture(paper,true),roughnessMap:orm,metalnessMap:orm,
      metalness:1,roughness:1,normalMap:texture(normalMap),normalScale:new T.Vector2(.7,.7),
      envMap:probe,envMapIntensity:.68});
    const trim=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.14,envMap:probe,envMapIntensity:.72});
    const materials={face,trim};
    assets.set(key,materials);return materials;
  }
  function makeCassette(g,distant){
    const m=cassetteMaterials(),w=.70,h=.438,depth=.061;
    function outline(contour,x,y,width,height,r){
      contour.moveTo(x+r,y);contour.lineTo(x+width-r,y);
      contour.quadraticCurveTo(x+width,y,x+width,y+r);contour.lineTo(x+width,y+height-r);
      contour.quadraticCurveTo(x+width,y+height,x+width-r,y+height);contour.lineTo(x+r,y+height);
      contour.quadraticCurveTo(x,y+height,x,y+height-r);contour.lineTo(x,y+r);contour.quadraticCurveTo(x,y,x+r,y);
      return contour;
    }
    const profile=outline(new T.Shape(),-w/2,-h/2,w,h,.018);
    const spindleY=.014;
    for(const x of [-.148,.148]){
      const hole=new T.Path();hole.absarc(x,spindleY,.045,0,2*PI,true);profile.holes.push(hole);
    }
    const window=outline(new T.Path(),-.084,spindleY-.021,.168,.042,.005);
    profile.holes.push(window);
    const shell=new T.ExtrudeGeometry(profile,{depth,bevelEnabled:true,bevelSize:.0034,bevelThickness:.0034,
      bevelSegments:distant?1:3,curveSegments:distant?4:9});
    shell.translate(0,0,-depth/2);
    const p=shell.attributes.position,n=shell.attributes.normal,uv=shell.attributes.uv;
    for(let i=0;i<p.count;i++){
      if(Math.abs(n.getZ(i))>.88)uv.setXY(i,.5+(n.getZ(i)<0?-1:1)*p.getX(i)/w,.5+p.getY(i)/h);
      else uv.setXY(i,.025+.018*(.5+p.getX(i)/w),.346+.03*p.getZ(i)/depth);
    }
    shell.clearGroups();g.add(new T.Mesh(shell,m.face));
    // The winding window exposes the edges of two tape packs against the back plate.
    for(const sign of [-1,1]){
      const z=sign*.008;
      box(g,'#252621',0,spindleY,z,.174,.049,.004,0,0,0,m.trim);
      for(const [side,r] of [[-1,.099],[1,.091]]){
        const x=side*.16;
        const arc=new T.RingGeometry(r-.016,r,distant?32:72,1,side<0?-.44:PI-.44,.88);
        primitive(g,arc,'#695443',x,spindleY,sign*.013,1,1,1,0,sign<0?PI:0,0,m.trim);
      }
      // The angled bottom guard, head ports and capstan sockets shape an actual cassette silhouette.
      const apron=new T.Shape();apron.moveTo(-.229,-.212);apron.lineTo(-.198,-.124);
      apron.quadraticCurveTo(-.196,-.119,-.190,-.119);apron.lineTo(.190,-.119);
      apron.quadraticCurveTo(.196,-.119,.198,-.124);apron.lineTo(.229,-.212);apron.closePath();
      const lip=new T.ExtrudeGeometry(apron,{depth:.006,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:1});
      primitive(g,lip,'#3b3d3c',0,0,sign*.031,1,1,1,0,sign<0?PI:0,0,m.trim);
      if(!distant)for(const x of [-.146,-.077,.077,.146]){
        const diameter=Math.abs(x)>.1?.012:.009;
        primitive(g,new T.CircleGeometry(diameter,12),'#181b1c',x,-.175,sign*.040,1,1,1,0,sign<0?PI:0,0,m.trim);
      }
      for(const x of [-.148,.148]){
        const hub=new T.RingGeometry(.024,.043,distant?20:36);
        primitive(g,hub,'#cec8b6',x,spindleY,sign*.018,1,1,1,0,sign<0?PI:0,0,m.trim);
        for(let i=0;i<6;i++){
          const a=i*PI/3+.12;
          box(g,'#bfb9aa',x+.024*Math.cos(a),spindleY+.024*Math.sin(a),sign*.015,.012,.007,.012,0,0,a,m.trim);
        }
      }
    }
    // The joined halves and recessed transport openings are visible on edge.
    box(g,'#262929',0,h/2+.001,0,w-.032,.003,.004,0,0,0,m.trim);
    for(const x of [-.14,0,.14])box(g,'#17191a',x,-h/2-.003,0,.075,.002,.033,0,0,0,m.trim);
  }

  // The casting is a continuous forged U. The same UV strip follows the iron
  // around the bend, including the machined ends and the worn enamel chamfers.
  function magnetFinish(){
    const key='forgedMagnetFinish';
    if(assets.has(key))return assets.get(key);
    const w=512,h=256,wrap=208;
    const color=document.createElement('canvas'),pbr=document.createElement('canvas');
    color.width=pbr.width=w;color.height=pbr.height=h;
    const ctx=color.getContext('2d'),surface=pbr.getContext('2d');
    const albedo=ctx.createImageData(w,h),packed=surface.createImageData(w,h);
    let seed=49283;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const grain=new Float32Array(64*64);
    for(let i=0;i<grain.length;i++)grain[i]=random();
    function noise(x,y){
      const ix=Math.floor(x),iy=Math.floor(y);
      let u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);
      const a=grain[(iy&63)*64+(ix&63)],b=grain[(iy&63)*64+((ix+1)&63)];
      const c=grain[((iy+1)&63)*64+(ix&63)],d=grain[((iy+1)&63)*64+((ix+1)&63)];
      return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,t=(x+.5)/w,at=Math.min(t,1-t);
      const crown=Math.sin(4*PI*(y+.5)/wrap)**6;
      const large=noise(x*.034,y*.047),mid=noise(x*.14,y*.18);
      const tooth=random(),brushing=noise(x*.024,y*2.7);
      const cut=y>=wrap||at<.062;
      const score=.49*large+.31*mid+.20*tooth+crown*.20+(at<.083?.075:0);
      const worn=!cut&&score>.853,oxide=!cut&&!worn&&score>.812;
      let r,g,b,rough,metal,relief;
      if(cut||worn){
        const val=(cut?151:123)+26*large+18*(brushing-.5)+13*(tooth-.5);
        r=val+7;g=val+5;b=val;rough=cut?96:125;metal=cut?191:163;relief=115+17*brushing;
      }else if(oxide){
        r=86+19*mid;g=64+14*mid;b=56+14*mid;rough=181;metal=96;relief=116;
      }else{
        const v=15*(large-.5)+8*(mid-.5)+8*(tooth-.5);
        r=144+v*1.35;g=47+v*.80;b=43+v*.65;rough=107+29*large;metal=20;relief=137+16*mid+9*tooth;
      }
      if(y<wrap&&Math.abs(at-.062)<.0017){r*=.46;g*=.46;b*=.46;rough=138;}
      const data=albedo.data;data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=255;
      const m=packed.data;m[i]=relief;m[i+1]=rough;m[i+2]=metal;m[i+3]=255;
    }
    ctx.putImageData(albedo,0,0);surface.putImageData(packed,0,0);
    // The pole marks are screen printed on the enamel just below the ground faces.
    for(const [x,sign,label] of [[.103,1,'N'],[.897,-1,'S']]){
      ctx.save();ctx.translate(w*x,wrap/4);ctx.transform(0,sign,sign,0,0,0);
      ctx.scale(.68,1);ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#cec3a7';ctx.fillText(label,0,0);ctx.restore();
    }
    for(let i=0;i<72;i++){
      const x=random()*w,y=random()*wrap;
      ctx.strokeStyle=i%4?'rgba(75,63,59,.30)':'rgba(185,174,157,.52)';
      ctx.lineWidth=.38+random()*.55;ctx.beginPath();ctx.moveTo(x,y);
      ctx.lineTo(x+2+random()*11,y+(random()-.5)*7);ctx.stroke();
    }
    const map=new T.CanvasTexture(color),wear=new T.CanvasTexture(pbr);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=wear.anisotropy=4;
    const material=new T.MeshStandardMaterial({map,roughness:1,roughnessMap:wear,
      metalness:1,metalnessMap:wear,bumpMap:wear,bumpScale:.0013,
      envMap:boostEnvironment(),envMapIntensity:.74});
    assets.set(key,material);return material;
  }
  function magnetCasting(far){
    const radius=.198,leg=.264,length=leg*2+PI*radius;
    const stations=[0,.004,.014,.060,.064,.067,.070,.075,.082,.14,.21,leg];
    const steps=far?15:36,sides=far?12:28,p=[],normals=[],uv=[],indices=[];
    for(let j=1;j<=steps;j++)stations.push(leg+PI*radius*j/steps);
    for(const d of [.21,.14,.082,.075,.070,.067,.064,.060,.014,.004,0])stations.push(length-d);
    for(const d of stations){
      const ang=PI+Math.max(0,Math.min(PI,(d-leg)/radius));
      const nx=Math.cos(ang),ny=Math.sin(ang);
      const x=nx*radius,y=ny*radius+Math.max(0,leg-d,d-leg-PI*radius)-.026;
      const at=Math.min(d,length-d);
      const turn=Math.max(0,-ny);
      const bevel=.94+.06*Math.min(at/.004,1);
      const shoulder=1+.075*turn;
      const waist=1-.022*Math.max(0,1-Math.abs(at-.070)/.005);
      const a=.084*bevel*shoulder*waist,b=.073*bevel*(1+.11*turn)*waist;
      for(let j=0;j<=sides;j++){
        const angle=2*PI*j/sides,cs=Math.cos(angle),sn=Math.sin(angle);
        const u=Math.sign(cs)*Math.pow(Math.abs(cs),.49),v=Math.sign(sn)*Math.pow(Math.abs(sn),.49);
        p.push(x+nx*a*u,y+ny*a*u,b*v);
        const h=Math.sign(u)*Math.abs(u)**3.08/a,z=Math.sign(v)*Math.abs(v)**3.08/b;
        const scale=1/Math.hypot(h,z);normals.push(nx*h*scale,ny*h*scale,z*scale);
        uv.push(d/length,1-(.5+j/sides*207)/256);
      }
    }
    const stride=sides+1;
    for(let i=1;i<stations.length;i++)for(let j=0;j<sides;j++){
      const a=(i-1)*stride+j,b=a+stride;
      indices.push(a,b,a+1,b,b+1,a+1);
    }
    for(const end of [0,1]){
      const row=end?(stations.length-1)*stride:0,cap=p.length/3,centerX=end?radius:-radius;
      p.push(centerX,leg-.026,0);normals.push(0,1,0);uv.push(.5,.086);
      for(let j=0;j<=sides;j++){
        const k=(row+j)*3;p.push(p[k],p[k+1],p[k+2]);normals.push(0,1,0);
        uv.push(.5+(p[k]-centerX)*4,.086+p[k+2]);
      }
      for(let j=0;j<sides;j++){
        const a=cap+1+j;
        if(end)indices.push(cap,a+1,a);else indices.push(cap,a,a+1);
      }
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geom.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(indices);geom.computeBoundingSphere();
    return geom;
  }
  function makeMagnet(g,distant){
    const casting=new T.Mesh(magnetCasting(distant),magnetFinish());
    casting.rotation.set(.16,-.28,-.14);g.add(casting);
  }

  function bootMaterial(){
    if(assets.has('splitBootMaterial'))return assets.get('splitBootMaterial');
    const size=512;
    const canvas=()=>{const c=document.createElement('canvas');c.width=c.height=size;return c;};
    const color=canvas(),surface=canvas(),g=color.getContext('2d'),h=surface.getContext('2d');
    g.fillStyle='#504b4c';g.fillRect(0,0,size,size);
    h.fillStyle='#adadad';h.fillRect(0,0,size,size);
    // The lateral and medial quarters are cut pieces; the eyestay runs back to the collar.
    function panel(path,ink,rough,thread){
      for(const [ctx,fill] of [[g,ink],[h,rough]]){
        ctx.fillStyle=fill;ctx.fill(path);
      }
      if(thread){
        g.strokeStyle='#282628';g.lineWidth=4;g.stroke(path);
        g.strokeStyle=thread;g.lineWidth=1.2;g.setLineDash([3,3]);g.stroke(path);g.setLineDash([]);
      }
    }
    for(const mirror of [false,true]){
      for(const ctx of [g,h]){ctx.save();if(mirror){ctx.translate(size,0);ctx.scale(-1,1);}}
      panel(new Path2D('M -4 23 Q 28 16 75 29 L 99 59 Q 120 89 146 97 L 178 122 L 164 164 Q 137 174 127 203 L 114 275 L -4 282 Z'),
        '#655757','#b7b7b7','#96847b');
      panel(new Path2D('M -5 167 Q 38 181 68 158 Q 89 142 122 149 L 151 159 L 129 177 Q 92 174 73 195 L 50 237 L -5 248 Z'),
        '#393839','#868686','#6f6862');
      panel(new Path2D('M 166 4 L 212 9 Q 221 74 219 101 Q 220 132 237 169 L 219 184 Q 196 160 186 134 Q 174 98 150 85 L 157 58 L 176 69 Z'),
        '#574a49','#999999','#918076');
      // Narrow reflective piping inset into the back quarter.
      g.beginPath();g.moveTo(12,181);g.bezierCurveTo(57,189,72,148,124,159);
      g.strokeStyle='#a49c93';g.lineWidth=3.5;g.stroke();
      for(const ctx of [g,h])ctx.restore();
    }
    panel(new Path2D('M 0 249 Q 85 258 145 242 Q 193 232 212 206 Q 225 190 255 198 Q 279 191 295 207 Q 316 230 365 241 Q 424 254 512 249 L 512 282 L 0 282 Z'),
      '#3a393a','#929292','#796f68');
    g.beginPath();g.moveTo(256,279);g.bezierCurveTo(255,259,260,238,257,220);
    g.strokeStyle='#282527';g.lineWidth=3.5;g.stroke();
    g.beginPath();g.moveTo(260,278);g.quadraticCurveTo(264,246,260,226);
    g.strokeStyle='#605958';g.lineWidth=1.2;g.stroke();
    // Lining, soft midsole and traction rubber occupy separate strips of the same atlas.
    g.fillStyle='#27272b';g.fillRect(0,284,size,23);
    g.fillStyle='#716c69';g.fillRect(0,309,size,12);
    g.fillStyle='#776f68';g.fillRect(0,322,size,73);
    g.fillStyle='#5e5654';g.fillRect(0,388,size,10);
    g.fillStyle='#353336';g.fillRect(0,400,size,112);
    h.fillStyle='#b9b9b9';h.fillRect(0,284,size,115);
    h.fillStyle='#a2a2a2';h.fillRect(0,400,size,112);
    // Shallow moulded flutes follow the sidewall around to the forefoot.
    for(let i=0;i<34;i++){
      const x=i*16-15;g.beginPath();g.moveTo(x,390);g.quadraticCurveTo(x+13,364,x+23,348);
      g.strokeStyle='rgba(57,47,45,.28)';g.lineWidth=2;g.stroke();
    }
    const albedo=g.getImageData(0,0,size,size),rough=h.getImageData(0,0,size,size);
    let seed=312;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const n=(seed/4294967296-.5),i=4*(y*size+x);
      const mesh=y<248&&albedo.data[i+0]===80&&albedo.data[i+1]===75;
      const grain=mesh ? n*9+(((x+y)%5===0||(x-y)%7===0)?-11:3) : n*(y>320?9:13);
      for(let k=0;k<3;k++){
        albedo.data[i+k]+=grain;rough.data[i+k]+=n*22+(mesh?15:0);
      }
    }
    g.putImageData(albedo,0,0);h.putImageData(rough,0,0);
    const map=new T.CanvasTexture(color);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const relief=new T.CanvasTexture(surface);relief.anisotropy=4;
    const mat=new T.MeshStandardMaterial({map,roughness:.92,roughnessMap:relief,bumpMap:relief,bumpScale:.0011,
      envMap:boostEnvironment(),envMapIntensity:.35,metalness:.035});
    assets.set('splitBootMaterial',mat);return mat;
  }
  function buildHoof(side,distant){
    const key='technicalBoot/'+side+'/'+distant;
    if(props.has(key))return props.get(key).clone(true);
    const g=group(null,'Split-toe runner'),positions=[],uv=[],indices=[];
    // Outsole first, then the upper, then the rolled opening and its recessed lining.
    // Sections are [height, half width, heel, toe, cleft depth, atlas row].
    const rows=[
      [-.211,.090,-.134,.200,.025,492],[-.206,.098,-.144,.210,.033,480],
      [-.189,.101,-.148,.215,.035,438],[-.181,.100,-.148,.215,.034,409],
      [-.180,.100,-.148,.215,.034,395],[-.157,.101,-.149,.216,.031,350],
      [-.151,.098,-.143,.212,.029,324],[-.149,.096,-.139,.208,.028,278],
      [-.133,.096,-.136,.206,.032,254],[-.107,.092,-.132,.193,.026,220],
      [-.085,.087,-.130,.155,.011,178],[-.057,.082,-.127,.124,.003,148],
      [-.026,.080,-.124,.105,0,115],[.008,.076,-.119,.089,0,87],
      [.035,.074,-.118,.072,0,53],[.059,.078,-.118,.062,0,23],
      [.071,.078,-.117,.060,0,12],[.077,.074,-.114,.057,0,15],
      [.077,.073,-.113,.056,0,291],[.073,.065,-.105,.050,0,296],
      [.028,.057,-.098,.041,0,301]
    ];
    function point(index,a){
      const [y,w,heel,toe,split]=rows[index],front=Math.cos(a),s=Math.sin(a);
      const forward=Math.max(0,front),heelWeight=Math.max(0,-front);
      const narrow=1-.19*heelWeight-.035*(1-Math.abs(front));
      const x=w*Math.sign(s)*Math.pow(Math.abs(s),.88)*narrow-side*.011*forward*forward;
      const z=(toe+heel)*.5+(toe-heel)*.5*Math.sign(front)*Math.pow(Math.abs(front),.82)
        -split*Math.exp(-a*a/.021);
      const rocker=index<10?.012*Math.pow(forward,4)+.007*Math.pow(heelWeight,5):0;
      const ankle=Math.min(1,Math.max(0,(index-12)/4));
      return [x,y+rocker+ankle*(.021*forward-.020*s*s),z];
    }
    const sectors=distant?24:48,stride=sectors+1;
    for(let row=0;row<rows.length;row++)for(let j=0;j<=sectors;j++){
      const u=j/sectors,angle=(2*u-1)*PI;
      positions.push(...point(row,angle));uv.push(u,1-rows[row][5]/512);
      if(!row||!j)continue;
      const b=row*stride+j,a=b-1,d=b-stride,c=d-1;
      indices.push(c,d,b,c,b,a);
    }
    // Underside and fabric footbed; real openings remain visible at grazing angles.
    for(const [row,y,atlas] of [[0,-.212,488],[rows.length-1,.035,302]]){
      const center=positions.length/3;positions.push(0,y,-.035);uv.push(.50,1-atlas/512);
      for(let k=0;k<sectors;k++){
        const a=row*stride+k,b=a+1;
        if(row===0)indices.push(center,b,a);else indices.push(center,a,b);
      }
    }
    const shell=new T.BufferGeometry();
    shell.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shell.setIndex(indices);shell.computeVertexNormals();
    g.add(new T.Mesh(shell,bootMaterial()));
    // Braided, crossover speed laces follow the top of the last, inside leather eyelets.
    const laced=[10,11,12,13,14],spread=.56;
    for(let j=0;j<laced.length;j++)for(const dir of [-1,1]){
      const ring=laced[j],a=point(ring,dir*spread);
      oval(g,'#787271',a[0],a[1]+.002,a[2]+.001,.008,.004,.006);
      if(j===laced.length-1)continue;
      const b=point(laced[j+1],-dir*spread);
      const midway=point(ring,0),next=point(laced[j+1],0);
      const arch=[(midway[0]+next[0])*.5,(midway[1]+next[1])*.5+.005,
        (midway[2]+next[2])*.5+(dir>0?.005:.001)];
      const cord=dir>0?'#aaa299':'#8c847f';
      rod(g,cord,a,arch,.0034);rod(g,cord,arch,b,.0034);
    }
    // With no logo, the narrow woven heel loop and tiny amber tongue pip are the identifying mark.
    const loop=[[-.016,.043,-.114],[-.019,.100,-.130],[.014,.103,-.129],[.017,.046,-.114]];
    for(let i=1;i<loop.length;i++)rod(g,'#966f55',loop[i-1],loop[i],.0058);
    box(g,'#b67e50',0,.077,.064,.036,.009,.005,-.27);
    if(!distant)for(const z of [-.096,-.066,.028,.060,.094,.127,.158])for(const dir of [-1,1]){
      box(g,'#353335',dir*.042,-.211+Math.max(0,z-.10)*.11,z,.067,.013,.015,0,dir*.33);
    }
    props.set(key,finish(g));return g.clone(true);
  }
  function makeHooves(g,distant){
    for(const side of [-1,1]){
      const shoe=buildHoof(side,distant);
      shoe.position.set(side*.111,-side*.035,side*.068);
      shoe.rotation.set(.07+side*.07,.76+side*.11,-.04*side);
      g.add(shoe);
    }
  }
  function hoofShoe(side){return buildHoof(side,false);}
  function pickup(type){
    const key='pickup/'+type;
    if(!props.has(key)){
      const lod=new T.LOD();lod.name=key;
      for(const far of [false,true]){
        const g=group(null,key+(far?'Far':'Near'));
        switch(type){
          case 'coin':makeSoundCoin(g,far);break;
          case 'double':makeCassette(g,far);break;
          case 'magnet':makeMagnet(g,far);break;
          case 'hooves':makeHooves(g,far);break;
          case 'energy':makeLitCan(g,far);break;
          case 'pink':makeGlaze(g,far);break;
          default:throw new Error('Неизвестный бонус '+type);
        }
        lod.addLevel(finish(g),far?13:0,.08);
      }
      props.set(key,lod);
    }
    return props.get(key).clone(true);
  }
  window.KGActors={person,pose,obstacle,pickup,hoofShoe,shadow,ready,busReady,get policeError(){return officerFailure;},get policeLoaded(){return !!officerAsset;}};
})();
