/* The route is measured in metres. Only the sections around the camera are attached. */
(function (global) {
  'use strict';
  const T = global.THREE;
  const block = 16;
  const metro = {entry:288, lower:320, vestibule:400, market:480, gates:576, concourse:640, upper:672, exit:704, depth:7.2};
  const firstReturnBlock=metro.exit/block, districtStart=metro.exit+2*block;
  const districtLength=6*block;
  const districts=['Солянка','Улица Забелина','Старосадский переулок'].map(name=>({id:'street',name}));
  const districtEnd=districtStart+districts.length*districtLength, period=districtEnd+2*block;
  function districtIndex(position,lap){
    const section=Math.floor((position-districtStart)/districtLength);
    return Math.abs(lap%2)===1?districts.length-1-section:section;
  }
  const parkedBusDistance=12.1;
  const turnstileStation=metro.gates+block+6;
  const passageGateRows=[metro.lower+4,metro.upper-4];
  const gateSpacing=.90, outerGateX=4.05;
  const allGateRows=[...passageGateRows,turnstileStation];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const phase = s => ((s % period) + period) % period;
  // Lateral displacement in game metres. The underpass stays straight.
  const streetAxes = [[0,0],[56,7.8],[152,7.8],[193,6.1],[224,3.8],[269,0],[districtStart,0]];
  // The interchangeable street sections have matching approach and exit tangents.
  for(let base=districtStart;base<districtEnd;base+=districtLength){
    streetAxes.push([base+32,2.1],[base+64,-1.7],[base+districtLength,0]);
  }
  streetAxes.push([period,0]);
  const centerline = new Float32Array(period+1);
  for(let i=1;i<streetAxes.length;i++){
    const [start,a]=streetAxes[i-1],[end,b]=streetAxes[i];
    for(let s=start;s<=end;s++)centerline[s]=a+(b-a)*(.5-.5*Math.cos(Math.PI*(s-start)/(end-start)));
  }
  function roadLine(s){
    const p=phase(s),n=Math.floor(p);
    return centerline[n]+(centerline[n+1]-centerline[n])*(p-n);
  }
  const roadSlope=s=>(roadLine(s+1)-roadLine(s-1))*.5;
  const sections = [
    [80, 'shayba', 'Шайба'], [144, 'club', 'КЛУБ-КЛУБ'], [224, 'park', 'Парк «Горка»'],
    [metro.entry, 'wall', 'Китайгородская стена'], [metro.lower, 'metro', 'Спуск в метро'],
    [metro.vestibule, 'metro', 'Мозаичный переход'], [metro.market, 'metro', 'Арочный вестибюль'],
    [560, 'metro', 'Подземный рынок'], [metro.concourse, 'metro', 'Турникетный зал'],
    [metro.exit, 'metro', 'Выход на Славянскую площадь'], [districtStart, 'street', 'Славянская площадь'],
    [period, 'street', 'Покровка']
  ].map(([end,id,name]) => ({end,id,name}));
  function zone(s) {
    const p=phase(s);
    if(p>=districtStart && p<districtEnd)return districts[districtIndex(p,Math.floor(s/period))];
    return sections.find(z=>p<z.end);
  }
  function ground(s,x=0) {
    const p = phase(s);
    if (p>=metro.entry && p<metro.exit) return global.KGEntrance.height(p,metro);
    if (p>=144 && p<224) {
      const terrace = clamp(Math.min((p-148)/15,(218-p)/19),0,1);
      return terrace*(0.62+0.92*clamp((x-0.8)/1.35,0,1));
    }
    return 0;
  }
  const clubRoom={entrance:88, exit:140};
  function clubBlend(s, start, end, fadeIn, fadeOut) {
    const p=phase(s);
    const u=clamp(Math.min((p-start)/fadeIn,(end-p)/fadeOut),0,1);
    return u*u*(3-2*u);
  }
  // The lens and the runner cross each threshold at different times.
  const clubInterior=s=>clubBlend(s,clubRoom.entrance,clubRoom.exit,4,4);
  const clubPace=s=>clubBlend(s,61,163,27,23);
  function ceiling(s) {
    const p=phase(s);
    if(p>=clubRoom.entrance-.6&&p<=clubRoom.exit+.6)return 4.2;
    if(p>=metro.lower&&p<metro.upper)return -metro.depth+stationDimensions(p).height;
    return global.KGEntrance.ceiling(p,metro);
  }
  function cameraGround(s,x){
    const p=phase(s),r=Math.min(p-metro.entry,metro.exit-p);
    if(r < -3 || r > 23)return ground(s,x);
    // A continuous camera rail bridges all three flights and their landings.
    const u=clamp((r+3)/26,0,1);
    return -metro.depth*u*u*(3-2*u);
  }
  function clubGain(s) {
    const d = Math.abs(phase(s)-112);
    const v = 1-clamp((d-14)/38,0,1);
    return v*v*(3-2*v);
  }
  function underground(s) {
    const level=clamp((-ground(s,0)-1.0)/(metro.depth-2),0,1);
    return level*level*(3-2*level);
  }
  function onEntryStairs(s) {
    const p=phase(s);
    return (p>=metro.entry&&p<metro.entry+20)||(p>metro.exit-20&&p<=metro.exit);
  }
  function stationNight(s) {
    const p=phase(s),a=clamp((p-232)/53,0,1)*clamp((districtStart-p)/30,0,1);
    return a*a*(3-2*a);
  }
  function entranceView(s) {
    const r=phase(s)-metro.entry;
    const ease=v=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
    return ease((r+29)/19)*(1-ease((r-1)/11));
  }
  function turnstileDistance(s) {
    const p=phase(s);
    let nearest=period;
    for(const at of allGateRows){
      const gap=Math.abs(p-at);
      nearest=Math.min(nearest,gap,period-gap);
    }
    return nearest;
  }
  function passageGateOffset(s) {
    let nearest=Infinity;
    for(const at of passageGateRows){
      const offset=phase(s-at+period/2)-period/2;
      if(Math.abs(offset)<Math.abs(nearest))nearest=offset;
    }
    return nearest;
  }
  function passageGateHeight(offset,x) {
    if(Math.abs(offset)>1 || Math.abs(x)>outerGateX+.38)return 0;
    const cabinet=-outerGateX+gateSpacing*Math.round((x+outerGateX)/gateSpacing);
    if(Math.abs(x-cabinet)<.17+.22)return 1.03;
    // Closed glass leaves sit just behind the midpoint of the cabinets.
    return Math.abs(offset-.17)<.22 ? .91 : 0;
  }
  function rng(seed) {
    let a=seed>>>0;
    return () => { a = (Math.imul(a,1664525) + 1013904223)>>>0; return a/4294967296; };
  }
  function canvasMap(w,h,draw,wrap=false) {
    const canvas = document.createElement('canvas'); canvas.width=w; canvas.height=h;
    draw(canvas.getContext('2d'),w,h);
    const t = new T.CanvasTexture(canvas);
    if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace;
    else if (T.sRGBEncoding) t.encoding=T.sRGBEncoding;
    if (wrap) t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=4;
    return t;
  }
  function pavement(seed,interior) {
    const random = rng(seed);
    return canvasMap(640,640,(g,w,h)=>{
      g.fillStyle=interior?'#69666b':'#504b56';g.fillRect(0,0,w,h);
      const height=interior?80:32, width=interior?80:72;
      for(let row=0;row<h/height;row++) {
        const shift=(row%2 && !interior)?width/2:0;
        for(let j=-1;j<Math.ceil(w/width);j++) {
          const x=j*width+shift,y=row*height,n=Math.round(random()*19);
          g.fillStyle=interior?'rgb('+(123+n)+','+(119+n)+','+(122+n)+')':'rgb('+(98+n)+','+(91+n)+','+(100+n)+')';
          g.fillRect(x+1,y+1,width-2,height-2);
          g.fillStyle='rgba(236,212,205,.20)';g.fillRect(x+1,y+1,width-2,1.3);
          g.fillStyle='rgba(42,40,53,.13)';g.fillRect(x+1,y+height-2,width-2,1);
        }
      }
      for(let i=0;i<39000;i++){
        g.fillStyle=random()>.42?'rgba(45,34,41,.11)':'rgba(250,229,213,.13)';
        g.fillRect(random()*w,random()*h,random()*3+.6,random()*1.8+.6);
      }
      if(!interior) for(let i=0;i<135;i++) {
        const x=random()*w,y=random()*h;
        g.fillStyle='rgba(57,56,74,.12)';g.beginPath();g.ellipse(x,y,3+random()*54,1+random()*4,0,0,Math.PI*2);g.fill();
      }
    },true);
  }
  function brickMap() {
    const random=rng(784);
    return canvasMap(512,512,(g,w,h)=>{
      g.fillStyle='#96766e';g.fillRect(0,0,w,h);
      for(let r=0;r<32;r++)for(let k=-1;k<16;k++){
        const x=k*32+(r%2?16:0), y=r*16, n= random()*27|0;
        g.fillStyle='rgb('+(137+n)+','+(71+n*.7|0)+','+(63+n*.72|0)+')';
        g.fillRect(x+1,y+1,30+random(),14);
        g.fillStyle='rgba(70,42,45,.28)';g.fillRect(x+1,y+14,31,1);
      }
      for(let i=0;i<45000;i++){g.fillStyle=random()>.45?'rgba(41,23,26,.13)':'rgba(238,207,172,.15)';g.fillRect(random()*w,random()*h,2,1);}
    },true);
  }
  function curbNeon(side,at){
    const section=Math.floor(at/4);
    return (section+(side>0?2:0))%4===0?'#30ddfc':'#ff359e';
  }
  // Batching preserves local detail while the render cost scales with visible blocks.
  const colorCache = new Map();
  function tint(hex) {
    if(!colorCache.has(hex)) colorCache.set(hex,new T.Color(hex));
    return colorCache.get(hex);
  }
  function roadCurbLight(positions,lenses,streetStart,line){
    const origin=line(streetStart);
    const strips=lenses.map(({points,color})=>{
      const vertices=[];
      for(let i=0;i<points.length;i+=3){
        const z=points[i+2];
        vertices.push(new T.Vector3(points[i]+line(streetStart-z)-origin,points[i+1],z));
      }
      const [a,b,c,d]=vertices;
      return {color:tint(color),near:a.z,far:d.z,first:new T.Triangle(a,b,c),second:new T.Triangle(a,c,d)};
    });
    const data=new Float32Array(positions.length/3*4);
    const vertex=new T.Vector3(),closest=new T.Vector3();
    for(let start=0;start<positions.length;start+=12){
      // Each road quad lies in a single length of curb. At a colour change,
      // the two neighbouring quads have their own vertices and keep their own hue.
      const z=(positions[start+2]+positions[start+8])*.5;
      const active=strips.filter(strip=>strip.far<=z&&z<=strip.near);
      for(let i=start;i<start+12;i+=3){
        const out=i/3*4;
        vertex.fromArray(positions,i);
        let nearest=null,best=Infinity;
        for(const strip of active){
          const d1=vertex.distanceToSquared(strip.first.closestPointToPoint(vertex,closest));
          const d2=vertex.distanceToSquared(strip.second.closestPointToPoint(vertex,closest));
          const distance=Math.min(d1,d2);
          if(distance<best){best=distance;nearest=strip;}
        }
        if(nearest)nearest.color.toArray(data,out);
        data[out+3]=nearest?Math.sqrt(best):1000;
      }
    }
    return new T.BufferAttribute(data,4);
  }
  class Batch {
    constructor(streetStart=0){this.bins = new Map();this.streetStart=streetStart;this.curbLenses=[];}
    quad(mat,pts,col='#ffffff',uv=mat?.userData?.quadUV||[0,0,1,0,1,1,0,1]){
      if(!this.bins.has(mat))this.bins.set(mat,{p:[],uv:[],c:[],i:[]});
      const b=this.bins.get(mat),n=b.p.length/3, c=tint(col);
      if(mat.userData.tileMetres){
        // Project each face at architectural scale, including narrow returns and soffits.
        const ax=pts[3]-pts[0],ay=pts[4]-pts[1],az=pts[5]-pts[2];
        const bx=pts[6]-pts[0],by=pts[7]-pts[1],bz=pts[8]-pts[2];
        const nx=Math.abs(ay*bz-az*by),ny=Math.abs(az*bx-ax*bz),nz=Math.abs(ax*by-ay*bx);
        const top=ny>nx&&ny>nz,side=nx>=nz,tile=mat.userData.tileMetres;
        uv=[];
        for(let i=0;i<12;i+=3){
          const x=pts[i],y=pts[i+1],z=pts[i+2]-this.streetStart;
          uv.push((top||!side?x:z)/tile,(top?z:y)/tile);
        }
      }
      b.p.push(...pts);b.uv.push(...uv);b.i.push(n,n+1,n+2,n,n+2,n+3);
      const lift=mat.userData.woodTintLift||0;
      const red=Math.round((c.r+(1-c.r)*lift)*65535);
      const green=Math.round((c.g+(1-c.g)*lift)*65535);
      const blue=Math.round((c.b+(1-c.b)*lift)*65535);
      for(let k=0;k<4;k++)b.c.push(red,green,blue);
    }
    box(mat,x,y,z,w,h,d,col) {
      const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,n=z+d/2,f=z-d/2;
      this.quad(mat,[l,b,n,r,b,n,r,t,n,l,t,n],col);
      this.quad(mat,[r,b,f,l,b,f,l,t,f,r,t,f],col);
      this.quad(mat,[r,b,n,r,b,f,r,t,f,r,t,n],col);
      this.quad(mat,[l,b,f,l,b,n,l,t,n,l,t,f],col);
      this.quad(mat,[l,t,n,r,t,n,r,t,f,l,t,f],col);
      this.quad(mat,[l,b,f,r,b,f,r,b,n,l,b,n],col);
    }
    ring(mat,x,y,z,levels,n,col) {
      for(let k=1;k<levels.length;k++) {
        const [ra,ya]=levels[k-1], [rb,yb]=levels[k];
        for(let i=0;i<n;i++) {
          const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
          const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
          this.quad(mat,[x+ra*cb,y+ya,z+ra*sb,x+ra*ca,y+ya,z+ra*sa,x+rb*ca,y+yb,z+rb*sa,x+rb*cb,y+yb,z+rb*sb],col);
        }
      }
    }
    beam(mat,a,b,width,col) {
      const A=new T.Vector3(...a),B=new T.Vector3(...b),dir=B.clone().sub(A).normalize();
      const axis=Math.abs(dir.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
      const u=dir.clone().cross(axis).normalize().multiplyScalar(width/2),v=dir.clone().cross(u).normalize().multiplyScalar(width/2);
      const corners=(q)=>[q.clone().add(u).add(v),q.clone().sub(u).add(v),q.clone().sub(u).sub(v),q.clone().add(u).sub(v)];
      const s=corners(A), e=corners(B);
      for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(mat,[...s[i].toArray(),...e[i].toArray(),...e[j].toArray(),...s[j].toArray()],col);}
    }
    finish(group,streetStart,line=roadLine,frontageChord) {
      this.bins.forEach((b,m)=>{
        if(streetStart!==undefined){
          const origin=line(streetStart),end=line(streetStart+block);
          // The centre of the road follows the curve. Beyond the kerb, keep each
          // frontage on its chord so inset windows stay ahead of the backing wall.
          for(let i=0;i<b.p.length;i+=3){
            const along=-b.p[i+2],curve=line(streetStart+along)-origin;
            const frontage=frontageChord ?? (streetStart<144 || (streetStart>=districtStart && streetStart<districtEnd));
            const weight=frontage?clamp((Math.abs(b.p[i])-5)/.83,0,1):0;
            b.p[i]+=curve+weight*((end-origin)*(along/block)-curve);
          }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
        if(b.lampRanges){
          const vertices=g.getAttribute('position'),sample=new T.Vector3();
          group.userData.roadLamps=b.lampRanges.map(([start,end])=>{
            const centre=new T.Vector3();
            for(let i=start;i<end;i++)centre.add(sample.fromBufferAttribute(vertices,i));
            return centre.multiplyScalar(1/(end-start));
          });
        }
        if(m.userData.wetCurbReceiver)g.setAttribute('curbLight',roadCurbLight(b.p,this.curbLenses,streetStart,line));
        if(m.userData.clubFloor){
          const uv1=[];
          for(let i=0;i<b.p.length;i+=3)uv1.push((b.p[i]+9)/18,(this.streetStart-b.p[i+2]-88)/52);
          g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
        }
        g.setAttribute('color',new T.Uint16BufferAttribute(b.c,3,true));g.setIndex(b.i);g.computeBoundingSphere();
        if(!m.isMeshBasicMaterial || m.envMap)g.computeVertexNormals();
        if(m.userData.barrelVault){
          const points=g.getAttribute('position'),normals=g.getAttribute('normal'),shared=new Map();
          for(let i=0;i<points.count;i++){
            const key=[points.getX(i),points.getY(i),points.getZ(i)].map(n=>Math.round(n*1000)).join('/');
            if(!shared.has(key))shared.set(key,[]);
            shared.get(key).push(i);
          }
          const average=new T.Vector3(),normal=new T.Vector3();
          for(const corners of shared.values()){
            if(corners.length<2)continue;
            average.set(0,0,0);
            for(const i of corners)average.add(normal.fromBufferAttribute(normals,i));
            average.normalize();
            for(const i of corners)normals.setXYZ(i,average.x,average.y,average.z);
          }
        }
        // The street geometry is static. Normalized bytes retain directions to
        // within half a degree and leave the authored vertex positions untouched.
        const normals=g.getAttribute('normal');
        if(normals){
          const packed=new Int8Array(normals.array.length);
          for(let i=0;i<packed.length;i++)packed[i]=Math.round(normals.array[i]*127);
          g.setAttribute('normal',new T.BufferAttribute(packed,3,true));
        }
        const mesh=new T.Mesh(g,m);
        mesh.userData.bakedSurface=true;
        mesh.matrixAutoUpdate=false;
        group.add(mesh);
      });
      this.bins.clear();
    }
  }
  function labelMap(label,bg,fg,sub) {
    return canvasMap(512,160,(g,w,h)=>{
      g.fillStyle=bg;g.fillRect(0,0,w,h);
      g.strokeStyle=fg;g.globalAlpha=.54;g.lineWidth=2;g.strokeRect(7,7,w-14,h-14);g.globalAlpha=1;
      g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
      let size=label.length>13?41:label.length>8?50:64;g.font='700 '+size+'px Arial';
      while(g.measureText(label).width>w-32)g.font='700 '+(--size)+'px Arial';
      g.fillText(label,w/2,sub?h*.41:h*.52);
      if(sub){g.font='500 23px Arial';g.fillText(sub,w/2,h*.75);}
    });
  }
  function makeMaterials(){
    const lit=opts=>new T.MeshLambertMaterial(Object.assign({vertexColors:true,side:T.DoubleSide},opts));
    const basic=opts=>new T.MeshBasicMaterial(Object.assign({vertexColors:true,side:T.DoubleSide},opts));
    const mats={
      solid:lit(), light:basic(), tile:lit({map:pavement(29,true)}),facades:[], signs:new Map()
    };
    if(!global.KGCityMasonry.brick)mats.brick=lit({map:brickMap()});
    const undergroundArt=global.KGMetroArt||{};
    function subwaySurface(key,fallback,repeat,glow) {
      const material=lit({map:fallback,emissive:glow});
      if(undergroundArt[key])new T.TextureLoader().load(undergroundArt[key],texture=>{
        texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
        if(repeat)texture.wrapS=texture.wrapT=T.RepeatWrapping;
        material.map=texture;material.needsUpdate=true;
      });
      return material;
    }
    const printAtlas=new T.TextureLoader().load(global.KGPassengerPosters.image);
    printAtlas.colorSpace=T.SRGBColorSpace;
    printAtlas.anisotropy=8;
    mats.metroPrint=basic({map:printAtlas,toneMapped:false});
    mats.metroPrint.name='Оригинальные плакаты Московского транспорта';
    // Left half holds the lamp halos, right half the broken reflection on the
    // paving. Both effects share one additive batch per visible street block.
    const glowMap=canvasMap(256,256,(g)=>{
      const w=128,h=256;
      g.save();g.scale(1,2);
      const r=g.createRadialGradient(64,64,2,64,64,64);
      r.addColorStop(0,'rgba(255,228,190,.30)');r.addColorStop(.14,'rgba(255,206,142,.15)');r.addColorStop(.45,'rgba(255,182,117,.035)');r.addColorStop(1,'rgba(255,146,69,0)');
      g.fillStyle=r;g.fillRect(0,0,w,h/2);g.restore();
      const random=rng(6184), image=g.createImageData(w,h);
      const streaks=new Float32Array(h);
      for(let y=0;y<h;y++)streaks[y]=random()**3;
      for(let y=0;y<h;y++){
        const v=(y+.5)/h,along=Math.sin(Math.PI*v)**1.85;
        const axis=.50+.035*Math.sin(v*21)+.018*Math.sin(v*67);
        const width=.085+.12*Math.sin(Math.PI*v);
        for(let x=0;x<w;x++){
          const u=(x+.5)/w,lateral=(u-axis)/width;
          const pool=Math.exp(-((u-.50)**2/.15+(v-.52)**2/.075)*2);
          const trail=Math.exp(-lateral*lateral*1.6)*along;
          const glint=streaks[y]*(.3+.7*random())*trail;
          const i=(y*w+x)*4;
          image.data[i]=255;image.data[i+1]=222;image.data[i+2]=185;
          image.data[i+3]=32*Math.min(.62,(.19*pool+.12*trail+.58*glint)*Math.sin(Math.PI*u)**.65);
        }
      }
      g.putImageData(image,w,0);
    });
    mats.glow=basic({map:glowMap,blending:T.AdditiveBlending,transparent:true,depthWrite:false,forceSinglePass:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    mats.glow.color.multiplyScalar(2.25);
    mats.glow.userData.quadUV=[0,0,.5,0,.5,1,0,1];
    // Headlights and the plaza lamps cast soft pools on the upper road.
    mats.sheen=mats.glow;
    const leafMap=canvasMap(384,384,(g,w,h)=>{
      const random=rng(286),shade=['#5f6457','#667058','#73785c','#788363','#968870','#9a8b67','#68745d','#828563'];
      const clusters=[];
      for(let i=0;i<85;i++){
        const a=random()*Math.PI*2,r=Math.sqrt(random());
        clusters.push([w*(.5+.32*r*Math.cos(a)),h*(.5+.30*r*Math.sin(a)),8+random()*19]);
      }
      for(let i=0;i<11000;i++){
        const q=clusters[i%clusters.length],a=random()*Math.PI*2,r=Math.sqrt(random())*q[2]*1.3;
        const x=q[0]+Math.cos(a)*r,y=q[1]+Math.sin(a)*r;
        g.fillStyle=shade[Math.floor((random()*.65+clamp(1-y/h,0,1)*.34)*shade.length)];
        g.beginPath();g.ellipse(x,y,2.3+random()*4,1.3+random()*3,random()*2.9,0,Math.PI*2);g.fill();
      }
    });
    mats.leaf=lit({map:leafMap,alphaTest:.42});
    const scans=global.KGStreetSurfaces;
    function pavementScan(key){
      const read=(suffix,color)=>{
        const tex=new T.TextureLoader().load(scans[key+suffix]);
        if(color)tex.colorSpace=T.SRGBColorSpace;
        tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8;return tex;
      };
      return new T.MeshStandardMaterial({map:read('',true),normalMap:read('Normal',false),normalScale:new T.Vector2(.29,.29),
        roughnessMap:read('Rough',false),roughness:key==='paver'?.69:.76,metalness:0,vertexColors:true,side:T.DoubleSide});
    }
    const loader=new T.TextureLoader();
    for(const [key,scan] of Object.entries(global.KGCityMasonry)){
      const map=loader.load(scan.map),normal=loader.load(scan.normal);
      map.colorSpace=T.SRGBColorSpace;
      for(const tex of [map,normal]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;}
      const relief=key==='sheet'?.36:key==='plaster'?.52:.81;
      mats[key]=new T.MeshStandardMaterial({map,normalMap:normal,normalScale:new T.Vector2(relief,relief),
        roughness:key==='sheet'?.62:.90,metalness:key==='sheet'?.18:0,vertexColors:true,side:T.DoubleSide});
      mats[key].userData.tileMetres=scan.metres;
    }
    const trimPhoto=loader.load(global.KGVenuePhotos.image);
    trimPhoto.colorSpace=T.SRGBColorSpace;trimPhoto.anisotropy=8;
    const trimLight=canvasMap(350,350,g=>{
      g.scale(.5,.5);g.fillStyle='#000';g.fillRect(0,0,700,700);
      // These small rectangles trace individual panes, leaving the photograph's stone reveals and sash dark.
      for(const [x,y,w,h,tint] of [[19,428,28,18,'#ffb05d'],[19,452,11,36,'#ffbc63'],
        [38,452,9,37,'#e2984e'],[110,430,27,17,'#eeb977'],[110,455,9,34,'#f4b05e'],
        [126,455,11,35,'#ffc471'],[293,433,24,17,'#e99650'],[292,457,8,35,'#f6ac61'],
        [306,457,10,35,'#ec9951'],[466,437,20,16,'#f0ab67'],[468,462,6,30,'#dc914e'],
        [480,462,6,30,'#ffbd68'],[81,216,16,15,'#edac71'],[87,242,11,35,'#e69b5a']]){
        g.fillStyle=tint;g.fillRect(x,y,w,h);
      }
    });
    mats.photoTrim=lit({map:trimPhoto,emissive:'#ffedda',emissiveMap:trimLight,emissiveIntensity:1.26});
    mats.photoTrim.userData.windowGlow=true;
    mats.streetAsphalt=pavementScan('asphalt');mats.streetPavers=pavementScan('paver');
    mats.wetRoad=mats.streetAsphalt.clone();
    mats.wetRoad.userData.wetCurbReceiver=true;
    // Lift the dark photographic scan into the blue-hour palette while letting
    // the actual street lighting shade its grain and surface normals.
    mats.wetRoad.color.set('#bdc6ff').multiplyScalar(3.2);
    // The stone scan and normals tile every two metres. The independent
    // roughness map spans the entire carriageway and 64 m of irregular puddles.
    const wetness=loader.load('assets/media/8436d1132b06442a6653b871.webp');
    wetness.wrapT=T.RepeatWrapping;wetness.anisotropy=4;
    wetness.repeat.set(.2,1/32);wetness.offset.x=.5;
    mats.wetRoad.roughnessMap=wetness;mats.wetRoad.roughness=1;
    mats.curbNeon=basic({toneMapped:false});
    mats.curbNeon.name='StreetCurbEmitter';
    const towerMap=loader.load(global.KGIvanovskyTower.map);
    towerMap.colorSpace=T.SRGBColorSpace;towerMap.anisotropy=8;
    mats.conventPhoto=lit({map:towerMap});
    const storefront=loader.load(global.KGStreetGlass);
    storefront.colorSpace=T.SRGBColorSpace;storefront.anisotropy=8;
    mats.streetGlass=new T.MeshPhongMaterial({map:storefront,vertexColors:true,side:T.DoubleSide,
      color:'#f1f3f2',specular:'#687572',shininess:54});
    for(const [index,source] of global.KGFacadePhotos.entries()){
      const photo=loader.load(source);
      photo.colorSpace=T.SRGBColorSpace;photo.anisotropy=8;
      const facadeMaterial=lit({map:photo,emissive:'#ffedcc',emissiveIntensity:1.28,emissiveMap:facadeWindows(index)});
      facadeMaterial.userData.windowGlow=true;
      mats.facades.push(facadeMaterial);
    }
    mats.label=(name,bg,fg,sub='')=>{
      if(!mats.signs.has(name))mats.signs.set(name,basic({map:labelMap(name,bg,fg,sub)}));
      return mats.signs.get(name);
    };
    return mats;
  }
  function sideQuad(b,mat,side,x,z,y,w,h,color,uv) {
    const l=z-side*w/2,r=z+side*w/2;
    b.quad(mat,[x,y,l,x,y,r,x,y+h,r,x,y+h,l],color,uv);
  }
  // Pane bounds in the facade photo's own 290 × 180 layout. Only selected rooms are lit.
  function facadeWindows(index){
    const panes=[
      [[15,29,14,20],[81,29,14,20],[139,27,13,22],[230,29,13,20],[50,83,14,24],[139,84,12,23],[194,82,13,24],[264,80,11,24],[15,148,13,16]],
      [[29,28,12,18],[82,26,12,20],[200,27,11,18],[254,23,11,21],[32,69,13,35],[141,67,13,37],[247,68,12,35],[145,147,10,19]],
      [[10,23,12,17],[72,23,12,17],[138,22,12,16],[264,21,13,17],[71,66,12,15],[202,70,12,14],[75,116,12,16],[206,116,12,16]],
      [[71,25,19,10],[160,25,17,10],[66,87,20,19],[155,87,19,19],[239,89,20,17]],
      [[8,38,10,24],[83,38,11,24],[124,36,11,25],[197,37,8,24],[271,35,7,23],[8,109,11,22],[82,109,11,23],[193,109,9,23],[265,108,9,23]],
      [[12,20,13,30],[93,19,10,29],[169,18,11,29],[249,17,11,31],[33,80,9,23],[83,78,9,27],[127,77,9,27],[209,77,10,26]]
    ];
    const colors=['#ffc96b','#f2a24b','#fdac65','#ffd488'];
    return canvasMap(290,180,g=>{
      g.fillStyle='#000';g.fillRect(0,0,290,180);
      panes[index].forEach(([x,y,w,h],i)=>{
        const tint=colors[(i+index)%colors.length];
        const glow=g.createLinearGradient(x,y,x+w,y+h);
        glow.addColorStop(0,'#975339');glow.addColorStop(.54,tint);glow.addColorStop(1,'#ffd991');
        g.fillStyle=glow;g.fillRect(x,y,w,h);
        g.fillStyle='#23171c';g.fillRect(x+w*.49,y,1.3,h);g.fillRect(x,y+h*.34,w,1.25);
      });
    });
  }

  let skyLoad,panorama;
  function prepareSky(){
    if(!skyLoad){
      skyLoad=new Promise(resolve=>{
        new T.TextureLoader().load('assets/art/solyanka-painted-sky.webp',map=>{
          map.colorSpace=T.SRGBColorSpace;
          // Map the painting to the forward street view. Mirror it at the sides
          // so rear views have continuous sky and camera translation adds no parallax.
          map.wrapS=T.MirroredRepeatWrapping;
          map.repeat.set(3,5.6);
          map.offset.set(.14,.08-.5*5.6);
          panorama=map;
          resolve();
        },undefined,()=>resolve());
      });
    }
    return skyLoad;
  }
  function makeSky(scene,surfaces) {
    const material=new T.MeshBasicMaterial({map:panorama||null,color:panorama?0xffffff:0x858ac7,
      side:T.BackSide,depthWrite:false,toneMapped:false,fog:false});
    // Remove camera translation so the panorama stays at infinity during jumps and lane changes.
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
        vec3 direction = mat3(viewMatrix) * mat3(modelMatrix) * transformed;
        vec4 mvPosition = vec4(direction,1.);
        gl_Position = projectionMatrix * mvPosition;
        gl_Position.z = gl_Position.w;
      `);
    };
    const group=new T.Group(),bg=new T.Mesh(new T.SphereGeometry(1,48,24),material);
    // At far depth the panorama only shades pixels left uncovered by the city.
    bg.frustumCulled=false;bg.renderOrder=1000;group.add(bg);scene.add(group);
    group.userData.skyPlane=bg;
    group.userData.bearing=0;
    bg.rotation.y=group.userData.bearing;
    scene.background=new T.Color('#958dc2');
    if(!panorama)prepareSky().then(()=>{
      if(panorama){material.map=panorama;material.color.set(0xffffff);material.needsUpdate=true;}
    });
    const b=new Batch(),m=new T.MeshBasicMaterial({vertexColors:true,color:'#e4dfd1',side:T.DoubleSide});
    m.onBeforeCompile=shader=>{
      const haze=T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor','fogColor, fogFactor * 0.73');
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',haze);
    };
    const skyline=new T.Group();group.add(skyline);group.userData.skyline=skyline;
    // A low roofline closes the far street. Recognisable landmarks belong to
    // the corresponding street blocks and move past the camera with the city.
    const skylinePhoto=m.clone();skylinePhoto.map=surfaces.photoTrim.map;
    skylinePhoto.onBeforeCompile=m.onBeforeCompile;
    const random=rng(305);
    for(let edge=-105;edge<105;){
      const width=10+Math.floor(random()*12),right=edge+width,x=(edge+right)/2;
      const floors=2+Math.floor(random()*3),h=floors*2.35,z=-117-random()*3.4;
      const roofH=.85+random()*1.25,hip=1.3+random()*1.7;
      b.box(m,x,h/2,z-2.7,width,h,5.4,'#a49d9b');
      for(let f=0;f<floors;f++){
        const bottom=f*2.35,top=bottom+2.35,rightU=Math.min(.99,width/22);
        b.quad(skylinePhoto,[edge,bottom,z+.012,right,bottom,z+.012,right,top,z+.012,edge,top,z+.012],
          '#c7bfba',[.005,.59,rightU,.59,rightU,.747,.005,.747]);
      }
      b.box(m,x,h,z-2.61,width+.14,.21,5.69,'#b3a9a4');
      b.quad(m,[edge,h+.12,z+.2,right,h+.12,z+.2,right-hip,h+roofH,z-2.55,edge+hip,h+roofH,z-2.55],'#807c80');
      if(width>15)b.box(m,x+width*.29,h+roofH-.1,z-2.32,.56,1.35,.67,'#8e8282');
      edge=right;
    }
    const tower='#756b8d',cap='#695f86',tx=-3.6,tz=-122;
    b.box(m,tx,8.0,tz,6.1,16,5.1,tower);
    b.box(m,tx,16.3,tz,4.2,3.8,3.8,tower);
    b.ring(m,tx,18,tz,[[2.9,0],[1.65,1.18],[1.65,2.4],[.88,3.55],[.23,5.7],[.04,7.2]],8,cap);
    b.finish(skyline);
    return group;
  }
  function makeTerrain(b,m,s) {
    const park=zone(s+.1).id==='park';
    const road=park?m.streetPavers:m.wetRoad, scale=park?3.1:2.0;
    const cross=park?[-5,-1.35,.8,1.35,2.15,5]:[-5,-4.84,-1.35,0,.8,1.35,2.15,4.84,5];
    for(let j=0;j<32;j++){
      const at=s+j*.5, next=at+.5, z=-j*.5;
      for(let k=1;k<cross.length;k++){
        const x=cross[k-1],r=cross[k];
        const a=ground(at,x),b0=ground(at,r),c=ground(next,r),d=ground(next,x);
        b.quad(road,[x,a,z,r,b0,z,r,c,z-.5,x,d,z-.5],'#ffffff',[x/scale,at/scale,r/scale,at/scale,r/scale,next/scale,x/scale,next/scale]);
      }
    }
    for(const side of [-1,1]){
      for(let j=0;j<8;j++){
        const x=side*5,r=side*22,u=s+j*2,v=u+2,z=-j*2,h=ground(u,x),q=ground(v,x),ledge=.15;
        const left=Math.min(x,r),right=Math.max(x,r);
        const drop=s===32&&j<4,nearDrop=drop&&j>0&&j<=2?.126:0,farDrop=drop&&j<2?.126:0;
        if(drop){
          const cut=x+side*1.35;
          b.quad(m.streetPavers,[x,h+ledge-nearDrop,z,cut,h+ledge,z,cut,q+ledge,z-2,x,q+ledge-farDrop,z-2],
            '#f0efea',[x/3.1,u/3.1,cut/3.1,u/3.1,cut/3.1,v/3.1,x/3.1,v/3.1]);
          b.quad(m.streetPavers,[cut,h+ledge,z,r,h+ledge,z,r,q+ledge,z-2,cut,q+ledge,z-2],
            '#ffffff',[cut/3.1,u/3.1,r/3.1,u/3.1,r/3.1,v/3.1,cut/3.1,v/3.1]);
        }else b.quad(m.streetPavers,[left,h+ledge,z,right,h+ledge,z,right,q+ledge,z-2,left,q+ledge,z-2],'#ffffff',[left/3.1,u/3.1,right/3.1,u/3.1,right/3.1,v/3.1,left/3.1,v/3.1]);
        const outerYard=side*64,lo=Math.min(r,outerYard),hi=Math.max(r,outerYard);
        b.quad(m.streetAsphalt,[lo,h+ledge,z,hi,h+ledge,z,hi,q+ledge,z-2,lo,q+ledge,z-2],'#b4aea2',[lo/2,u/2,hi/2,u/2,hi/2,v/2,lo/2,v/2]);
        b.quad(m.solid,[x,h-.1,z,x,h+ledge-nearDrop,z,x,q+ledge-farDrop,z-2,x,q-.1,z-2],'#8e8d86');
        const channel=side*4.79;
        b.quad(m.wetRoad,[x,h+.012,z,channel,h+.012,z,channel,q+.012,z-2,x,q+.012,z-2],'#a9a7a3',
          [x/2,u/2,channel/2,u/2,channel/2,v/2,x/2,v/2]);
        const inner=x-side*.011,outer=x+side*.21;
        b.quad(m.solid,[inner,h+ledge+.004-nearDrop,z-.012,outer,h+ledge+.004-nearDrop*.85,z-.012,outer,q+ledge+.004-farDrop*.85,z-1.99,inner,q+ledge+.004-farDrop,z-1.99],j%3?'#a7a69e':'#a0a098');
        if(!drop){
          // A black extruded channel houses a continuous, road-facing lens.
          // Real expansion joints interrupt the lens only once per eight metres.
          const near=z-(u%8===0?.025:0),far=z-2+(v%8===0?.025:0);
          const front=x-side*.17,back=x-side*.01;
          const light=curbNeon(side,u);
          const lensFace=(low,high,start,end)=>{
            const l=front+(back-front)*low,r=front+(back-front)*high;
            const y=.024+.139*low,t=.024+.139*high;
            return [l,h+y,start,r,h+t,start,r,q+t,end,l,q+y,end];
          };
          const strip=(material,low,high,color,start,end)=>b.quad(material,lensFace(low,high,start,end),color);
          b.curbLenses.push({color:light,points:lensFace(.10,.91,near,far)});
          const casing='#262838',core=light==='#30ddfc'?'#a2f9ff':'#ffb2dc';
          // The casing and lens use adjacent faces so the light remains stable
          // when a distant curb occupies only one or two pixels.
          strip(m.solid,0,.10,casing,z,z-2);strip(m.solid,.91,1,casing,z,z-2);
          strip(m.curbNeon,.10,.39,light,near,far);strip(m.curbNeon,.39,.55,core,near,far);
          strip(m.curbNeon,.55,.91,light,near,far);
          if(near!==z)strip(m.solid,.10,.91,casing,z,near);
          if(far!==z-2)strip(m.solid,.10,.91,casing,far,z-2);
        }
      }
    }
  }
  // A pair of small painted atlases separates dusk masonry from the lights behind a sash.
  // Both are baked during map preparation. The street uses the usual Lambert lighting and fog.
  function drawSash(g,x,y,w,h,lit,emission,arch=false) {
    g.save();g.translate(x,y);
    if(!emission){
      g.fillStyle='#50445d';g.fillRect(3,5,w+7,h+6);
      g.fillStyle='#bba1ac';g.fillRect(-3,-4,w+6,h+9);
      g.fillStyle='#554756';g.fillRect(-5,h+2,w+11,5);
      g.fillStyle='#e2c5bd';g.fillRect(-6,h,w+12,3);
      g.fillStyle='#342d45';g.fillRect(0,0,w,h);
    }
    const pane=new Path2D(),rim=Math.max(2,w*.065);
    pane.moveTo(rim,h-rim);pane.lineTo(rim,arch?h*.23:rim);
    if(arch)pane.quadraticCurveTo(w*.50,-h*.13,w-rim,h*.23);
    else pane.lineTo(w-rim,rim);
    pane.lineTo(w-rim,h-rim);pane.closePath();
    g.clip(pane);
    const color=g.createLinearGradient(0,0,w*.35,h);
    if(lit){
      color.addColorStop(0,emission?'#824139':'#b77c80');
      color.addColorStop(.52,emission?'#ffad4b':'#f6ba75');
      color.addColorStop(1,emission?'#ffc86a':'#ffe6a1');
    }else{
      color.addColorStop(0,emission?'#000000':'#343752');
      color.addColorStop(1,emission?'#070811':'#59657f');
    }
    g.fillStyle=color;g.fillRect(0,0,w,h);
    g.fillStyle=lit?(emission?'#b26845':'#d89b85'):(emission?'#03040a':'#485168');
    g.beginPath();g.moveTo(0,0);g.lineTo(w*.51,0);g.lineTo(w*.26,h*.67);g.lineTo(0,h);g.fill();
    g.fillStyle=emission?'#020103':'#302a40';
    const post=Math.max(2,w*.061);
    g.fillRect(w*.48,0,post,h);g.fillRect(0,h*.30,w,post);
    if(w>75)g.fillRect(w*.74,0,post*.8,h);
    g.restore();
  }

  function illustratedFront(m,index){
    m.illustratedFronts??=new Map();
    if(m.illustratedFronts.has(index))return m.illustratedFronts.get(index);
    const walls=['#ad8890','#c3a291','#ac98ad','#c29ba9','#a893ad','#a38091'];
    function paint(g,emission){
      g.fillStyle=emission?'#000':walls[index];g.fillRect(0,0,640,384);
      if(!emission){
        g.fillStyle='#85758b';g.fillRect(0,245,640,139);
        for(const y of [5,13,39,132,140,235,243,365]){
          g.fillStyle='#5e536d';g.fillRect(0,y+3,640,4);
          g.fillStyle='#cfb3bc';g.fillRect(0,y,640,3);
        }
        for(let y=260;y<370;y+=20){
          g.fillStyle='#716078';g.fillRect(0,y,640,1.8);
          for(let x=(y%40?26:0);x<640;x+=56)g.fillRect(x,y,1.4,20);
        }
        for(const x of [0,122,250,378,506,631]){
          g.fillStyle='#77667e';g.fillRect(x+6,21,6,214);
          g.fillStyle='#c3a8b2';g.fillRect(x,21,6,214);
          g.fillStyle='#dbbec3';g.fillRect(x-2,28,12,4);
        }
      }
      const random=rng(4333+index*17);
      for(let i=0;i<5;i++){
        const x=64+i*128;
        for(let row=0;row<2;row++){
          const y=row===0?49:158,w=row===0?43:48,h=row===0?73:68;
          if(!emission){
            g.fillStyle='#695b72';g.beginPath();g.moveTo(x-w*.74,y-5);
            g.lineTo(x,y-18);g.lineTo(x+w*.74,y-5);g.lineTo(x+w*.74,y-1);
            g.lineTo(x-w*.74,y-1);g.fill();
            g.fillStyle='#d3b6b8';g.fillRect(x-w*.70,y-6,w*1.40,3);
          }
          const warm=random()>.27;
          drawSash(g,x-w/2,y,w,h,warm,emission);
        }
        const door=i===(index%5);
        drawSash(g,x-(door?24:43),265,door?48:86,door?113:86,random()>.27,emission,true);
        if(!emission&&!door){
          g.fillStyle='#53435c';g.fillRect(x-51,260,102,7);
          g.fillStyle='#cfabba';g.fillRect(x-53,257,105,4);
        }
      }
    }
    const map=canvasMap(640,384,g=>paint(g,false));
    const emissiveMap=canvasMap(320,192,g=>{g.scale(.5,.5);paint(g,true);});
    const material=new T.MeshLambertMaterial({map,emissiveMap,emissive:'#ffe4ce',emissiveIntensity:1.55,
      vertexColors:true,side:T.DoubleSide});
    material.userData.windowGlow=true;
    m.illustratedFronts.set(index,material);return material;
  }

  function facade(b,m,side,x,z,index,scale=1,y=.12,illustrated=false) {
    const walls=['#ae8779','#c4a78b','#aba1a0','#b17e75','#b9ac97','#a68c85'];
    const h=(8.6+(index%3)*1.12)*scale,w=15.85,roof='#555461',stone='#cbbaa4';
    const face=side*x,frontage=illustrated?illustratedFront(m,index):m.facades[index%6];
    b.box(m.patched,face+side*2.7,y+h/2,z,5.4,h,w,walls[index%6]);
    sideQuad(b,frontage,side,face-side*.017,z,y,w,h,'#ffffff');
    if(illustrated){
      // Projecting string courses pick up the low sun. The thin undercut inks their lower edge.
      for(const f of [.365,.647,.96]){
        b.box(m.solid,face-side*.083,y+h*f,z,.21,.091,w,'#5b455e');
        b.box(m.solid,face-side*.102,y+h*f+.08,z,.27,.11,w,'#c7aeba');
      }
      for(const dir of [-1,1]){
        const zz=z+dir*w*.30,level=y+h*.39;
        b.box(m.solid,face-side*.27,level,zz,.52,.11,2.1,'#695061');
        b.box(m.solid,face-side*.55,level+.54,zz,.05,.052,2.1,'#382c44');
        for(let k=-3;k<=3;k++)b.box(m.solid,face-side*.55,level+.27,zz+k*.30,.047,.55,.047,'#423449');
      }
    }
    b.box(m.ashlar,face-side*.055,y+.11,z,.13,.22,w,'#99958a');
    if(index%6===2||index%6===3){
      const base=y+.13,top=y+h*(index%6===2?.29:.335),span=3.92;
      const pane=face-side*.063,stone=face-side*.14,wood='#615e57';
      for(let j=0;j<4;j++){
        const zz=z+(j-1.5)*span,door=j===(index%6===2?2:0),sill=door?base:base+.39;
        const width=door?1.52:3.37,height=top-sill-.24;
        b.box(m.plaster,stone,(top+base)/2,zz+span*.5,.27,top-base,.58,'#b1aa9d');
        if(door){
          for(const d of [-1,1])b.box(m.ashlar,stone,(top+base)/2,zz+d*1.35,.26,top-base,1.18,'#bab5a8');
          b.box(m.ashlar,stone-side*.15,base,zz,.54,.12,1.78,'#a5a198');
        }else b.box(m.ashlar,stone,base+.194,zz,.26,.39,span,'#938e85');
        const cell=(index+j)%4,u=cell*.25;
        sideQuad(b,m.streetGlass,side,pane,zz,sill,width,height,'#f1f2eb',[u+.008,.012,u+.242,.012,u+.242,.988,u+.008,.988]);
        for(const d of [-1,0,1])b.box(m.sheet,pane-side*.047,sill+height/2,zz+d*width*.5,.086,height,.048,wood);
        b.box(m.sheet,pane-side*.05,top-.69,zz,.091,.058,width,wood);
        if(door)b.box(m.sheet,pane-side*.09,sill+.98,zz-.13,.067,.32,.034,'#c7c1af');
      }
      b.box(m.ashlar,stone,top-.12,z,.36,.25,w,'#c2bbac');
    }
    for(const dir of [-1,1]){
      const zz=z+dir*(w/2+.011),l=face-side*.012,r=face+side*5.41;
      const u1=dir*side>0?0:.36,u2=.36-u1;
      b.quad(frontage,[l,y,zz,r,y,zz,r,y+h,zz,l,y+h,zz],'#ded4d1',[u1,0,u2,0,u2,1,u1,1]);
    }
    b.box(m.solid,face+side*2.48,y+h+.09,z,6,.22,w+.1,'#c8af97');
    b.box(m.solid,face+side*2.35,y+h+.25,z,6.12,.16,w+.2,roof);
    // Sloping terne-metal roofs, individual chimney stacks, drainpipes and shop awnings.
    const eave=face-side*.43,ridge=face+side*2.8,back=face+side*5.55,near=z+w/2,far=z-w/2,low=y+h+.30,high=y+h+1.72;
    b.quad(m.sheet,[eave,low,near,eave,low,far,ridge,high,far+2.35,ridge,high,near-2.35],'#696471');
    b.quad(m.sheet,[ridge,high,near-2.35,ridge,high,far+2.35,back,low,far,back,low,near],'#655e6a');
    b.quad(m.sheet,[back,low,near,eave,low,near,ridge,high,near-2.35,ridge,high,near-2.35],'#766c74');
    b.quad(m.sheet,[eave,low,far,back,low,far,ridge,high,far+2.35,ridge,high,far+2.35],'#706670');
    for(let i=0;i<2;i++){
      const zz=z-4+i*8;
      b.box(m.brick,face+side*2.4,y+h+1.58,zz,.52,1.48,.67,'#856d70');
      b.box(m.solid,face+side*2.4,y+h+2.3,zz,.69,.15,.86,'#605964');
      b.box(m.solid,face-side*.12,y+h*.52,zz+3.46,.126,h,.126,'#857b78');
    }
    for(const zz of [z-7.75,z+7.75])b.box(m.solid,face-side*.08,y+h*.52,zz,.18,h*.98,.29,stone);
    if(index%6===3){
      for(let k=0;k<2;k++){
        const zz=z-4+k*8, ay=y+h*.34;
        b.quad(m.solid,[face,ay,zz-2.34,face,ay,zz+2.34,face-side*1.03,ay-.33,zz+2.34,face-side*1.03,ay-.33,zz-2.34],index===0?'#6c685b':'#685f64');
        b.box(m.solid,face-side*1.02,ay-.39,zz,.07,.17,4.69,index===0?'#817b64':'#584f58');
      }
    }
  }
  function shopSign(b,m,side,x,z,y,label,w,h,bg,fg,sub) {
    const face=side*x;
    b.box(m.solid,face+side*.06,y+h/2,z,.17,h+.1,w+.12,'#423d45');
    sideQuad(b,m.label(label,bg,fg,sub),side,face-side*.035,z,y,w,h,'#ffffff');
  }
  function frontSign(b,m,x,z,y,label,w,h,bg,fg,sub) {
    b.box(m.solid,x,y+h/2,z,w+.14,h+.12,.14,'#413e46');
    b.quad(m.label(label,bg,fg,sub),[x-w/2,y,z+.08,x+w/2,y,z+.08,x+w/2,y+h,z+.08,x-w/2,y+h,z+.08]);
  }
  function lamp(b,m,x,y,z,interior=false) {
    const iron='#47454d';
    if(interior) {
      b.box(m.solid,x,y+3.97,z,1.92,.1,.48,'#84818a');
      b.box(m.light,x,y+3.90,z,1.69,.06,.32,'#fff0d9');return;
    }
    if(!m.lanternGlass){
      m.lanternGlass=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
      m.lanternGlass.color.multiplyScalar(1.7);
      m.lanternGlass.userData.lampGlow=true;
    }
    b.ring(m.solid,x,y,z,[[.28,0],[.28,.13],[.205,.18],[.17,.71],[.19,.76],[.13,.91],
      [.11,.96],[.076,1.11],[.057,3.62],[.11,3.68],[.083,3.76],[.19,3.85]],8,iron);
    b.ring(m.solid,x,y,z,[[.175,3.82],[.19,3.90]],4,'#443347');
    const glassStart=(b.bins.get(m.lanternGlass)?.p.length||0)/3;
    b.ring(m.lanternGlass,x,y,z,[[.162,3.90],[.29,4.38],[.28,4.43]],4,'#ffb74c');
    const glass=b.bins.get(m.lanternGlass);
    (glass.lampRanges??=[]).push([glassStart,glass.p.length/3]);
    for(let i=0;i<4;i++){const a=i*Math.PI/2;
      b.beam(m.solid,[x+Math.cos(a)*.164,y+3.88,z+Math.sin(a)*.164],
        [x+Math.cos(a)*.295,y+4.44,z+Math.sin(a)*.295],.032,'#422f3a');
    }
    b.ring(m.solid,x,y,z,[[.32,4.40],[.33,4.46],[.18,4.55],[.082,4.62],[.068,4.68],[0,4.77]],4,iron);
    const gy=y+4.15,r=1.30;
    b.quad(m.glow,[x-r,gy-r,z+.16,x+r,gy-r,z+.16,x+r,gy+r,z+.16,x-r,gy+r,z+.16],'#ffbc70');
  }
  function tree(b,m,x,y,z,size,seed){
    const species=seed%7===0?2:seed%3===0?0:1;
    landscapeTree(b,m,x,y,z,size*(species===0?6.25:5.68),species,seed);
  }
  function branchTree(b,m,x,y,z,size,seed){
    const random=rng(seed+114);
    b.ring(m.solid,x,y,z,[[.24,0],[.17,1.2*size],[.12,2.9*size],[.06,4.2*size]],8,'#6b5a56');
    for(let k=0;k<6;k++){
      const a=k*2.399, x1=x+Math.sin(a)*(k===0?0:1.04*size),z1=z+Math.cos(a)*(k===0?0:1.02*size);
      const y1=y+(k===0?4.65:3.52+random()*.83)*size,r=(.86+random()*.55)*size;
      b.beam(m.solid,[x,y+2.4*size,z],[x1,y1,z1],.12*size,'#75645a');
      const top=y1+r*1.35,low=y1-r*1.21;
      for(let j=0;j<2;j++){
        const yaw=(k*.81+j*1.57),dx=Math.cos(yaw)*r*1.66,dz=Math.sin(yaw)*r*1.66;
        b.quad(m.leaf,[x1-dx,low,z1-dz,x1+dx,low,z1+dz,x1+dx,top,z1+dz,x1-dx,top,z1-dz],'#dddacb');
      }
    }
  }
  function fence(b,m,x,y,z,len,color='#57545b',fancy=false) {
    b.box(m.solid,x,y+.86,z,.052,.065,len,color);
    b.box(m.solid,x,y+.19,z,.046,.048,len,color);
    for(let i=0;i<=Math.floor(len/.58);i++){
      const zz=z-len/2+i*.58;
      b.box(m.solid,x,y+.49,zz,.046,.79,.046,color);
      if(fancy && i%4===0)b.ring(m.solid,x,y+.87,zz,[[.065,0],[.065,.07],[0,.12]],6,color);
    }
  }
  function bench(b,m,x,y,z) {
    const side=Math.sign(x),wood='#9d765a',steel='#504c53';
    for(let k=-1;k<=1;k++)b.box(m.solid,x+k*.14,y+.46,z,.128,.09,1.68,wood);
    for(let k=0;k<2;k++){
      b.box(m.solid,x+side*.235,y+.69+k*.14,z,.09,.11,1.72,wood);
      b.box(m.solid,x,y+.23,z+(k-.5)*1.13,.37,.45,.085,steel);
    }
  }
  function garland(b,m,z,y,left=-9,right=9) {
    let last;
    for(let i=0;i<=18;i++){
      const u=i/18,x=left+u*(right-left),h=y+.98*(2*u-1)**2,p=[x,h,z+.76*Math.sin(Math.PI*u)];
      if(last)b.beam(m.solid,last,p,.022,'#524956');
      if(i%2){
        b.box(m.solid,x,h-.066,p[2],.03,.12,.03,'#514855');
        b.ring(m.light,x,h-.23,p[2],[[0,0],[.068,.055],[.07,.108],[.025,.18]],6,i%4===1?'#ffe9b6':'#ffce98');
        const cy=h-.15,cz=p[2]+.08,r=.46;
        b.quad(m.glow,[x-r,cy-r,cz,x+r,cy-r,cz,x+r,cy+r,cz,x-r,cy+r,cz],'#ffc68e');
      }
      last=p;
    }
  }
  function landscapeSurfaces(m) {
    if(m.landscape)return m.landscape;
    const make=map=>new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true});
    function grassScan(src){
      const map=new T.TextureLoader().load(src);
      map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=6;
      return map;
    }
    const turf=global.KGVenuePhotos?.grass?grassScan(global.KGVenuePhotos.grass):canvasMap(384,384,(g,w,h)=>{
      const rand=rng(2973);
      g.fillStyle='#748151';g.fillRect(0,0,w,h);
      for(let i=0;i<320;i++){
        const x=rand()*w,y=rand()*h,r=4+rand()*36;
        const q=g.createRadialGradient(x,y,0,x,y,r);
        q.addColorStop(0,i%3?'rgba(75,84,38,.22)':'rgba(159,151,87,.44)');
        q.addColorStop(1,'rgba(87,92,42,0)');g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r);
      }
      for(let i=0;i<22000;i++){
        const x=rand()*w,y=rand()*h;
        g.strokeStyle=i%3?'rgba(44,57,38,.25)':'rgba(200,190,115,.46)';
        g.lineWidth=.6+rand();g.beginPath();g.moveTo(x,y);g.lineTo(x-1+rand()*3,y-rand()*5);g.stroke();
      }
    },true);
    const masonry=canvasMap(960,512,(g,w,h)=>{
      const rand=rng(651);g.fillStyle='#9f8478';g.fillRect(0,0,w,h);
      const shades=['#ac6c55','#a26351','#aa6957','#985a49','#aa7161','#ba7c65','#a07666','#ad6c54','#926856','#a77b68'];
      for(let row=0;row<32;row++)for(let j=-1;j<24;j++){
        const x=j*40+(row%2)*20,y=row*16;
        g.fillStyle=shades[Math.floor(rand()*shades.length)];
        g.beginPath();g.moveTo(x+1.4,y+1+rand());g.lineTo(x+37+rand()*2,y+rand()*2);
        g.lineTo(x+39,y+12.1+rand()*2.9);g.lineTo(x+1+rand(),y+14.9);g.closePath();g.fill();
        g.fillStyle='rgba(62,41,38,.24)';g.fillRect(x+1,y+13,36,.9);
      }
      for(let i=0;i<1900;i++){
        const x=rand()*w,y=rand()*h,r=1+rand()**3*43;
        const q=g.createRadialGradient(x,y,0,x,y,r);
        q.addColorStop(0,i%4?'rgba(202,180,158,.19)':'rgba(37,42,38,.20)');
        q.addColorStop(1,'rgba(145,102,77,0)');g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2);
      }
      for(let i=0;i<75000;i++){
        g.fillStyle=i%3?'rgba(75,50,45,.11)':'rgba(240,219,185,.24)';g.fillRect(rand()*w,rand()*h,1+rand()*2,1.3);
      }
    },true);
    const ashlar=canvasMap(512,256,(g,w,h)=>{
      const rand=rng(596);g.fillStyle='#aea59a';g.fillRect(0,0,w,h);
      const palette=['#d7cdbb','#cdc3b3','#d5cbba','#c5bcab','#d3c8b7','#d7ccbd'];
      for(let row=0;row<4;row++)for(let j=-1;j<6;j++){
        const x=j*108+row%2*54,y=row*64;
        g.fillStyle=palette[Math.floor(rand()*palette.length)];g.fillRect(x+1,y+1,107,63);
        g.fillStyle='rgba(240,230,206,.38)';g.fillRect(x+2,y+1,103,1.9);
      }
      for(let i=0;i<18000;i++){
        g.fillStyle=i%3?'rgba(83,68,58,.12)':'rgba(233,223,199,.25)';g.fillRect(rand()*w,rand()*h,1.4,1.2);
      }
    },true);
    const shade=canvasMap(80,80,(g,w,h)=>{
      const p=g.createRadialGradient(w/2,h/2,1,w/2,h/2,w/2);
      p.addColorStop(0,'rgba(28,36,28,.41)');p.addColorStop(.52,'rgba(30,35,27,.21)');p.addColorStop(1,'rgba(39,44,31,0)');
      g.fillStyle=p;g.fillRect(0,0,w,h);
    });
    const soffitMap=canvasMap(384,384,(g,w,h)=>{
      const rand=rng(52911);
      const depth=g.createLinearGradient(0,0,w,0);
      depth.addColorStop(0,'#c5bdb0');depth.addColorStop(.28,'#b3ada3');depth.addColorStop(.62,'#a8a499');depth.addColorStop(1,'#c6c3b9');g.fillStyle=depth;g.fillRect(0,0,w,h);
      const vault=g.createLinearGradient(0,0,0,h);
      vault.addColorStop(0,'rgba(250,229,199,.075)');vault.addColorStop(.42,'rgba(89,82,72,.19)');vault.addColorStop(1,'rgba(248,229,202,.13)');g.fillStyle=vault;g.fillRect(0,0,w,h);
      for(let i=0;i<27000;i++){
        g.fillStyle=i%3?'rgba(75,73,65,.09)':'rgba(250,241,221,.14)';
        g.fillRect(rand()*w,rand()*h,1.3,1.2);
      }
    });
    const soffit=new T.MeshLambertMaterial({map:soffitMap,vertexColors:true,side:T.DoubleSide});
    soffit.userData.barrelVault=true;
    const shadow=new T.MeshBasicMaterial({map:shade,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    let trees=null;
    if(global.KGLandscapeArt){
      const map=new T.TextureLoader().load(global.KGLandscapeArt.trees);
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      trees=new T.MeshBasicMaterial({map,color:0xb8a5c5,side:T.DoubleSide,vertexColors:true,alphaTest:.39});
      trees.onBeforeCompile=shader=>{
        const canopyFog=T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor','fogColor, fogFactor * 0.65');
        shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',canopyFog);
      };
    }
    const water=new T.MeshPhongMaterial({color:'#c6d6c9',emissive:'#304748',shininess:85,transparent:true,opacity:.73,depthWrite:false,side:T.DoubleSide});
    water.onBeforeCompile=shader=>{
      shader.uniforms.parkJetTime={get value(){return performance.now()*.003;}};
      shader.vertexShader='uniform float parkJetTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.x += .009*sin(parkJetTime+position.z*2.7+position.y*12.); transformed.z += .007*sin(parkJetTime*1.1+position.y*15.);');
    };
    m.landscape={grass:make(turf),brick:make(masonry),stone:make(ashlar),soffit,shadow,trees,water};
    return m.landscape;
  }
  function landscapeTree(b,m,x,y,z,height,kind,seed){
    const mat=landscapeSurfaces(m).trees;
    if(!mat){branchTree(b,m,x,y,z,height/6,seed);return;}
    const random=rng(seed),half=height*global.KGLandscapeArt.ratio[kind]*(kind===0?.60:.52);
    const l=(kind+.004)/3,r=(kind+.996)/3,reverse=random()>.5;
    const left=reverse?r:l,right=reverse?l:r;
    const a=Math.sign(x)*(.23+random()*.26),dx=Math.cos(a)*half,dz=Math.sin(a)*half;
    const base=kind===2?'#b9aaa7':seed%3?'#c0aba3':'#b09f98';
    b.quad(mat,[x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+height,z+dz,x-dx,y+height,z-dz],base,[left,.006,right,.006,right,.994,left,.994]);
    const ax=Math.sin(a)*half*.71,az=-Math.cos(a)*half*.71,mid=y+height*.31;
    b.quad(mat,[x-ax,mid,z-az,x+ax,mid,z+az,x+ax,y+height*.96,z+az,x-ax,y+height*.96,z-az],base,[right,.31,left,.31,left,.982,right,.982]);
  }
  function parkCourtyard(b,m,side,index){
    const seed=index+(side<0?3:0),x=side*(24.5+(seed%3)*1.8),z=-8;
    const height=5.8+(seed%3)*.74,width=16.09,depth=7.6,base=.6;
    const fill=['#c8bea2','#c9b797','#bdba9e','#b9ac92'][seed%4],trim='#d8d1bc',metal='#797b70';
    const center=x+side*depth/2;
    b.box(m.ashlar,center,.20,z,depth+.13,.88,width,'#a69b88');
    b.box(m.plaster,center,height/2+base,z,depth,height,width,fill);
    b.box(m.ashlar,center,base+.04,z,depth+.19,.14,width+.03,trim);
    for(const dir of [-1,1]){
      const end=z+dir*(width/2+.012);
      for(const row of [0,1])for(const offset of [-1.7,1.7]){
        const cx=center+offset,y=base+1+row*height*.405;
        const face=end+dir*.09,half=.46;
        b.box(m.plaster,cx,y+.64,end,1.1,1.5,.14,trim);
        b.quad(m.photoTrim,[cx-half,y,face,cx+half,y,face,cx+half,y+1.27,face,cx-half,y+1.27,face],
          '#ded8c4',[45/700,1-132/700,111/700,1-132/700,111/700,1-33/700,45/700,1-33/700]);
      }
    }
    for(let n=0;n<6;n++)for(let level=0;level<2;level++){
      const wz=-1.24-n*2.7,y=base+1.00+level*(height*.405);
      b.box(m.solid,x-side*.05,y+.62,wz,.14,1.48,1.13,trim);
      photoBand(b,m,side,x-side*.149,wz,y+.013,.91,1.27,(seed+n+level)%2?[169,208,224,284]:[45,33,111,132],'#ded8c4');
      b.box(m.solid,x-side*.156,y+.65,wz,.038,1.27,.050,'#ccc5b1');
      b.box(m.solid,x-side*.157,y+.88,wz,.038,.045,.93,'#c7c1af');
      b.box(m.solid,x-side*.112,y-.083,wz,.19,.09,1.21,'#c2baa4');
    }
    b.box(m.solid,x+side*depth/2,base+height-.28,z,depth+.22,.15,width+.08,trim);
    b.box(m.solid,x+side*depth/2,base+height+.03,z,depth+.54,.11,width+.19,metal);
    const roof=base+height+.11,ridge=roof+1.05,near=.1,far=-16.1;
    for(const end of [near,far])b.quad(m.plaster,[x,roof,end,x+side*depth,roof,end,center,ridge,end,center,ridge,end],fill);
    for(const dir of [-1,1]){
      const xx=x+side*(depth/2+dir*(depth/2+.24)),center=x+side*depth/2;
      b.quad(m.sheet,[xx,roof,near,xx,roof,far,center,ridge,far,center,ridge,near],dir===-1?'#777b72':'#656e68');
    }
  }
  function gorkaSculpture(b,m,x,y,z){
    // Viewed from the street (+X sightline), the bouquet spreads across Z.
    const point=(u,h,d=0)=>[x+d,y+h,z+u];
    const bar=(a,c,width,color)=>b.beam(m.solid,point(...a),point(...c),width,color);
    const rose='#d89bad',blush='#ecbbc6',wine='#bb3256',salmon='#de5266',lilac='#cdadbf';
    b.box(m.solid,x,y+.095,z,1.05,.19,1.48,'#aaa9a1');
    b.box(m.solid,x,y+.21,z,1.08,.04,1.50,'#c4c0b9');
    function openVaseTier(u,d,bottom,top){
      for(const depth of [-d,d]){
        for(const level of [bottom,top])bar([-u,level,depth],[u,level,depth],.073,blush);
        for(const offset of [-u,u])bar([offset,bottom,depth],[offset,top,depth],.076,rose);
      }
      for(const offset of [-u,u])for(const level of [bottom,top]){
        bar([offset,level,-d],[offset,level,d],.073,rose);
      }
    }
    openVaseTier(.66,.44,.28,1.33);
    openVaseTier(.36,.29,1.35,1.75);
    for(const k of [-1,1]){
      bar([-.66,.49,k*.44],[.66,.49,k*.44],.057,blush);
      bar([0,.28,k*.44],[0,1.33,k*.44],.061,rose);
      bar([-.36,1.54,k*.29],[.36,1.54,k*.29],.052,blush);
      bar([.06,1.35,k*.29],[.06,1.75,k*.29],.053,rose);
    }
    // Each plume is open metalwork: perforated ladders and an asymmetric branch of rings.
    function spike(root,tip,width,rows,color){
      const onStem=(t,offset=0)=>[root[0]+t*(tip[0]-root[0])+offset,root[1]+t*(tip[1]-root[1]),root[2]+t*(tip[2]-root[2])];
      bar(root,tip,.040,color);
      const start=.27,end=.86;
      for(const offset of [-width,width])bar(onStem(start,offset),onStem(end,offset),.042,color);
      for(let j=0;j<=rows;j++){
        const t=start+(end-start)*j/rows;
        bar(onStem(t,-width),onStem(t,width),.039,color);
      }
    }
    spike([.09,1.68,-.10],[.37,3.98,-.09],.096,8,wine);
    spike([.18,1.67,.11],[.28,3.53,.18],.125,7,lilac);
    spike([-.02,1.68,-.03],[-.12,3.49,-.05],.091,6,salmon);
    bar([-.10,1.68,.04],[-.56,3.90,.09],.045,wine);
    for(const [u,h,radius] of [[-.31,2.77,.12],[-.42,3.23,.094],[-.53,3.64,.077]]){
      const vertices=Array.from({length:8},(_,i)=>[u+Math.cos(i*Math.PI/4)*radius,h+Math.sin(i*Math.PI/4)*radius,.073]);
      for(let i=0;i<8;i++)bar(vertices[i],vertices[(i+1)%8],.044,wine);
    }
    bar([-.14,1.66,.13],[-.37,2.79,.16],.039,lilac);
    bar([-.41,2.53,.16],[-.29,2.55,.16],.044,lilac);
    bar([-.41,2.53,.16],[-.45,2.74,.16],.044,lilac);
    bar([-.45,2.74,.16],[-.31,2.76,.16],.044,lilac);
  }

  function parkGranite(m){
    if(!m.gorkaGranite){
      const texture=canvasMap(384,384,(g,w,h)=>{
        const random=rng(19017);
        g.fillStyle='#c9cbca';g.fillRect(0,0,w,h);
        for(let i=0;i<41000;i++){
          const r=random(),ink=r<.26?'#777e80':r<.51?'#a1a8a8':r<.78?'#d1d6d5':'#eceeea';
          g.fillStyle=ink;g.globalAlpha=.30+random()*.48;
          const size=.6+random()*1.28;g.fillRect(random()*w,random()*h,size,size*.8);
        }
        g.globalAlpha=1;
        // Stagger the saw-cut slabs across a two-metre tile. Fine aggregate remains
        // visible between the shallow dark joints at the oblique runner camera.
        for(let row=0;row<4;row++)for(let col=-1;col<3;col++){
          const x=(col+(row%2)*.5)*w/2,y=row*h/4;
          g.fillStyle=row%2===col%2?'rgba(75,73,71,.06)':'rgba(242,236,230,.09)';
          g.fillRect(x,y,w/2,h/4);
          g.fillStyle='rgba(56,58,56,.63)';g.fillRect(x,y,w/2,1.35);g.fillRect(x,y,1.35,h/4);
          g.fillStyle='rgba(244,239,229,.5)';g.fillRect(x+1.35,y+1.35,w/2-2,1);
        }
      },true);
      m.gorkaGranite=new T.MeshLambertMaterial({map:texture,vertexColors:true,side:T.DoubleSide});
    }
    return m.gorkaGranite;
  }
  function gorkaGates(b,m,p,s,ground) {
    const granite=parkGranite(m);
    const fenceX=7.05,openingCenter=152.5,near=openingCenter-3.05,far=openingCenter+3.05;
    const base=at=>ground(at,fenceX)+.151;
    const iron=m.solid,graphite='#37413e',edge='#48524e';
    function section(from,to,startY,endY,gate=false) {
      const px=to[0]-from[0],pz=to[1]-from[1],length=Math.hypot(px,pz);
      const n=Math.max(2,Math.round(length/.22));
      function at(t,h){return [from[0]+px*t,startY+(endY-startY)*t+h,from[1]+pz*t];}
      const top=t=>1.73+.27*Math.sin(Math.PI*t);
      const rail=(y1,y2,width,color)=>b.beam(iron,at(0,y1),at(1,y2),width,color);
      rail(.23,.23,.043,graphite);rail(.71,.71,.036,edge);rail(.95,.95,.036,edge);
      for(let k=0;k<=n;k++){
        const t=k/n,cap=top(t);
        b.beam(iron,at(t,.16),at(t,cap+.043),k===0||k===n?.052:.026,graphite);
        if(k%2===1){
          const q=at(t,.83);b.ring(iron,q[0],q[1]-.060,q[2],[[.022,0],[.052,.052],[.022,.115]],5,edge);
        }
        if(k<n)b.beam(iron,at(t,cap),at((k+1)/n,top((k+1)/n)),.046,edge);
      }
      if(gate){const t=.84;b.beam(iron,at(t,1.05),at(t,1.26),.072,'#56605b');}
    }
    function post(at){
      const y=base(at),z=s-at;
      b.box(p.stone,fenceX,y+.10,z,.32,.20,.32,'#b3aea2');
      b.box(iron,fenceX,y+1.18,z,.13,2.25,.13,graphite);
      b.ring(iron,fenceX,y+2.28,z,[[.085,0],[.103,.046],[.085,.102],[.039,.14],[0,.152]],8,edge);
    }
    // A continuous boundary follows the incline; leave the two gates open into the park.
    const corners=s===144?[144,146.75,near,far,157.85,160]:[160,163.2,166.4,169.6,172.8,176];
    for(let i=0;i<corners.length;i++){
      const a=corners[i],z=s-a;
      if(s===144||i>0)post(a);
      if(i+1===corners.length)continue;
      const c=corners[i+1];if(a===near&&c===far)continue;
      const z2=s-c,ya=base(a),yc=base(c);
      b.beam(p.stone,[fenceX,ya+.075,z],[fenceX,yc+.075,z2],.18,'#b5b0a5');
      section([fenceX,z],[fenceX,z2],ya+.115,yc+.115);
    }
    if(s===144){
      const centerZ=s-openingCenter;
      // The stair apron blends into the sloped pavement; the upper landing is level.
      const firstX=fenceX+.10,landingX=11.2,landingEnd=16.95,yTop=2.35,count=10;
      const y=(at,k)=>base(at)+.005+(yTop-base(at)-.005)*k/count;
      const tread=(landingX-firstX)/count;
      const pts=(x1,x2,hn,hf)=>[x1,hn,s-near,x2,hn,s-near,x2,hf,s-far,x1,hf,s-far];
      for(let k=0;k<count;k++){
        const x=firstX+k*tread,hn=y(near,k+1),hf=y(far,k+1);
        b.quad(granite,pts(x,x+tread,hn,hf),'#eff3f5',[k*.19,0,(k+1)*.19,0,(k+1)*.19,2.4,k*.19,2.4]);
        b.quad(granite,[x,y(near,k),s-near,x,hn,s-near,x,hf,s-far,x,y(far,k),s-far],'#bdc4c6');
        b.quad(iron,pts(x+.017,x+.051,hn+.0017,hf+.0017),'#b0b7b9');
      }
      b.box(granite,(landingX+landingEnd)/2,yTop-.09,centerZ,landingEnd-landingX,.18,far-near,'#e3e7e8');
      for(const at of [near,far]){
        const direction=at===near?1:-1,z=s-at;
        const path=[[firstX,base(at)+.15,z],[landingX,yTop+.15,z],[landingEnd,yTop+.15,z]];
        for(let i=0;i<2;i++){
          const [a,c]=path.slice(i,i+2),baseY=base(at)-.04;
          b.quad(granite,[a[0],baseY,z,c[0],baseY,z,...c,...a],'#c0c7ca');
          b.beam(granite,a,c,.17,'#e1e6e5');
        }
        const leafLength=2.95,openAngle=2.78;
        section([fenceX,z],[fenceX+leafLength*Math.sin(openAngle),z-direction*leafLength*Math.cos(openAngle)],base(at)+.11,base(at)+.11,true);
      }
      gorkaSculpture(b,m,13.7,yTop,centerZ);
    }
    // The small architecture is porous: individual larch slats set inside black steel frames.
    const frames=s===144?[[16.65,-2.35],[17.55,-6.12],[17.82,-10.07]]:[[14.75,-1.7],[15.77,-5.47],[16.77,-9.24]];
    for(const [x,z] of frames){
      const width=3.72,h=2.92,floor=s===144?2.36:minFloor(x,z);
      const z1=z,z2=z-width;
      const footing=ground(s-z-width/2,x)+.09;
      b.box(p.stone,x,(floor+footing)/2,(z1+z2)/2,.79,Math.max(.17,floor-footing),width+.17,'#aea89c');
      for(const zz of [z1,z2]){
        b.box(iron,x,floor+h/2,zz,.30,h,.13,graphite);
        b.box(iron,x+.47,floor+h/2,zz,.12,h,.11,graphite);
      }
      b.box(iron,x+.17,floor+h+.07,(z1+z2)/2,.80,.16,width+.13,graphite);
      for(let j=0;j<7;j++){
        const zz=z1-.16-j*.140;
        b.box(iron,x-.02,floor+h/2,zz,.12,h-.10,.083,j%3===0?'#976d4b':j%3===1?'#a5805c':'#8d684c');
      }
    }
    // Overlapping crowns screen the courtyard behind the timber frames.
    const foliage=rng(6436+s);
    for(let i=0;i<9;i++){
      const rear=i%2===0, x=(rear?26.4:20.9)+foliage()*2.9;
      const z=-(i+.55)*16/9+(foliage()-.5)*1.3;
      const high=(rear?9.8:7.8)+foliage()*3.0;
      landscapeTree(b,m,x,ground(s-z,x)+1.62,z,high,i%3===0?1:0,s*7+i);
    }
    function shrub(x,y,z,w,h,kind){
      if(!p.trees)return;
      const u1=(kind+.16)/3,u2=(kind+.83)/3,uv=[u1,.46,u2,.46,u2,.97,u1,.97];
      const tint=kind?'#a1ad8c':'#a8b994';
      b.quad(p.trees,[x-.24*w,y,z-.49*w,x+.24*w,y,z+.49*w,x+.24*w,y+h,z+.49*w,x-.24*w,y+h,z-.49*w],tint,uv);
      b.quad(p.trees,[x-.45*w,y,z+.18*w,x+.45*w,y,z-.18*w,x+.45*w,y+h*.94,z-.18*w,x-.45*w,y+h*.94,z+.18*w],tint,uv);
    }
    for(let i=0;i<25;i++){
      const z=-(i+.44)*16/25,x=fenceX+.58+foliage()*1.36;
      if(s===144 && s-z>near-.77&&s-z<far+.77)continue;
      shrub(x,ground(s-z,x)+.15,z,1.10+foliage()*.70,.60+foliage()*.43,i%2);
    }
    for(let i=0;i<12;i++){
      const z=-(i+.57)*16/12,x=18.45+foliage()*2.10;
      shrub(x,ground(s-z,x)+1.13,z,2.1+foliage()*.8,1.2+foliage()*.83,i%2);
    }
    function minFloor(x,z){return ground(s-z,x)+1.55;}
  }

  function parkSection(b,m,s,index) {
    const p=landscapeSurfaces(m),wood='#907663',iron='#4d5550',gravel='#c4beb0';
    const min=(a,x,z)=>ground(s-z,x)+a;
    const sheet=(mat,x1,x2,z1,z2,elevation,color='#ffffff')=>{
      const h=(x,z)=>min(elevation,x,z);
      b.quad(mat,[x1,h(x1,z1),z1,x2,h(x2,z1),z1,x2,h(x2,z2),z2,x1,h(x1,z2),z2],color);
    };
    const shade=(x,z,w,d,a=.172)=>sheet(p.shadow,x-w/2,x+w/2,z+d/2,z-d/2,a);
    const lampPost=(x,z,tall=false)=>{
      const y=min(.16,x,z),height=tall?4.7:3.68;
      b.ring(m.solid,x,y,z,[[.13,0],[.13,.14],[.085,.2],[.076,height-.26],[.14,height-.19]],10,iron);
      const gl=tall?'#fff5cd':'#fff0c4';
      if(tall){
        b.ring(m.light,x,y+height-.22,z,[[.10,0],[.22,.13],[.23,.29],[.19,.34]],12,gl);
        b.ring(m.solid,x,y+height+.07,z,[[.28,0],[.24,.08],[.1,.15],[0,.16]],12,iron);
      }else b.ring(m.light,x,y+height,z,[[.07,-.24],[.18,-.16],[.24,-.05],[.245,.04],[.18,.16],[.06,.22],[0,.23]],12,gl);
      const gy=y+height,r=1.02;
      b.quad(m.glow,[x-r,gy-r,z+.21,x+r,gy-r,z+.21,x+r,gy+r,z+.21,x-r,gy+r,z+.21],'#ffdd9e');
      shade(x,z,.83,1.1);
    };
    // The rope climber has a level rubber terrace entered from the lower sidewalk.
    const playY = ground(183,-10)+.17;
    function lawn(side) {
      const sample=(at,k)=>{
        const dist=s+at,taper=Math.min(1,Math.max(0,(dist-144)/9),Math.max(0,(224-dist)/9));
        const wave=Math.sin(dist*.116+side),arc=Math.sin(dist*.054-side*.87);
        const shoulder=side<0?6.6+1.14*wave:7.85+.65*wave;
        const innerOpening=side>0?Math.max(0,1-Math.abs(dist-158)/13)*5.5:Math.max(0,1-Math.abs(dist-154)/12)*5.9;
        const natural=[shoulder+innerOpening,12.25+innerOpening*.66+arc,13.4+innerOpening*.4+arc,15.1+innerOpening*.3+arc,20][k];
        const clearance=side===1&&index===9?clamp(Math.min((dist-146.5)/2.3,(158.6-dist)/2.3),0,1):0;
        const x=side*(natural+clearance*([17.05,17.90,18.55,19.18,20][k]-natural));
        const h=[.21,1.13,1.37,1.38,1.88][k]*taper;
        return [x,min(.158+h,x,-at),-at];
      };
      for(let at=0;at<16;at+=1){
        const playBay=index===11 && side===-1 && at>=2 && at<13;
        if(playBay){
          const inner=sample(at,0), innerEnd=sample(at+1,0);
          const back=sample(at,2), backEnd=sample(at+1,2);
          const flat=v=>[v[0],playY,v[2]];
          const band=(a,d,c,e,mat,col)=>b.quad(mat,[...a,...d,...c,...e],col,mat===p.stone?
            [a,d,c,e].flatMap(v=>[(v[0]+v[2])/2,v[1]/1.3]):
            [a[0]/3,a[2]/3,d[0]/3,d[2]/3,c[0]/3,c[2]/3,e[0]/3,e[2]/3]);
          if(!p.playRubber){
            const map=canvasMap(128,128,(g,w,h)=>{
              const rand=rng(7842);
              g.fillStyle='#aa8972';g.fillRect(0,0,w,h);
              for(let i=0;i<3200;i++){
                g.fillStyle=rand()>.49?'rgba(246,215,181,.24)':'rgba(57,43,38,.22)';
                g.fillRect(rand()*w,rand()*h,1.4,1.1);
              }
            });
            map.wrapS=map.wrapT=T.RepeatWrapping;
            p.playRubber=new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true});
          }
          band(flat(inner),flat(back),flat(backEnd),flat(innerEnd),p.playRubber,'#ffffff');
          const face=v=>[v[0]+.027,v[1],v[2]];
          band(flat(face(back)),flat(face(backEnd)),face(backEnd),face(back),p.stone,'#c7c1af');
          b.beam(m.solid,face(back),face(backEnd),.084,'#a8a497');
          for(const edge of [2,13]){
            if(at!==edge && at+1!==edge)continue;
            for(let k=0;k<2;k++){
              const a=sample(edge,k),d=sample(edge,k+1);
              band(flat(a),flat(d),d,a,p.stone,'#c7c1af');
              b.beam(m.solid,a,d,.07,'#aaa799');
            }
          }
        }
        for(let k=0;k<4;k++){
          if(playBay && k<2)continue;
          const pts=[sample(at,k),sample(at,k+1),sample(at+1,k+1),sample(at+1,k)],walk=k===2;
          b.quad(walk?parkGranite(m):p.grass,pts.flat(),walk?gravel:'#d9e2cd',pts.flatMap(v=>[v[0]/2.2,(s-v[2])/2.2]));
        }
        const a=sample(at,0),d=sample(at+1,0),lift=v=>[v[0],min(.15,v[0],v[2]),v[2]];
        if(!playBay)b.quad(p.stone,[...lift(a),...lift(d),...d,...a],'#c1bbaf');
        const outer=sample(at,4),next=sample(at+1,4),u=[side*53,Math.max(1.1,outer[1]-.42),-at],v=[side*53,Math.max(1.1,next[1]-.42),-at-1];
        b.quad(p.grass,[...outer,...u,...v,...next],'#c5c6a9',[0,at/4,8,at/4,8,(at+1)/4,0,(at+1)/4]);
      }
      const frontage=18.9+(side<0?.85:0)+(index%3)*.65;
      if(index===9)parkCourtyard(b,m,side,index);
      else {
        const floor=sample(8,3)[1]+.07;
        facade(b,m,side,frontage,-8,(index+(side>0?4:1))%6,.88+(index%3)*.07,floor);
        b.box(p.stone,side*(frontage+2.7),(floor+.14)/2,-8,5.48,floor-.13,15.88,'#9b9088');
        if(index===12||index===13)parkCourtyard(b,m,side,index);
      }
      for(let k=0;k<3;k++){
        const xx=side*(21.1+((k+index+side)%3)*4.5),zz=-2.3-k*5.31;
        const kind=(k+index+side)%2;
        landscapeTree(b,m,xx,1.56,zz,8.85+(k+index)%3,kind,index*155+k+side);
      }
      const rand=rng((index+50)*23+side);
      for(let i=0;i<(index===9?2:4);i++){
        const z=-(1.4+i*3.7+rand()*1.25),x=side*(10.7+rand()*Math.min(7.7,frontage-13.35));
        if(index===9&&(Math.abs(x)<14||(side===1&&x<17.5&&-z>=4&&-z<=13)))continue;
        if(index===11 && side===-1 && -z>=1.5 && -z<=13.5 && x>-13)continue;
        const samples=Array.from({length:5},(_,k)=>sample(-z,k));
        const k=samples.findIndex(v=>Math.abs(v[0])>=Math.abs(x));
        const near=samples[Math.max(0,k-1)],far=samples[k<0?4:k];
        const mix=clamp((x-near[0])/(far[0]-near[0]||1),0,1),y=near[1]+(far[1]-near[1])*mix-.02;
        const kind=(index+i+(side<0?1:0))%6, species=kind===4?2:kind%2;
        landscapeTree(b,m,x,y,z,(species===2?4.65:6.35)+rand()*3.35,species,(side+3)*797+index*17+i);
      }
      if(index>=11 && !(index===11 && side===-1)){
        for(let i=0;i<6;i++){
          const at=4.8+i*1.04,edge=sample(at,0),x=edge[0]+side*.34,y=edge[1]+.03,z=edge[2];
          const r=.49+rand()*.10,h=.54+rand()*.25;
          const mat=p.trees||m.leaf,kind=(i+index)%2;
          const u=(kind+.16)/3,v=(kind+.87)/3;
          const uv=p.trees?[u,.48,v,.48,v,.98,u,.98]:undefined;
          const span=r*(1.22+rand()*.45),cross=r*.80;
          b.quad(mat,[x-span,y,z-.19,x+span,y,z+.19,x+span,y+h,z+.19,x-span,y+h,z-.19],'#a3b09a',uv);
          b.quad(mat,[x-.15,y,z-cross,x+.15,y,z+cross,x+.15,y+h*.94,z+cross,x-.15,y+h*.94,z-cross],'#a5ad9b',uv);
        }
      }
      if(index!==9 && !(index===11 && side===-1)){
        const z=-9.4+side, x=side*(8.03+rand());
        const y=min(.42,x,z);
        for(let i=0;i<8;i++){
          const xx=x+side*(i%3)*.35,zz=z+Math.floor(i/3)*.46,hh=.32+rand()*.25,r=.21+rand()*.27;
          for(let j=0;j<2;j++){
            const dx=j?r:.4*r,dz=j?.25*r:r;
            b.quad(m.leaf,[xx-dx,y,zz-dz,xx+dx,y,zz+dz,xx+dx,y+hh,zz+dz,xx-dx,y+hh,zz-dz],i%3?'#aab87e':'#c7c388');
          }
        }
      }
    }
    lawn(-1);lawn(1);
    if(index===9){
      const flags=parkGranite(m);
      for(let at=0;at<16;at+=2){
        const vertices=[[-5.04,-at],[-11.55,-at],[-11.55,-at-2],[-5.04,-at-2]];
        b.quad(flags,vertices.flatMap(([x,z])=>[x,min(.163,x,z),z]),'#dedbd3',
          vertices.flatMap(([x,z])=>[x/2.2,(s-z)/2.2]));
      }
      for(let k=0;k<3;k++){
        const z=-3-k*3.7,x=-7.65;
        for(let n=0;n<3;n++){
          const xx=x-1.20+n*1.25, y=min(.188,xx,z),r=.028,tall=.32+((n+k*2)%4)*.19;
          b.box(m.solid,xx,y,z,.44,.02,.15,'#655f59');
          for(let j=0;j<5;j++)b.box(m.solid,xx-.16+j*.08,y+.013,z,.025,.014,.134,'#9b9d93');
          b.ring(m.solid,xx,y+.013,z,[[.077,0],[.072,.026],[.036,.027]],10,'#b3b0a7');
          b.ring(p.water,xx,y+.017,z,[[r,.019],[r*.76,tall*.38],[r*.72,tall*.76],[r*.36,tall*.94],[0,tall]],7,'#e0e8e1');
          for(let j=0;j<4;j++){
            const a=j*2.39+n,spread=.024+(j%3)*.016;
            const ax=xx+Math.cos(a)*spread,az=z+Math.sin(a)*spread,dy=tall*(.80+j*.085);
            b.ring(p.water,ax,y+.017,az,[[0,dy-.019],[.012,dy],[.009,dy+.022],[0,dy+.037]],5,'#e1e8e4');
          }
          b.ring(p.water,xx,y+.017,z,[[.13,.004],[.135,.002]],18,'#c3d6c9');
        }
      }
    }
    if(index===9||index===10)gorkaGates(b,m,p,s,ground);
    if(index===11){
      const cx=-10.05,cz=-7.5;
      const point=(angle,radius,h)=>[cx+1.66*radius*Math.cos(angle),playY+h,cz+2.85*radius*Math.sin(angle)];
      const pipe='#246b91',cable='#404a4a',joint='#ba7944';
      // Blue powder-coated frame around an elliptical, tensioned climbing net.
      const segments=32;
      for(let i=0;i<segments;i++){
        const a=i*Math.PI*2/segments,beta=(i+1)*Math.PI*2/segments;
        const top=t=>1.51+.16*Math.sin(t);
        b.beam(m.solid,point(a,1,top(a)),point(beta,1,top(beta)),.073,pipe);
        if(i%4!==0)continue;
        const [px,,pz]=point(a,1,0);
        b.ring(m.solid,px,playY,pz,[[.114,0],[.114,.022],[.050,.042]],8,'#838980');
        b.beam(m.solid,point(a,1,.028),point(a,1,top(a)),.078,pipe);
        for(let k=0;k<4;k++){
          const r=.19+k*.20,h=.40+.76*r*r;
          const r2=k===3?1:r+.20,h2=k===3?top(a):.40+.76*r2*r2;
          const bAngle=a+Math.PI/4;
          b.beam(m.solid,point(a,r,h),point(a,r2,h2),.027,cable);
          b.beam(m.solid,point(a,r,h),point(bAngle,r,h),.025,cable);
          const [jx,jy,jz]=point(a,r,h);
          b.box(m.solid,jx,jy,jz,.068,.054,.068,joint);
        }
      }
    }
    if(index===12){
      const x=10.4,z=-9.4,y=min(1.16,x,z);
      b.ring(p.stone,x,y,z,[[0,.01],[2.65,.01],[2.65,.18],[0,.18]],16,'#e1d7be');
      const post=(i,h)=>[x+2.3*Math.cos(i*Math.PI/4),y+h,z+2.3*Math.sin(i*Math.PI/4)];
      for(let i=0;i<8;i++){
        b.beam(m.solid,post(i,.1),post(i,2.67),.081,iron);
        b.beam(m.solid,post(i,2.46),post(i+1,2.46),.08,iron);
      }
      b.ring(m.solid,x,y,z,[[2.6,2.62],[2.6,2.72],[.48,3.37],[.12,3.42],[0,3.42]],8,'#676b63');
    }
    for(const side of [-1,1]){
      const z=side<0?-3.12:-11.64,x=side*(index===9?10.3:5.76+.31*(index%2));
      lampPost(x,z,index===9||index===13);
      if(index!==9&&((side>0)===(index%2===0))){
        const bx=side*6.66,bz=-7.55,y=min(.16,bx,bz);shade(bx,bz,1.65,4.52);
        b.box(p.stone,bx,y+.20,bz,.52,.39,3.34,'#c1b6a8');
        for(let i=0;i<21;i++)b.box(m.solid,bx,y+.45,bz-1.61+.16*i,.64,.095,.135,i%3?wood:'#9f8370');
      }
    }
  }

  function parkExitCourtyards(b,m,s) {
    // Close the view beyond the two park terraces where the street narrows.
    // These are transverse courtyard wings, with paved ground behind the park.
    for (const side of [-1,1]) {
      const west=side<0;
      const inner=west?11.8:15.36, outer=west?35.6:38.2;
      const front=west?-2.65:-.80, back=-13.6;
      const width=outer-inner, depth=front-back, center=side*(inner+outer)/2;
      const base=.16, height=west?7.2:9.1, eave=base+height;
      const walls=west?'#967c73':'#b29a8c', stone=west?'#b8a393':'#c6af9b';
      const roof=west?'#53535f':'#69606a', clad=m.facades[west?5:4];
      b.box(m.solid,center,base+height/2,(front+back)/2,width,height,depth,walls);
      const [x0,x1]=west?[-outer,-inner]:[inner,outer];
      const face=front+.016;
      b.quad(clad,[x0,base,face,x1,base,face,x1,eave,face,x0,eave,face],'#daced0');
      for(const edge of [side*(outer+.019),side*(inner-.019)]){
        b.quad(clad,[edge,base,back,edge,base,front,edge,eave,front,edge,eave,back],
          '#d7d0c3',[0,0,.60,0,.60,1,0,1]);
      }
      if(west){
        b.box(m.ashlar,center,base+.42,front+.034,width,.84,.16,'#a8a397');
        b.box(m.ashlar,center,base+.86,front+.042,width+.10,.09,.21,'#c7c1af');
      }
      b.box(m.solid,center,eave-.07,(front+back)/2,width+.28,.20,depth+.30,stone);
      const ridge=(front+back)/2, top=eave+1.50, near=front+.22, far=back-.22;
      b.quad(m.solid,[x0-.18,eave,near,x1+.18,eave,near,x1-.8,top,ridge,x0+.8,top,ridge],roof);
      b.quad(m.solid,[x1+.18,eave,far,x0-.18,eave,far,x0+.8,top,ridge,x1-.8,top,ridge],roof);
      b.quad(m.solid,[x0-.18,eave,far,x0-.18,eave,near,x0+.8,top,ridge,x0+.8,top,ridge],roof);
      b.quad(m.solid,[x1+.18,eave,near,x1+.18,eave,far,x1-.8,top,ridge,x1-.8,top,ridge],roof);
      for (const x of [center-5.3,center+5.7]) {
        b.box(m.solid,x,top+.18,ridge-.26,.70,1.30,.88,walls);
        b.box(m.solid,x,top+.86,ridge-.26,.84,.13,1.02,roof);
      }
      const nearEdge=side*(west?10.3:15.2),farEdge=side*(outer+3.4),end=-16;
      b.quad(m.streetPavers,[nearEdge,.158,0,farEdge,.158,0,farEdge,.158,end,nearEdge,.158,end],
        '#c9bdaf',[nearEdge/3.1,s/3.1,farEdge/3.1,s/3.1,farEdge/3.1,(s-end)/3.1,nearEdge/3.1,(s-end)/3.1]);
      if (west) {
        const wallEnd=side*(inner+1.2),z=front+.39;
        b.box(m.solid,(nearEdge+wallEnd)/2,1.18,z,Math.abs(wallEnd-nearEdge),2.04,.38,'#9b7466');
        b.box(m.solid,(nearEdge+wallEnd)/2,2.24,z,Math.abs(wallEnd-nearEdge)+.12,.12,.51,stone);
      }
    }
  }
  function wallSection(b,m,index) {
    const p=landscapeSurfaces(m), x=-6.93,back=x-3.68,eave=6.47,subBase=.15,s=index*16;
    // The sightline through the gates looks diagonally along the next stretch of park.
    const far=index===16?-45:-16;
    b.quad(p.grass,[back,.151,0,-59,1.66,0,-59,1.66,far,back,.151,far],'#b4b99e',[0,0,13,0,13,-far/4,0,-far/4]);
    if(index===16){
      for(let n=0;n<11;n++){
        const xx=-17.5-((n*7)%17),zz=-n*3.13;
        landscapeTree(b,m,xx,.40,zz,5.2+n%4,n%3,441+n);
      }
      // The single dark cupola and the white three-lobed gable of St Anne's.
      const cx=-29,cz=-7.65,y=.95;
      b.box(p.stone,cx,y+2.55,cz,5.15,5.12,5.37,'#f1e9d8');
      b.box(p.stone,cx+3.03,y+1.50,cz,2.1,3.02,6.20,'#e1ddcd');
      for(let n=0;n<3;n++){
        const z=cz-1.82+n*1.82,r=n===1?1.31:.93,base=y+4.92;
        for(let i=0;i<16;i++){
          const a=Math.PI*i/16,d=Math.PI*(i+1)/16;
          const z1=z+r*Math.cos(a),z2=z+r*Math.cos(d),h1=base+r*Math.sin(a),h2=base+r*Math.sin(d);
          b.quad(m.solid,[cx+2.62,base,z1,cx+2.62,base,z2,cx+2.62,h2,z2,cx+2.62,h1,z1],'#ddd9c9');
          b.quad(m.solid,[cx+2.62,h1,z1,cx-2.6,h1,z1,cx-2.6,h2,z2,cx+2.62,h2,z2],'#84847d');
        }
        b.box(m.solid,cx+2.65,y+3.56,z,.055,1.05,.34,'#70736d');
      }
      b.ring(m.solid,cx,y,cz,[[.83,6.0],[.80,7.19],[.94,7.29]],18,'#dbd6c6');
      b.ring(m.solid,cx,y,cz,[[.79,7.22],[.96,7.52],[.96,7.87],[.78,8.17],[.37,8.47],[.16,8.63],[.02,8.88]],20,'#4c5253');
      b.box(m.solid,cx,y+9.09,cz,.047,.55,.047,'#b3a078');b.box(m.solid,cx,y+9.20,cz,.04,.05,.22,'#b3a078');
    }
    const face=(mat,xx,z0,lo0,z1,lo1,hi0,hi1,color='#ffffff')=>{
      b.quad(mat,[xx,lo0,z0,xx,lo1,z1,xx,hi1,z1,xx,hi0,z0],color,
        [(s-z0)/7.54,lo0/3.54,(s-z1)/7.54,lo1/3.54,(s-z1)/7.54,hi1/3.54,(s-z0)/7.54,hi0/3.54]);
    };
    const pier=(a,d,lo,hi)=>{
      face(p.brick,x,a,lo,d,lo,hi,hi);
      face(p.brick,back,a,lo,d,lo,hi,hi,'#d7c8bb');
    };
    function horizontalBand(zz,length,h,projection,col){
      b.box(m.solid,x+.015,h,zz,projection,.061,length,col);
      b.box(m.solid,x+.012,h-.064,zz,projection*.68,.066,length,'#926d5a');
    }
    if(index===15){
      // A low terrace edges the public path beyond the gates. The return is
      // visible under the arch, with the taller planting behind the parapet.
      for(const z of [-2.5,-8.5,-14.5]){
        b.box(m.ashlar,-23,.63,z,.58,1.04,5.97,'#b1aa94');
        b.box(m.ashlar,-23,1.18,z,.73,.11,5.99,'#d1c7b1');
      }
      b.box(m.ashlar,-17.5,.51,-15.3,10.8,.72,.47,'#9b9481');
      b.box(m.ashlar,-17.5,.90,-15.3,10.9,.09,.57,'#c5bca8');
      const radius=3.10,spring=1.35;
      for(const mid of [-4,-12]){
        // Two separate white archivolts in the flanking wall, opening into Zaryadye.
        pier(mid+4,mid+radius,subBase,eave);pier(mid-radius,mid-4,subBase,eave);
        for(let i=0;i<24;i++){
          const a=Math.PI*i/24,d=Math.PI*(i+1)/24;
          const cz=t=>mid+Math.cos(t)*radius,cy=t=>spring+Math.sin(t)*radius;
          const z0=cz(a),z1=cz(d),y0=cy(a),y1=cy(d);
          face(p.brick,x,z0,y0,z1,y1,eave,eave);face(p.brick,back,z0,y0,z1,y1,eave,eave);
          b.quad(p.soffit,[x,y0,z0,back,y0,z0,back,y1,z1,x,y1,z1],'#ebe7e0',[0,i/24,1,i/24,1,(i+1)/24,0,(i+1)/24]);
          const rim=radius+.34;
          b.quad(p.stone,[x+.056,y0,z0,x+.056,y1,z1,x+.056,spring+Math.sin(d)*rim,mid+Math.cos(d)*rim,
            x+.056,spring+Math.sin(a)*rim,mid+Math.cos(a)*rim],'#eee5d9',[i*.26,0,(i+1)*.26,0,(i+1)*.26,.19,i*.26,.19]);
        }
        const bottom=spring+radius-.055,top=bottom+.64,front=x+.17;
        b.quad(p.stone,[front,bottom,mid-.12,front,bottom,mid+.12,front,top,mid+.245,front,top,mid-.245],'#ede4cf');
        for(const sign of [-1,1])b.quad(p.stone,[x+.047,bottom,mid+sign*.12,front,bottom,mid+sign*.12,
          front,top,mid+sign*.245,x+.047,top,mid+sign*.245],'#c6bcaa');
        b.quad(p.stone,[x+.047,bottom,mid-.12,front,bottom,mid-.12,front,bottom,mid+.12,x+.047,bottom,mid+.12],'#b8b2a1');
        for(const sign of [-1,1]){
          const z=mid+sign*radius;
          const first=sign>0?x:back,last=sign>0?back:x,u0=sign>0?0:1,u1=1-u0;
          b.quad(p.soffit,[first,subBase,z,last,subBase,z,last,spring,z,first,spring,z],
            '#ebe7e0',[u0,0,u1,0,u1,.04,u0,.04]);
          b.box(p.stone,x+.028,(spring+subBase)/2,z+sign*.17,.09,spring-subBase,.34,'#c7c1b6');
          b.box(m.solid,x-.3,subBase+.14,z+sign*.08,.60,.28,.23,'#8e8d83');
        }
        const depth=7.5,l=x-depth,r=x+.04,near=mid+radius-.04,far=mid-radius+.04;
        b.quad(m.tile,[r,.166,near,l,.22,near,l,.22,far,r,.166,far],'#b3af9f',[0,0,1.3,0,1.3,1,0,1]);
        // Bollards and their warm soffit fittings remain entirely within the side walk.
        for(let i=0;i<3;i++){
          const xx=x-.94,zz=mid+(i-1)*1.40;
          b.ring(m.solid,xx,subBase,zz,[[.088,0],[.088,.54],[.084,.59],[0,.60]],9,'#737471');
        }
        b.box(m.light,x-.59,spring+radius-.04,mid,.19,.035,.23,'#f1deb2');
        landscapeTree(b,m,x-10.4,.17,mid-.83,7.40,0,785-mid);
        landscapeTree(b,m,x-12.5,.17,mid+1.92,5.75,2,377-mid);
        b.quad(p.grass,[x-7.5,.16,mid+4,x-52,1.72,mid+4,x-52,1.76,mid-4,x-7.5,.16,mid-4],'#c6c6a9',[0,0,12,0,12,2,0,2]);
        const trail=[x-6.92,.223,mid+1.47,x-29,1.02,mid+3.46,x-29,1.04,mid+.92,x-6.92,.223,mid-1.42];
        b.quad(m.tile,trail,'#d1c6b4',[0,0,6,0,6,.63,0,.63]);
        for(let i=0;i<5;i++)landscapeTree(b,m,x-18.2-i*3.2,.72+i*.10,mid+3.21-(i%3)*1.8,6.12+(i%3)*1.18,i%3,645+i-mid);
        lamp(b,m,x-15.67,.43,mid+2.21);
      }
    }else{
      // Narrow real recesses, rendered through the front face into the masonry.
      const levels=[[subBase,2.88,.75,2.10,.15],[2.88,eave,3.98,5.49,.17]];
      for(let j=0;j<2;j++){
        const [low,high,sill,cap,r]=levels[j];
        for(let n=0;n<4;n++){
          const start=-n*4,end=start-4,mid=start-(j?1.18:2.66),left=mid+r,right=mid-r,xx=x-.37;
          face(p.brick,x,start,low,left,low,high,high);
          face(p.brick,x,right,low,end,low,high,high);
          face(p.brick,x,left,low,right,low,sill,sill);
          face(p.brick,xx,left,sill,right,sill,cap+r,cap+r,'#726052');
          const top=t=>j?cap+.24*(1-Math.abs(2*t-1)):cap+Math.sin(t*Math.PI)*r;
          for(let k=0;k<6;k++){
            const a=k/6,d=(k+1)/6,z0=left-2*r*a,z1=left-2*r*d,y0=top(a),y1=top(d);
            face(p.brick,x,z0,y0,z1,y1,high,high);
            b.quad(m.solid,[x,y0,z0,xx,y0,z0,xx,y1,z1,x,y1,z1],'#7e574a');
          }
          for(const zz of [left,right])b.quad(m.solid,[x,sill,zz,xx,sill,zz,xx,cap,zz,x,cap,zz],zz===left?'#8f6454':'#644d46');
          b.quad(m.solid,[x,sill,left,x,sill,right,xx,sill+.06,right,xx,sill+.06,left],'#a18975');
        }
      }
      for(const h of [.72,2.69,3.02,5.95])horizontalBand(-8,16,h,h<3?.205:.12,h<3?'#ae8267':'#9e705c');
      face(p.brick,back,0,subBase,-16,subBase,eave,eave,'#d6c6b5');
      face(p.stone,x+.014,0,.15,-16,.15,.37,.37,'#a29686');
      for(const offset of [2.4,12.1]){
        const zz=-offset;
        b.quad(m.glow,[x+.023,.20,zz+1.16,x+.023,.20,zz-1.16,x+.023,2.63,zz-1.16,x+.023,2.63,zz+1.16],'#e9b68a');
      }
      if(index===14){
        facade(b,m,-1,18.3,-9.6,2,.87);
        landscapeTree(b,m,-12.1,.12,-2.5,8.35,1,864);
      }else landscapeTree(b,m,-13,.17,-13.7,8.13,0,763);
    }
    // The restored stretch has a continuous sheet-metal roof and a brick cornice.
    for(let i=0;i<3;i++)horizontalBand(-8,16,eave-.07-i*.094,.24-i*.043,['#bd8e71','#aa7b63','#a57762'][i]);
    const edge=x+.15,crest=x-1.81,outer=back-.14,rise=eave+1.10;
    b.quad(m.solid,[edge,eave,0,edge,eave,-16,crest,rise,-16,crest,rise,0],'#77746c');
    b.quad(m.solid,[crest,rise,0,crest,rise,-16,outer,eave,-16,outer,eave,0],'#666760');
    b.box(m.solid,crest,rise+.016,-8,.095,.082,16,'#7c7b73');
    for(let j=0;j<20;j++){
      const zz=-j*.8;
      b.beam(m.solid,[edge,eave+.025,zz],[crest,rise+.025,zz],.033,j%3?'#88847b':'#9a9489');
    }
    for(const z of index===14?[0]:index===16?[-16]:[]){
      b.quad(p.brick,[x,.14,z,back,.14,z,back,eave,z,x,eave,z],'#e9d8c6',[0,.04,.57,.04,.57,1.8,0,1.8]);
      b.quad(m.solid,[edge,eave,z,outer,eave,z,crest-.006,rise,z,crest+.006,rise,z],'#756b5e');
    }
    if(index===14)shopSign(b,m,-1,-x-.07,-3.46,2.19,'КИТАЙГОРОДСКИЙ ПРОЕЗД',2.12,.36,'#39495c','#f0eadc');
  }

  function stationMaterials(m){
    if(m.station)return m.station;
    const originals=global.KGStationArt||{};
    const painted=(key,repeat,emissive,roughness=.74,metalness=.01)=>{
      const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness,metalness,emissive});
      if(originals[key])new T.TextureLoader().load(originals[key],tex=>{
        tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
        if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
        mat.map=tex;mat.needsUpdate=true;
      });
      return mat;
    };
    const graphic=key=>{
      const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,color:'#faf9f2'});
      if(originals[key])new T.TextureLoader().load(originals[key],t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;mat.map=t;mat.needsUpdate=true;});
      return mat;
    };
    const contact=canvasMap(96,96,(ctx,w,h)=>{
      const grad=ctx.createRadialGradient(w/2,h/2,1,w/2,h/2,w/2);
      grad.addColorStop(0,'rgba(22,25,25,.39)');grad.addColorStop(.48,'rgba(27,29,30,.25)');grad.addColorStop(1,'rgba(33,34,34,0)');
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    });
    m.station={floor:painted('floor',true,'#181725',.47),marble:painted('marble',true,'#242334',.54),
      limestone:painted('limestone',true,'#24212a'),steel:painted('steel',true,'#313043',.34,.26),
      white:new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,color:'#e4deea',emissive:'#393646',roughness:.65}),
      panel:new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,emissive:'#20212c',roughness:.42}),
      glass:new T.MeshBasicMaterial({side:T.DoubleSide,color:'#b3c9c6',transparent:true,opacity:.27,depthWrite:false}),
      shade:new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),
      navMetro:graphic('navMetro'),navExit:graphic('navExit')};
    const sm=m.station;
    // One repeating 24 × 8 m light field. UVs stay aligned across all the gallery blocks.
    const ceilingMap=canvasMap(768,256,(g,w,h)=>{
      g.fillStyle='#353341';g.fillRect(0,0,w,h);
      for(const [x,offset,rgb] of [[-2.78,0,'255,193,142'],[1.70,4,'174,197,245']]){
        const cx=w*(.5+x/24);
        for(const row of [-1,0,1]){
          const cy=h*(1-(offset+.10)/8+row);
          g.save();g.translate(cx,cy);g.scale(1.38,.83);
          const halo=g.createRadialGradient(0,0,1,0,0,84);
          halo.addColorStop(0,'rgba('+rgb+',.70)');halo.addColorStop(.24,'rgba('+rgb+',.44)');
          halo.addColorStop(.59,'rgba('+rgb+',.13)');halo.addColorStop(1,'rgba('+rgb+',0)');
          g.fillStyle=halo;g.fillRect(-84,-84,168,168);g.restore();
        }
      }
      g.fillStyle='rgba(8,10,19,.24)';
      for(let y=0;y<h;y+=64)g.fillRect(0,y,w,1);
    },true);
    sm.ceiling=new T.MeshBasicMaterial({map:ceilingMap,vertexColors:true,side:T.DoubleSide,toneMapped:false});
    sm.finish=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
    const edging=canvasMap(64,2,(g,w,h)=>{
      const grad=g.createLinearGradient(0,0,w,0);
      grad.addColorStop(0,'rgba(31,35,32,.65)');grad.addColorStop(.21,'rgba(35,38,34,.25)');grad.addColorStop(.62,'rgba(40,42,38,.07)');grad.addColorStop(1,'rgba(38,42,39,0)');
      g.fillStyle=grad;g.fillRect(0,0,w,h);
    });
    sm.edgeShadow=new T.MeshBasicMaterial({map:edging,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    // Direct light follows the fixtures along the route. Reflections also depend on eye position.
    sm.floor.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vStationPoint; varying vec2 vStationCoord;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvStationPoint=(modelMatrix*vec4(transformed,1.0)).xyz; vStationCoord=uv*5.0;');
      shader.fragmentShader='varying vec3 vStationPoint; varying vec2 vStationCoord;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
        'vec3 ray=vStationPoint-cameraPosition;',
        'vec2 hit=vStationCoord+vec2(ray.x,-ray.z)*(3.66/max(0.35,-ray.y));',
        'vec2 offsetX=vStationCoord.xx-vec2(-2.78,1.70);',
        'vec2 offsetZ=mod(vStationCoord.yy+vec2(4.,0.)-.10,8.)-4.;',
        'vec2 pool=max(1.-offsetX*offsetX*.056-offsetZ*offsetZ*.082,0.); pool*=pool;',
        'vec3 spill=vec3(.86,.43,.21)*pool.x+vec3(.34,.48,.75)*pool.y;',
        'float inLobby=smoothstep(558.,562.,vStationCoord.y)*(1.-smoothstep(606.,610.,vStationCoord.y));',
        'outgoingLight+=diffuseColor.rgb*mix(spill,vec3(.23,.26,.28)*(pool.x+pool.y),inLobby);',
        'float rough=.22+.22*clamp(length(ray)/20.,0.,1.);',
        'vec2 band=1.-smoothstep(vec2(.05),vec2(rough),abs(mod(hit.yy+vec2(4.,0.)-.10,8.)-4.));',
        'band*=1.-smoothstep(vec2(.66),vec2(1.19),abs(hit.xx-vec2(-2.78,1.70)));',
        'float lobby=smoothstep(559.,562.,hit.y)*(1.-smoothstep(607.,610.,hit.y));',
        'float a=mod(hit.y+hit.x*.64,17.0);float w=mod(hit.x+19.2,10.0);',
        'float lit=smoothstep(1.7,2.4,a)*(1.0-smoothstep(8.15,8.85,a))*smoothstep(.7,1.4,w)*(1.0-smoothstep(6.7,7.4,w));',
        'float grazing=1.-clamp(-normalize(ray).y,0.,1.);',
        'float fresnel=.022+.115*grazing*grazing;',
        'vec3 reflected=vec3(.93,.52,.30)*band.x+vec3(.51,.68,.96)*band.y;',
        'outgoingLight+=mix(reflected,vec3(.62,.72,.68)*lit*.63,lobby)*fresnel;',
        '#include <opaque_fragment>'
      ].join('\n'));
    };
    // Wall panels have longitudinal UVs. Keep columns and stair trim on their ordinary material response.
    sm.marble.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vWall;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvWall=vec3(uv.x*5.,position.y+7.2,position.x);');
      shader.fragmentShader='varying vec3 vWall;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
        'float right=step(0.,vWall.z);',
        'float dz=abs(mod(vWall.x+4.-right*4.-.10,8.)-4.);',
        'float wash=(1.-smoothstep(0.,4.,dz))*(.36+.64*smoothstep(.15,3.8,vWall.y));',
        'wash*=step(300.,vWall.x)*(1.-smoothstep(5.5,9.,abs(vWall.z)));',
        'outgoingLight+=wash*diffuseColor.rgb*mix(vec3(.64,.33,.15),vec3(.29,.39,.61),right);',
        // Mortar takes the same light as the slabs. Filter subpixel joints as
        // the runner looks along the wall at a grazing angle.
        'float courses=vWall.x*.75;',
        'float pixel=max(fwidth(courses),.0001);',
        'float joint=(1.-smoothstep(.0018,.0018+pixel*.65,abs(fract(courses+.5)-.5)))*min(1.,.005/(.002+pixel));',
        'outgoingLight*=1.-.26*joint*step(300.,vWall.x);',
        '#include <opaque_fragment>'
      ].join('\n'));
    };
    return m.station;
  }
  function stationDimensions(at){
    const smooth=(a,b)=>{const u=clamp((at-a)/(b-a),0,1);return u*u*(3-2*u);};
    const lower=smooth(320,328)*(1-smooth(663,672));
    const mezzanine=smooth(391,403)*(1-smooth(472,484));
    const retail=smooth(474,488)*(1-smooth(543,555));
    const ticket=smooth(546,562)*(1-smooth(615,636));
    return {left:5.68-lower*.45+mezzanine*.9+retail*1.35+ticket*6.70,
      right:5.68-lower*.46+mezzanine*2.35+retail*.85+ticket*1.9,
      height:4.1-.46*lower+.16*mezzanine+.20*retail+.20*ticket};
  }
  function stationShade(b,sm,x,z,w,d,y=-metro.depth+.017){
    b.quad(sm.shade,[x-w/2,y,z+d/2,x+w/2,y,z+d/2,x+w/2,y,z-d/2,x-w/2,y,z-d/2]);
  }
  function stationVista(){
    // At the draw limit, a painted perspective return closes the last visible bay.
    // The full-size exit and its staircase take over before entering the player's sightline.
    const map=canvasMap(512,192,(g,w,h)=>{
      const poly=(points,c)=>{g.fillStyle=c;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();};
      const line=(x,y,a,b,c,k=2)=>{g.strokeStyle=c;g.lineWidth=k;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke();};
      const floor=g.createLinearGradient(0,104,0,192);floor.addColorStop(0,'#939391');floor.addColorStop(1,'#b3b0a7');
      g.fillStyle=floor;g.fillRect(0,0,w,h);
      poly([[0,0],[512,0],[394,58],[112,61]],'#b2b4ad');
      poly([[0,0],[184,52],[184,109],[0,185]],'#949790');
      poly([[181,52],[372,58],[372,104],[181,110]],'#a7a9a0');
      poly([[371,58],[423,55],[422,105],[371,104]],'#c5c6b8');
      poly([[422,55],[512,3],[512,182],[422,105]],'#9e9f96');
      poly([[236,60],[288,63],[288,103],[236,104]],'#949a91');
      for(let x=197;x<373;x+=27)line(x,54,x,106,'#989c94',1);
      line(0,176,183,106,'#767976',4);line(183,106,372,101,'#818581',3);line(423,102,512,175,'#777c78',4);
      line(0,95,183,81,'#a5a89e');line(183,81,372,82,'#a1a59a');
      line(25,6,498,6,'#a0a49c',4);line(86,26,459,26,'#a2a69e',3);line(127,41,427,41,'#a4a99e',2);
      line(141,26,201,26,'#d7d9ca',4);line(340,41,374,41,'#d1d6c6',3);
      for(let x=-130;x<670;x+=82)line(x,192,360+(x-360)*.23,107,'#9b9e94',1);
    });
    const node=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,color:'#535164',fog:false,transparent:true,depthWrite:false,toneMapped:false}));
    node.position.z=-98.5;
    return node;
  }
  function stationWall(b,m,sm,s,side,lo,hi){
    const a=stationDimensions(s+lo),c=stationDimensions(s+hi);
    const x=side<0?-a.left:a.right,xx=side<0?-c.left:c.right;
    const h=-metro.depth,z=-lo,zz=-hi,v0=(s+lo)/5,v1=(s+hi)/5;
    const layer=(off,y0,y1,mat,color,uv)=>{
      const l=x-side*off,r=xx-side*off;
      b.quad(mat,[l,h+y0,z,r,h+y0,zz,r,h+y1,zz,l,h+y1,z],color,uv);
    };
    const northern=s<384;
    b.quad(sm.marble,[x,h,z,xx,h,zz,xx,h+c.height+.05,zz,x,h+a.height+.05,z],northern?'#ded5c7':'#f4f3e8',[v0,0,v1,0,v1,c.height/3.2,v0,a.height/3.2]);
    if(northern){
      layer(.006,.16,1.22,sm.marble,'#a29281',[v0,.03,v1,.03,v1,.38,v0,.38]);
      layer(.016,1.24,1.61,sm.marble,'#796e62',[v0,.56,v1,.56,v1,.72,v0,.72]);
      layer(.022,1.61,1.635,sm.steel,'#b3b0a7');
    }
    if(s<metro.vestibule){
      // Coloured ceramic tesserae form one continuous travelling wave on both walls.
      const tiles=['#48645f','#687d73','#a5b1a0','#cdcab5','#ab947c'];
      for(let j=0;j<8;j++){
        const t0=j/8,t1=(j+.975)/8;
        const l=x+(xx-x)*t0-side*.04,r=x+(xx-x)*t1-side*.04;
        const front=z+(zz-z)*t0,back=z+(zz-z)*t1;
        const crest=2+Math.round(1.7*Math.sin((s+lo+j*.5)*.49));
        for(let row=0;row<5;row++){
          const bottom=h+.30+row*.36,top=bottom+.344;
          const color=tiles[clamp(row-crest+2,0,4)];
          b.quad(sm.panel,[l,bottom,front,r,bottom,back,r,top,back,l,top,front],color);
        }
      }
    }
    layer(.015,0,.15,m.solid,'#333635');
    layer(.034,.151,.169,m.solid,'#4e4e48');
    if(!northern&&(s<544||s>=624)){
      layer(.042,1.26,1.29,m.solid,'#99988d');
      layer(.085,1.30,1.43,sm.marble,'#e1decc',[v0,.12,v1,.12,v1,.17,v0,.17]);
      layer(.05,1.43,1.457,sm.white,'#ece8db');
    }
    const edgeX=x-side*1.04,edgeXX=xx-side*1.04;
    b.quad(sm.edgeShadow,[x,h+.009,z,xx,h+.009,zz,edgeXX,h+.009,zz,edgeX,h+.009,z],'#ffffff',[0,0,0,1,1,1,1,0]);
  }
  function whiteCeiling(b,m,sm,s,lo,hi){
    const a=stationDimensions(s+lo),c=stationDimensions(s+hi),base=-metro.depth;
    const y=base+a.height,yy=base+c.height,z=-lo,zz=-hi;
    const v0=(s+lo)/8,v1=(s+hi)/8;
    b.quad(sm.ceiling,[-a.left,y,z,-c.left,yy,zz,c.right,yy,zz,a.right,y,z],'#ffffff',
      [.5-a.left/24,v0,.5-c.left/24,v1,.5+c.right/24,v1,.5+a.right/24,v0]);
    b.quad(sm.finish,[-a.left,y-.027,z,-a.left,y-.027,z-.145,a.right,y-.027,z-.145,a.right,y-.027,z],'#3e3b48');
    const phase=(s+lo)%8;
    if(phase===0||phase===4){
      const x=phase===0?-2.78:1.70,endZ=z-.196;
      b.box(sm.steel,x,y-.037,z-.10,1.75,.066,.25,'#7a7582');
      b.quad(sm.finish,[x-.78,y-.073,z-.015,x-.78,y-.073,endZ,x+.78,y-.073,endZ,x+.78,y-.073,z-.015],
        phase===0?'#ffe9c9':'#e0eafe');
    }
    for(const x of [-3.88,0,3.88]){
      b.quad(sm.finish,[x-.004,y-.011,z,x-.004,yy-.011,zz,x+.004,yy-.011,zz,x+.004,y-.011,z],'#484554');
    }
    if(Math.round(s+lo)%8===0){
      const x=-a.left+.38;
      for(let i=0;i<8;i++)b.box(m.solid,x+i*.048,y-.029,z-.68,.014,.006,.42,'#92958c');
    }
  }
  function triangleCeiling(b,m,sm,s){
    // Offset rows make a continuous triangular grid like the FRAME panels in the south lobby.
    const dims=stationDimensions(s+8),base=-metro.depth, y=base+dims.height;
    const side=1.84,step=1.6;
    b.quad(m.solid,[-15,y+.055,0,-15,y+.055,-16,10,y+.055,-16,10,y+.055,0],'#39413b');
    for(let row=0;row<10;row++){
      const dz=row*step,globalRow=Math.round(s/step)+row,offset=(globalRow%2)*side/2;
      for(let col=-9;col<=5;col++){
        const x=col*side+offset;
        for(let flipped=0;flipped<2;flipped++){
          const tri=flipped?[[x+side*.5,dz+step],[x+side,dz],[x+1.5*side,dz+step]]:
            [[x,dz],[x+.5*side,dz+step],[x+side,dz]];
          const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3,cz=(tri[0][1]+tri[1][1]+tri[2][1])/3;
          if(cx<-dims.left-1.6||cx>dims.right+1.6)continue;
          const g=s+cz;
          const a=((g+cx*.64)%17+17)%17,half=((cx+19.2)%10.0+10)%10.0;
          const lit=(a>2&&a<8.5&&half>1.0&&half<7.1)||(cx<-6.8&&a>12.2);
          const shade=(col*col+row+flipped)%5;
          const greens=['#264642','#294a45','#25423e','#294844','#2d4d47'];
          const tone=lit?['#c2cac2','#bdcdc9','#d5d4c6','#c8cec5','#c1ccca'][shade]:greens[shade];
          const pts=tri.map(([px,pz])=>[cx+(px-cx)*.991,y,-(cz+(pz-cz)*.991)]);
          b.quad(sm.finish,[...pts[0],...pts[1],...pts[2],...pts[2]],tone);
        }
      }
    }
  }
  // The paid side descends behind the gates, turns left and continues to the station.
  function platformStairs(b,m,sm,s){
    const floor=-metro.depth, left=-stationDimensions(600).left, right=-4.44;
    const middle=(left+right)*.5, width=right-left;
    const start=604,end=616,topZ=s-start;
    const level=at=>floor-.30*(at-start);
    for(let i=0;i<24;i++){
      const at=start+i*.5;
      if(at<s||at>=s+block)continue;
      const z=s-at-.25,y=level(at+.5);
      b.box(sm.limestone,middle,y-.085,z,width,.17,.5,'#c7c5b9');
      b.box(m.solid,middle,y+.004,z+.225,width,.008,.047,i===0||i===23?'#e7c464':'#a7a69e');
      for(const x of [left,right])
        b.box(sm.marble,x,y/2+floor/2,z,.16,floor-y+.18,.5,'#c8c6b8');
      if(i%4===0){
        for(const x of [middle,right-.2]){
          b.box(sm.steel,x,y+.46,z,.055,.92,.055,'#a5adae');
          b.box(m.solid,x,y+.018,z,.13,.036,.13,'#747b7b');
        }
        b.box(sm.white,right-.10,y+.38,z,.014,.080,.27,'#fff1c0');
      }
    }
    const a=Math.max(s,start),c=Math.min(s+block,end);
    for(const x of [middle,right-.2,left+.2]){
      b.beam(sm.steel,[x,level(a)+.9,s-a],[x,level(c)+.9,s-c],.075,'#dee2de');
      b.beam(sm.steel,[x,level(a)+.68,s-a],[x,level(c)+.68,s-c],.036,'#a3afad');
    }
    // A continuous balustrade follows the public gallery alongside the stairwell.
    const far=Math.min(s+block,620),near=Math.max(s,start);
    const railX=right+.12,midZ=s-(near+far)/2;
    b.box(sm.limestone,railX,floor+.14,midZ,.29,.28,far-near,'#c1bba8');
    b.box(sm.steel,railX,floor+1.01,midZ,.088,.068,far-near,'#bcc6c6');
    for(let at=near;at<far;at+=2){
      const z=s-at;
      b.box(sm.steel,railX,floor+.60,z,.070,.82,.078,'#909b9d');
      sideQuad(b,sm.glass,1,railX,z-.99,floor+.28,1.90,.69,'#b3c5bf');
    }
    if(s===592){
      for(const x of [left+.16,right-.13]){
        b.box(sm.marble,x,floor+1.69,topZ+.15,.38,3.38,.54,'#d7cdb5');
        b.box(sm.steel,x,floor+.115,topZ+.15,.40,.23,.55,'#8e928b');
      }
      b.box(sm.marble,middle,floor+3.33,topZ+.15,width,.38,.54,'#d9d2c2');
      b.box(m.solid,middle,floor+2.86,topZ+.15,width-.50,.57,.29,'#303a3d');
      if(!sm.platformEntrySign){
        const map=canvasMap(1024,120,(g,w,h)=>{
          g.fillStyle='#19262e';g.fillRect(0,0,w,h);
          g.textBaseline='middle';g.fillStyle='white';g.font='600 55px Arial';
          g.fillText('К поездам',42,43);g.font='25px Arial';g.fillStyle='#ccd4d5';g.fillText('To trains',44,88);
          for(const [x,color,number] of [[565,'#e06f29','6'],[668,'#82499d','7']]){
            g.beginPath();g.arc(x,60,37,0,Math.PI*2);g.fillStyle=color;g.fill();
            g.textAlign='center';g.fillStyle='white';g.font='bold 47px Arial';g.fillText(number,x,62);
          }
          g.strokeStyle='white';g.lineWidth=9;g.lineJoin='round';g.beginPath();g.moveTo(920,24);g.lineTo(920,91);g.moveTo(895,66);g.lineTo(920,91);g.lineTo(945,66);g.stroke();
        });
        sm.platformEntrySign=new T.MeshBasicMaterial({map,side:T.DoubleSide});
      }
      const x0=left+.37,x1=right-.37,y=floor+2.62,z=topZ+.31;
      b.quad(sm.platformEntrySign,[x0,y,z,x1,y,z,x1,y+.49,z,x0,y+.49,z]);
      b.box(sm.white,middle,floor+2.56,topZ+.2,width-.8,.03,.13,'#fff0d4');
      for(let i=0;i<5;i++){
        b.box(m.solid,middle,floor+.013,topZ+.66+i*.077,width-.6,.025,.039,'#d9b866');
      }
    }else{
      const y=floor-3.6;
      b.box(sm.floor,left+1,y-.10,-10,13,.2,4,'#c5c2b5');
      b.box(sm.marble,left+1,y+1.62,-12.1,13,3.24,.2,'#b6b8af');
      b.box(sm.marble,right,y+1.8,-10,.16,3.6,4,'#c4c5b7');
      b.box(m.solid,left-4,y+3.1,-10,5,.2,4,'#92958c');
      frontSign(b,m,left+3,-11.95,y+1.42,'←  К платформам',3.65,.53,'#34434a','#ffffff');
      for(const x of [left-4,left-2,left])b.box(sm.white,x,y+2.96,-10,.20,.07,2.4,'#fff6df');
      for(const x of [left+.4,middle,right-.3])b.box(sm.steel,x,floor+.53,-12,.07,1.06,.08,'#a9b5b4');
      b.box(sm.steel,middle,floor+1.04,-12,width,.07,.07,'#bfc9c7');
    }
  }

  function stationShell(b,m,sm,s){
    const base=-metro.depth;
    for(let j=0;j<4;j++){
      const lo=j*4,hi=lo+4,a=stationDimensions(s+lo),c=stationDimensions(s+hi),z=-lo,zz=-hi;
      const stairBay=s+lo>=604&&s+lo<620;
      const leftA=stairBay?-4.44:-a.left,leftC=stairBay?-4.44:-c.left;
      b.quad(sm.floor,[leftA,base,z,a.right,base,z,c.right,base,zz,leftC,base,zz],'#ffffff',
        [leftA/5,(s+lo)/5,a.right/5,(s+lo)/5,c.right/5,(s+hi)/5,leftC/5,(s+hi)/5]);
      for(const sign of [-1,1])stationWall(b,m,sm,s,sign,lo,hi);
      if(s<560||s>=608){whiteCeiling(b,m,sm,s,lo,lo+2);whiteCeiling(b,m,sm,s,lo+2,hi);}
      if(s>=560&&s<608){
        if(j%2===0){
          const dx=Math.sin((s+j)*.58)*2.74;
          b.quad(m.solid,[dx-.61,base+.008,z-1.8,dx+.58,base+.008,z-2.02,dx+.56,base+.008,z-2.17,dx-.63,base+.008,z-1.95],'#777b72');
        }
      }
    }
    if(s>=560&&s<608)triangleCeiling(b,m,sm,s);
    if(s===metro.lower||s===metro.upper-block){
      const z=s===metro.lower?0:-block,at=s-z,d=stationDimensions(at);
      b.quad(sm.marble,[-d.left,base+d.height,z,-d.left,.18,z,d.right,.18,z,d.right,base+d.height,z],'#e1ddd2',[-d.left/5,0,-d.left/5,1,d.right/5,1,d.right/5,0]);
      for(const sign of [-1,1]){
        const x=sign<0?-d.left:d.right;
        b.quad(sm.marble,[x,base,z,x,.18,z,sign*5.86,.18,z,sign*5.86,base,z],'#e3ddd1');
      }
    }
  }
  function stationSign(b,m,sm,s,x,z,kind) {
    const floor=-metro.depth,d=stationDimensions(s-z),height=.47,w=2.95;
    const top=floor+d.height-.10,bottom=top-height;
    b.box(sm.steel,x,top-height/2,z,w+.038,height+.035,.10,'#bfc4be');
    b.quad(sm[kind],[x-w/2,bottom,z+.053,x+w/2,bottom,z+.053,x+w/2,top,z+.053,x-w/2,top,z+.053],'#ffffff');
    for(const k of [-1,1])b.box(m.solid,x+k*.89,top+.052,z,.026,.105,.032,'#74786f');
  }
  function wayoutLightbox(b,m,sm,s){
    const z=-7.45,wall=-stationDimensions(s-z).left,cy=-metro.depth+1.79;
    const w=4.52,h=1.96,depth=.17,front=wall+depth+.05;
    const pane=(mat,x,width,height)=>sideQuad(b,mat,-1,x,z,cy-height/2,width,height,'#ffffff');
    if(!sm.wayoutPrint){
      const texture=new T.TextureLoader().load(global.KGWayoutBanner);
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=8;
      sm.wayoutPrint=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,toneMapped:false});
      // Light spilling back onto the stone around the edges of the diffuser.
      const halo=canvasMap(256,128,(g,W,H)=>{
        const glow=g.createImageData(W,H);
        for(let y=0;y<H;y++)for(let x=0;x<W;x++){
          const dx=Math.max(0,Math.abs((x+.5)/W-.5)*5.24-2.27);
          const dy=Math.max(0,Math.abs((y+.5)/H-.5)*2.65-.99);
          const i=(y*W+x)*4;
          glow.data.set([255,235,172,Math.round(70*Math.exp(-Math.hypot(dx,dy)*12))],i);
        }
        g.putImageData(glow,0,0);
      });
      sm.wayoutHalo=new T.MeshBasicMaterial({map:halo,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false});
      // Simulated ceiling reflections keep the glass legible at grazing angles without another scene render.
      sm.wayoutCover=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
        vertexShader:`varying vec2 vUv; varying vec3 vEye;
          void main(){vUv=uv; vec4 world=modelMatrix*vec4(position,1.);vEye=cameraPosition-world.xyz;
          gl_Position=projectionMatrix*viewMatrix*world;}`,
        fragmentShader:`varying vec2 vUv; varying vec3 vEye;
          void main(){vec3 eye=normalize(vEye);float slope=vUv.y+.22*vUv.x+eye.z*.10;
          float bar=1.-smoothstep(.012,.065,abs(slope-.90));
          float second=1.-smoothstep(.004,.016,abs(slope-.80));
          float edge=pow(1.-abs(eye.x),2.);
          gl_FragColor=vec4(.76,.87,.92,.012+.035*edge+.095*bar+.040*second);
          #include <colorspace_fragment>
          }`});
    }
    pane(sm.wayoutHalo,wall+.045,5.24,2.65);
    b.box(m.solid,wall+.12,cy,z,depth,h+.12,w+.12,'#292d2f');
    const lip=.046;
    for(const k of [-1,1]){
      b.box(sm.steel,front,cy+k*(h+lip)/2,z,.046,lip,w+.095,'#adb5b4');
      b.box(sm.steel,front,cy,z+k*(w+lip)/2,.046,h,lip,'#98a3a5');
      b.box(m.light,front+.009,cy+k*(h-.012)/2,z,.012,.014,w-.025,'#fff8df');
      for(const end of [-1,1])b.box(m.solid,front+.024,cy+k*(h+lip)/2,z+end*(w/2-.055),.006,.010,.025,'#404a4e');
    }
    pane(sm.wayoutPrint,front+.006,w-.035,h-.035);
    pane(sm.wayoutCover,front+.017,w-.02,h-.02);
  }

  function stationPoster(b,m,sm,s,side,z,which) {
    const dims=stationDimensions(s-z);
    posterLightbox(b,m,sm,side,side>0?dims.right:-dims.left,z,-metro.depth+1.67,which);
  }
  function posterLightbox(b,m,sm,side,wall,z,center,which){
    const [u0,v0,u1,v1,aspect]=global.KGPassengerPosters.regions[which];
    const height=1.60,width=height*aspect,lip=.033;
    const depth=distance=>wall-side*distance;
    // Wall brackets clear the raised marble trim. The gasket sits just behind the snap frame.
    b.box(m.solid,depth(.084),center,z,.17,height-.17,width-.13,'#474e51');
    b.box(sm.steel,depth(.18),center,z,.095,height+lip*2,width+lip*2,'#93999a');
    b.box(m.solid,depth(.230),center,z,.008,height+.012,width+.012,'#393c3e');
    sideQuad(b,m.metroPrint,side,depth(.236),z,center-height/2,width,height,'#f8f6f1',
      [u0,v0,u1,v0,u1,v1,u0,v1]);
    for(const k of [-1,1]){
      b.box(sm.steel,depth(.235),center+k*(height+lip)/2,z,.028,lip,width+lip*2,'#bfc4c4');
      b.box(sm.steel,depth(.235),center,z+k*(width+lip)/2,.028,height,lip,'#a8b0af');
      b.box(m.light,depth(.250),center+k*(height+.004)/2,z,.004,.004,width,'#e1ded1');
      for(const end of [-1,1])b.box(m.solid,depth(.250),center+k*(height+lip)/2,z+end*(width*.5-.027),.004,.006,.014,'#50565a');
    }
  }
  function squareSupport(b,m,sm,s,x,z,w=.63,d=.83){
    const floor=-metro.depth,h=stationDimensions(s-z).height;
    stationShade(b,sm,x,z,w*3.35,d*3.05);
    stationShade(b,sm,x+.17,z+.17,w*2.15,d*1.95);
    b.box(m.solid,x,floor+.084,z,w+.075,.167,d+.075,'#363a39');
    const hx=w*.5,hz=d*.5,ch=.030;
    const rim=[[-hx+ch,-hz],[hx-ch,-hz],[hx,-hz+ch],[hx,hz-ch],[hx-ch,hz],[-hx+ch,hz],[-hx,hz-ch],[-hx,-hz+ch]];
    for(let i=0;i<rim.length;i++){
      const a=rim[i],c=rim[(i+1)%rim.length];
      b.quad(sm.marble,[x+a[0],floor+.168,z+a[1],x+c[0],floor+.168,z+c[1],x+c[0],floor+h,z+c[1],x+a[0],floor+h,z+a[1]],
        '#f6f3e7',[.12,.08,.12+Math.hypot(c[0]-a[0],c[1]-a[1])/3,.08,.12+Math.hypot(c[0]-a[0],c[1]-a[1])/3,1.06,.12,1.06]);
    }
    b.box(sm.white,x,floor+h-.066,z,w+.046,.132,d+.046,'#dcded6');
  }
  function doorSet(b,m,sm,s,side,z,count=2) {
    const dims=stationDimensions(s-z),base=-metro.depth;
    const x=side<0?-dims.left+.091:dims.right-.091,w=.80*count;
    b.box(m.solid,x,base+1.105,z,.106,2.21,w+.14,'#5e675f');
    for(let k=0;k<count;k++){
      const cz=z+(k-(count-1)/2)*.80,fx=x-side*.085;
      b.box(sm.steel,fx,base+1.09,cz,.080,2.13,.77,'#979c96');
      b.quad(sm.panel,[fx-side*.045,base+.23,cz-.313,fx-side*.045,base+.23,cz+.313,fx-side*.045,base+1.95,cz+.313,fx-side*.045,base+1.95,cz-.313],'#475655');
      sideQuad(b,sm.glass,side,fx-side*.054,cz,base+.23,.62,1.72,'#b8c5c0');
      b.box(sm.steel,fx-side*.10,base+.96,cz,.091,.045,.58,'#bec3bf');
    }
    b.box(sm.white,x,base+2.25,z,.15,.077,w+.19,'#dee1d5');
  }
  function ticketOffice(b,m,sm,s,side,z){
    const hall=stationDimensions(s-z),floor=-metro.depth;
    const wall=side>0?hall.right:-hall.left,depth=2.42,face=wall-side*depth;
    const middle=face+side*depth/2,half=5.52,near=z+half,pitch=2.56;
    const at=d=>face+side*d;
    const box=(mat,x,y,cz,w,h,d,color)=>b.box(mat,x,floor+y,cz,w,h,d,color);
    if(!sm.ticketPaint){
      // A wall wash from the interior strip light. Equipment and furniture
      // occlude it from different angles as the camera passes the window.
      const lightMap=canvasMap(32,128,(g,w,h)=>{
        const wash=g.createLinearGradient(0,0,0,h);
        wash.addColorStop(0,'#61615b');wash.addColorStop(.15,'#c7bd9b');
        wash.addColorStop(.42,'#aaa68d');wash.addColorStop(.73,'#979687');wash.addColorStop(1,'#615f5a');
        g.fillStyle=wash;g.fillRect(0,0,w,h);
      });
      sm.ticketPaint=new T.MeshStandardMaterial({map:lightMap,emissiveMap:lightMap,emissive:'#6d6552',roughness:.89,side:T.DoubleSide});
      sm.ticketGlass=new T.MeshStandardMaterial({color:'#c7dfd9',emissive:'#637276',
        transparent:true,opacity:.115,roughness:.14,metalness:.27,depthWrite:false,forceSinglePass:true,side:T.DoubleSide});
      const atlas=new T.TextureLoader().load(global.KGTicketOfficeArt);
      atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
      sm.ticketTrim=new T.MeshStandardMaterial({map:atlas,emissiveMap:atlas,emissive:'#b1a59a',
        roughness:.49,metalness:.04,side:T.DoubleSide});
      sm.ticketStone=sm.ticketTrim.clone();
      sm.ticketStone.color.set('#d7e1e9');
      sm.ticketStone.emissive.set('#808999');
      sm.ticketStone.roughness=.55;
      const screen=canvasMap(128,80,(g,w,h)=>{
        g.fillStyle='#758b90';g.fillRect(0,0,w,h);
        g.fillStyle='#314e58';g.fillRect(0,0,w,12);
        g.fillStyle='#b9ccca';g.fillRect(3,16,76,58);
        g.fillStyle='#456669';g.fillRect(85,17,40,22);
        for(let i=0;i<5;i++){
          g.fillStyle=i%2?'#9baead':'#9baca4';g.fillRect(9,22+i*10,54-4*(i%3),2);
          g.fillStyle='#587a7a';g.fillRect(88,45+i*5,25-i,2);
        }
      });
      sm.ticketScreen=new T.MeshBasicMaterial({map:screen,color:'#aab9bd',side:T.DoubleSide,toneMapped:false});
    }
    // The supplied photograph contributes only the quarried stone and a notice.
    // Glass, workstations and room surfaces have no photographic window image.
    const region=(px,py,w,h)=>{
      const l=(px+1)/1536,r=(px+w-1)/1536,t=1-(py+1)/1024,bt=1-(py+h-1)/1024;
      return [l,bt,r,bt,r,t,l,t];
    };
    const notice=region(768,700,128,256);
    // Sample sawn slabs from above and below the indicator reflections in
    // the reference. Reversed ends change the cut direction on adjacent pieces.
    const slabCuts=[
      [18,533,332,722],[473,1004,194,846],[136,546,457,740],[295,844,24,1009],
      [482,730,176,545],[28,1005,301,839],[331,522,38,705],[193,847,481,1011],
      [442,707,191,545],[79,856,300,1004]
    ];
    function stoneUV(index){
      const [x0,y0,x1,y1]=slabCuts[index],l=x0/1536,r=x1/1536,t=1-y0/1024,bt=1-y1/1024;
      return [l,bt,r,bt,r,t,l,t];
    }
    // A three-dimensional corner enclosure. Only the plinth, back wall
    // and header are continuous; visitors can see through the corner.
    box(sm.marble,middle,.52,z,depth,1.04,half*2,'#d4c2b2');
    box(sm.panel,middle,.08,z,depth+.07,.16,half*2+.09,'#444a49');
    box(sm.marble,middle,2.95,z,depth,.46,half*2,'#e1d6c6');
    box(sm.panel,at(depth-.07),1.88,z,.14,1.77,half*2,'#60665c');
    sideQuad(b,sm.ticketPaint,side,at(depth-.15),z,floor+1.00,half*2-.08,1.72,'#ffffff');
    box(sm.marble,middle,1.88,z-half,depth,1.77,.16,'#d6cebf');
    box(sm.panel,middle,2.70,z,depth,.08,half*2,'#86857a');
    box(sm.panel,at(-.04),1.047,z,.67,.085,half*2+.30,'#444646');
    box(sm.steel,at(-.37),1.046,z,.022,.042,half*2+.30,'#cac5b4');
    box(sm.panel,middle,1.047,near+.09,depth+.48,.085,.54,'#444646');
    box(sm.steel,middle,1.046,near+.36,depth+.48,.042,.022,'#cac5b4');
    // Stone panel joints return around the end of the counter.
    for(let i=0;i<8;i++){
      const cz=z-half+(i+.5)*1.38;
      sideQuad(b,sm.ticketStone,side,at(-.012),cz,floor+.158,1.368,.83,'#ffffff',stoneUV(i));
    }
    for(let i=0;i<2;i++){
      const x=middle+(i-.5)*depth*.5,w=depth*.5-.014;
      b.quad(sm.ticketStone,[x-w/2,floor+.158,near+.012,x+w/2,floor+.158,near+.012,x+w/2,floor+.988,near+.012,x-w/2,floor+.988,near+.012],'#ffffff',stoneUV(8+i));
    }
    box(sm.panel,middle,.58,near+.005,.011,.78,.009,'#827c71');
    box(sm.steel,middle,2.72,z,depth+.13,.066,half*2+.14,'#93958e');
    frontSign(b,m,middle,near+.097,floor+2.775,'Кассы',1.62,.34,'#f1efe6','#943031','Ticket office');
    shopSign(b,m,side,Math.abs(face)-.04,z+.65,floor+2.775,'Кассы',2.24,.34,'#f1efe6','#943031','Ticket office');

    function windowBay(axial,center,width,index){
      // u runs along the opening, d runs inwards from the public face.
      const position=(u,d)=>axial?[middle+side*u,near-d]:[at(d),center+side*u];
      const part=(material,u,y,d,w,h,length,color)=>{
        const [x,cz]=position(u,d);
        box(material,x,y,cz,axial?w:length,h,axial?length:w,color);
      };
      const pane=(material,u,y,d,w,h,color,uv)=>{
        const [x,cz]=position(u,d);
        if(axial)b.quad(material,[x-w/2,floor+y,cz,x+w/2,floor+y,cz,x+w/2,floor+y+h,cz,x-w/2,floor+y+h,cz],color,uv);
        else sideQuad(b,material,side,x,cz,floor+y,w,h,color,uv);
      };
      const jamb=width/2;
      for(const sign of [-1,1]){
        part(sm.panel,sign*(jamb-.048),1.88,.12,.096,1.68,.37,'#535956');
        part(sm.steel,sign*(jamb-.026),1.88,-.055,.052,1.68,.083,'#c3c6c1');
      }
      const transom=2.35;
      part(sm.steel,0,transom,.16,width-.095,.042,.10,'#bac3c2');
      part(sm.steel,0,2.67,.16,width-.095,.047,.12,'#b3b8b2');
      part(sm.steel,0,1.19,.16,width-.095,.042,.11,'#abb2b0');
      part(sm.steel,width*.18,1.77,.16,.039,1.16,.077,'#bac3c2');
      pane(sm.ticketGlass,0,1.20,.17,width-.11,1.45,'#ffffff');
      // Letterbox under the security glass and a recessed, four-sided steel tray.
      const tray=-width*.11;
      part(sm.panel,tray,1.095,-.08,.44,.015,.32,'#252c2c');
      for(const k of [-1,1]){
        part(sm.steel,tray+k*.215,1.107,-.08,.018,.036,.34,'#cbd2cf');
        part(sm.steel,tray,1.106,-.08+k*.157,.44,.030,.021,'#a9b5b4');
      }
      part(sm.panel,width*.27,1.14,-.17,.145,.12,.14,'#343c40');
      pane(sm.finish,width*.27,1.14,-.246,.112,.063,'#92c4b8');
      // An actual desk behind each opening. The raised monitor has a stem,
      // rear casing, screen border and a keyboard on the nearer worktop.
      const row=axial?1.06:.86;
      part(sm.panel,0,1.045,row,width-.18,.073,.64,'#807266');
      const screen=-width*.26;
      part(sm.panel,screen,1.10,row,.30,.034,.17,'#414849');
      part(sm.steel,screen,1.20,row,.065,.19,.07,'#8e9490');
      part(sm.panel,screen,1.43,row,.47,.29,.085,'#434849');
      pane(sm.ticketScreen,screen,1.31,row-.044,.422,.23,'#ffffff');
      part(sm.panel,screen+.085,1.098,row-.22,.39,.026,.13,'#505350');
      part(sm.panel,width*.29,1.257,row+.14,.28,.34,.29,'#494c4b');
      part(sm.white,width*.29,1.432,row+.14,.22,.018,.22,'#b1b8b2');
      pane(sm.panel,width*.29,1.28,row-.01,.21,.041,'#34383b');
      part(sm.white,width*.29,1.265,row-.047,.15,.014,.078,'#e1ddc9');
      part(sm.steel,0,2.55,1.26,width*.62,.066,.19,'#9b9d91');
      part(m.light,0,2.512,1.26,width*.59,.013,.124,'#fff0cf');
      if(!axial){
        // A shelf and ticket stock sit against the far wall, another metre
        // behind the desk. On approach they move past the near mullions.
        part(sm.panel,0,1.64,depth-.29,width-.25,.038,.29,'#827b69');
        const colors=['#8c5646','#6d7870','#616f79','#ae9a7e'];
        for(let j=0;j<4;j++){
          const u=width*.06+j*.12,height=.23+.042*((index+j)%3);
          part(sm.panel,u,1.67+height/2,depth-.31,.092,height,.18,colors[(index+j)%4]);
          pane(sm.finish,u,1.70,depth-.404,.054,.043,'#d9d2bc');
        }
        part(sm.panel,-width*.30,1.88,depth-.20,.55,.41,.068,'#615e50');
        pane(sm.ticketTrim,-width*.30,1.718,depth-.236,.48,.33,'#ffffff',notice);
      }
    }
    // The arriving player sees inside through the short end as well as along the four bays.
    windowBay(true,near,depth-.10,4);
    for(let i=0;i<4;i++)windowBay(false,z+(1.5-i)*pitch,pitch,i);
    stationShade(b,sm,face-side*.20,z,1.53,half*2+.4);
  }
  function stainlessGate(b,m,sm,x,z,yaw,closed) {
    const base=-metro.depth,co=Math.cos(yaw),si=Math.sin(yaw);
    const pt=(u,y,v)=>[x+co*u+si*v,base+y,z-si*u+co*v];
    const quad=(mat,arr,color,uv)=>b.quad(mat,arr.flat(),color,uv);
    const rad=.17,long=.65,outline=[];
    for(let i=0;i<=6;i++){const a=i*Math.PI/6;outline.push([Math.cos(a)*rad,long+Math.sin(a)*rad]);}
    for(let i=0;i<=6;i++){const a=Math.PI+i*Math.PI/6;outline.push([Math.cos(a)*rad,-long+Math.sin(a)*rad]);}
    const profile=[[.04,.88],[.10,.99],[.86,1],[1.00,.98],[1.025,.84]];
    for(let j=1;j<profile.length;j++){
      const [y0,r0]=profile[j-1],[y1,r1]=profile[j];
      for(let i=0;i<outline.length;i++){
        const a=outline[i],c=outline[(i+1)%outline.length],slope=v=>-.08*v/.82;
        quad(j===1?m.solid:sm.steel,[pt(a[0]*r0,y0+(j>2?slope(a[1]):0),a[1]*r0),pt(c[0]*r0,y0+(j>2?slope(c[1]):0),c[1]*r0),
          pt(c[0]*r1,y1+(j>1?slope(c[1]):0),c[1]*r1),pt(a[0]*r1,y1+(j>1?slope(a[1]):0),a[1]*r1)],
          j===1?'#575e5c':'#dce1dc',[i/outline.length,y0,(i+1)/outline.length,y0,(i+1)/outline.length,y1,i/outline.length,y1]);
      }
    }
    const lid=v=>1.029-.08*v/.82;
    for(let i=0;i<outline.length;i++){
      const a=outline[i],c=outline[(i+1)%outline.length];
      quad(m.solid,[pt(0,lid(0),0),pt(a[0]*.85,lid(a[1]*.85),a[1]*.85),pt(c[0]*.85,lid(c[1]*.85),c[1]*.85),pt(c[0]*.85,lid(c[1]*.85),c[1]*.85)],'#6a706c');
    }
    quad(m.solid,[pt(-.13,lid(.42)+.012,.42),pt(.13,lid(.42)+.012,.42),pt(.13,lid(.64)+.012,.64),pt(-.13,lid(.64)+.012,.64)],'#283133');
    quad(sm.finish,[pt(-.075,.827,.825),pt(.075,.827,.825),pt(.075,.851,.825),pt(-.075,.851,.825)],closed?'#dc5c52':'#76cb89');
    // A red wave motif is printed on the gate glass, as on the Moscow fare barriers.
    const tip=closed?.70:.47;
    quad(sm.glass,[pt(.18,.37,-.14),pt(tip,.37,-.19),pt(tip,.88,-.19),pt(.18,.91,-.14)],'#c4d2cc');
    b.beam(sm.finish,pt(.18,.91,-.14),pt(tip,.88,-.19),.013,'#a8b8b2');
    b.beam(sm.finish,pt(tip,.88,-.19),pt(tip,.37,-.19),.014,'#a6bab4');
    for(let k=0;k<3;k++){
      const cx=.18+(tip-.18)*.49,rr=.070+k*.038;
      for(let j=0;j<8;j++){
        const a=.03*Math.PI+j*.111*Math.PI,c=a+.111*Math.PI;
        b.beam(sm.finish,pt(cx+Math.cos(a)*rr,.73-Math.sin(a)*rr,-.145),pt(cx+Math.cos(c)*rr,.73-Math.sin(c)*rr,-.145),.024,'#ca4238');
      }
    }
    stationShade(b,sm,x,z,1.38,2.55);
  }
  function fareBank(b,m,sm,z){
    for(let i=0;i<6;i++)stainlessGate(b,m,sm,-4.58-i*.97,z-i*.32,.46,i===5);
    for(const center of [-9.12,-10.07]){
      for(const sign of [-1,1])b.box(sm.steel,center+sign*.448,-metro.depth+1.095,z-4.25,.094,2.19,.33,'#afb4ae');
      b.box(sm.steel,center,-metro.depth+2.135,z-4.25,.99,.14,.33,'#aeb4ac');
      b.box(sm.finish,center+.44,-metro.depth+1.95,z-4.075,.041,.067,.012,'#8fc384');
    }
    // Glazing marks the paid side of the lobby while the public passage carries on to Varvarka.
    for(let i=0;i<4;i++){
      const zz=z-1.25-i*1.19,x=-4.23,base=-metro.depth;
      b.box(sm.steel,x,base+.55,zz,.044,1.10,.044,'#cccfc8');
      if(i<3){
        b.quad(sm.glass,[x,base+.16,zz-.034,x,base+.16,zz-1.16,x,base+1.03,zz-1.16,x,base+1.03,zz-.034],'#bdcac3');
        b.box(sm.steel,x,base+1.09,zz-.60,.052,.045,1.19,'#e1ded1');
      }
    }
  }
  function heritageStoneMaterial(){
    const loader=new T.TextureLoader(),source=global.KGHeritageStone;
    const map=loader.load(source.color),normalMap=loader.load(source.normal);
    map.colorSpace=T.SRGBColorSpace;
    for(const tex of [map,normalMap]){
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=4;
    }
    return new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.54,.54),
      vertexColors:true,roughness:.96,metalness:0,
      emissive:0xffe6c6,emissiveMap:map,emissiveIntensity:.065});
  }

  function heritageBlocks(b,m,sm,s){
    const floor=-metro.depth,random=rng(796);
    if(!sm.heritageStone){
      sm.heritageStone=heritageStoneMaterial();
      sm.heritageMortar=new T.MeshStandardMaterial({map:sm.heritageStone.map,roughness:1,color:'#aaa292',emissive:0x201e18});
    }
    const material=sm.heritageStone;
    const length=7.65,start=-2.24,wall=u=>stationDimensions(s-start+u).right;
    // The outcrop splays back into the tiled wall at both ends. The bed gently
    // rises at the far end. The core is continuous below the floor and behind every joint.
    const bed=[-.08,.49,1.00,1.52,2.02,2.55,3.04,3.70];
    function bedHeight(row,u){
      if(row===0)return bed[0];
      if(row===bed.length-1)return stationDimensions(s-start+u).height+.012;
      return bed[row]+.033*Math.sin(u*1.07+row*.86)+.018*Math.sin(u*2.9+row*2.04)+u*.005;
    }
    function front(u,y){
      const taper=clamp(Math.min(u/1.26,(length-u)/.94),0,1);
      return wall(u)+.045-(.73-.068*y+.045*Math.sin(u*.75))*taper;
    }
    const flat=(mat,a,b0,c,d,tint,ou=0,ov=0)=>{
      const points=[a,b0,c,d],uv=[];
      for(const [x,y,z] of points)uv.push(ou+(z+.63*x)/1.44,ov+y/1.44);
      b.quad(mat,points.flat(),tint,uv);
    };
    for(let i=0;i<32;i++){
      const u=length*i/32,v=length*(i+1)/32;
      const core=(t,y)=>[front(t,y)+.088,floor+y,start-t];
      const bottom=bed[0],top=bedHeight(7,v);
      flat(sm.heritageMortar,core(v,bottom),core(u,bottom),core(u,top),core(v,top),'#ffffff');
    }
    for(let row=0;row<bed.length-1;row++){
      let u=0;
      while(u<length-.001){
        // Running bond with mixed stretchers and shorter headers.
        const first=u===0,span=first?(row%2?.43:1.04)+.13*random():.68+.54*random();
        let v=Math.min(length,u+span);
        if(length-v<.40)v=length;
        const width=v-u,ou=random()*4,ov=random()*4;
        const faceStand=.022+random()*.048,dip=(random()-.5)*.043;
        const tint=['#e6dccb','#d7d1c5','#f8f6e8','#cbc7b9','#ede7d7'][Math.floor(random()*5)];
        // Lipping and chipping are greatest at the corners. The short bevel
        // folds back into the mortar rather than leaving a separate floating face.
        const across=[0,.055,.27,.54,.79,.95,1],up=[0,.11,.44,.77,.91,1];
        const grid=up.map((fv,j)=>across.map((fu,i)=>{
          const edge=i===0||i===across.length-1||j===0||j===up.length-1;
          const corner=(i===0||i===across.length-1)&&(j===0||j===up.length-1);
          const z=u+fu*width+(i===0?.008: i===across.length-1?-.008:0)+(fv-.5)*dip;
          const y0=bedHeight(row,z),y1=bedHeight(row+1,z);
          const y=y0+(y1-y0)*fv+(j===0?.008:j===up.length-1?-.008:0)+(random()-.5)*.009;
          const setback=corner?.054+random()*.034:edge?.018+random()*.021:(random()-.5)*.021;
          return [front(z,y)-faceStand+setback,floor+y,start-z];
        }));
        for(let j=1;j<up.length;j++)for(let i=1;i<across.length;i++)
          flat(material,grid[j-1][i],grid[j-1][i-1],grid[j][i-1],grid[j][i],tint,ou,ov);
        const ring=[...grid[0],...grid.slice(1).map(r=>r[r.length-1]),
          ...grid[grid.length-1].slice(0,-1).reverse(),...grid.slice(1,-1).reverse().map(r=>r[0])];
        for(let k=0;k<ring.length;k++){
          const a=ring[k],c=ring[(k+1)%ring.length];
          const recessed=vtx=>[vtx[0]+.16,vtx[1],vtx[2]];
          flat(material,a,c,recessed(c),recessed(a),tint,ou,ov);
        }
        u=v;
      }
    }
    // A small fixed plaque and the painted cast-iron support sit against the masonry.
    const plaqueU=3.76,faceX=front(plaqueU,2.11)-.092;
    b.box(sm.steel,faceX+.066,floor+2.25,start-plaqueU,.13,.225,.70,'#706c60');
    sideQuad(b,m.label('ВАРВАРСКАЯ БАШНЯ','#a7a48e','#393c34','Основание    ·    1534–1538'),1,
      faceX,start-plaqueU,floor+2.13,.90,.25,'#efe8d2');
    const t=length-.77,z=start-t,x=front(t,0)-.155,top=stationDimensions(s-z).height;
    b.ring(sm.steel,x,floor,z,[[.207,0],[.207,.13],[.187,.16],[.187,top-.24],[.201,top-.21],[.224,top-.15],[.235,top-.11]],28,'#617375');
    b.ring(sm.steel,x,floor,z,[[.213,.004],[.213,.106],[.201,.124]],28,'#3c4341');
    b.box(sm.steel,x,floor+top-.067,z,.53,.14,.53,'#959e9b');
    stationShade(b,sm,x,z,.64,.65);
    stationShade(b,sm,front(length*.5,0)+.10,start-length/2,1.24,length+.3);
  }
  function subway(b,m,s,index,add,outside,group,above) {
    const sm=stationMaterials(m);
    if(s<metro.lower||s>=metro.upper) {
      global.KGEntrance.dress({T,b,m,station:sm,s,index,group,ground,metro,posterLightbox});
      global.KGStationSquare.dress({T,b:outside,m,s,index,ground,group:above,outer:false});
      return;
    }
    stationShell(b,m,sm,s);
    outside.quad(m.tile,[-24,.14,0,24,.14,0,24,.14,-16,-24,.14,-16],'#c1b4a7',[-4,s/6,4,s/6,4,(s+16)/6,-4,(s+16)/6]);
    if(s<metro.lower+48||s>=metro.upper-32)global.KGStationSquare?.dress({T,b:outside,m,s,index,ground,group:above,outer:true});
    const base=-metro.depth,d=stationDimensions(s+8),side=index%2?1:-1;
    // The white distribution gallery opens into a row of square supports on one side.
    if(s>=400&&s<480){
      for(const z of [-3.6,-11.6])squareSupport(b,m,sm,s,4.48,z,.54,.79);
      if(s===416||s===448)doorSet(b,m,sm,s,1,-6.8,s===448?3:2);
      // Repeated lacquered portals give this hall a silhouette visible from the tiled passage.
      const z=-3.6,top=base+stationDimensions(s-z).height-.20;
      for(const sign of [-1,1]){
        const x=sign*4.48,shoulder=sign*3.18;
        b.box(m.solid,x,base+1.23,z,.32,2.46,.56,'#ac554e');
        b.beam(m.solid,[x,base+2.42,z],[shoulder,top,z],.41,'#cd7060');
      }
      b.box(m.solid,0,top,z,6.52,.34,.47,'#d78469');
      b.box(m.light,0,top-.12,z+.242,5.97,.047,.015,'#ffe0a2');
    }
    if(s===368)wayoutLightbox(b,m,sm,s);
    if(s===352||s===560)stationPoster(b,m,sm,s,1,-6,0);
    if(s===512||s===608)stationPoster(b,m,sm,s,1,-6.8,1);
    if(s===640)stationPoster(b,m,sm,s,1,-8.4,2);
    if(s===656)stationPoster(b,m,sm,s,-1,-5.5,0);
    if(s===384)stationSign(b,m,sm,s,1.31,-8,'navMetro');
    global.KGMarket.draw(b,m,sm,s,stationDimensions,base,sideQuad,stationShade,add);
    if(s===544){
      doorSet(b,m,sm,s,1,-6.2,2);
      stationSign(b,m,sm,s,-.75,-10.9,'navMetro');
    }
    if(s===560||s===592){
      for(const x of [-4.02,4.61]){
        const z=s===560?-8.9:-13.65;
        const height=stationDimensions(s-z).height;
        b.ring(sm.marble,x,base,z,[[.345,0],[.345,height-.055],[.365,height-.030],[.365,height]],16,'#f4f3e7');
        b.ring(m.solid,x,base,z,[[.35,0],[.35,.098]],16,'#414542');
        stationShade(b,sm,x,z,1.59,1.59);
      }
    }
    if(s===576){
      ticketOffice(b,m,sm,s,1,-8.4);
      const counter=stationDimensions(s+8.4).right-2.42;
      add('stationWorker',counter+1.56,4.35,Math.PI,'look',.04);
      add('stationWorker',counter+1.52,9.82,Math.PI/2,'look',.10);

    }
    if(turnstileStation>=s&&turnstileStation<s+block){
      fareBank(b,m,sm,s-turnstileStation);
    }
    for(const at of passageGateRows){
      if(at<s || at>=s+block)continue;
      for(let i=0;i<10;i++)stainlessGate(b,m,sm,-outerGateX+i*gateSpacing,s-at,0,true);
    }
    if(s===592||s===608)platformStairs(b,m,sm,s);
    if(s===608)stationSign(b,m,sm,s,.88,-4.8,'navExit');
    if(s===640)doorSet(b,m,sm,s,-1,-4.3,1);
    if(s===656)heritageBlocks(b,m,sm,s);
    // Station roles use the same metre-scale foot plane for walking and waiting.
    if(s===496||s===528){
      const k=s===496?-1:1,x=k*4.05;
      add('stationShopper',x,7.55,-k*1.5,'idle',.14);
      add('stationPassenger',x-k*.41,9.32,-k*1.4,'look',.38);
      add('walkingShopper',-k*4.02,6.45,0,'stroll',.52);
    }else if(s===576||s===592){
      add('stationWorker',-4.52,10.64,-1.19,'look',.21);
      add('stationShopper',s===576?4.03:5.31,7.80,-1.34,'idle',.34);
      add('stationPassenger',s===576?4.12:4.98,9.39,-1.19,'look',.59);
    }else{
      const k=s>=656?-1:side;
      add(index%3?'stationPassenger':'stationPhone',k*4.15,7.43,-k*1.42,index%3?'stroll':'film',.24+(index%4)*.068);
      if(index%3===0)add('stationPassenger',-k*4.06,12.25,k*1.15,'look',.53);
    }
  }
  function posterTexture() {
    const random=rng(43);
    return canvasMap(512,256,(g,w,h)=>{
      g.fillStyle='#817477';g.fillRect(0,0,w,h);
      for(let i=0;i<60;i++){
        const x=random()*w-40,y=random()*h-40,a=32+random()*84,hh=56+random()*80;
        g.save();g.translate(x,y);g.rotate((random()-.5)*.24);
        const colors=['#aaa4a0','#736c85','#bb9396','#c3ab93','#544f59','#8e8d92'];g.fillStyle=colors[i%6];g.fillRect(0,0,a,hh);
        g.fillStyle=i%3?'#49454e':'#dfcdb9';g.font='bold '+(9+i%8)+'px Arial';g.fillText(['СЦЕНА','КЛУБ','ЗВУК','МОСКВА','НОЧЬ'][i%5],4,13);
        g.strokeStyle=i%3?'#b8a5a3':'#615a68';g.lineWidth=2;g.beginPath();g.ellipse(a*.5,hh*.44,a*.25,hh*.17,.3,0,Math.PI*2);g.stroke();
        for(let l=0;l<4;l++)g.fillRect(4,hh*.72+l*3,a*(.35+random()*.5),1);
        g.restore();
      }
      g.strokeStyle='#594353';g.lineWidth=5;g.beginPath();g.moveTo(143,171);g.lineTo(129,101);g.lineTo(167,142);g.lineTo(180,84);g.lineTo(194,143);g.lineTo(241,95);g.lineTo(216,169);g.closePath();g.stroke();
      for(let i=0;i<7800;i++){g.fillStyle=i%3?'rgba(234,222,210,.16)':'rgba(36,33,45,.11)';g.fillRect(random()*w,random()*h,random()*3,1+random()*2);}
    });
  }
  // Street facades face down the X axis. Separate stone piers and voussoirs
  // leave the arcades open, including when seen obliquely from the runner.
  function masonryArch(b,m,x,z,y,r,thick,depth,stone) {
    for(let i=0;i<16;i++){
      const a=i*Math.PI/16,c=(i+1)*Math.PI/16;
      const p=(xx,t,rr)=>[xx,y+rr*Math.sin(t),z+rr*Math.cos(t)];
      const l=x-depth/2,h=x+depth/2;
      for(const xx of [l,h])b.quad(m.solid,[...p(xx,a,r),...p(xx,c,r),...p(xx,c,r+thick),...p(xx,a,r+thick)],stone);
      b.quad(m.solid,[...p(l,a,r),...p(h,a,r),...p(h,c,r),...p(l,c,r)],stone);
      b.quad(m.solid,[...p(l,a,r+thick),...p(l,c,r+thick),...p(h,c,r+thick),...p(h,a,r+thick)],stone);
    }
  }
  // Window reveals, cornices and ironwork are samples of the credited Pokrovka photo atlas.
  function photoBand(b,m,side,x,z,y,w,h,rect,tint){
    const [l,t,r,bt]=rect.map(v=>v/700);
    sideQuad(b,m.photoTrim,side,x,z,y,w,h,tint,[l,1-bt,r,1-bt,r,1-t,l,1-t]);
  }
  function towerReturn(b,m,x,z,width,height,finish){
    const pane=[45/700,1-133/700,109/700,1-133/700,109/700,1-33/700,45/700,1-33/700];
    for(const dir of [-1,1]){
      const front=z+dir*(width/2+.033),y=height*.37;
      const half=width*.145;
      b.box(m.ashlar,x,y+1.00,front,width*.34,2.38,.13,finish);
      const face=front+dir*.081;
      b.quad(m.photoTrim,[x-half,y,face,x+half,y,face,x+half,y+2,face,x-half,y+2,face],'#d2cfb7',pane);
      b.box(m.ashlar,x,y-.08,face,width*.41,.15,.28,finish);
      for(const side of [-1,1])b.box(m.plaster,x+side*(width*.41),height*.52,front,.19,height*.89,.21,finish);
    }
  }
  function cityWindow(b,m,x,z,y,w,h,stone) {
    const side=Math.sign(x),surface=x-side*.077;
    b.box(m.solid,x,y+h/2,z,.17,h+.24,w+.23,stone);
    const warm=Math.abs(Math.round(z/4+x+y))%4!==1, u=warm?0:.5;
    sideQuad(b,m.councilGlazing,side,surface-side*.04,z,y,w,h,'#ffffff',
      [u+.002,.005,u+.498,.005,u+.498,.995,u+.002,.995]);
    b.box(m.solid,surface-side*.1,y-.045,z,.28,.12,w+.31,stone);
  }

  function councilGlazing(){
    function paint(g,emission){
      g.fillStyle=emission?'#000':'#77657c';g.fillRect(0,0,128,112);
      for(let i=0;i<2;i++)drawSash(g,i*64+5,4,54,102,i===0,emission);
    }
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,
      map:canvasMap(256,224,g=>{g.scale(2,2);paint(g,false);}),
      emissive:'#ffe4ce',emissiveIntensity:1.55,emissiveMap:canvasMap(128,112,g=>paint(g,true))});
    material.userData.windowGlow=true;
    return material;
  }
  // A transverse courtyard wing has a broad elevation facing the lane mouth.
  // The roof, masonry returns and sill project beyond the photograph.
  function courtyardWing(b,m,side,near,far,z,depth,height,photo,tone){
    const street=side*near,outer=side*far,cx=(street+outer)/2,width=far-near;
    const lo=Math.min(street,outer),hi=Math.max(street,outer),end=z-depth;
    const base=.56,eave=base+height,ridge=eave+1.23;
    b.box(m.ashlar,cx,.27,z-depth/2,width+.13,.59,depth+.13,'#a69b90');
    b.box(m.plaster,cx,base+height/2,z-depth/2,width,height,depth,tone);
    for(const face of [z+.025,end-.025]){
      const bays=Math.ceil(width/14);
      for(let i=0;i<bays;i++){
        const l=lo+width*i/bays,r=lo+width*(i+1)/bays;
        b.quad(photo,[l,base,face,r,base,face,r,eave,face,l,eave,face],tone);
      }
    }
    sideQuad(b,photo,side,street-side*.025,z-depth/2,base,depth,height,tone,[.13,0,.54,0,.54,1,.13,1]);
    b.box(m.ashlar,cx,eave-.07,z-depth/2,width+.15,.18,depth+.21,'#c7bead');
    const mid=z-depth/2;
    for(const zz of [z+.22,end-.22]){
      b.quad(m.sheet,[lo-.16,eave,zz,hi+.16,eave,zz,hi-1.6,ridge,mid,lo+1.6,ridge,mid],'#66686a');
    }
    for(const x of [lo,hi]){
      const tip=x===lo?lo+1.6:hi-1.6;
      b.quad(m.sheet,[x,eave,z+.22,x,eave,end-.22,tip,ridge,mid,tip,ridge,mid],'#6b6967');
    }
    b.box(m.brick,cx+width*.22,ridge+.26,mid,.61,1.14,.72,'#967e73');
    for(const x of [lo+.24,hi-.24])b.box(m.sheet,x,base+height/2,z+.076,.095,height,.105,'#807a70');
  }
  // Rotate a detailed elevation onto the approach-facing or departure-facing end.
  function endElevation(batch,cx,cz,dir){
    const point=(x,y,z)=>[cx-dir*z,y,cz+dir*x];
    return {
      box(mat,x,y,z,w,h,d,color){batch.box(mat,...point(x,y,z),d,h,w,color);},
      quad(mat,vertices,color,uv){
        const turned=[];
        for(let i=0;i<vertices.length;i+=3)turned.push(...point(vertices[i],vertices[i+1],vertices[i+2]));
        batch.quad(mat,turned,color,uv);
      },
      beam(mat,a,b,w,color){batch.beam(mat,point(...a),point(...b),w,color);}
    };
  }
  // A leaded lancet seen from the road (+X). Scale the lead and stone separately:
  // even a small belfry opening keeps thin metal glazing bars inside a deep reveal.
  function lancet(b,m,x,z,y,w,h,stone){
    const r=w/2,head=Math.min(h*.42,r*1.48),spring=y+h-head;
    const c=(head*head-r*r)/(2*r),circle=c+r;
    const opening=height=>Math.sqrt(Math.max(0,circle*circle-height*height))-c;
    const glass=x+.017,sash=x+.055,face=x+.105,frame=Math.min(.14,w*.095);
    b.box(m.sheet,glass,(y+spring)/2,z,.05,spring-y,w,'#676b6a');
    const paneUV=[.076,.836,.119,.836,.119,.928,.076,.928];
    sideQuad(b,m.photoTrim,-1,glass+.03,z,y,w,spring-y,'#a5aeaf',paneUV);
    b.box(m.ashlar,face,y-.06,z,.27,.12,w+.32,stone);
    for(const dir of [-1,1]){
      b.box(m.ashlar,face,(y+spring)/2,z+dir*(r+frame/2),.20,spring-y,frame,stone);
      b.box(m.sheet,sash,(y+spring)/2,z+dir*(r-.028),.07,spring-y,.042,'#625f55');
    }
    for(let i=0;i<8;i++){
      const a=i/8,b0=(i+1)/8,ya=spring+a*head,yb=spring+b0*head,ra=opening(a*head),rb=opening(b0*head);
      b.quad(m.sheet,[glass+.031,ya,z-ra,glass+.031,ya,z+ra,glass+.031,yb,z+rb,glass+.031,yb,z-rb],'#677375');
      for(const dir of [-1,1]){
        const za=z+dir*ra,zb=z+dir*rb;
        const pts=[face+.10,ya,za,face+.10,yb,zb,face+.10,yb+b0*frame,zb+dir*(1-b0)*frame,face+.10,ya+a*frame,za+dir*(1-a)*frame];
        b.quad(m.ashlar,pts,stone);
        b.quad(m.ashlar,[face+.10,ya,za,face+.10,yb,zb,glass+.04,yb,zb,glass+.04,ya,za],'#aaa397');
      }
    }
    for(const frac of [.29,.63,1])b.box(m.sheet,sash,y+(spring-y)*frac,z,.07,.040,w,'#585c57');
    b.box(m.ashlar,face,(y+spring)/2,z,.115,spring-y,Math.min(.075,w*.054),stone);
    // Paired lights rise into the head and meet in a small pierced diamond.
    for(const dir of [-1,1])for(const offset of [0,.5]){
      const zz=z+dir*r*offset;
      b.beam(m.ashlar,[face,spring,zz],[face,spring+head*.53,z+dir*r*.45],.057,stone);
    }
  }
  function council(b,m,bay){
    const stone='#ded9cc',wall='#c7a69a',z=-8;
    b.box(m.plaster,-19,4.52,z,7.8,8.75,16,wall);
    for(const y of [.48,3.27,8.72,8.97])b.box(m.solid,-18.95,y,z,8.18,.18,16,stone);
    for(let row=0;row<5;row++){
      const y=.42+row*.53;
      b.box(m.solid,-15.08,y,z,.06,.025,16,'#a49488');
      for(let j=0;j<6;j++)b.box(m.solid,-15.08,y+.26,-.64-j*2.7-(row%2)*.82,.06,.49,.032,'#ad9b8e');
    }
    for(const zz of [-2,-6,-10,-14]){
      if((bay===1||bay===5)&&zz===-6){
        const x=-15.01,threshold=.40;
        for(const dz of [-.88,.88])b.box(m.ashlar,x,1.51,zz+dz,.26,2.38,.22,stone);
        b.box(m.ashlar,x,2.76,zz,.37,.22,2.14,stone);
        b.box(m.sheet,x+.028,1.51,zz,.12,2.22,1.55,'#534942');
        for(const dz of [-.38,.38]){
          b.box(m.sheet,x+.11,1.05,zz+dz,.05,1.05,.65,'#605449');
          photoBand(b,m,-1,x+.14,zz+dz,1.67,.59,.78,[170,208,223,285],'#c6b8a2');
        }
        for(let i=0;i<2;i++)b.box(m.ashlar,x+.20+i*.32,(threshold+.15-i*.12)/2,zz,.40,threshold-.15-i*.12,2.04,'#b3a79a');
      }else cityWindow(b,m,-15.08,zz,.9,1.26,1.75,stone);
      cityWindow(b,m,-15.08,zz,4.15,1.56,3,stone);
    }
    photoBand(b,m,-1,-15.025,z,8.35,15.95,.49,[1,362,699,385],'#c2bbac');
    for(const zz of [-2,-6,-10,-14])if(zz!==-6||(bay!==1&&bay!==5))photoBand(b,m,-1,-14.975,zz,.28,1.07,.53,[23,666,66,699],'#b0a599');
    // Metal roofs pitched towards the street drain into a gutter at the cornice.
    const ridge=-19.12,eave=9.06,roofTop=10.19;
    for(const edge of [-23.14,-14.88])b.quad(m.sheet,[edge,eave,0,edge,eave,-16,ridge,roofTop,-16,ridge,roofTop,0],'#777b77');
    b.box(m.sheet,-14.84,8.98,z,.15,.13,16,'#817f77');
    if(bay!==3){
      for(const zz of [-2,-6,-10,-14]){
        b.box(m.plaster,-14.88,7.37,zz,.42,.14,2.13,stone);
        for(const dz of [-.70,.70])b.box(m.ashlar,-14.98,7.21,zz+dz,.26,.23,.17,'#bdb6a6');
        b.box(m.plaster,-14.94,3.98,zz,.31,.16,1.96,stone);
      }
      const zz=bay%2?-14.96:-.97;
      b.beam(m.sheet,[-14.84,8.97,zz],[-14.92,.54,zz],.092,'#777c77');
      b.beam(m.sheet,[-14.92,.54,zz],[-14.72,.38,zz],.11,'#777c77');
      if(bay===0||bay===5){
        const end=bay===0?.01:-16.01;
        b.quad(m.plaster,[-23,eave,end,-15.10,eave,end,ridge,roofTop,end,ridge,roofTop,end],wall);
      }
      return;
    }
    // Eight Ionic columns above the arched base of the Board of Trustees.
    const foot=.15,rise=.135,run=.34,steps=5,landing=foot+steps*rise;
    const front=-10.64,back=-15.12,span=14.32,pitch=2.65,radius=1.02,spring=1.52,cap=2.69;
    for(let i=0;i<steps;i++){
      const x=front+(steps-i-.5)*run,top=foot+(i+1)*rise;
      b.box(m.plaster,x,(top+foot)/2,z,run,top-foot,span,'#b3aa99');
    }
    b.box(m.plaster,(front+back)/2,(landing+foot)/2,z,front-back,landing-foot,span,'#b9af9e');
    // The stone architrave, its vault and the wall above it share the same opening.
    const center=(front+back)/2,depth=front-back;
    for(let i=0;i<5;i++){
      const zz=z+(i-2)*pitch;
      for(let j=0;j<16;j++){
        const a=Math.PI*j/16,c=Math.PI*(j+1)/16;
        const za=zz+radius*Math.cos(a),zc=zz+radius*Math.cos(c);
        const ya=spring+radius*Math.sin(a),yc=spring+radius*Math.sin(c);
        b.quad(m.plaster,[front,ya,za,front,yc,zc,front,cap,zc,front,cap,za],stone);
        b.quad(m.plaster,[back,ya,za,front,ya,za,front,yc,zc,back,yc,zc],'#b1a99a');
      }
      masonryArch(b,m,front+.037,zz,spring,radius,.14,.08,'#d3cbbb');
      for(const sign of [-1,1])b.box(m.plaster,front+.04,(landing+spring)/2,zz+sign*(radius+.07),.08,spring-landing,.14,'#d3cbbb');
      // Recessed doors sit at the back of the vault in the actual facade plane.
      b.box(m.sheet,back+.12,landing+.82,zz,.12,1.64,1.35,'#535658');
      b.box(m.plaster,back+.20,landing+.81,zz,.07,1.60,.045,'#857968');
    }
    let edge=z-span/2;
    for(let i=0;i<=5;i++){
      const next=i===5?z+span/2:z+(i-2)*pitch-radius;
      b.box(m.plaster,center,(landing+cap)/2,(edge+next)/2,depth,cap-landing,next-edge,stone);
      edge=next+2*radius;
    }
    b.box(m.plaster,center,2.88,z,depth+.23,.38,span+.18,stone);
    b.box(m.ashlar,center,3.015,z,depth+.38,.105,span+.28,'#c7bfad');
    for(let i=0;i<8;i++){
      const zz=z-6.25+i*12.5/7;
      b.ring(m.solid,-10.51,3.05,zz,[[.43,0],[.43,.17],[.36,.25],[.30,.35],[.25,4.7],[.37,4.79],[.41,4.95]],16,'#e5e1d3');
      for(const d of [-.245,.245]){
        const cz=zz+d;
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6,bb=(j+1)*Math.PI/6;
          const p=(angle,r)=>[-10.19,7.94+r*Math.sin(angle),cz+r*Math.cos(angle)];
          b.quad(m.plaster,[...p(a,.072),...p(bb,.072),...p(bb,.132),...p(a,.132)],'#d9d3c3');
        }
      }
      b.box(m.solid,-10.51,8.10,zz,.84,.19,.84,stone);
    }
    b.box(m.solid,-12.37,8.52,z,5.08,.72,14.65,stone);
    for(const y of [8.21,8.82,8.93])b.box(m.plaster,-12.31,y,z,5.20,.095,14.79,'#cbc5b7');
    for(let j=0;j<31;j++)b.box(m.ashlar,-9.75,8.78,z-7.03+j*.465,.12,.095,.15,'#bbb3a2');
    for(const end of [-7.35,7.35])b.quad(m.sheet,[-9.82,8.98,z+end,-15.02,8.98,z+end,-15.02,10.92,z,-9.82,10.92,z],'#777c7a');
    b.quad(m.solid,[-9.82,8.86,z-7.35,-9.82,8.86,z+7.35,-9.82,10.81,z,-9.82,10.81,z],stone);
    for(const sign of [-1,1])b.beam(m.solid,[-9.79,8.92,z+sign*7.42],[-9.79,10.92,z],.23,'#f1e9d9');
    const lettering=canvasMap(1024,96,(ctx,w,h)=>{
      ctx.fillStyle='#ded9cc';ctx.fillRect(0,0,w,h);ctx.fillStyle='#6b665d';
      ctx.font='44px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('ОПЕКУНСКІЙ  СОВѢТЪ',w/2,h/2);
    });
    sideQuad(b,new T.MeshLambertMaterial({map:lettering,side:T.DoubleSide}),-1,-9.805,z,8.30,8.3,.47,'#ffffff');
    b.ring(m.sheet,-18.8,8.9,z,[[3.78,0],[3.6,.24],[3.42,.4],[3.42,2],[3.6,2.16],[3.53,2.4],[2.99,3.3],[2.09,4],[.88,4.45],[.22,4.55]],32,'#a4a599');
  }
  function monastery(b,m,bay){
    const stone='#e3daca',wall='#cec099',metal='#c3c5bf';
    const tower=(x,z)=>{
      b.box(m.plaster,x,3.15,z,3.03,6,3.03,wall);
      // Each photographed piece occupies the matching solid face. The bell openings
      // and the gateway stay clear through the full depth of the masonry.
      const uv=global.KGIvanovskyTower.uv;
      function panel(orientation,sign,depth,offset,y,width,height,piece,tint='#fffdf7'){
        const [u0,v0,u1,v1]=uv[piece];
        const point=(u,h)=>orientation==='x'?[x+sign*depth,h,z+u]:[x+u,h,z+sign*depth];
        const a=offset-width/2,c=offset+width/2;
        b.quad(m.conventPhoto,[...point(a,y),...point(c,y),...point(c,y+height),...point(a,y+height)],
          tint,[u0,v0,u1,v0,u1,v1,u0,v1]);
      }
      for(const direction of ['x','z'])for(const sign of [-1,1]){
        if(direction==='x'&&sign===1)continue;
        panel(direction,sign,1.525,0,.81,2.94,1.67,'plain','#f0eadc');
        panel(direction,sign,1.532,0,2.75,2.11,2.65,'window');
        for(const at of [-1.28,1.28]){
          const cx=direction==='x'?x+sign*1.52:x+at;
          const cz=direction==='x'?z+at:z+sign*1.52;
          b.box(m.plaster,cx,3.12,cz,direction==='x'?.16:.23,5.63,direction==='x'?.23:.16,stone);
          panel(direction,sign,1.606,at,.74,.22,4.76,'shaft');
          panel(direction,sign,1.50,at*.96,6.34,.49,1.55,'belfry');
        }
        for(let i=0;i<2;i++){
          const at=(i-.5)*1.57;
          panel(direction,sign,1.618,at,2.44,1.57,.32,'belt');
          panel(direction,sign,1.578,at,5.40,1.57,.34,'dentil');
          panel(direction,sign,1.606,at,5.74,1.57,.35,'crosses');
          panel(direction,sign,1.632,at,9.10,1.57,.16,'cap');
        }
      }
      b.box(m.plaster,x,2.60,z,3.22,.33,3.22,stone);
      b.box(m.plaster,x,5.58,z,3.14,.36,3.14,stone);
      b.box(m.plaster,x,5.91,z,3.20,.34,3.20,stone);
      for(const y of [.51,2.43,2.78,5.42,6.11,6.23,9.27])b.box(m.solid,x,y,z,3.32,.085,3.32,stone);
      for(const a of [-1,1])for(const c of [-1,1])b.box(m.solid,x+a*1.23,7.61,z+c*1.23,.52,3,.52,stone);
      for(const a of [-1,1]){
        masonryArch(b,m,x+a*1.24,z,7.79,.98,.28,.51,stone);
        // The belfry opens onto all four streetside views. Return the same archivolt across each exposed side.
        for(let i=0;i<12;i++){
          const p=i*Math.PI/12,q=(i+1)*Math.PI/12;
          const pt=(t,r,d)=>[x+r*Math.cos(t),7.79+r*Math.sin(t),z+a*(1.24+d)];
          b.quad(m.plaster,[...pt(p,.98,.255),...pt(q,.98,.255),...pt(q,1.26,.255),...pt(p,1.26,.255)],stone);
          b.quad(m.plaster,[...pt(p,.98,.255),...pt(q,.98,.255),...pt(q,.98,-.255),...pt(p,.98,-.255)],'#baaf99');
        }
      }
      const [u0,v0,u1,v1]=uv.arch;
      for(const direction of ['x','z'])for(const sign of [-1,1]){
        if(direction==='x'&&sign===1)continue;
        const count=direction==='x'?16:12;
        const point=(t,r)=>direction==='x'?[x+sign*1.505,7.79+Math.sin(t)*r,z+Math.cos(t)*r]:
          [x+Math.cos(t)*r,7.79+Math.sin(t)*r,z+sign*1.505];
        for(let i=0;i<count;i++){
          const a=Math.PI*i/count,c=Math.PI*(i+1)/count;
          const l=u0+(u1-u0)*i/count,r=u0+(u1-u0)*(i+1)/count;
          b.quad(m.conventPhoto,[...point(a,.982),...point(c,.982),...point(c,1.255),...point(a,1.255)],
            '#fffdf8',[l,v0,r,v0,r,v1,l,v1]);
        }
      }
      b.beam(m.sheet,[x,8.85,z],[x,8.22,z],.086,'#484940');
      b.box(m.ashlar,x,.47,z,3.18,.7,3.18,'#aeaa98');
      b.ring(m.solid,x,7.43,z,[[.47,0],[.41,.10],[.28,.57],[.12,.71]],14,'#5d584a');
      b.ring(m.sheet,x,9.22,z,[[2.17,0],[2.20,.22],[1.82,.38],[.53,3.38],[.25,3.86]],8,metal);
      b.ring(m.solid,x,13.07,z,[[.19,0],[.24,.23],[.13,.37],[.05,.44]],10,'#b9a161');
      b.box(m.solid,x,13.96,z,.075,1.03,.075,'#c9b576');b.box(m.solid,x,14.1,z,.07,.07,.55,'#c9b576');
    };
    if(bay===2){
      courtyardWing(b,m,1,18.3,36,-9.6,5.8,6.65,m.facades[4],'#dbd6bc');
      for(const zz of [-2.4,-13.6])tower(11.5,zz);
      for(const zz of [-4.7,-11.3]){
        b.box(m.plaster,11.5,2.10,zz,2.3,3.92,1.84,wall);
        b.box(m.ashlar,11.38,.46,zz,2.3,.58,1.94,'#b8b2a1');
      }
      masonryArch(b,m,11.5,-8,2.52,2.3,.46,2.3,stone);
      b.box(m.solid,11.5,5.38,-8,2.55,.65,9.3,stone);
      // A pair of independently framed wrought-iron leaves under the holy gates.
      for(const side of [-1,1]){
        const center=-8+side*1.10;
        for(const h of [.37,1.68,2.68])b.box(m.sheet,11.05,h,center,.095,.072,2.15,'#484f4c');
        for(let j=0;j<8;j++){
          const zz=center-1.0+j*2/7,rise=2.86+.25*(1-Math.abs(zz+8)/2.16);
          b.box(m.sheet,11.05,(rise+.22)/2,zz,.058,rise-.22,.049,'#444c48');
          b.ring(m.sheet,11.05,rise,zz,[[.064,0],[.056,.065],[0,.16]],4,'#59615b');
        }
      }
    }else{
      b.box(m.plaster,10.85,1.41,-8,.66,2.52,16,wall);
      b.box(m.solid,10.85,2.72,-8,.86,.17,16,stone);
      b.box(m.ashlar,10.81,.46,-8,.78,.62,16,'#aaa293');
      for(const zz of [-2,-10]){
        b.box(m.solid,10.85,1.54,zz,.93,2.81,.69,stone);
        b.box(m.solid,10.85,2.97,zz,1.04,.16,.84,stone);
        b.box(m.solid,10.49,1.68,zz-3,.12,1.48,4.3,'#b4a98d');
        b.box(m.plaster,10.39,1.65,zz-3,.06,1.28,4.02,wall);
      }
      // Buildings opposite the arcade are seen above the wall and through its openings.
      facade(b,m,1,21.5+(bay%2)*2.5,-8,4+bay%2,.76+(bay%3)*.10);
      if(bay===3||bay===4)tree(b,m,14.5,.15,-7,1.1,bay+39);
    }
  }
  function cathedral(b,m,bay) {
    const stone='#c9beaa',trim='#e1d6c1',slate='#58686a';
    // A continuous rear enclosure closes oblique views between the staggered wings.
    b.box(m.ashlar,-38,1.31,-8,.52,2.4,16,'#a49d90');
    b.box(m.sheet,-38,2.55,-8,.66,.13,16,'#716f67');
    const rear=-42-(bay%2)*.9,rearHeight=8.2+(bay%3)*1.1;
    b.box(m.plaster,rear-2.8,rearHeight/2+.12,-8,5.6,rearHeight,16,'#b4a391');
    sideQuad(b,m.facades[(bay+1)%4],-1,rear+.018,-8,.14,16,rearHeight,'#cec2b0');
    b.box(m.sheet,rear-2.8,rearHeight+.26,-8,5.9,.27,16,'#777366');
    // Two planted beds leave a paved cross path to the church and service doors.
    const turf=landscapeSurfaces(m).grass;
    for(const z of [-3.6,-12.4]){
      const x=-12.77,width=7.15,length=6.9;
      b.box(m.ashlar,x,.215,z,width,.15,length,'#afa89a');
      const l=x-width/2+.13,r=x+width/2-.13,n=z+length/2-.13,f=z-length/2+.13;
      b.quad(turf,[l,.293,n,r,.293,n,r,.293,f,l,.293,f],'#bfc4a9',[l/3,n/3,r/3,n/3,r/3,f/3,l/3,f/3]);
    }
    fence(b,m,-8.6,.15,-8,16,'#4d5150',true);
    for(const zz of [-1,-9])b.box(m.solid,-8.61,.91,zz,.53,1.6,.56,stone);
    if(bay===0||bay===5){
      const z=bay===5?-10.8:-.18;
      courtyardWing(b,m,-1,12.7,30,z,4.7,6.85,m.facades[bay===5?4:5],'#dedbd0');
    }
    if(bay<2||bay>4){
      tree(b,m,-12,.29,-3.6,1.35,91+bay);
      parkCourtyard(b,m,-1,bay);
      return;
    }
    b.box(m.plaster,-20.4,4.55,-8,6.8,8.8,16,stone);
    // Narrow horizontal bands run continuously around the cream nave and the tower.
    for(const y of [.60,1.48,7.44,8.48])b.box(m.ashlar,-20.4,y,-8,6.86,.13,16,'#a49d90');
    b.box(m.ashlar,-20.4,.51,-8,6.95,.72,16,'#aaa59a');
    for(const zz of [-3.6,-11.6]){
      lancet(b,m,-16.97,zz,1.98,1.72,5.08,trim);
      b.box(m.solid,-16.75,3.65,zz+2.7,.79,7,.66,trim);
      b.box(m.ashlar,-16.38,1.76,zz+2.7,.94,3.2,.81,stone);
      b.box(m.ashlar,-16.12,1.05,zz+2.7,.89,1.77,.94,trim);
      for(const [x,y,half] of [[-16.37,3.36,.40],[-16.65,6.92,.32]]){
        const low=x+.27,high=x-.29,cz=zz+2.7;
        b.quad(m.ashlar,[low,y-.18,cz-half,low,y-.18,cz+half,high,y+.31,cz+half,high,y+.31,cz-half],trim);
      }
    }
    for(const sign of [-1,1])b.quad(m.sheet,[-20.4,11.24,0,-20.4,11.24,-16,-20.4+sign*3.68,8.96,-16,-20.4+sign*3.68,8.96,0],slate);
    if(bay===2 || bay===4){
      const end=bay===2?.024:-16.024,dir=bay===2?1:-1;
      b.quad(m.plaster,[-23.8,8.94,end,-17,8.94,end,-20.4,11.24,end,-20.4,11.24,end],stone);
      const elevation=endElevation(b,-20.4,end,dir);
      for(const zz of [-1.31,1.31])lancet(elevation,m,.015,zz,2.05,1.28,4.51,trim);
      for(const y of [.60,1.48,7.44,8.48])elevation.box(m.ashlar,.032,y,0,.071,.13,6.80,'#a49d90');
      b.box(m.ashlar,-20.4,.56,end,6.83,.87,.19,'#aba291');
      b.box(m.plaster,-20.4,8.82,end,6.94,.18,.28,trim);
    }
    if(bay!==2)return;
    b.box(m.plaster,-16.1,7.01,-3.6,4.28,13.71,4.28,trim);
    for(const y of [.66,1.47,5.26,6.15,7.42,8.49,13.05])b.box(m.ashlar,-16.1,y,-3.6,4.36,.13,4.36,'#a49d90');
    for(const dir of [-1,1]){
      const elevation=endElevation(b,-16.1,-3.6+dir*2.15,dir);
      for(const az of [-.65,.65])lancet(elevation,m,0,az,9.37,.78,3.39,stone);
      lancet(elevation,m,0,0,4.23,1.38,3.06,stone);
      for(const az of [-1.88,1.88])elevation.box(m.plaster,.085,6.91,az,.23,13.22,.28,stone);
    }
    lancet(b,m,-13.93,-3.6,3.98,1.72,3.37,stone);
    for(const zz of [-5.71,-1.49])b.box(m.solid,-13.91,7.35,zz,.44,14.42,.46,stone);
    for(const zz of [-4.24,-2.96])lancet(b,m,-13.92,zz,9.36,.78,3.39,stone);
    // The pair of belfry lights stands on a weathered string course, below a steep metal spire.
    b.box(m.ashlar,-16.1,9.23,-3.6,4.47,.16,4.47,stone);
    for(const side of [-1,1]){
      const zz=-3.6+side*1.93;
      b.ring(m.ashlar,-14.22,13.89,zz,[[.245,0],[.245,.31],[.34,.38],[.13,1.34],[.035,1.56]],4,trim);
    }
    for(const y of [7.6,13.55,14.12])b.box(m.solid,-16.1,y,-3.6,4.58,.22,4.58,stone);
    b.ring(m.sheet,-16.1,14.2,-3.6,[[2.67,0],[2.3,.67],[1.77,1.28],[.44,7.68],[.07,9.31]],8,slate);
    b.box(m.solid,-16.1,23.89,-3.6,.06,.83,.06,'#99895e');
  }
  // The cathedral stands inside the enclosure behind the paired gate towers.
  function ivanovskyDome(b,m){
    const x=42.3,z=-8,stone='#dad1b9',trim='#e7e1d3',roof='#514f4d';
    b.box(m.plaster,x,5.6,z,11.8,11.2,12.2,stone);
    for(const y of [5.1,10.6,11.25])b.box(m.solid,x,y,z,12.04,.23,12.48,trim);
    for(const row of [0,1]){
      photoBand(b,m,1,x-5.92,z,.62+row*5.12,12,4.32,[0,362,545,503],'#e1d9c7');
      b.quad(m.photoTrim,[x-5.7,.62+row*5.12,z+6.112,x+5.7,.62+row*5.12,z+6.112,
        x+5.7,4.94+row*5.12,z+6.112,x-5.7,4.94+row*5.12,z+6.112],trim,[0,.28,.78,.28,.78,.48,0,.48]);
    }
    const rings=(levels,col,n=8)=>b.ring(m.solid,x,0,z,levels,n,col);
    rings([[6.35,11.32],[5.41,12.05],[5.2,12.22],[5.2,15.92],[5.44,16.04],[5.46,16.32]],trim);
    // One tall opening centred on each flat face of the octagonal drum.
    for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a),r=5.2*Math.cos(Math.PI/8)+.02;
      const point=(u,y)=>[x+dx*r-dz*u,y,z+dz*r+dx*u];
      b.quad(m.photoTrim,[...point(-.74,12.53),...point(.74,12.53),...point(.74,15.64),...point(-.74,15.64)],
        '#cdc9ba',[.055,.81,.157,.81,.157,.953,.055,.953]);
    }
    const dome=[[5.44,16.33],[5.25,17.22],[4.66,18.55],[3.62,20.15],[2.30,21.64],[1.08,22.69]];
    b.ring(m.sheet,x,0,z,dome,8,roof);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
      for(let j=1;j<dome.length;j++){
        const [r,y]=dome[j-1],[r2,y2]=dome[j];
        b.beam(m.solid,[x+dx*r,y+.035,z+dz*r],[x+dx*r2,y2+.035,z+dz*r2],.095,'#77746b');
      }
    }
    rings([[1.12,22.67],[1.10,22.92],[.87,23.04],[.87,24.13],[1.04,24.25],[.92,24.47],[.42,24.9],[.16,25.13]],trim);
    b.box(m.solid,x,25.73,z,.08,1.24,.08,'#a99566');b.box(m.solid,x,25.89,z,.08,.08,.63,'#a99566');
  }

  // The round volumes of Kosmas and Damian sit at the Maroseyka end of the lane.
  function maroseykaCorner(b,m){
    const x=-21.45,z=-3.5,wall='#abc4b4',trim='#e0e0cf',roof='#5a7568',metal='#aa9762';
    function rotunda(cx,cz,r,wallHeight,rise){
      const rings=(ls,color)=>b.ring(m.solid,cx,0,cz,ls,24,color);
      b.ring(m.plaster,cx,0,cz,[[r+.16,.12],[r+.16,.44],[r,.56],[r,wallHeight-.35],[r+.14,wallHeight-.21],[r+.14,wallHeight]],24,wall);
      rings([[r+.2,wallHeight],[r+.2,wallHeight+.16],[r,wallHeight+.27]],trim);
      b.ring(m.sheet,cx,0,cz,[[r,wallHeight+.27],[r*.94,wallHeight+rise*.33],[r*.77,wallHeight+rise*.64],
        [r*.49,wallHeight+rise*.87],[r*.22,wallHeight+rise]],24,roof);
      rings([[r+.10,wallHeight*.28],[r+.1,wallHeight*.28+.15],[r,wallHeight*.28+.21]],trim);
      for(let n=0;n<10;n++){
        const a=n*Math.PI/5,dx=Math.cos(a),dz=Math.sin(a),half=r*.15;
        const point=(u,y,out=.035)=>[cx+dx*(r+out)-dz*u,y,cz+dz*(r+out)+dx*u];
        const sill=wallHeight*.34,spring=wallHeight*.73,frame=.10;
        b.quad(m.solid,[...point(-half-frame,sill-.08),...point(half+frame,sill-.08),...point(half+frame,spring),...point(-half-frame,spring)],trim);
        b.quad(m.photoTrim,[...point(-half,sill,.045),...point(half,sill,.045),...point(half,spring,.045),...point(-half,spring,.045)],
          trim,[.055,.81,.157,.81,.157,.953,.055,.953]);
        for(let segment=0;segment<8;segment++){
          const a0=segment*Math.PI/8,a1=(segment+1)*Math.PI/8;
          const arc=(a,rad)=>point(rad*Math.cos(a),spring+rad*Math.sin(a),.045);
          b.quad(m.solid,[...arc(a0,half),...arc(a1,half),...point(0,spring,.045),...point(0,spring,.045)],'#525954');
          b.quad(m.solid,[...arc(a0,half+frame),...arc(a1,half+frame),...arc(a1,half),...arc(a0,half)],trim);
        }
        b.beam(m.solid,point(-half-.14,sill-.06,.09),point(half+.14,sill-.06,.09),.13,trim);
      }
      const h=wallHeight+rise;
      rings([[r*.23,h],[r*.23,h+.18],[r*.14,h+.27],[r*.14,h+.62]],roof);
      rings([[r*.13,h+.62],[r*.19,h+.74],[r*.21,h+.94],[r*.18,h+1.13],[r*.10,h+1.32],[.062,h+1.61]],metal);
      b.box(m.solid,cx,h+1.99,cz,.06,.93,.06,metal);b.box(m.solid,cx,h+2.13,cz,.06,.06,.48,metal);
    }
    rotunda(x,z,3.96,10.1,3.98);
    rotunda(x+3.89,z-.95,2.24,6.12,1.95);
    const bx=x-5.62,bz=z-1.0;
    b.box(m.solid,bx,4.1,bz,4.13,8.15,4.12,wall);
    for(const dx of [-1.57,1.57])for(const dz of [-1.57,1.57])b.box(m.solid,bx+dx,9.95,bz+dz,.68,3.8,.68,trim);
    for(const y of [7.95,11.89])b.box(m.solid,bx,y,bz,4.45,.31,4.45,trim);
    b.ring(m.solid,bx,12.02,bz,[[2.54,0],[2.42,.4],[1.96,1.15],[1.17,1.77],[.54,1.99],[.50,2.48],[.64,2.59],[.28,3.14],[.07,3.39]],16,roof);
    b.box(m.solid,bx,15.81,bz,.068,.92,.068,metal);b.box(m.solid,bx,15.96,bz,.07,.07,.48,metal);
  }


  function crossingSigns(b,m,near,far){
      if(!m.crossingSign){
        const map=canvasMap(128,128,g=>{
          g.fillStyle='#d5df4b';g.fillRect(0,0,128,128);
          g.fillStyle='#205583';g.fillRect(9,9,110,110);
          g.fillStyle='#f0eee3';g.beginPath();g.moveTo(64,18);g.lineTo(115,106);g.lineTo(13,106);g.fill();
          g.fillStyle='#323536';
          for(let j=0;j<5;j++)g.fillRect(31+j*13,95,9,4);
          g.beginPath();g.arc(71,48,5,0,2*Math.PI);g.fill();
          g.lineCap='round';g.lineJoin='round';g.strokeStyle='#323536';g.lineWidth=5;
          for(const chain of [[[68,55],[61,69],[49,85]],[[61,69],[71,74],[75,86]],[[65,57],[56,65],[48,66]],[[67,56],[72,64],[80,68]]]){
            g.beginPath();for(const [i,p] of chain.entries())i?g.lineTo(...p):g.moveTo(...p);g.stroke();
          }
        });
        m.crossingSign=new T.MeshLambertMaterial({map,side:T.DoubleSide});
      }
      for(const side of [-1,1]){
        const x=side*5.47,z=side<0?near+1.20:far-.72,h=2.65;
        b.box(m.sheet,x,1.31,z,.069,2.39,.069,'#9b9d98');
        b.box(m.sheet,x,h,z,.56,.56,.045,'#a8a9a0');
        for(const direction of [-1,1]){
          const front=z+direction*.039,edge=direction*(side<0?-.27:.27);
          b.quad(m.crossingSign,[x-edge,h-.27,front,x+edge,h-.27,front,x+edge,h+.27,front,x-edge,h+.27,front]);
        }
      }
  }
  function districtScenery(kind,bay,m,s){
    const b=new Batch(s),group=new T.Group();
    if(kind===0&&!m.councilGlazing)m.councilGlazing=councilGlazing();
    const masonry={...m,solid:m.plaster};
    group.name=districts[kind].name;
    if(kind===1&&bay===2)ivanovskyDome(b,m);
    if(kind===2&&bay===5)maroseykaCorner(b,m);
    const opposite=kind===1?-1:1;
    facade(b,m,opposite,kind===0?10.3:8.7,-8,[[4,0,1,5,0,4],[2,4,0,2,1,5],[5,3,4,1,3,5]][kind][bay],kind===0?1.13:.79+(bay%2)*.13,.12,kind===0);
    if(kind===0)council(b,masonry,bay);
    else if(kind===1)monastery(b,masonry,bay);
    else cathedral(b,masonry,bay);
    if(bay===0||bay===5)shopSign(b,m,opposite,(kind===0?10.3:8.7)-.13,-1.34,2.82,
      districts[kind].name.toUpperCase(),1.42,.32,'#223955','#efeee3');
    const courtyardSide=kind===1?1:-1;
    const edge=kind===0?15.20:kind===1?10.52:8.6;
    b.quad(m.setts,[courtyardSide*5.25,.158,0,courtyardSide*edge,.158,0,courtyardSide*edge,.158,-16,courtyardSide*5.25,.158,-16],'#b1aaa0');
    if(((kind===2&&bay===0)||(kind===0&&bay===5))&&m.roadPaint){
      for(let i=0;i<11;i++){
        const l=-4.85+i*.91,r=l+.43;
        b.quad(m.roadPaint,[l,.014,-6.4,r,.014,-6.4,r,.014,-9.6,l,.014,-9.6],'#eeede1');
      }
      crossingSigns(b,m,-6.4,-9.6);
    }
    if(bay===1||bay===5)bench(b,m,-opposite*6.3,.15,-4.7);
    b.finish(group,s);return group;
  }

  // The opposite sides of the courtyards are visible through gateways and over
  // low buildings. Several street sections share one roof and building line.
  function rearCityBlocks(b,m,index) {
    const s=index*block;
    const atEntry=s>=metro.entry-block&&s<metro.lower;
    const openLeft=s<=80||atEntry||s>=districtStart+block;
    const openRight=s>=districtStart+districtLength&&s<districtEnd;
    for(const side of [-1,1]){
      if(side<0?!openLeft:!openRight)continue;
      const shift=side<0?1:5;
      const parcelAt=i=>Math.floor((i+shift)*3/7);
      const parcel=parcelAt(index),variation=(parcel+(side<0?2:0))%5;
      const setbacks=[46,50.2,47.5,51.4,48.8];
      const x=side*setbacks[variation],back=x+side*9.8,ridge=x+side*4.9;
      const height=[12.1,14.4,10.8,13.3,15.2][variation],peak=height+1.65;
      const tint=['#c5c0ba','#b9b1ac','#c3c0b9','#c9beb5','#bab8b4'][variation];
      const top='#797571',slate='#716e6b';
      // These strips come from the credited Pokrovka photographs in the venue atlas.
      const rect=variation===1||variation===4?[0,362,545,503]:variation===2?[0,2,697,139]:[0,180,672,287];
      const floors=height<12?3:4,storey=(height+.25)/floors;
      for(let floor=0;floor<floors;floor++){
        const base=-.25+floor*storey;
        photoBand(b,m,side,x,-8,base,16,storey,rect,tint);
      }
      for(const end of [0,-16]){
        const neighbor=index+(end===0?-1:1);
        if(parcelAt(neighbor)===parcel)continue;
        const left=Math.min(x,back),right=Math.max(x,back);
        for(let floor=0;floor<floors;floor++){
          const base=-.25+floor*storey,cap=base+storey;
          const u0=rect[0]/700,u1=(rect[0]+(rect[2]-rect[0])*.61)/700,v0=1-rect[3]/700,v1=1-rect[1]/700;
          b.quad(m.photoTrim,[left,base,end,right,base,end,right,cap,end,left,cap,end],tint,[u0,v0,u1,v0,u1,v1,u0,v1]);
        }
        b.quad(m.solid,[left,height,end,right,height,end,ridge,peak,end,ridge,peak,end],tint);
      }
      for(const edge of [x,back]){
        const lip=edge+(edge===x?-side:side)*.2;
        b.quad(m.solid,[lip,height,0,lip,height,-16,ridge,peak,-16,ridge,peak,0],edge===x?top:slate);
      }
      b.box(m.solid,x-side*.05,height-.10,-8,.37,.22,16,'#c7c0b6');
      if(parcelAt(index+1)!==parcel){
        const stackX=ridge+side*.65;
        b.box(m.solid,stackX,peak+.18,-5,.74,.98,1.05,'#937f73');
        b.box(m.solid,stackX,peak+.70,-5,.91,.14,1.23,'#706c68');
      }
    }
  }


  function makeBlock(index,m,actors,boulevardAt=null) {
    const s=index*block,id=boulevardAt!==null?'street':zone(s+.1).id,group=new T.Group(), b=new Batch(s), slots=[];
    let updateDoors=null, resident=null, beacon=null, above=null, parkedBus=null;
    const forecourt=s===metro.entry-block;
    const inDistrict=s>=districtStart && s<districtEnd;
    const bay=inDistrict?((s-districtStart)%districtLength)/block:-1;
    const scenery=inDistrict?districtScenery(districtIndex(s,0),bay,m,s):null;
    if(scenery)group.add(scenery);
    if(id==='club'){
      // The public pavement fills the forecourt and rear yard up to the walls.
      // Only a subfloor continues under the hall, below the finished parquet.
      const paving=(from,to,y,mat,colour)=>{
        if(to<=from)return;
        const near=s-from,far=s-to,span=56;
        b.quad(mat,[-span,y,near,span,y,near,span,y,far,-span,y,far],colour,
          [-span/3,from/3,span/3,from/3,span/3,to/3,-span/3,to/3]);
      };
      paving(s,s+block,-.14,m.streetPavers,'#ada599');
      paving(s,Math.min(s+block,clubRoom.entrance),0,m.streetPavers,'#dcd5c7');
      paving(Math.max(s,clubRoom.exit),s+block,0,m.streetPavers,'#d8cfc0');
      // Flush guide lights carry the curb line over the forecourt to the club
      // threshold. The indoor parquet starts exactly at the doorway.
      for(let at=s;at<s+block;at+=2){
        if(at>=clubRoom.entrance&&at<clubRoom.exit)continue;
        const edge=d=>at<clubRoom.entrance?
          5-.16*(d-80):3.72+.32*(d-clubRoom.exit);
        const near=at+.08,far=at+1.92;
        for(const side of [-1,1]){
          const x=side*edge(near),r=side*edge(far),z=s-near,q=s-far;
          b.quad(m.curbNeon,[x-.043,.019,z,x+.043,.019,z,r+.043,.019,q,r-.043,.019,q],curbNeon(side,at));
        }
      }
      if(s===80){
        // An uninterrupted drainage slot marks the end of the carriageway.
        b.box(m.solid,0,.003,-.50,10,.006,.12,'#66655e');
        for(let x=-4.95;x<5;x+=.12)b.box(m.solid,x,.008,-.50,.033,.005,.108,'#97958a');
        for(const x of [-4.7,4.7]){
          b.ring(m.solid,x,0,-1.62,[[.13,0],[.13,.08],[.082,.10],[.082,.70],[.064,.74],[0,.74]],12,'#454e4c');
          b.ring(m.solid,x,0,-1.62,[[.083,.57],[.083,.60]],12,'#bdbaaa');
        }
        b.box(m.solid,0,.006,-7.03,6.95,.012,1.42,'#393b38');
        for(let i=0;i<16;i++)b.box(m.solid,0,.014,-6.39-i*.083,6.88,.006,.018,'#5a5a52');
      }
    }else if(id==='park')parkWalk(b,m,s);
    else if(!forecourt&&id!=='metro')makeTerrain(b,m,s);
    if(id!=='metro')rearCityBlocks(b,m,index);
    const add=(role,x,pos,angle,action='look',rank=.3,footOffset=role.startsWith('station')?.008:.16)=>{
      slots.push({role,x,z:-pos,at:s+pos,angle,y:ground(s+pos,x)+footOffset,footOffset,action,rank,variant:(index+slots.length)%3,node:null});
    };
    // A continuous procession on the shoulders of the three playable lanes.
    const shopperSide=index%2===0?1:-1;
    const shopperX=shopperSide*(3.52+(index%3)*.26);
    if(id!=='club')add('walkingShopper',shopperX,7+(index%3)*1.3,0,'stroll',-1,id==='metro'?.01:.035);
    if(id==='metro') {
      const exterior=new Batch(),streetScene=new T.Group();
      subway(b,m,s,index,add,exterior,group,streetScene);
      if(s<metro.lower+48||s>=metro.upper-32)rearCityBlocks(exterior,m,index);
      if(exterior.bins.size||streetScene.children.length){above=streetScene;exterior.finish(above);group.add(above);}
    } else if(forecourt){
      global.KGStationSquare.dress({T,b,m,s,index,ground,group,outer:false});
      add('stationPassenger',-6.46,8.5,-1.35,'stroll',.26);
    } else {
      if(inDistrict){
        add(bay%2?'streetWoman':'streetMan',bay%2?-3.85:3.85,8.35,bay%2?-1.35:1.55,'stroll',-1,.035);
      }else if(id==='park'){
        parkSection(b,m,s,index);
        if(index===9)parkEntry(b,m);
        if(index===9){
          add('crowdFilm',-5.31,7.63,-1.09,'film',.12);add('shopper',-10.14,9.33,-2.36,'look',.42);
        }else{
          add('streetMan',-5.78,5.75,-.65,'stroll',.22);add('shopper',6.06,12.85,1.43,'look',.46);
          if(index===11)add('crowdFilm',-6.69,9.94,-1.53,'film',.31);
        }
      } else {
        const venue=id==='shayba'||id==='club'||boulevardAt!==null;
        if(id==='club'){
          updateDoors=global.KGVenues.clubRoute({T,b,m,index,bench,lamp,tree,turf:landscapeSurfaces(m).grass,addAt:add},group,()=>new Batch());
        }else if(venue){
          global.KGVenues.dress({T,b,m,index,courtyard:boulevardAt!==null,bench,lamp,tree,turf:landscapeSurfaces(m).grass,addAt:add});
          global.KGStreetLife.pokrovka({T,b,m,index,s,group,ground});
          if(boulevardAt!==null&&index===7)add('worker',7.9,12.25,1.48,'exit',.18);
          if(index===2)crossingSigns(b,m,-1.7,-5.5);

        }else{
          if(id==='wall'){
            wallSection(b,m,index);
            if(index===14)parkExitCourtyards(b,m,s);
          }
          else facade(b,m,-1,9.18+(index%3)*.52,-8,(index+1)%6);
          if(index===firstReturnBlock)global.KGOffice.build(T,b,m);
          else facade(b,m,1,10.15+(index%2)*.7,-8,(index+4)%6);
          add(index%3?'crowd':'crowdFilm',index%2?5.76:-5.91,8.15,index%2?1.55:-1.6,index%3?'look':'film',.3+(index%3)*.09);
        }
        if((boulevardAt!==null&&index===8) || index===firstReturnBlock+1 || index===3) {
          const x=-(9.18+(index%3)*.52), z=-5.0, y=4.2;
          // A dark open recess behind two independently pivoted casements.
          b.box(m.solid,x+.08,y+.58,z,.13,1.32,1.04,'#554951');
          b.box(m.solid,x+.15,y-.07,z,.35,.13,1.22,'#d0bda3');
          const hinge=new T.Group();hinge.position.set(x+.18,y,z-.54);
          const f=new Batch();f.box(m.solid,0,.62,.27,.078,1.24,.54,'#786863');
          f.box(m.solid,.047,.63,.27,.018,1.10,.44,'#817e85');f.finish(hinge);group.add(hinge);
          resident={role:'resident',variant:2,at:s-z,x,y,z,hinge,node:null,fired:false,next:0};
        }
        if(index===firstReturnBlock)bench(b,m,-6.1,.15,-11.2);
        if(!venue && id!=='wall' && index%2===1){
          const x=index%4===1?8.2:-7.9;
          tree(b,m,x,.15,-13,1.02,index);
        }
      }
      if(s>=144&&id!=='park')for(const side of [-1,1]){
        const at=side<0?3.15:11.2, x=side*(id==='wall'?5.66:5.35), y=ground(s+at,x);
        lamp(b,m,x,y+.13,-at);
      }
      if(boulevardAt!==null&&index===7)garland(b,m,-11.2,5.25,-12.72,9.63);
      if(index===2)garland(b,m,-10.9,5.2,-9.24,9.95);
      if(index===4)garland(b,m,-8.1,5.6,-9.93,9.76);

      if(index===firstReturnBlock+1)garland(b,m,-10.9,5.55);
      if(index===0 && actors){
        parkedBus=actors.obstacle('bus');
        parkedBus.position.set(6.76,.15,-parkedBusDistance);parkedBus.rotation.y=.035;group.add(parkedBus);
        const light=new T.Mesh(new T.SphereGeometry(.11,7,5),new T.MeshBasicMaterial({color:'#78afff',toneMapped:false}));
        light.position.set(6.7,3.05,-9.8);group.add(light);beacon=light;
      }
      if(!inDistrict && s>=144&&id!=='park')global.KGStreetLife?.dress({T,b,m,s,index,id,group,add,ground,facade,tree,bench,fence,lamp,shopSign,frontSign,sideQuad});
    }
    const renderAt=boulevardAt ?? s,line=boulevardAt!==null?courseLine:roadLine,slope=boulevardAt!==null?courseSlope:roadSlope;
    if(id!=='metro')for(const child of group.children){
      if(child===scenery)continue;
      child.position.x+=line(renderAt-child.position.z)-line(renderAt);
      child.rotation.y-=Math.atan(slope(renderAt-child.position.z));
    }
    b.finish(group,id==='metro'?undefined:renderAt,line,boulevardAt!==null?true:undefined);
    group.matrixAutoUpdate=false;
    if(id!=='metro')group.traverse(node=>{
      if(node.isMesh&&(node.material?.isMeshLambertMaterial||node.material?.isMeshStandardMaterial)){
        node.castShadow=!node.material.transparent;node.receiveShadow=true;
      }
    });
    return {s,index,group,slots,updateDoors,resident,beacon,above,parkedBus,bay,scenery,turn:NaN};
  }
  // The park and the adjoining lane have their own physical blocks. The old
  // station art retains the survey coordinates shared by its several modules.
  const parkStart=144, historicParkEnd=224, avenueEnd=288, laneEnd=352;
  const addedLength=laneEnd-historicParkEnd, courseLength=period+addedLength;
  const courseStart=548+addedLength;
  const parkZone={id:'park',name:'Парк «Горка»'};
  const laneZone={id:'street',name:'Покровский бульвар'};
  const coursePhase=s=>((s%courseLength)+courseLength)%courseLength;
  function layoutPhase(s){
    const p=coursePhase(s);
    if(p<historicParkEnd)return p;
    return p<laneEnd?historicParkEnd:p-addedLength;
  }
  function courseZone(s){
    const p=coursePhase(s);
    if(p>=historicParkEnd&&p<laneEnd)return p<avenueEnd?parkZone:laneZone;
    return zone(Math.floor(s/courseLength)*period+layoutPhase(s));
  }
  function courseGround(s,x=0){
    const p=coursePhase(s);
    if(p>=historicParkEnd&&p<avenueEnd){
      const arc=Math.sin(Math.PI*(p-historicParkEnd)/(avenueEnd-historicParkEnd));
      return .46*arc*arc;
    }
    return ground(layoutPhase(s),x);
  }
  function courseLine(s){
    const p=coursePhase(s);
    if(p>=historicParkEnd&&p<laneEnd){
      const t=(p-historicParkEnd)/addedLength;
      return roadLine(historicParkEnd)-1.9*Math.sin(Math.PI*t)**2;
    }
    return roadLine(layoutPhase(s));
  }
  const courseSlope=s=>(courseLine(s+1)-courseLine(s-1))*.5;
  const courseCameraGround=(s,x)=>courseZone(s).id==='park'?courseGround(s,x):cameraGround(layoutPhase(s),x);
  function physicalGateOffset(s,at){
    const p=coursePhase(s)-(at+addedLength);
    return p-Math.round(p/courseLength)*courseLength;
  }
  function courseTurnstile(s){
    let nearest=Infinity;
    for(const at of allGateRows)nearest=Math.min(nearest,Math.abs(physicalGateOffset(s,at)));
    return nearest;
  }
  function coursePassage(s){
    const entry=physicalGateOffset(s,passageGateRows[0]),exit=physicalGateOffset(s,passageGateRows[1]);
    return Math.abs(entry)<=Math.abs(exit)?entry:exit;
  }

  function parkWalk(b,m,s,extended=false){
    const surfaces=landscapeSurfaces(m),granite=parkGranite(m);
    const height=extended?courseGround:ground;
    // Narrow granite borders separate the pedestrian paving from the lawn.
    // The feature at x=.8..2.15 is the historic upper terrace's cross slope.
    const cuts=[-53,-18,-7.2,-4.73,-4.53,-3.96,-1.35,.8,1.35,2.15,3.96,4.53,4.73,7.2,18,53];
    for(let i=0;i<32;i++){
      const a=s+i*.5,d=a+.5;
      for(let j=1;j<cuts.length;j++){
        const x=cuts[j-1],r=cuts[j],side=Math.abs((x+r)/2);
        const border=side>4.53&&side<4.73;
        const lawn=extended?side>4.73:side>18;
        const mat=lawn?surfaces.grass:border?granite:m.streetPavers;
        const color=lawn?'#c5cfae':border?'#c3c4b8':side>3.96?'#d3cbbb':'#e6e1d3';
        const rise=v=>.15*clamp((Math.abs(v)-4.53)/.20,0,1);
        const corner=(v,at)=>[v,height(at,v)+rise(v),s-at];
        const points=[corner(x,a),corner(r,a),corner(r,d),corner(x,d)];
        const metres=lawn?3.8:3.1;
        b.quad(mat,points.flat(),color,points.flatMap(([px,,z])=>[px/metres,(s-z)/metres]));
      }
    }
  }
  function parkEntry(b,m){
    const p=landscapeSurfaces(m),z=-5.35;
    for(const side of [-1,1]){
      const x=side*4.68,y=ground(parkStart-z,x)+.16;
      b.box(p.stone,x,y+.50,z,.43,1.0,.48,'#ccc6b7');
      b.box(p.stone,x,y+1.04,z,.53,.095,.55,'#b3b0a5');
      const far=x+side*.49;
      for(const h of [.25,.92])b.beam(m.solid,[x,y+h,z-.20],[far,y+h,z-2.28],.036,'#434d46');
      for(let j=0;j<=10;j++){
        const t=j/10;
        b.beam(m.solid,[x+(far-x)*t,y+.19,z-.20-2.08*t],[x+(far-x)*t,y+1.07,z-.20-2.08*t],.026,'#475148');
      }
    }
    const x=-5.57,y=ground(parkStart-z,x)+.16;
    b.box(m.solid,x,y+.92,z,.079,1.84,.086,'#474e49');
    frontSign(b,m,x,z,y+1.25,'ГОРКА',1.30,.53,'#344e42','#eae5d8','ПАРК');
  }
  function promenade(b,m,s,bay,add){
    const p=landscapeSurfaces(m);
    parkWalk(b,m,s,true);
    for(const side of [-1,1]){
      const random=rng(13183+bay*17+side);
      for(let i=0;i<3;i++){
        const at=1.6+i*5+random()*1.7,x=side*(8.1+random()*4);
        landscapeTree(b,m,x,courseGround(s+at)+.13,-at,6.6+random()*3.1,(bay+i+(side<0?1:0))%3,941+bay*7+i+side);
      }
      const x=side*(6.55+.21*((bay+1)%3)),y=courseGround(s+8)+.15;
      if((bay+(side>0?1:0))%2===0){
        const lo=Math.min(x-side*.87,x+side*1.03),hi=Math.max(x-side*.87,x+side*1.03);
        b.quad(m.streetPavers,[lo,y+.016,-5.7,hi,y+.016,-5.7,hi,y+.016,-10.3,lo,y+.016,-10.3],'#d2c8b7',[0,0,.7,0,.7,1.55,0,1.55]);
        bench(b,m,x,y,-8);
      }else lamp(b,m,x,courseGround(s+6)+.15,-6);
      const seatWall=side<0?.56:.78;
      for(let i=0;i<8;i++){
        const at=i*2,x=side*(13+.8*Math.cos((s+at)*.057)),r=side*(13+.8*Math.cos((s+at+2)*.057));
        const near=courseGround(s+at)+.15,far=courseGround(s+at+2)+.15;
        const v=[[x,near,-at],[r,far,-at-2],[r,far+seatWall,-at-2],[x,near+seatWall,-at]];
        b.quad(p.stone,v.flat(),'#c6c0af',[0,0,.85,0,.85,.39,0,.39]);
        b.beam(p.stone,v[2],v[3],.09,'#d7d0bc');
        const u=x+side*9,w=r+side*9;
        b.quad(p.grass,[...v[3],u,near+seatWall+1.2,-at,w,far+seatWall+1.2,-at-2,...v[2]],'#bdc5a6',[0,0,2.7,0,2.7,.7,0,.7]);
      }
      parkCourtyard(b,m,side,bay+15);
    }
    if(bay===1||bay===3)add('shopper',bay===1?-6.65:6.25,8.35,bay===1?1.39:-1.55,'look',.4,.15);
    if(bay===3){
      const x=5.45,y=courseGround(s+12)+.15;
      b.box(m.solid,x,y+.84,-12,.084,1.68,.084,'#515950');
      frontSign(b,m,x,-12,y+1.13,'ПОКРОВСКИЙ',1.4,.40,'#364c43','#e8e4d7','БУЛЬВАР');
    }
  }
  function extensionBlock(s,m){
    const group=new T.Group(),b=new Batch(s),slots=[];
    const bay=(s-historicParkEnd)/block;
    const add=(role,x,pos,angle,action,rank,footOffset=.15)=>slots.push({
      role,x,z:-pos,at:s+pos,angle,y:courseGround(s+pos,x)+footOffset,footOffset,action,rank,variant:(bay+slots.length)%3,node:null
    });
    promenade(b,m,s,bay,add);
    b.finish(group,s,courseLine,false);
    group.matrixAutoUpdate=false;
    group.traverse(n=>{if(n.isMesh&&!n.material.transparent){n.castShadow=true;n.receiveShadow=true;}});
    return {s,index:s/block,layoutS:historicParkEnd,group,slots,bay:-1,scenery:null,turn:NaN};
  }
  // Positions follow the street lanterns and planting beds in each authored section.
  function windAnchor(s){
    const i=s/block;
    if(s<80)return i%2===0?[i===2?-6.65:7.64,13.38]:null;
    if(s<parkStart)return null;
    if(s<historicParkEnd){
      if(i%2!==0)return null;
      const side=i%4===0?-1:1;
      return [side*(5.76+.31*(i%2)),side<0?3.12:11.64];
    }
    if(s<avenueEnd){
      const bay=(s-historicParkEnd)/block;
      if(bay%2!==0)return null;
      return [6.55+.21*((bay+1)%3),6];
    }
    if(s<laneEnd)return s===304?[8.23,2.50]:s===336?[-6.56,11.89]:null;
    const layout=layoutPhase(s);
    if(layout>=metro.entry&&layout<metro.exit)return null;
    if(i%2===0)return null;
    const side=i%4===3?-1:1,x=layout<metro.entry?5.66:5.35;
    return [side*x,side<0?3.15:11.2];
  }
  function addSidewalkWind(chunk,m){
    const s=chunk.s,anchor=windAnchor(s);
    if(!anchor)return chunk;
    const [x,at]=anchor,side=Math.sign(x),seed=s*.3187,variant=(s/block)%3;
    const ink=['#47777c','#526d77','#5d776d'][variant];
    const body=['#c0ddd0','#a4d3de','#c5d6b7'][variant],light='#f7edc9';
    const colors=[],index=[],palette=new Map();
    function tint(hex){
      if(!palette.has(hex))palette.set(hex,new T.Color(hex));
      const col=palette.get(hex);colors.push(col.r,col.g,col.b);
    }
    // Three unequal brush marks follow the same lift around the pole. Each is a thin
    // twisted surface with a dark lower edge, a flat colour and a narrow light margin.
    const strokes=[
      {from:.035,to:.54,steps:24,radius:.132,lift:0,back:0},
      {from:.16,to:.47,steps:13,radius:.052,lift:.225,back:.16},
      {from:.64,to:.98,steps:17,radius:.078,lift:.055,back:-.09}
    ];
    for(const stroke of strokes){
      stroke.first=colors.length/3;
      for(let j=0;j<=stroke.steps;j++){
        for(const color of [ink,ink,body,body,light,light])tint(color);
        if(j<stroke.steps)for(const offset of [0,2,4]){
          const a=stroke.first+j*6+offset;index.push(a,a+6,a+7,a,a+7,a+1);
        }
      }
    }
    // Narrow, asymmetrical, folded elm-like leaves catch the same gust at different heights.
    const paints=[['#b95d3d','#eaac63'],['#988641','#d2ba6e'],['#75855b','#adc18a'],['#9b6150','#d58865']];
    const leaves=Array.from({length:8},(_,i)=>{
      const first=colors.length/3,p=paints[(i+variant)%paints.length];
      for(const color of [p[0],p[0],p[1],p[1],p[0],p[0],p[1],p[0]])tint(color);
      for(const n of [0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6,0,7,5])index.push(first+n);
      return {first,length:.28+.095*(1+Math.sin(i*2.79+seed)),phase:i*2.40+seed,speed:.74+.12*Math.sin(i+.4)};
    });
    const geometry=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(colors.length),3);
    pos.setUsage(T.DynamicDrawUsage);geometry.setAttribute('position',pos);
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(index);
    geometry.boundingSphere=new T.Sphere(new T.Vector3(0,1.52,0),4.8);
    if(!m.sidewalkWind)m.sidewalkWind=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    const mesh=new T.Mesh(geometry,m.sidewalkWind);mesh.name='SidewalkWind';
    mesh.position.set(x+courseLine(s+at)-courseLine(s),courseGround(s+at,x)+.16,-at);
    chunk.group.add(mesh);
    const edge=[-1,-.55,-.55,.76,.76,1];
    const blade=[[0,0],[-.27,.20],[-.30,.58],[.09,1],[.32,.62],[.25,.25],[.02,.52],[-.065,-.25]];
    let last=-Infinity;
    function pose(time,visible,moving){
      mesh.visible=visible&&moving;
      if(!mesh.visible)return;
      const held=Math.floor(time*24)/24;
      if(held===last)return;last=held;
      const pulse=held*.95+seed;
      for(const st of strokes){
        for(let j=0;j<=st.steps;j++){
          const f=j/st.steps,u=st.from+(st.to-st.from)*f+.045*Math.sin(pulse*.83+st.from*4);
          const a=-2.56+u*5.79+.18*Math.sin(pulse+u*2.6);
          const bend=.16*Math.sin(pulse*1.10+5.0*u);
          const cx=side*(1.31*Math.cos(a)+.21*Math.sin(u*6+pulse));
          const cy=.77+1.79*u+.31*Math.sin(a+.3)+bend+st.lift;
          const cz=2.92-5.64*u+1.21*Math.sin(a)+st.back;
          const width=st.radius*Math.pow(Math.sin(Math.PI*f),.72)*(.83+.17*Math.sin(7*u+pulse));
          const twist=a*.64+.25*Math.sin(pulse+u*3);
          for(let k=0;k<6;k++){
            const e=edge[k]*width;
            pos.setXYZ(st.first+j*6+k,cx+side*.37*Math.cos(twist)*e,cy+e,cz+.55*Math.sin(twist)*e);
          }
        }
      }
      for(let i=0;i<leaves.length;i++){
        const leaf=leaves[i],a=held*leaf.speed+leaf.phase,drift=.76+.12*i;
        const cx=side*(Math.cos(a)*drift+.13*Math.cos(a*1.7+i));
        const cy=.83+.154*i+.43*Math.sin(a+.72*i)+.14*Math.sin(a*1.9);
        const cz=Math.sin(a)*(1.08+i*.13)+.58*Math.sin(a*.68+i);
        const spin=a*.8+i*1.7,pitch=.32+.68*Math.sin(a*1.8+i),roll=.65*Math.cos(a*.9+i*1.4);
        const co=Math.cos(spin),si=Math.sin(spin),cp=Math.cos(pitch),sp=Math.sin(pitch);
        const cr=Math.cos(roll),sr=Math.sin(roll),size=leaf.length;
        for(let k=0;k<blade.length;k++){
          const across=blade[k][0]*size,along=(blade[k][1]-.5)*size;
          const fold=k===6?.19*size:0;
          const lift=across*sr+fold*cr,wide=across*cr-fold*sr;
          pos.setXYZ(leaf.first+k,cx+along*co*cp-wide*si-lift*sp*co,
            cy+along*sp+lift*cp,cz+along*si*cp+wide*co-lift*sp*si);
        }
      }
      pos.needsUpdate=true;
    }
    pose(0,true,true);chunk.updateWind=pose;return chunk;
  }

  function makeCourseBlock(i,m,actors){
    const s=i*block;
    if(s>=historicParkEnd&&s<avenueEnd)return addSidewalkWind(extensionBlock(s,m),m);
    const boulevard=s>=avenueEnd&&s<laneEnd;
    const chunk=makeBlock(boulevard?5+(s-avenueEnd)/block:layoutPhase(s)/block,m,actors,boulevard?s:null);
    chunk.layoutS=chunk.s;
    const shift=s-chunk.s;
    chunk.s=s;
    for(const slot of chunk.slots)slot.at+=shift;
    if(chunk.resident)chunk.resident.at+=shift;
    return addSidewalkWind(chunk,m);
  }

  function walkShopper(slot,chunkStart,time,actors){
    const side=Math.sign(slot.x),straight=5.1,radius=.41,turn=Math.PI*radius;
    const distance=time*(1.16+.065*slot.variant)+slot.at*.31;
    const progress=distance%(2*(straight+turn));
    const out=progress>=straight+turn;
    const along=progress-(out?straight+turn:0),dir=out?1:-1;
    let x=slot.x+(out?side*radius*2:0),z=slot.z-dir*straight/2;
    let dx=0,dz=dir;
    if(along<straight)z+=dir*along;
    else {
      const angle=(along-straight)/radius;
      x-=dir*side*radius*(1-Math.cos(angle));
      z+=dir*(straight+radius*Math.sin(angle));
      dx=-dir*side*Math.sin(angle);dz=dir*Math.cos(angle);
    }
    const at=chunkStart-z;
    slot.node.position.set(x+courseLine(at)-courseLine(chunkStart),courseGround(at,x)+slot.footOffset,z);
    slot.node.rotation.y=Math.atan2(-dx,-dz)-Math.atan(courseSlope(at));
    actors.pose(slot.node,distance,'walk',1);
  }
  function mapMaterials(){
    const m=makeMaterials();
    m.posters=new T.MeshLambertMaterial({map:posterTexture(),side:T.DoubleSide,vertexColors:true});
    return m;
  }

  // Draw contiguous blocks of the same opaque surface together. Keep the
  // index range for each block so the ends of the streaming window still clip.
  function mergeSurfaces(entries,firstBlock){
    const first=entries[0].mesh,geometry=new T.BufferGeometry();
    const vertices=entries.reduce((n,e)=>n+e.mesh.geometry.attributes.position.count,0);
    const indices=entries.reduce((n,e)=>n+e.mesh.geometry.index.count,0);
    const index=new (vertices>65535?Uint32Array:Uint16Array)(indices);
    for(const [name,attr] of Object.entries(first.geometry.attributes)){
      const packed=new attr.array.constructor(vertices*attr.itemSize);
      geometry.setAttribute(name,new T.BufferAttribute(packed,attr.itemSize,attr.normalized));
    }
    let vertex=0,offset=0;
    const ranges=[];
    for(const {mesh,chunk} of entries){
      const source=mesh.geometry,dx=courseLine(chunk.s)-courseLine(firstBlock.s),dz=firstBlock.s-chunk.s;
      for(const [name,attr] of Object.entries(source.attributes)){
        const buffer=geometry.attributes[name].array;
        const start=vertex*attr.itemSize;
        buffer.set(attr.array,start);
        if(name==='position'){
          for(let j=start;j<start+attr.array.length;j+=3){buffer[j]+=dx;buffer[j+2]+=dz;}
        }
      }
      for(let j=0;j<source.index.count;j++)index[offset+j]=vertex+source.index.array[j];
      ranges.push({chunk,start:offset,end:offset+source.index.count});
      offset+=source.index.count;vertex+=source.attributes.position.count;
      mesh.removeFromParent();source.dispose();
    }
    geometry.setIndex(new T.BufferAttribute(index,1));geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,first.material);
    mesh.matrixAutoUpdate=false;mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
    return {mesh,ranges};
  }
  function makeStrip(blocks){
    const bins=new Map(),parts=[],firstBlock=blocks[0];
    for(const chunk of blocks){
      for(const mesh of chunk.group.children){
        const mat=mesh.material;
        // Reflection emitters, moving doors, swappable district sets and
        // shaders using local positions keep their own coordinate systems.
        if(!mesh.userData.bakedSurface||mat.transparent||mat.userData.windowGlow||
           mat.userData.lampGlow||mat.name==='StreetCurbEmitter'||mat.isShaderMaterial||
           mat.onBeforeCompile!==T.Material.prototype.onBeforeCompile)continue;
        const key=mat.id+'/'+mesh.castShadow+'/'+mesh.receiveShadow;
        let entries=bins.get(key);
        if(!entries){entries=[];bins.set(key,entries);}
        entries.push({mesh,chunk});
      }
    }
    const group=new T.Group();group.matrixAutoUpdate=false;
    for(const entries of bins.values()){
      if(entries.length<2)continue;
      const part=mergeSurfaces(entries,firstBlock);
      parts.push(part);group.add(part.mesh);
    }
    return {s:firstBlock.s,last:blocks[blocks.length-1].s,group,parts,firstVisible:NaN,lastVisible:NaN};
  }
  const stripLength=8;
  async function prepareMap(progress,yieldFrame){
    const m=mapMaterials(),blocks=[],strips=[],actors=global.KGActors||null;
    const count=courseLength/block;
    let slice=performance.now();
    for(let i=0;i<count;i++){
      blocks.push(makeCourseBlock(i,m,actors));
      if((i+1)%stripLength===0||i+1===count)
        strips.push(makeStrip(blocks.slice(i-i%stripLength,i+1)));
      progress((i+1)/count);
      if(performance.now()-slice>11){await yieldFrame();slice=performance.now();}
    }
    return {m,blocks,strips};
  }
  function create(scene,callbacks={}) {
    const period=courseLength,roadLine=courseLine,roadSlope=courseSlope,ground=courseGround;
    const actors=global.KGActors || null;
    const m=callbacks.preparedMap?.m||mapMaterials();
    const blocks=callbacks.preparedMap?.blocks||Array.from({length:period/block},(_,i)=>makeCourseBlock(i,m,actors));
    const strips=callbacks.preparedMap?.strips||Array.from({length:Math.ceil(blocks.length/stripLength)},
      (_,i)=>makeStrip(blocks.slice(i*stripLength,(i+1)*stripLength)));
    const sky=makeSky(scene,m);
    const reflections=global.KGWetStreet.create(T,scene,blocks,m);
    const streetScenes=blocks.filter(chunk=>chunk.scenery).map(chunk=>chunk.scenery);
    const distantTunnel=stationVista();
    scene.add(distantTunnel);
    const pool=new Map(),occupied=new Set(),settings={events:.65,npcs:.7,motion:true};
    const reducedClubMotion=global.matchMedia?.('(prefers-reduced-motion: reduce)');
    const clubStrobe={left:0,right:0};
    let strobeEntryTime=null;
    const actorAhead=48,actorBehind=9;
    const lines=Object.keys(window.KGResidentLines);
    let lastEvent=-Infinity,previous=-Infinity,runSeed=Math.random()*100000|0;
    const actorKey=slot=>slot.role+slot.variant;
    function attachActor(slot,parent){
      const stock=pool.get(actorKey(slot));
      slot.node=stock?.length?stock.pop():actors.person(slot.role,slot.variant);
      parent.add(slot.node);
      occupied.add(slot);
    }
    function releaseActor(slot){
      const key=actorKey(slot);
      if(!pool.has(key))pool.set(key,[]);
      slot.node.removeFromParent();
      slot.node.visible=true;
      const accessory=global.KGVenues.workAccessory(slot.node.userData.joints,slot.action);
      if(accessory)accessory.visible=true;
      if(global.KGVenues.performances[slot.action])actors.pose(slot.node,0,'idle',1);
      pool.get(key).push(slot.node);
      slot.node=null;
      occupied.delete(slot);
    }
    async function prepareActors(visit,yieldFrame){
      if(!actors)return;
      const required=new Map(),active=new Map();
      for(const slot of occupied)active.set(actorKey(slot),slot.node);
      for(const chunk of blocks){
        for(const slot of chunk.slots){
          if(slot.rank<settings.npcs)required.set(actorKey(slot),slot);
        }
        if(chunk.resident&&settings.events>0)required.set(actorKey(chunk.resident),chunk.resident);
      }
      let slice=performance.now();
      for(const [key,slot] of required){
        let node=active.get(key)||pool.get(key)?.[0];
        if(!node){
          node=actors.person(slot.role,slot.variant);
          pool.set(key,[node]);
        }
        visit(node);
        if(performance.now()-slice>=8){await yieldFrame();slice=performance.now();}
      }
    }
    function update(distance,dt,time,metroDetail=false){
      const p=layoutPhase(distance),origin=roadLine(distance);
      const outside=(p<metro.entry||p>=metro.exit)&&(p<clubRoom.entrance-2||p>clubRoom.exit+2);
      const sceneMotion=settings.motion&&!reducedClubMotion?.matches;
      const room=clubInterior(p);
      if(room>0){
        if(strobeEntryTime===null||time<strobeEntryTime)strobeEntryTime=time;
        // A single shared beat alternates banks. Keep steady illumination
        // between accents so obstacles remain readable through the whole run.
        const beat=(time-strobeEntryTime)*2.08;
        const phase=beat-Math.floor(beat);
        const rise=clamp(phase/.10,0,1),fall=clamp((phase-.22)/.43,0,1);
        const pulse=rise*rise*(3-2*rise)*(1-fall*fall*(3-2*fall));
        const leftBeat=Math.floor(beat)%2===0;
        const idle=sceneMotion ? .06 : .18;
        const accent=sceneMotion ? .94*pulse : 0;
        clubStrobe.left=room*(idle+(leftBeat ? accent : 0));
        clubStrobe.right=room*(idle+(leftBeat ? 0 : accent));
        global.KGVenues.setClubStrobes(m,clubStrobe.left,clubStrobe.right);
      }else if(strobeEntryTime!==null){
        strobeEntryTime=null;
        clubStrobe.left=clubStrobe.right=0;
        global.KGVenues.setClubStrobes(m,0,0);
      }
      sky.userData.skyPlane.rotation.y=sky.userData.bearing;
      sky.userData.skyline.position.x=-origin;
      const surfaceVisible=!(p>metro.lower+26&&p<metro.upper-26);
      // The forward view can reach the exit before the runner does.
      sky.visible=!(p>metro.lower+26&&p<metro.upper-(metroDetail?94:128));
      distantTunnel.position.z=metroDetail?-76:-98.5;
      const farAt=p-distantTunnel.position.z,farBlend=clamp((metro.upper-12-farAt)/18,0,1);
      distantTunnel.visible=farAt>metro.lower+4&&farBlend>0;
      if(distantTunnel.visible){
        const extent=stationDimensions(farAt);
        distantTunnel.scale.set(extent.left+extent.right+.12,extent.height+.05,1);
        distantTunnel.position.x=(extent.right-extent.left)/2;
        distantTunnel.position.y=-metro.depth+extent.height/2;
        distantTunnel.material.opacity=.90*farBlend;
      }
      // Recycle actors before any new marker checks out its instance, including on restart and loop seams.
      for(const slot of occupied){
        const delta=distance-slot.at;
        const rel=delta-Math.round(delta/period)*period;
        const keep=slot.role==='resident'?rel>=-24&&rel<8:rel>-actorAhead&&rel<actorBehind&&slot.rank<settings.npcs;
        if(!keep)releaseActor(slot);
      }
      const ahead=metroDetail?88:124;
      for(const strip of strips){
        const turn=Math.round((distance+43-strip.s)/period);
        const local=distance-turn*period;
        const first=Math.max(strip.s,(Math.floor((local-32)/block)+1)*block);
        const last=Math.min(strip.last,Math.floor((local+ahead)/block)*block);
        if(first>last){if(strip.group.parent)strip.group.removeFromParent();continue;}
        if(!strip.group.parent)scene.add(strip.group);
        strip.group.matrix.makeTranslation(roadLine(strip.s)-origin,0,local-strip.s);
        strip.group.matrixWorldNeedsUpdate=true;
        if(first===strip.firstVisible&&last===strip.lastVisible)continue;
        strip.firstVisible=first;strip.lastVisible=last;
        for(const {mesh,ranges} of strip.parts){
          let start=-1,end=0;
          for(const range of ranges){
            if(range.chunk.s<first||range.chunk.s>last)continue;
            if(start<0)start=range.start;
            end=range.end;
          }
          mesh.visible=start>=0;
          if(mesh.visible)mesh.geometry.setDrawRange(start,end-start);
        }
      }
      for(const chunk of blocks){
        // Pick the closest occurrence to the centre of the visible window.
        const turn=Math.round((distance+43-chunk.s)/period);
        const delta=distance-(chunk.s+turn*period);
        // A bay extends beyond its anchor. Leave room for that geometry and
        // the trailing camera behind the fog wall before dropping a chunk.
        const visible=delta>=-ahead && delta<32;
        if(chunk.updateWind)chunk.updateWind(time,outside&&delta>=-62&&delta<26,sceneMotion);
        if(visible && !chunk.group.parent)scene.add(chunk.group);
        if(!visible && chunk.group.parent)scene.remove(chunk.group);
        if(visible){
          const g=chunk.group;
          if(chunk.updateDoors)chunk.updateDoors(p);
          if(chunk.bay>=0){
            const wanted=streetScenes[districtIndex(chunk.layoutS,turn)*(districtLength/block)+chunk.bay];
            if(chunk.scenery!==wanted || wanted.parent!==g){
              if(chunk.scenery.parent===g)g.remove(chunk.scenery);
              g.add(wanted);chunk.scenery=wanted;
            }
          }
          g.position.set(roadLine(chunk.s)-origin,0,delta);
          g.matrix.makeTranslation(g.position.x,0,delta);
          g.matrixWorldNeedsUpdate=true;
        }
        if(!visible)continue;
        if(chunk.above)chunk.above.visible=surfaceVisible;
        if(chunk.turn!==turn){
          chunk.turn=turn;
          if(chunk.resident) {
            chunk.resident.fired=false;chunk.resident.spoken=false;
            chunk.resident.next=rng(runSeed+turn*37+chunk.index*200)();
          }
        }
        if(!actors)continue;
        if(chunk.beacon)chunk.beacon.visible=visible&&Math.floor(time*5.2)%3!==0;
        for(const slot of chunk.slots){
          const rel=delta+slot.z;
          const near=visible&&rel>-actorAhead&&rel<actorBehind&&slot.rank<settings.npcs;
          if(!near){
            if(slot.node)releaseActor(slot);
            continue;
          }
          if(!slot.node){attachActor(slot,chunk.group);slot.poseTick=undefined;}
          if(slot.role==='walkingShopper'){
            walkShopper(slot,chunk.s,time,actors);
            continue;
          }
          const eventStrength=settings.events>slot.rank?.5+.5*clamp((rel+15)/14,0,1):0;
          const walk=slot.action==='exit'?clamp((rel+17)/14,0,1)*eventStrength*1.25:0;
          const strolling=slot.action==='stroll';
          const phase=time*.65+slot.x+slot.variant;
          const offset=strolling?Math.sin(phase)*1.14:0;
          slot.node.position.set(slot.x-walk,strolling?ground(chunk.s-slot.z-offset,slot.x)+slot.footOffset:slot.y,slot.z+walk*.42+offset);
          slot.node.position.x+=roadLine(chunk.s-slot.node.position.z)-roadLine(chunk.s);
          slot.node.rotation.y=strolling?Math.PI*(.5+.5*clamp(Math.cos(phase)*4,-1,1)):slot.angle+Math.sin(time+slot.x)*.028;
          const performance=global.KGVenues.performances[slot.action];
          if(performance && slot.node.userData.joints){
            const active=settings.motion && !reducedClubMotion?.matches && settings.events>slot.rank;
            const t=(active?time:0)+slot.variant*1.7;
            slot.node.rotation.y=slot.angle;
            actors.pose(slot.node,t,'idle',1);
            performance(slot.node.userData.joints,t);
            const accessory=global.KGVenues.workAccessory(slot.node.userData.joints,slot.action);
            if(accessory)accessory.visible=false;
          }else if(rel>-32){
            const poseTick=metroDetail&&rel<-17?Math.floor(time*24+slot.variant*.43):null;
            if(poseTick===null || slot.poseTick!==poseTick)
              actors.pose(slot.node,time+slot.variant*1.7,strolling?'walk':eventStrength>0&&slot.action!=='exit'?slot.action:'idle',1);
            slot.poseTick=poseTick;
          }
          if(slot.action==='sit')global.KGVenues.seat(slot.node,time);
        }
        const resident=chunk.resident;if(!resident)continue;
        const rel=delta+resident.z;
        if(!resident.fired && visible && settings.events>0 && resident.next<settings.events && rel>=-24 && rel<=-16 && distance>previous && distance-lastEvent>125) {
          resident.fired=true;lastEvent=distance;
        }
        if(resident.fired&&rel>=-24&&rel<8&&visible){
          const open=clamp(Math.min((rel+24)/4,(8-rel)/4),0,1);
          resident.hinge.rotation.y=open*1.28;
          if(!resident.node)attachActor(resident,chunk.group);
          resident.node.position.set(resident.x-.08+open*.39+roadLine(chunk.s-resident.z)-roadLine(chunk.s),resident.y-.65,resident.z);
          resident.node.rotation.y=-1.52;actors.pose(resident.node,time,'wave',open);
          if(!resident.spoken && rel>=-3.5 && distance>previous){
            resident.spoken=true;
            const s=chunk.s+turn*period-resident.z;
            callbacks.onEvent?.('resident',{text:lines[Math.floor((resident.next*43+chunk.index)%lines.length)],
              speaker:{s,x:roadLine(chunk.s)+resident.node.position.x,y:resident.node.position.y+1.55}});
          }
        }else{
          resident.hinge.rotation.y=0;
          if(resident.node)releaseActor(resident);
        }
      }
      previous=distance;
    }
    function reset(){
      strobeEntryTime=null;
      clubStrobe.left=clubStrobe.right=0;
      global.KGVenues.setClubStrobes(m,0,0);
      lastEvent=previous=-Infinity;runSeed=Math.random()*100000|0;
      for(const chunk of blocks)chunk.turn=NaN;
    }
    function setSettings(next){
      if(typeof next?.motion==='boolean')settings.motion=next.motion;
      for(const k of ['events','npcs'])if(Number.isFinite(next?.[k]))settings[k]=clamp(next[k],0,1);
    }
    function forEachStaticRoot(visit){
      for(const chunk of blocks)visit(chunk.group);
      for(const strip of strips)visit(strip.group);
      for(const scenery of streetScenes)if(!scenery.parent)visit(scenery);
      visit(sky);visit(distantTunnel);
    }
    update(courseStart,0,0);
    return {update,reset,setSettings,prepareActors,forEachStaticRoot,reflections,clubStrobe,clubGain:s=>clubGain(layoutPhase(s)),parkedBus:blocks[0].parkedBus};
  }
  global.KGWorld={create,prepareSky,prepareMap,ground:courseGround,cameraGround:courseCameraGround,ceiling:s=>ceiling(layoutPhase(s)),
    zone:courseZone,clubGain:s=>clubGain(layoutPhase(s)),underground:s=>underground(layoutPhase(s)),
    turnstileDistance:courseTurnstile,passageGateOffset:coursePassage,passageGateHeight,
    onEntryStairs:s=>onEntryStairs(layoutPhase(s)),stationNight:s=>stationNight(layoutPhase(s)),entranceView:s=>entranceView(layoutPhase(s)),
    period:courseLength,courseStart,roadLine:courseLine,roadSlope:courseSlope,clubRoom,
    clubInterior:s=>clubInterior(layoutPhase(s)),clubPace:s=>clubPace(layoutPhase(s))};
})(window);
