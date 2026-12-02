// All positions in the encounter schedule are metres along the ordinary course.
// The same schedule reserves the crossing and drives the visible cars.
(function(global){
  'use strict';
  const firstTrip=[
    [39,1],[107,0],[141,1,2],[175,2],[208,0,1],[258,2]
  ];
  const laterTrips=[
    [55,1],[91,0,1],[130,2],[169,1,2],[207,0],[258,1]
  ];
  const duration=17, leadTime=1.65;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const smooth=n=>{const t=clamp(n,0,1);return t*t*(3-2*t);};
  const laneAt=(row,i,lap)=>(row[i]+lap)%3;
  const smokeStart=lap=>lap===0?83:25;
  const headlampX=.66,headlampY=.755,headlampZ=2.01;
  function reserved(s,period,half=0,lane){
    const lap=Math.floor(s/period),pos=s-lap*period;
    for(const row of lap===0?firstTrip:laterTrips){
      const gap=pos-row[0];
      // Keep every lane clear during the actual decision, and just the driven
      // lane clear along the longer approach. This leaves room for normal rows.
      if(Math.abs(gap)<=8+half)return true;
      if(lane===undefined||gap < -13-half||gap > 23+half)continue;
      for(let i=1;i<row.length;i++)if(laneAt(row,i,lap)===lane)return true;
    }
    return false;
  }
  function vaporVolume(T){
    // Periodic 3-D density, two independent velocity fields, and the density
    // change towards the key light. A filtered lookup replaces per-pixel fBm.
    const n=32,mask=n-1,bytes=new Uint8Array(n*n*n*4),lattice=new Uint8Array(n*n*n);
    let seed=8193;
    for(let i=0;i<lattice.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;lattice[i]=seed>>>24;
    }
    const index=(x,y,z)=>((z&mask)*n+(y&mask))*n+(x&mask);
    function sample(x,y,z,period,ox,oy,oz){
      const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z);
      const u=smooth(x-a),v=smooth(y-b),w=smooth(z-c),k=period-1;
      const xa=(a&k)+ox,xb=((a+1)&k)+ox,ya=(b&k)+oy,yb=((b+1)&k)+oy;
      function plane(h){
        const i=lattice[index(xa,ya,h)],j=lattice[index(xb,ya,h)];
        const m=lattice[index(xa,yb,h)],l=lattice[index(xb,yb,h)];
        return (i+(j-i)*u)*(1-v)+(m+(l-m)*u)*v;
      }
      return plane((c&k)+oz)*(1-w)+plane(((c+1)&k)+oz)*w;
    }
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x/n,v=y/n,w=z/n,i=index(x,y,z)*4;
      bytes[i]=Math.round(.59*sample(u*4,v*4,w*4,4,2,7,13)
        +.28*sample(u*8,v*8,w*8,8,15,12,5)+.13*sample(u*16,v*16,w*16,16,6,9,10));
      bytes[i+1]=Math.round(sample(u*4,v*4,w*4,4,12,4,22));
      bytes[i+2]=Math.round(sample(u*4,v*4,w*4,4,5,21,7));
    }
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=index(x,y,z)*4;
      bytes[i+3]=clamp(128+(bytes[i]-bytes[index(x-1,y+2,z-1)*4])*1.9,0,255);
    }
    const texture=new T.Data3DTexture(bytes,n,n,n);
    texture.format=T.RGBAFormat;texture.type=T.UnsignedByteType;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
    texture.unpackAlignment=1;texture.needsUpdate=true;
    return texture;
  }
  function mist(T){
    const geometry=new T.PlaneGeometry(1,1,16,3),capacity=13;
    // channel x is strength; y is the section's course-space position; z is
    // zero in the bank and gives the exhalation direction at the mouth.
    const layer=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    layer.setUsage(T.DynamicDrawUsage);geometry.setAttribute('vaporLayer',layer);
    const lamps=Array.from({length:3},()=>new T.Vector3(0,0,-1000));
    const material=new T.ShaderMaterial({
      uniforms:{fogVolume:{value:vaporVolume(T)},phase:{value:0},
        windDirection:{value:1},vehicleLamps:{value:lamps}},
      transparent:true,depthWrite:false,
      vertexShader:`
        uniform float phase;
        uniform vec3 vehicleLamps[3];
        attribute vec4 vaporLayer;
        varying vec4 vaporLocal;
        varying vec3 vaporKind;
        varying float headlights;
        void main(){
          float s=vaporLayer.y;
          vec3 anchor=instanceMatrix[3].xyz;
          vec3 point;
          if(vaporLayer.z==0.){
            float x=position.x*16., h=uv.y*4.85;
            // Alternating curved depth sections integrate the same flow field,
            // with perspective parallax as the camera travels through it.
            float bow=.65*sin(x*.40+s*.13)+.29*x*sin(s*.27);
            point=anchor+vec3(x,h+vaporLayer.w*clamp((x-.8)/1.35,0.,1.),-bow);
            vaporLocal=vec4(x,h,s+bow,0.);
          }else{
            float dir=vaporLayer.z,u=dir>0.?uv.x:1.-uv.x;
            float adv=phase*1.78-u*8.15;
            float spread=.036+1.26*smoothstep(0.,.70,u)+.24*u;
            float rise=.17*u+.99*u*u+u*(.29*sin(adv)+.18*sin(adv*1.34+.85));
            point=anchor+vec3(dir*u*5.45,rise+position.y*spread*2.,
              -.56*u-1.60*u*u+.39*u*sin(adv*.81));
            vaporLocal=vec4(u,uv.y*2.-1.,0.,0.);
          }
          vaporKind=vaporLayer.xyz;
          headlights=0.;
          for(int i=0;i<3;i++){
            vec3 d=point-vehicleLamps[i];
            // Two cones overlap at a distance and split close to the car.
            float beamWidth=.58+.24*max(d.z,0.);
            vec2 fromBeam=vec2((abs(d.x)-${headlampX.toFixed(3)})/beamWidth,
                                (d.y+.04*d.z)/(.46+.12*max(d.z,0.)));
            headlights+=exp(-dot(fromBeam,fromBeam))*smoothstep(-1.,1.,d.z)
              *(1.-smoothstep(1.,11.,d.z));
          }
          gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        }`,
      fragmentShader:`
        precision highp sampler3D;
        uniform sampler3D fogVolume;
        uniform float phase;
        uniform float windDirection;
        varying vec4 vaporLocal;
        varying vec3 vaporKind;
        varying float headlights;
        void main(){
          vec3 p=vaporLocal.xyz;
          float opacity,light,backlight;
          if(vaporKind.z==0.){
            float x=p.x*windDirection,y=p.y,s=p.z;
            vec3 flow=vec3(x*.054-phase*.021,y*.056-phase*.0038,s*.033+phase*.0035);
            vec3 wind=texture(fogVolume,flow).rgb-.5;
            float crown=1.56+.69*sin(s*.09+x*.32-phase*.23)+1.88*wind.g;
            float level=(y-crown)/(1.23+.72*wind.b);
            float envelope=exp(-.74*level*level)*smoothstep(.055,.54,y)
              *(1.-smoothstep(3.55,4.80,y))*(1.-smoothstep(5.3,7.99,abs(x)));
            // Advect the *volume coordinates* through a winding shear layer.
            // The core remains a mass of mist while stretched pockets of air
            // separate at its edges, instead of drawing the flow lines.
            float track=x+.19*s-.68*phase+1.13*sin(s*.13)+.73*wind.g;
            float cell=floor((track+2.10)/4.20);
            float cy=crown+.30*sin(cell*2.15+s*.16);
            vec2 d=vec2(mod(track+2.10,4.20)-2.10,(y-cy)*1.24);
            float spin=(3.1+.75*sin(s*.16+cell*3.1))*cos(cell*3.14159+s*.055+1.25*wind.g)
              *exp(-dot(d,d)*1.16);
            float sn=sin(spin),cs=cos(spin);
            vec2 roll=mat2(cs,sn,-sn,cs)*d-d;
            vec3 q=vec3(x*.105-phase*.046,y*.185-phase*.017,s*.056+phase*.006);
            q.xy+=roll*vec2(.19,.29);
            vec4 field=texture(fogVolume,q+vec3(wind.g*.27,wind.b*.30,wind.r*.15));
            vec4 detail=texture(fogVolume,2.1*q+.22*field.gbr+.14*wind);
            float mass=1.68*(field.r-.46)+1.05*(detail.r-.5)+.44*wind.g+.40*wind.r;
            float bulk=smoothstep(-.29,.34,mass);
            float bank=smoothstep(-.58,.65,cos(.38*s+.96*sin(s*.11)+.13*x+.56*wind.b));
            opacity=envelope*(.048+(.23+.39*bank)*bulk)*vaporKind.x;
            light=clamp(.31+.37*field.a+.27*(detail.a-.5)+.17*level+.21*wind.g,0.,1.);
            backlight=.12+.21*smoothstep(-.58,.65,sin(s*.15-phase*.09)-x*.05);
          }else{
            float u=p.x,v=p.y,t=phase*1.78-u*8.15;
            vec3 q=vec3(u*1.17-phase*.067,v*.22,phase*.024+u*.44);
            vec4 wind=texture(fogVolume,q);
            vec4 n=texture(fogVolume,q*1.83+wind.gbr*.24);
            float roll=u*(.29*sin(t+v*1.3)+.22*sin(1.71*t-.6)+.60*(wind.b-.5));
            vec4 feather=texture(fogVolume,q*4.25+.49*n.gbr);
            float r=v-roll-.80*(n.g-.5)*smoothstep(.02,.29,u);
            float core=exp(-r*r*(5.2-2.5*u));
            float filament=1.-smoothstep(.04,.24,abs(r+.48*sin(t*.89+wind.g*3.1)+.31*(feather.g-.5)));
            float broken=smoothstep(.34,.68,n.r+.54*(wind.r-.5)+.44*(feather.r-.5));
            float arrival=fract(phase/3.8-u*.43);
            float breath=smoothstep(.22,.39,arrival)*(1.-smoothstep(.67,.97,arrival));
            opacity=vaporKind.x*(.09+.91*breath)*core*(.60*broken+.20*filament+.11*(1.-u))
              *(1.-smoothstep(.51,1.,u))*(1.-smoothstep(.73,1.,abs(v)));
            light=clamp(.45+.38*n.a+.20*v+.11*filament,0.,1.);
            backlight=.32;
          }
          vec3 cool=mix(vec3(.135,.142,.185),vec3(.55,.57,.65),light);
          vec3 dusk=mix(vec3(.235,.191,.211),vec3(.77,.65,.59),light);
          vec3 vapor=mix(cool,dusk,backlight);
          vapor+=vec3(.79,.48,.23)*headlights;
          gl_FragColor=vec4(vapor,min(opacity,.77));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.InstancedMesh(geometry,material,capacity),matrix=new T.Matrix4();
    mesh.name='Пар в свете фар';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.renderOrder=3;mesh.visible=false;
    let count=0;
    function section(x,y,z,strength,s,dir,curb=0){
      matrix.makeTranslation(x,y,z);mesh.setMatrixAt(count,matrix);
      layer.setXYZW(count++,strength,s,dir,curb);
    }
    return {
      mesh,
      begin(clock,cars,wind){
        count=0;material.uniforms.phase.value=clock;
        material.uniforms.windDirection.value=wind;
        cars.forEach((car,i)=>{
          if(car.active){
            const point=car.model.position,rot=car.model.rotation.y;
            lamps[i].set(point.x+headlampZ*Math.sin(rot),point.y+headlampY,point.z+headlampZ*Math.cos(rot));
          }else lamps[i].set(0,0,-1000);
        });
      },
      section,
      finish(){
        mesh.count=count;mesh.visible=count>0;
        if(count){mesh.instanceMatrix.needsUpdate=true;layer.needsUpdate=true;}
      }
    };
  }
  function headlights(T){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,1,32,32,31.5);
    gradient.addColorStop(0,'rgba(255,244,200,.98)');gradient.addColorStop(.15,'rgba(255,230,171,.72)');
    gradient.addColorStop(.38,'rgba(255,190,115,.24)');gradient.addColorStop(1,'rgba(255,175,114,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({map:tex,vertexColors:true,transparent:true,depthWrite:false,
      toneMapped:false,blending:T.AdditiveBlending});
    const pos=[],uv=[],idx=[],intensity=[];
    function panel(points,brightness){
      const base=pos.length/3;pos.push(...points);uv.push(0,0,1,0,1,1,0,1);
      idx.push(base,base+1,base+2,base,base+2,base+3);
      for(let i=0;i<4;i++)intensity.push(brightness,brightness,brightness);
    }
    for(const side of [-1,1]){
      const x=headlampX*side,h=headlampY,z=headlampZ;
      panel([x-.39,h-.24,z,x+.39,h-.24,z,x+.39,h+.24,z,x-.39,h+.24,z],.85);
      panel([x-.25,.034,z-.12,x-.96,.034,5.9,x+.96,.034,5.9,x+.25,.034,z-.12],.33);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(intensity,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(idx);
    const mesh=new T.Mesh(geometry,material);mesh.renderOrder=4;
    return mesh;
  }
  function create({T,actors,world,scene,lanes}){
    const root=new T.Group();root.name='Встречное движение';scene.add(root);
    const mistBank=mist(T);root.add(mistBank.mesh);
    const lightPair=headlights(T);
    const cars=Array.from({length:3},()=>{
      const model=actors.obstacle('car');model.add(lightPair.clone());root.add(model);model.visible=false;
      global.KGSedan.spin(model,0);
      return {model,type:'car',active:false,s:0,previousS:0,lane:1,velocity:0,cruiseSpeed:0,hit:false,topContact:false};
    });
    const smoker=actors.person('passenger',2),joints=smoker.userData.joints;
    smoker.name='Прохожий с HQD';root.add(smoker);
    const pen=new T.Group(),shell=new T.Mesh(new T.BoxGeometry(.046,.108,.032),
      new T.MeshStandardMaterial({color:0xca65c5,roughness:.36,metalness:.18}));
    const mouthpiece=new T.Mesh(new T.BoxGeometry(.031,.024,.024),
      new T.MeshStandardMaterial({color:0x272031}));
    mouthpiece.position.y=.065;pen.add(shell,mouthpiece);
    pen.position.set(.007,-.048,-.023);(joints.palmR||smoker).add(pen);
    const mouth=new T.Vector3();
    let lap,offset,rowIndex,triggered,age,density;
    function reset(){
      lap=-1;offset=0;rowIndex=0;triggered=false;age=-1;density=0;
      for(const car of cars){car.active=false;car.hit=false;car.model.visible=false;}
      smoker.visible=false;mistBank.mesh.visible=false;
    }
    function step(dt,position,speed,riddenCar){
      const course=Math.floor(position/world.period),p=position-course*world.period;
      if(course!==lap){lap=course;offset=course*world.period;rowIndex=0;triggered=false;}
      let began=false;
      if(age>=0){
        age+=dt;
        if(age>=duration)age=-1;
      }
      if(!triggered&&p>=smokeStart(lap)){
        triggered=true;
        if(p<smokeStart(lap)+4){age=0;began=true;}
      }
      density=age>=0?smooth(age/1.35)*smooth((duration-age)/2.1):0;
      for(const car of cars)if(car.active){
        const target=car===riddenCar?1.35:car.cruiseSpeed;
        car.velocity+=(target-car.velocity)*(-Math.expm1(-(car===riddenCar?19:3)*dt));
        car.previousS=car.s;car.s-=car.velocity*dt;
        if(car.s<position-9)car.active=false;
      }
      const rows=lap===0?firstTrip:laterTrips;
      while(rowIndex<rows.length){
        const row=rows[rowIndex],remaining=row[0]-p;
        if(remaining>speed*leadTime)break;
        rowIndex++;
        if(remaining<0)continue;
        const velocity=8.5+Math.min(speed,14)*.30;
        for(let i=1;i<row.length;i++){
          const car=cars.find(item=>!item.active);if(!car)break;
          car.active=true;car.hit=false;car.topContact=false;car.velocity=car.cruiseSpeed=velocity;car.lane=laneAt(row,i,lap);
          car.s=offset+row[0]+remaining/speed*velocity;car.previousS=car.s;
        }
      }
      return began;
    }
    function pose(position,clock,alpha=1){
      const center=world.roadLine(position),slope=world.roadSlope(position);
      const drift=s=>world.roadLine(s)-center-(s-position)*slope;
      for(const car of cars){
        car.model.visible=car.active;
        if(!car.active)continue;
        const x=lanes[car.lane],s=car.previousS+(car.s-car.previousS)*alpha;
        car.model.position.set(x+drift(s),world.ground(s,x),position-s);
        car.model.rotation.y=-Math.atan(world.roadSlope(s)-slope);
        car.model.rotation.x=Math.atan((world.ground(s+.7,x)-world.ground(s-.7,x))/1.4);
        global.KGSedan.spin(car.model,-s/global.KGSedan.wheelRadius);
      }
      const currentLap=Math.floor(position/world.period);
      const npcAt=currentLap*world.period+smokeStart(currentLap)+5;
      const remain=npcAt-position,side=currentLap%2===0?-1:1;
      smoker.visible=remain<44&&remain>-7;
      mistBank.begin(clock,cars,-side);
      if(smoker.visible){
        const x=side*5.25,g=world.ground(npcAt,x);
        smoker.position.set(x+drift(npcAt),g+.15,-remain);
        smoker.rotation.y=side*1.39-Math.atan(world.roadSlope(npcAt)-slope);
        actors.pose(smoker,clock,'idle',1);
        const puffTime=(clock%3.8)/3.8,drink=1-smooth((puffTime-.30)/.26)+smooth((puffTime-.77)/.22);
        joints.armR.rotation.set(1.02+.31*drink,.44,-.16);
        joints.elbowR.rotation.set(1.56+.51*drink,.05,-.27);
        joints.head.rotation.x+=.10*drink;
        pen.rotation.x=-(joints.armR.rotation.x+joints.elbowR.rotation.x)-.24;
        joints.head.localToWorld(mouth.set(0,.061,-.133));
      }
      let jet=smoker.visible;
      function emitJet(){
        mistBank.section(mouth.x,mouth.y,mouth.z,.88,0,-side);
        jet=false;
      }
      if(density>.002){
        const spacing=5,first=Math.floor(position/spacing);
        for(let k=11;k>=0;k--){
          const s=(first+k)*spacing,delta=s-position;
          if(jet&&remain>delta)emitJet();
          const depth=smooth((delta+2.8)/10)*smooth((55-delta)/8);
          if(depth<.003)continue;
          const road=world.ground(s,0);
          // At full pace the runner can reach the station before the vapour clears.
          // Only the thin atmospheric haze follows her below the entrance.
          const outdoor=1-smooth((-road-.15)/3.2);
          if(outdoor>.003)mistBank.section(drift(s),road,-delta,density*depth*outdoor,s,0,world.ground(s,3)-road);
        }
      }
      if(jet)emitJet();
      mistBank.finish();
    }
    reset();
    return {root,cars,reset,step,pose,get smoke(){return density;},get active(){return age>=0;}};
  }
  global.KGTraffic={create,reserved};
})(typeof window==='undefined'?globalThis:window);
