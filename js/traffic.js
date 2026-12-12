// All positions in the encounter schedule are metres along the ordinary course.
// The same schedule reserves the crossing and drives the visible cars.
(function(global){
  'use strict';
  const firstTrip=[
    [39,1],[336,2],[365,0,1],[392,2],[916,0],[1094,1,2]
  ];
  const laterTrips=[
    [35,1],[336,1,2],[364,0],[392,1],[916,0,1],[1094,2]
  ];
  const leadTime=1.65, smokeLayer=1;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const smooth=n=>{const t=clamp(n,0,1);return t*t*(3-2*t);};
  const laneAt=(row,i,lap)=>(row[i]+lap)%3;
  const smokeStart=lap=>316;
  const smokeEnd=lap=>350;
  function inSmoke(s,period,margin=0){
    const lap=Math.floor(s/period),pos=s-lap*period;
    return pos>=smokeStart(lap)-5-margin&&pos<=smokeEnd(lap)+6+margin;
  }
  const headlampX=.66,headlampY=.755,headlampZ=2.01;
  function reserved(s,period,half=0,lane){
    const lap=Math.floor(s/period),pos=s-lap*period;
    if(inSmoke(s,period,half))return true;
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
  function mist(T,volume){
    const geometry=new T.PlaneGeometry(1,1,16,3),capacity=13;
    // channel x is strength; y is the section's course-space position; z is
    // zero in the bank and gives the exhalation direction at the mouth.
    const layer=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    layer.setUsage(T.DynamicDrawUsage);geometry.setAttribute('vaporLayer',layer);
    const lamps=Array.from({length:3},()=>new T.Vector3(0,0,-1000));
    const material=new T.ShaderMaterial({
      uniforms:{fogVolume:{value:volume},phase:{value:0},
        breathTime:{value:0},windDirection:{value:1},vehicleLamps:{value:lamps}},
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
        uniform float breathTime;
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
            opacity=1.-exp(-envelope*(.12+(.68+.93*bank)*bulk)*vaporKind.x);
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
            float arrival=breathTime-u*.48;
            float breath=smoothstep(.0,.18,arrival)*(1.-smoothstep(.80,1.52,arrival));
            opacity=vaporKind.x*breath*core*(.78*broken+.30*filament+.20*(1.-u))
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
      begin(clock,cars,wind,breathTime){
        material.uniforms.breathTime.value=breathTime;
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
  // When the camera enters the bank, integrate extinction along each view ray.
  // The field is fixed to the course so turns and lateral moves produce parallax.
  function immersedVapor(T,volume){
    const uniforms={field:{value:volume},strength:{value:0},clock:{value:0},origin:{value:new T.Vector3()}};
    const material=new T.ShaderMaterial({
      uniforms,side:T.BackSide,transparent:true,depthTest:false,depthWrite:false,
      vertexShader:`varying vec3 direction;
        void main(){
          direction=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`precision highp sampler3D;
        uniform sampler3D field;
        uniform vec3 origin;
        uniform float clock,strength;
        varying vec3 direction;
        void main(){
          vec3 ray=normalize(direction);
          vec3 scatter=vec3(0.);
          float transmission=1.;
          for(int i=0;i<10;i++){
            float distance=1.5+float(i)*1.6;
            vec3 p=origin+ray*distance;
            vec3 flow=p*vec3(.048,.089,.057)+vec3(-clock*.029,clock*.009,clock*.018);
            vec3 wind=texture(field,flow).gba-.5;
            vec3 q=p*vec3(.11,.15,.104)+vec3(-clock*.061,clock*.012,clock*.025)+wind*.60;
            vec4 fieldA=texture(field,q);
            vec4 detail=texture(field,q*2.15+fieldA.gbr*.29);
            float mass=clamp(.52+1.6*(fieldA.r-.50)+.83*(detail.r-.50),0.,1.);
            float pale=clamp(.41+1.25*(fieldA.a-.42)+.74*(detail.a-.49)+.23*ray.y,0.,1.);
            vec3 tint=mix(vec3(.166,.153,.178),vec3(.62,.605,.617),pale);
            float absorb=1.-exp(-(.26+mass*1.52)*strength*1.6);
            scatter+=transmission*absorb*tint;
            transmission*=1.-absorb;
            if(transmission<.002)break;
          }
          // Beyond visual range the remaining light comes from the same vapour.
          float alpha=mix(1.-transmission,1.,smoothstep(.86,.99,strength));
          gl_FragColor=vec4(scatter/max(.0001,1.-transmission),alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const scene=new T.Scene(),shell=new T.Mesh(new T.SphereGeometry(64,20,12),material);
    shell.frustumCulled=false;scene.add(shell);
    // The volume contains only soft extinction. Render its rays at half width and height
    // on the lighter presets, then blend them over the sharp streets and cars.
    const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false,
      minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
    const compositeScene=new T.Scene(),screenSize=new T.Vector2();
    const triangle=new T.BufferGeometry();
    triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const quad=new T.Mesh(triangle,new T.ShaderMaterial({
      uniforms:{vapor:{value:target.texture}},transparent:true,depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 sampleUV;
        void main(){sampleUV=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`uniform sampler2D vapor;varying vec2 sampleUV;
        void main(){gl_FragColor=texture2D(vapor,sampleUV);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    quad.frustumCulled=false;compositeScene.add(quad);
    let reduced=false;
    function setQuality(quality){
      reduced=quality!=='high';
      material.blending=reduced?T.NoBlending:T.NormalBlending;
      if(!reduced)target.setSize(1,1);
    }
    function render(renderer,camera){
      if(!reduced){renderer.render(scene,camera);return;}
      const previous=renderer.getRenderTarget();
      if(previous)screenSize.set(previous.width,previous.height);
      else renderer.getDrawingBufferSize(screenSize);
      target.setSize(Math.max(1,Math.ceil(screenSize.x/2)),Math.max(1,Math.ceil(screenSize.y/2)));
      try{
        renderer.setRenderTarget(target);
        renderer.render(scene,camera);
      }finally{renderer.setRenderTarget(previous);}
      renderer.render(compositeScene,camera);
    }
    return {scene,shell,uniforms,compositeScene,setQuality,render};
  }
  function headlights(T){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,1,32,32,31.5);
    gradient.addColorStop(0,'rgba(255,244,200,.98)');gradient.addColorStop(.15,'rgba(255,230,171,.72)');
    gradient.addColorStop(.38,'rgba(255,190,115,.24)');gradient.addColorStop(1,'rgba(255,175,114,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({map:tex,vertexColors:true,transparent:true,depthWrite:false,
      toneMapped:false,fog:false,blending:T.AdditiveBlending});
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
  function vaporSticker(T){
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=224;
    const g=canvas.getContext('2d');
    const burst=new Path2D('M 23 99 L 59 88 L 40 56 L 102 63 L 92 30 L 149 48 L 178 16 L 200 44 L 256 19 L 253 46 L 324 26 L 308 58 L 363 59 L 338 90 L 368 107 L 322 121 L 339 145 L 274 143 L 285 165 L 213 157 L 123 205 L 148 161 L 61 175 L 78 146 L 26 145 L 49 121 Z');
    g.lineJoin='round';g.lineWidth=11;g.strokeStyle='#fff5d8';g.stroke(burst);
    g.fillStyle='#ff526d';g.fill(burst);g.lineWidth=4;g.strokeStyle='#201726';g.stroke(burst);
    g.save();g.clip(burst);g.fillStyle='#a92a56';
    for(let j=0;j<20;j++)for(let i=0;i<32;i++){
      const x=i*13+(j%2)*6,y=j*12;
      const radius=Math.min(3.8,Math.max(0,(y-94+x*.12)/17));
      if(radius){g.beginPath();g.arc(x,y,radius,0,Math.PI*2);g.fill();}
    }
    g.restore();g.translate(191,115);g.rotate(-.07);g.transform(1,0,-.12,1,0,0);
    g.textAlign='center';g.fillStyle='#41d6dc';g.strokeStyle='#201726';g.lineWidth=11;
    g.font='900 79px "Run Marker", Arial Black, sans-serif';
    g.strokeText('ПШШ!',2,4,277);g.fillText('ПШШ!',2,4,277);
    g.fillStyle='#fff4d4';g.fillText('ПШШ!',-2,-1,277);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
    sprite.name='Стикер выдоха';return sprite;
  }
  function create({T,actors,world,scene,lanes}){
    const root=new T.Group();root.name='Встречное движение';scene.add(root);
    const volume=vaporVolume(T),bank=mist(T,volume),inside=immersedVapor(T,volume);
    root.add(bank.mesh);bank.mesh.layers.enable(smokeLayer);
    const lightPair=headlights(T);
    const cars=Array.from({length:3},()=>{
      const model=actors.obstacle('car'),body=model.children.slice(),lamps=lightPair.clone();
      model.add(lamps);model.traverse(part=>part.layers.enable(smokeLayer));
      root.add(model);model.visible=false;
      global.KGSedan.spin(model,0);
      return {model,body,lamps,type:'car',active:false,s:0,previousS:0,lane:1,velocity:0,cruiseSpeed:0,hit:false,topContact:false};
    });
    const smoker=actors.person('passenger',2),joints=smoker.userData.joints;
    smoker.name='Прохожий с HQD';root.add(smoker);
    const sticker=vaporSticker(T);root.add(sticker);
    const pen=new T.Group(),shell=new T.Mesh(new T.BoxGeometry(.046,.108,.032),
      new T.MeshStandardMaterial({color:0xca65c5,roughness:.36,metalness:.18}));
    const mouthpiece=new T.Mesh(new T.BoxGeometry(.031,.024,.024),
      new T.MeshStandardMaterial({color:0x272031}));
    mouthpiece.position.y=.065;pen.add(shell,mouthpiece);
    pen.position.set(.007,-.048,-.023);(joints.palmR||smoker).add(pen);
    const ember=new T.Mesh(new T.SphereGeometry(.014,8,6),new T.MeshBasicMaterial({color:0xffac63}));
    ember.position.y=-.054;pen.add(ember);
    const mouth=new T.Vector3(),fogTone=new T.Color(0xb4b0ba),savedFog=new T.Color();
    let lap,offset,rowIndex,density,roadSpeed,breathAge,triggered;
    function reset(){
      lap=-1;offset=0;rowIndex=0;density=0;roadSpeed=8;breathAge=-1;triggered=false;
      for(const car of cars){car.active=false;car.hit=false;car.model.visible=false;}
      smoker.visible=false;sticker.visible=false;bank.mesh.visible=false;inside.uniforms.strength.value=0;
    }
    function step(dt,position,speed,riddenCar){
      const course=Math.floor(position/world.period),p=position-course*world.period;
      if(course!==lap){lap=course;offset=course*world.period;rowIndex=0;triggered=false;breathAge=-1;}
      roadSpeed=speed;
      let began=false;
      const start=smokeStart(lap),end=smokeEnd(lap);
      if(!triggered&&p>=start-speed*.88){
        triggered=true;
        if(p<start){breathAge=0;began=true;}
      }else if(breathAge>=0)breathAge+=dt;
      density=smooth((p-start)/Math.max(7,speed*.73))*smooth((end-p)/Math.max(10,speed*.78));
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
      const center=world.roadLine(position);
      const drift=s=>world.roadLine(s)-center;
      for(const car of cars){
        car.model.visible=car.active;
        if(!car.active)continue;
        const x=lanes[car.lane],s=car.previousS+(car.s-car.previousS)*alpha;
        car.model.position.set(x+drift(s),world.ground(s,x),position-s);
        car.model.rotation.y=-Math.atan(world.roadSlope(s));
        car.model.rotation.x=Math.atan((world.ground(s+.7,x)-world.ground(s-.7,x))/1.4);
        const timeToCar=(s-position-2.15)/(roadSpeed+car.velocity);
        for(const part of car.body)part.visible=density<.96||timeToCar<1.20;
        global.KGSedan.spin(car.model,-s/global.KGSedan.wheelRadius);
      }
      const currentLap=Math.floor(position/world.period),start=currentLap*world.period+smokeStart(currentLap);
      const npcAt=start+4.4,remain=npcAt-position,side=currentLap%2===0?-1:1;
      smoker.visible=world.zone(position).id!=='park'&&remain<Math.max(38,roadSpeed*3.3)&&remain>-6;
      sticker.visible=smoker.visible && remain>1 && remain<roadSpeed*1.95+4.4;
      bank.begin(clock,cars,-side,breathAge);
      if(smoker.visible){
        const x=side*3.95,g=world.ground(npcAt,x);
        smoker.position.set(x+drift(npcAt),g+.03,-remain);
        if(sticker.visible){
          const age=breathAge<0?0:Math.floor(breathAge*12)/12;
          const pop=age>0&&age<.34?Math.sin(age/.34*Math.PI)*.17:0;
          const size=1.65*(1+pop);
          sticker.scale.set(size,size*224/384,1);
          sticker.material.rotation=side*(.08+pop*.3);
          sticker.position.copy(smoker.position);sticker.position.y+=2.42+pop*.16;
        }
        smoker.rotation.y=side*1.50-Math.atan(world.roadSlope(npcAt));
        actors.pose(smoker,clock,'idle',1);
        const inhale=smooth(((position-start)/roadSpeed+2.55)/.76);
        const hold=inhale*(1-smooth((breathAge+.01)/.38));
        joints.armR.rotation.set(.16+1.14*hold,.50*hold,-.58*hold);
        joints.elbowR.rotation.set(.26+1.95*hold,.08*hold,-.29*hold);
        joints.head.rotation.x+=.12*hold-.105*inhale;
        joints.body.rotation.x-=.065*inhale*smooth(breathAge/.24);
        pen.rotation.x=-(joints.armR.rotation.x+joints.elbowR.rotation.x)-.24;
        ember.visible=hold>.6;
        joints.head.localToWorld(mouth.set(0,.064,-.147));
      }
      let jet=smoker.visible&&breathAge>=0&&breathAge<2.1;
      function emitJet(){
        bank.section(mouth.x,mouth.y,mouth.z,1.5,0,-side);
        jet=false;
      }
      const strength=density;
      if(strength>.002){
        const spacing=5,first=Math.floor(position/spacing);
        for(let k=11;k>=0;k--){
          const s=(first+k)*spacing,delta=s-position;
          if(jet&&remain>delta)emitJet();
          const depth=smooth((delta+2.8)/10)*smooth((55-delta)/8);
          if(depth<.003)continue;
          const road=world.ground(s,0);
          bank.section(drift(s),road,-delta,strength*depth,s,0,world.ground(s,3)-road);
        }
      }
      if(jet)emitJet();
      bank.finish();
      inside.uniforms.strength.value=strength;
      inside.uniforms.clock.value=clock;
      inside.uniforms.origin.value.set(center,0,-position);
    }
    function drawForeground(renderer,scene,camera){
      const amount=inside.uniforms.strength.value;
      if(amount<=.002)return;
      const autoClear=renderer.autoClear,mask=camera.layers.mask,background=scene.background;
      const fog=scene.fog,near=fog.near,far=fog.far,updateMatrices=scene.matrixWorldAutoUpdate;
      savedFog.copy(fog.color);
      try{
        inside.shell.position.copy(camera.position);
        inside.uniforms.origin.value.add(camera.position);
        renderer.autoClear=false;
        inside.render(renderer,camera);
        renderer.clearDepth();
        camera.layers.set(smokeLayer);scene.background=null;
        const closing=roadSpeed+8.5+Math.min(roadSpeed,14)*.30;
        fog.near+=(5+closing*.47-near)*amount;
        fog.far+=(5+closing*1.26-far)*amount;
        fog.color.lerp(fogTone,amount);
        // The main city pass has already updated these transforms for this frame.
        scene.matrixWorldAutoUpdate=false;
        renderer.render(scene,camera);
      }finally{
        inside.uniforms.origin.value.sub(camera.position);
        renderer.autoClear=autoClear;camera.layers.mask=mask;
        scene.matrixWorldAutoUpdate=updateMatrices;
        scene.background=background;fog.near=near;fog.far=far;fog.color.copy(savedFog);
      }
    }
    function primeSmoke(renderer,scene,camera,film){
      // The immersion shell belongs to a separate scene. Compiling the street
      // alone never draws it or exercises the second camera-layer pass.
      const probe=camera.clone();probe.position.set(0,1.65,4);probe.lookAt(0,1.5,-4);
      renderer.initTexture(volume);
      bank.begin(.6,cars,1,.6);
      bank.section(-2,1.6,-4,1.5,0,1);
      bank.section(0,0,-6,1,6,0);bank.finish();
      inside.uniforms.strength.value=.95;
      try{
        if(film)film.draw(scene,probe,0,drawForeground);
        else {renderer.render(scene,probe);drawForeground(renderer,scene,probe);}
      }finally{bank.begin(0,cars,1,-1);bank.finish();reset();}
    }
    reset();
    return {root,cars,reset,step,pose,primeSmoke,drawForeground,setQuality:inside.setQuality,
      smokeScene:inside.scene,smokeCompositeScene:inside.compositeScene,smokeTexture:volume,
      get smoke(){return density;},get active(){return density>0;}};
  }
  global.KGTraffic={create,reserved,inSmoke,smokeLayer};
})(typeof window==='undefined'?globalThis:window);
