/* The route is measured in metres. Only the sections around the camera are attached. */
(function (global) {
  'use strict';
  const T = global.THREE;
  const block = 16;
  const metro = {entry:288, lower:320, vestibule:400, market:480, gates:576, concourse:640, upper:672, exit:704, depth:7.2};
  const period = metro.exit+2*block, firstReturnBlock=metro.exit/block;
  const parkedBusDistance=12.1;
  const turnstileStation=metro.gates+block+6;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const phase = s => ((s % period) + period) % period;
  // Lateral displacement in game metres. The underpass stays straight.
  const streetAxes = [[0,0],[56,7.8],[127,-5.7],[193,6.1],[269,0],[period,0]];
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
    [metro.entry, 'wall', 'Китайгородская стена'], [metro.exit, 'metro', 'Переход «Китай-город»'], [period, 'street', 'Покровка']
  ].map(([end,id,name]) => ({end,id,name}));
  function zone(s) { const p = phase(s); return sections.find(z => p < z.end); }
  function ground(s,x=0) {
    const p = phase(s);
    if (p>=metro.entry && p<metro.exit) return global.KGEntrance.height(p,metro);
    if (p>=144 && p<224) {
      const terrace = clamp(Math.min((p-148)/15,(218-p)/19),0,1);
      return terrace*(0.62+0.92*clamp((x-0.8)/1.35,0,1));
    }
    return 0;
  }
  function ceiling(s) {
    const p=phase(s);
    if(p>=metro.lower&&p<metro.upper)return -metro.depth+stationDimensions(p).height;
    return global.KGEntrance.ceiling(p,metro);
  }
  function clubGain(s) {
    const d = Math.abs(phase(s)-112);
    const v = 1-clamp((d-2)/31,0,1);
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
    const p=phase(s),a=clamp((p-232)/53,0,1)*clamp((period-p)/30,0,1);
    return a*a*(3-2*a);
  }
  function entranceView(s) {
    const r=phase(s)-metro.entry;
    const ease=v=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
    return ease((r+29)/19)*(1-ease((r-1)/11));
  }
  function turnstileDistance(s) {
    const gap=Math.abs(phase(s)-turnstileStation);
    return Math.min(gap,period-gap);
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
  const palette = [
    ['#bf917b','#795e62','#dfb89a'], ['#c19e76','#766168','#ead2a3'],
    ['#ada29a','#665c66','#d3c3b0'], ['#ae7568','#68565d','#d5a994'],
    ['#b2a288','#635b61','#dbc5a0'], ['#b49a86','#6c5764','#d4b8a2']
  ];
  const shopNames = ['ЧИХО','ВИНИЛ','КОФЕЙНЯ','КНИГИ','АТЕЛЬЕ','ЦВЕТЫ'];
  function makeFacade(seed) {
    const random=rng(seed+344), variant=seed%6, p=palette[variant], cap=seed%3===0;
    return canvasMap(768,672,(g,w,h)=>{
      function rect(x,y,a,b,c) { g.fillStyle=c; g.fillRect(x,y,a,b); }
      function noise(count,x,y,a,b) {
        for(let i=0;i<count;i++) rect(x+random()*a,y+random()*b,1+random()*3,1+random()*4,random()>.5?'rgba(30,18,26,.07)':'rgba(255,244,208,.09)');
      }
      rect(0,0,w,h,p[0]); noise(15000,0,0,w,h);
      for(let y=0;y<440;y+=15) {
        rect(0,y,w,1,'rgba(61,40,44,.12)');
        if(seed%3===1) for(let x=(y%30?12:0);x<w;x+=37)rect(x,y,1,14,'rgba(68,44,40,.11)');
      }
      [15,29,206,389,401,418].forEach((y,i)=>{
        rect(0,y,w, i%2?7:4,p[1]); rect(0,y-3,w,3,p[2]);
      });
      for(let i=0;i<36;i++){rect(i*22,18,9,8,p[2]);rect(i*22+9,20,2,7,p[1]);}
      const bays=4, step=w/bays;
      for(let i=0;i<bays;i++) {
        const x=i*step+48;
        [52,235].forEach((y,floor)=>{
          const ww=91,hh=117;
          rect(x-12,y-8,ww+24,hh+24,p[1]); rect(x-13,y-12,ww+24,hh+23,p[2]);
          rect(x-5,y-3,ww+10,hh+8,'#5d5052'); rect(x,y,ww,hh,'#323044');
          const lit = random()>.45;
          const grad = g.createLinearGradient(x,y,x+ww*.6,y+hh);
          grad.addColorStop(0, lit?'#8f5c46':'#504c65'); grad.addColorStop(.4,lit?'#e7af75':'#6c6478'); grad.addColorStop(1,lit?'#af704e':'#333342');
          g.fillStyle=grad;g.fillRect(x+4,y+3,ww-8,hh-7);
          for(let k=0;k<6;k++)rect(x+5+k*3,y+3,1+random()*2,hh-9,lit?'#c79370':'#595666');
          rect(x+ww*.49,y+1,4,hh-2,'#483b3a'); rect(x+1,y+hh*.33,ww-2,4,'#4e4240');
          rect(x-14,y+hh+7,ww+28,7,p[1]);rect(x-17,y+hh+2,ww+34,6,p[2]);
          if(cap && floor===0) {
            g.fillStyle=p[2];g.beginPath();g.moveTo(x-16,y-10);g.lineTo(x+ww/2,y-31);g.lineTo(x+ww+16,y-10);g.fill();
          } else rect(x-17,y-15,ww+34,5,p[1]);
          if(variant%2===0 && floor===1 && i%2) {
            rect(x-13,y+hh-37,ww+25,4,'#3f393b');
            for(let k=0;k<11;k++)rect(x-9+k*10,y+hh-33,2,33,'#493f40');
          }
        });
        const low=432;
        rect(i*step,low,step,240,p[1]);
        for(let r=0;r<8;r++) {rect(i*step+4,low+3+r*29,step-8,26,p[0]);}
        rect(i*step+21,low+37,step-42,181,'#4b424b');
        const window = g.createLinearGradient(0,469,0,649);
        window.addColorStop(0,'#383643'); window.addColorStop(.58,i%3?'#966b57':'#67657a');window.addColorStop(.8,'#d4a47b');window.addColorStop(1,'#514149');
        g.fillStyle=window;g.fillRect(i*step+28,low+44,step-56,163);
        for(let k=0;k<4;k++) {
          rect(i*step+30,low+90+k*30,step-62,3,'#554547');
          for(let b=0;b<10;b++) rect(i*step+34+b*12,low+74+k*30+random()*7,4+random()*5,11+random()*5,['#a18676','#b59c82','#665757','#94746d'][b%4]);
        }
        rect(i*step+step*.5,low+40,5,170,'#514448');rect(i*step+24,low+78,step-48,5,'#443e42');
        rect(i*step+17,low+11,step-34,28,i%2?'#44424a':'#5b514c');
        g.fillStyle='#efe1c9';g.font='600 12px Arial';g.textAlign='center';g.fillText(shopNames[(seed+i)%shopNames.length],i*step+step*.5,low+30);
      }
      rect(0,h-19,w,19,'#6e6369');rect(0,h-21,w,3,'#a19392');
      noise(5000,0,0,w,h);
    });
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
  // Batching preserves local detail while the render cost scales with visible blocks.
  const colorCache = new Map();
  function tint(hex) {
    if(!colorCache.has(hex)) colorCache.set(hex,new T.Color(hex));
    return colorCache.get(hex);
  }
  class Batch {
    constructor(){this.bins = new Map();}
    quad(mat,pts,col='#ffffff',uv=mat?.userData?.quadUV||[0,0,1,0,1,1,0,1]){
      if(!this.bins.has(mat))this.bins.set(mat,{p:[],uv:[],c:[],i:[]});
      const b=this.bins.get(mat),n=b.p.length/3, c=tint(col);
      b.p.push(...pts);b.uv.push(...uv);b.i.push(n,n+1,n+2,n,n+2,n+3);
      for(let k=0;k<4;k++)b.c.push(c.r,c.g,c.b);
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
    finish(group,streetStart) {
      this.bins.forEach((b,m)=>{
        if(streetStart!==undefined){
          const origin=roadLine(streetStart),end=roadLine(streetStart+block);
          // The centre of the road follows the curve. Beyond the kerb, keep each
          // frontage on its chord so inset windows stay ahead of the backing wall.
          for(let i=0;i<b.p.length;i+=3){
            const along=-b.p[i+2],curve=roadLine(streetStart+along)-origin;
            const weight=streetStart<144?clamp((Math.abs(b.p[i])-5)/.83,0,1):0;
            b.p[i]+=curve+weight*((end-origin)*(along/block)-curve);
          }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
        g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));g.setIndex(b.i);g.computeVertexNormals();g.computeBoundingSphere();
        group.add(new T.Mesh(g,m));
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
      solid:lit(), light:basic(), road:lit({map:pavement(33,false)}), tile:lit({map:pavement(29,true)}),
      brick:lit({map:brickMap()}),facades:[], signs:new Map()
    };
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
    mats.press=subwaySurface('press',null,false,'#54433b');
    mats.metroPosters=[0,1,2].map(n=>subwaySurface('poster'+n,null,false,'#332b27'));
    // Left half holds the lamp halos, right half the broken reflection on the
    // paving. Both effects share one additive batch per visible street block.
    const glowMap=canvasMap(256,256,(g)=>{
      const w=128,h=256;
      g.save();g.scale(1,2);
      const r=g.createRadialGradient(64,64,2,64,64,64);
      r.addColorStop(0,'rgba(255,222,158,.67)');r.addColorStop(.14,'rgba(255,190,103,.43)');r.addColorStop(.45,'rgba(255,152,80,.11)');r.addColorStop(1,'rgba(255,146,69,0)');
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
          image.data[i+3]=255*Math.min(.62,(.19*pool+.12*trail+.58*glint)*Math.sin(Math.PI*u)**.65);
        }
      }
      g.putImageData(image,w,0);
    });
    mats.glow=basic({map:glowMap,blending:T.AdditiveBlending,transparent:true,depthWrite:false,forceSinglePass:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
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
    mats.streetAsphalt=pavementScan('asphalt');mats.streetPavers=pavementScan('paver');
    for(let i=0;i<6;i++){
      const facade=lit({map:makeFacade(i)});
      mats.facades.push(facade);
      const source=global.KGFacadePhotos?.[i];
      if(source && i<4) new T.TextureLoader().load(source,texture=>{
        texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
        const old=facade.map;facade.map=texture;facade.needsUpdate=true;old.dispose();
      });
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
  let skyLoad,panorama;
  function prepareSky(){
    if(!skyLoad){
      skyLoad=new Promise(resolve=>{
        const url=global.KGStreetSurfaces?.sky;
        if(!url){resolve();return;}
        new T.TextureLoader().load(url,map=>{
          map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;
          panorama=map;resolve();
        },undefined,()=>resolve());
      });
    }
    return skyLoad;
  }
  function makeSky(scene) {
    const material=new T.MeshBasicMaterial({map:panorama||null,color:panorama?0xffffff:0x986286,
      side:T.BackSide,depthTest:false,depthWrite:false,toneMapped:false,fog:false});
    // A sky direction has no position. Keep the cloud field at infinity even
    // as the chase camera changes lanes, lands, or looks back through a mirror.
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
        vec3 direction = mat3(viewMatrix) * mat3(modelMatrix) * transformed;
        vec4 mvPosition = vec4(direction,1.);
        gl_Position = projectionMatrix * mvPosition;
        gl_Position.z = gl_Position.w;
      `);
    };
    const group=new T.Group(),bg=new T.Mesh(new T.SphereGeometry(1,80,40),material);
    bg.frustumCulled=false;bg.renderOrder=-1000;group.add(bg);scene.add(group);
    group.userData.skyPlane=bg;
    group.userData.bearing=global.KGStreetSurfaces?.skyYaw??1.255;
    bg.rotation.y=group.userData.bearing;
    scene.background=new T.Color('#986286');
    if(!panorama)prepareSky().then(()=>{
      if(panorama){material.map=panorama;material.color.set(0xffffff);material.needsUpdate=true;}
    });
    const b=new Batch(),m=new T.MeshBasicMaterial({vertexColors:true,color:'#c0c3c6',side:T.DoubleSide});
    m.onBeforeCompile=shader=>{
      const haze=T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor','fogColor, fogFactor * 0.72');
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',haze);
    };
    const skyline=new T.Group();group.add(skyline);group.userData.skyline=skyline;
    const random=rng(305);
    for(let i=-9;i<=9;i++){
      const x=i*8,y=4+random()*4;
      b.box(m,x,y/2,-117,8.35,y,3,'#9e8994');
      b.box(m,x,y,-117,8.55,.3,3.3,'#ab9398');
      const roof='#857a89';
      b.quad(m,[x-4.25,y,-115.3,x+4.25,y,-115.3,x+3.1,y+1.15,-117,x-2.8,y+1.15,-117],roof);
      if(i%2) b.box(m,x+2,y+.68,-117,.54,1.48,.63,'#8a7684');
      for(let k=0;k<6;k++)for(let row=0;row<3;row++){
        const wx=x-3.45+k*1.35,wy=1.05+row*(y-1.6)/3;
        b.box(m,wx,wy,-115.40,.53,1.0,.07,random()>.74?'#f2b68c':'#827785');
      }
    }
    // Distant church silhouettes are kept behind the street geometry.
    function bellTower(x,z,y,scale) {
      const tower=(dx,dy,w,h,d,c)=>b.box(m,x+dx*scale,y+dy*scale,z,w*scale,h*scale,d*scale,c);
      const levels=(rings,c)=>b.ring(m,x,y,z,rings.map(([r,h])=>[r*scale,h*scale]),12,c);
      tower(0,4.0,4.4,8,4.4,'#aa878b');tower(0,7.8,4.75,.48,4.75,'#c7aaa3');
      for(const wx of [-1.6,1.6]){
        b.box(m,x+wx*scale,y+4.5*scale,z+2.25*scale,.28*scale,5.6*scale,.08,'#c3a69e');
        b.box(m,x+wx*.62*scale,y+5.33*scale,z+2.29*scale,.45*scale,1.13*scale,.07,'#857584');
      }
      tower(0,3.4,4.63,.18,4.63,'#c1a296');
      tower(0,9.4,3.55,3.4,3.55,'#ac8986');
      for(let k=-1;k<=1;k++){b.box(m,x+k*scale,y+9.35*scale,z+1.79*scale,.45*scale,1.7*scale,.07,'#f8b776');}
      levels([[2.15,11],[2,11.4],[1.23,12],[.92,13.4],[.57,14.4],[.1,14.65]],'#716e79');
      levels([[.18,14.3],[.58,14.85],[.62,15.2],[.4,15.6],[.13,15.9],[0,16.4]],'#ddae70');
      tower(0,16.55,.09,.75,.1,'#e0b778');tower(0,16.65,.42,.09,.1,'#e0b778');
    }
    bellTower(3.2,-115,2.4,.91);bellTower(-14,-112,4,0.64);
    b.finish(skyline);
    return group;
  }
  function makeTerrain(b,m,s) {
    const park=zone(s+.1).id==='park';
    const road=park?m.streetPavers:m.streetAsphalt, scale=park?3.1:2.0;
    const cross=[-5.0,-1.35,.8,1.35,2.15,5.0];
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
        b.quad(m.streetPavers,[x,h+ledge,z,r,h+ledge,z,r,q+ledge,z-2,x,q+ledge,z-2],'#ffffff',[x/3.1,u/3.1,r/3.1,u/3.1,r/3.1,v/3.1,x/3.1,v/3.1]);
        b.quad(m.solid,[x,h-.1,z,x,h+ledge,z,x,q+ledge,z-2,x,q-.1,z-2],'#8e8d86');
        const inner=x-side*.011,outer=x+side*.21;
        b.quad(m.solid,[inner,h+ledge+.004,z-.012,outer,h+ledge+.004,z-.012,outer,q+ledge+.004,z-1.99,inner,q+ledge+.004,z-1.99],j%3?'#a7a69e':'#a0a098');
      }
    }
  }
  function streetReflection(b,m,s,side,at,tint) {
    // Split the decal at the same grade changes as the road. It follows the
    // kerb and the park terrace, including the ramp on the right-hand lane.
    const cross=side<0?[-4.96,-2.16,-.86]:[.86,1.35,2.15,4.96];
    const start=Math.max(0,at-6),end=Math.min(block,at+7.5);
    for(let d=start;d<end;d+=.75){
      const next=Math.min(d+.75,end);
      for(let k=1;k<cross.length;k++){
        const l=cross[k-1],r=cross[k],point=(x,a)=>[x,ground(s+a,x)+.014,-a];
        const u=x=>.5+.5*(x-cross[0])/(cross[cross.length-1]-cross[0]);
        const v=a=>(a-start)/(end-start);
        b.quad(m.glow,[...point(l,d),...point(r,d),...point(r,next),...point(l,next)],tint,
          [u(l),v(d),u(r),v(d),u(r),v(next),u(l),v(next)]);
      }
    }
  }
  function facade(b,m,side,x,z,index,scale=1,y=.12) {
    const walls=['#ae8779','#c4a78b','#aba1a0','#b17e75','#b9ac97','#a68c85'];
    const h=(8.6+(index%3)*1.12)*scale,w=15.85,roof='#555461',stone='#cbbaa4';
    const face=side*x;
    b.box(m.solid,face+side*2.7,y+h/2,z,5.4,h,w,walls[index%6]);
    sideQuad(b,m.facades[index%6],side,face-side*.017,z,y,w,h,'#ffffff');
    for(const dir of [-1,1]){
      const zz=z+dir*(w/2+.011),l=face-side*.012,r=face+side*5.41;
      const u1=dir*side>0?0:.36,u2=.36-u1;
      b.quad(m.facades[index%6],[l,y,zz,r,y,zz,r,y+h,zz,l,y+h,zz],'#ded4d1',[u1,0,u2,0,u2,1,u1,1]);
    }
    b.box(m.solid,face+side*2.48,y+h+.09,z,6,.22,w+.1,'#c8af97');
    b.box(m.solid,face+side*2.35,y+h+.25,z,6.12,.16,w+.2,roof);
    // Sloping terne-metal roofs, individual chimney stacks, drainpipes and shop awnings.
    const eave=face-side*.43,ridge=face+side*2.8,back=face+side*5.55,near=z+w/2,far=z-w/2,low=y+h+.30,high=y+h+1.72;
    b.quad(m.solid,[eave,low,near,eave,low,far,ridge,high,far+2.35,ridge,high,near-2.35],'#696471');
    b.quad(m.solid,[ridge,high,near-2.35,ridge,high,far+2.35,back,low,far,back,low,near],'#655e6a');
    b.quad(m.solid,[back,low,near,eave,low,near,ridge,high,near-2.35,ridge,high,near-2.35],'#766c74');
    b.quad(m.solid,[eave,low,far,back,low,far,ridge,high,far+2.35,ridge,high,far+2.35],'#706670');
    for(let i=0;i<2;i++){
      const zz=z-4+i*8;
      b.box(m.solid,face+side*2.4,y+h+1.58,zz,.52,1.48,.67,'#856d70');
      b.box(m.solid,face+side*2.4,y+h+2.3,zz,.69,.15,.86,'#605964');
      b.box(m.solid,face-side*.12,y+h*.52,zz+3.46,.126,h,.126,'#857b78');
    }
    for(const zz of [z-7.75,z+7.75])b.box(m.solid,face-side*.08,y+h*.52,zz,.18,h*.98,.29,stone);
    if(index%2===0){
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
    b.ring(m.solid,x,y,z,[[.25,0],[.24,.15],[.16,.22],[.145,.83],[.105,.99],[.068,1.12],[.053,3.78],[.16,3.90]],8,iron);
    b.ring(m.light,x,y,z,[[.125,3.92],[.225,4.29],[.21,4.32]],4,'#ffe7b3');
    b.ring(m.solid,x,y,z,[[.13,3.88],[.15,3.94]],4,iron);
    for(let i=0;i<4;i++){const a=i*Math.PI/2;b.beam(m.solid,[x+Math.cos(a)*.125,y+3.91,z+Math.sin(a)*.125],[x+Math.cos(a)*.22,y+4.31,z+Math.sin(a)*.22],.026,iron);}
    b.ring(m.solid,x,y,z,[[.26,4.31],[.26,4.35],[.13,4.46],[.05,4.5],[.015,4.6]],4,iron);
    const gy=y+4.12,r=1.42;
    b.quad(m.glow,[x-r,gy-r,z+.14,x+r,gy-r,z+.14,x+r,gy+r,z+.14,x-r,gy+r,z+.14],'#fff4d2');
  }
  function tree(b,m,x,y,z,size,seed){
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
    const turf=canvasMap(384,384,(g,w,h)=>{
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
    const soffit=new T.MeshBasicMaterial({map:soffitMap,vertexColors:true,side:T.DoubleSide});
    const shadow=new T.MeshBasicMaterial({map:shade,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    let trees=null;
    if(global.KGLandscapeArt){
      const map=new T.TextureLoader().load(global.KGLandscapeArt.trees);
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      trees=new T.MeshBasicMaterial({map,side:T.DoubleSide,vertexColors:true,alphaTest:.39});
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
    const mat=m.landscape.trees;
    if(!mat){tree(b,m,x,y,z,height/6,seed);return;}
    const random=rng(seed),half=height*(global.KGLandscapeArt.ratio[kind])*.5;
    const l=(kind+.004)/3,r=(kind+.996)/3,reverse=random()>.5;
    const left=reverse?r:l,right=reverse?l:r;
    const a=-(Math.sign(x) * (.25+random()*.2)),dx=Math.cos(a)*half,dz=Math.sin(a)*half;
    const base=kind===2?'#c5c6c5':seed%3?'#bdc1bb':'#cbd0c5';
    b.quad(mat,[x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+height,z+dz,x-dx,y+height,z-dz],base,[left,.006,right,.006,right,.994,left,.994]);
    const ax=Math.sin(a)*half*.71,az=-Math.cos(a)*half*.71,mid=y+height*.31;
    b.quad(mat,[x-ax,mid,z-az,x+ax,mid,z+az,x+ax,y+height*.96,z+az,x-ax,y+height*.96,z-az],base,[right,.31,left,.31,left,.982,right,.982]);
  }
  function parkCourtyard(b,m,side,index){
    const seed=index+(side<0?3:0),x=side*(24.5+(seed%3)*1.8),z=-8;
    const height=5.8+(seed%3)*.74,width=16.09,depth=7.6,base=.6;
    const fill=['#c8bea2','#c9b797','#bdba9e','#b9ac92'][seed%4],trim='#d8d1bc',metal='#797b70';
    b.box(m.solid,x+side*depth/2,height/2+base,z,depth,height,width,fill);
    for(let n=0;n<6;n++)for(let level=0;level<2;level++){
      const wz=-1.24-n*2.7,y=base+1.00+level*(height*.405);
      b.box(m.solid,x-side*.05,y+.62,wz,.14,1.48,1.13,trim);
      b.box(m.solid,x-side*.131,y+.65,wz,.025,1.27,.91,(seed+n*2+level)%7===0?'#aaa385':'#686f70');
      b.box(m.solid,x-side*.156,y+.65,wz,.038,1.27,.050,'#ccc5b1');
      b.box(m.solid,x-side*.157,y+.88,wz,.038,.045,.93,'#c7c1af');
      b.box(m.solid,x-side*.112,y-.083,wz,.19,.09,1.21,'#c2baa4');
    }
    b.box(m.solid,x+side*depth/2,base+height-.28,z,depth+.22,.15,width+.08,trim);
    b.box(m.solid,x+side*depth/2,base+height+.03,z,depth+.54,.11,width+.19,metal);
    const roof=base+height+.11,ridge=roof+1.05,near=.1,far=-16.1;
    for(const dir of [-1,1]){
      const xx=x+side*(depth/2+dir*(depth/2+.24)),center=x+side*depth/2;
      b.quad(m.solid,[xx,roof,near,xx,roof,far,center,ridge,far,center,ridge,near],dir===-1?'#777b72':'#656e68');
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

  function gorkaGates(b,m,p,s,ground) {
    if(!m.gorkaGranite){
      const texture=canvasMap(256,256,(g,w,h)=>{
        const random=rng(19017);
        g.fillStyle='#c9cbca';g.fillRect(0,0,w,h);
        for(let i=0;i<22000;i++){
          const r=random(),ink=r<.26?'#777e80':r<.51?'#a1a8a8':r<.78?'#d1d6d5':'#eceeea';
          g.fillStyle=ink;g.globalAlpha=.30+random()*.48;
          const size=.6+random()*1.28;g.fillRect(random()*w,random()*h,size,size*.8);
        }
        g.globalAlpha=1;
      },true);
      m.gorkaGranite=new T.MeshLambertMaterial({map:texture,vertexColors:true,side:T.DoubleSide});
    }
    const granite=m.gorkaGranite;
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
      const gy=y+height,r=1.12;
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
          b.quad(walk?m.tile:p.grass,pts.flat(),walk?gravel:'#e7e5cd',pts.flatMap(v=>[v[0]/4,(s-v[2])/4]));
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
          b.quad(m.leaf,[x-r,y,z,x+r,y,z,x+r,y+h,z,x-r,y+h,z],'#adb683');
          b.quad(m.leaf,[x,y,z-r,x,y,z+r,x,y+h,z+r,x,y+h,z-r],'#a2ac78');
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
      for(let k=0;k<3;k++){
        const z=-3-k*3.7,x=-7.65;
        sheet(m.solid,x-1.91,x+1.91,z+.77,z-.77,.167,'#827d78');
        sheet(m.solid,x-1.82,x+1.82,z+.70,z-.7,.174,'#717a76');
        for(let n=0;n<3;n++){
          const xx=x-1.20+n*1.25, y=min(.188,xx,z),r=.037,tall=.26+((n+k*2)%4)*.1;
          b.box(m.solid,xx,y,z,.44,.02,.15,'#655f59');
          for(let j=0;j<5;j++)b.box(m.solid,xx-.16+j*.08,y+.013,z,.025,.014,.134,'#9b9d93');
          b.ring(m.solid,xx,y+.013,z,[[.077,0],[.072,.026],[.036,.027]],10,'#b3b0a7');
          b.ring(p.water,xx,y+.017,z,[[r,.019],[r*.67,tall*.34],[r*1.3,tall*.73],[r*.55,tall],[0,tall+.016]],7,'#c3d6c9');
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
      const roof=west?'#53535f':'#69606a', clad=m.facades[west?3:2];
      b.box(m.solid,center,base+height/2,(front+back)/2,width,height,depth,walls);
      const [x0,x1]=west?[-outer,-inner]:[inner,outer];
      const face=front+.016;
      b.quad(clad,[x0,base,face,x1,base,face,x1,eave,face,x0,eave,face],'#daced0');
      const edge=side*outer+.015*side;
      b.quad(clad,[edge,base,back,edge,base,front,edge,eave,front,edge,eave,back],
        '#c8b9b8',[0,0,.49,0,.49,1,0,1]);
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
        b.box(p.stone,x+.045,spring+radius+.27,mid,.135,.52,.35,'#f3e7d5');
        for(const sign of [-1,1]){
          const z=mid+sign*radius;
          b.quad(p.soffit,[x,subBase,z,back,subBase,z,back,spring,z,x,spring,z],'#d2d3cb',[0,.14,1,.14,1,.25,0,.25]);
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
    layer(.015,0,.15,m.solid,'#333635');
    layer(.034,.151,.169,m.solid,'#4e4e48');
    if(!northern&&(s<544||s>=624)){
      layer(.042,1.26,1.29,m.solid,'#99988d');
      layer(.085,1.30,1.43,sm.marble,'#e1decc',[v0,.12,v1,.12,v1,.17,v0,.17]);
      layer(.05,1.43,1.457,sm.white,'#ece8db');
    }
    for(let i=0;i<3;i++){
      const step=i/3,px=x+(xx-x)*step,zz0=z+(zz-z)*step;
      const up=h+a.height+(c.height-a.height)*step-.006;
      b.quad(sm.finish,[px-side*.014,h+.17,zz0,px-side*.014,h+.17,zz0-.009,px-side*.014,up,zz0-.009,px-side*.014,up,zz0],northern?'#948b7f':'#a6a296');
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
    const dims=stationDimensions(s-z),x=side>0?dims.right-.048:-dims.left+.048,y=-metro.depth+.66;
    b.box(sm.steel,x,y+.83,z,.072,1.66,1.19,'#9b9e99');
    sideQuad(b,m.metroPosters[which],side,x-side*.045,z,y+.045,1.11,1.57,'#ffffff');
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
  function pressStand(b,m,sm,s,side,z) {
    const dims=stationDimensions(s-z),base=-metro.depth,back=side<0?-dims.left:dims.right;
    const x=back-side*.53,face=x-side*.52;
    stationShade(b,sm,x-side*.2,z,2.9,6.6);
    b.box(m.solid,x,base+1.04,z,1.04,2.08,4.35,'#535352');
    sideQuad(b,m.press,side,face-side*.008,z,base+.20,4.22,1.86,'#fff6e8');
    const near=z+2.185,lo=x-.475,hi=x+.475;
    b.quad(m.press,[lo,base+.24,near,hi,base+.24,near,hi,base+1.94,near,lo,base+1.94,near],'#faf2df',[.05,.065,.37,.065,.37,.90,.05,.90]);
    for(const xx of [lo,hi])b.box(sm.steel,xx,base+1.10,near+.022,.041,1.78,.045,'#c6c6bd');
    b.box(sm.finish,x,base+2.04,near+.035,.94,.037,.053,'#fff2d6');
    b.box(sm.steel,x,base+.235,near+.030,1.01,.050,.065,'#b4b1a6');
    for(let i=-1;i<=1;i++)b.box(sm.steel,face-side*.022,base+1.12,z+i*1.04,.046,1.84,.033,'#c7c7bd');
    b.box(sm.steel,x,base+2.12,z,1.17,.085,4.50,'#c6c6bf');
    shopSign(b,m,side,Math.abs(face)-.01,z,base+2.17,'ПРЕССА',1.72,.29,'#494c4b','#f2ece1');
    b.box(m.light,face-side*.038,base+2.025,z,.05,.024,4.14,'#fff1d4');
  }
  function ticketOffice(b,m,sm,s,side,z){
    const dims=stationDimensions(s-z),wall=side<0?-dims.left:dims.right,f=-metro.depth;
    const depth=1.70, face=wall-side*depth, half=5.52, pitch=2.35, paneWidth=pitch-.085;
    const near=z+half, centerX=face+side*depth/2;
    const atlasURL=global.KGTicketOfficeArt;
    const map=new T.TextureLoader().load(atlasURL);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const photo=new T.MeshBasicMaterial({map,color:'#c4bbc8',side:T.DoubleSide,vertexColors:true,toneMapped:false});
    // Atlas regions are perspective-corrected samples of the supplied station photograph.
    const region=(px,py,w,h)=>{
      const u=(px+1)/1536,v=1-(py+h-1)/1024,r=(px+w-1)/1536,t=1-(py+1)/1024;
      return [u,v,r,v,r,t,u,t];
    };
    const marble=region(0,512,512,512);
    const edge=(x,y,cz,w,h,d,color,mat=sm.steel)=>b.box(mat,x,f+y,cz,w,h,d,color);
    const facePanel=(x,cz,y,w,h,uv,col='#ffffff')=>sideQuad(b,photo,side,x,cz,f+y,w,h,col,uv);
    const endPanel=(zz,x,y,w,h,uv,col='#ffffff')=>{
      b.quad(photo,[x-w/2,f+y,zz,x+w/2,f+y,zz,x+w/2,f+y+h,zz,x-w/2,f+y+h,zz],col,uv);
    };
    // A recessed bank of four bays behind a continuous, projecting stone counter.
    edge(centerX,.56,z,depth,1.12,half*2,'#b49d84',sm.marble);
    edge(centerX,2.95,z,depth,.34,half*2,'#cfbca4',sm.marble);
    edge(face,.075,z,.14,.15,half*2+.02,'#4e4f50');
    for(let i=0;i<8;i++){
      const cz=z-half+(i+.5)*(half/4);
      facePanel(face-side*.006,cz,.16,half/4-.014,.88,marble,i%3===0?'#eadfd0':'#fff9f0');
    }
    const edgeStone='#dccab4';
    for(const dir of [-1,1]){
      const cz=z+dir*(half-.39);
      edge(centerX,1.95,cz,depth,1.68,.78,edgeStone,sm.marble);
      facePanel(face-side*.009,cz,1.12,.765,1.70,marble);
      facePanel(face-side*.009,cz,2.831,.765,.258,marble,'#eee8df');
    }
    edge(face-side*.10,1.075,z,.53,.077,half*2+.045,'#272629',sm.panel);
    edge(face-side*.357,1.099,z,.017,.024,half*2+.045,'#545450',sm.steel);
    edge(face+side*.012,2.78,z,.125,.095,9.52,'#939c9e');
    for(let i=0;i<4;i++){
      const cz=z+(i-1.5)*pitch;
      // The glass is recessed behind an independently modelled sill and brushed frame.
      facePanel(face+side*.17,cz,1.114,paneWidth+.055,1.645,region(i*384,0,384,512));
      for(const k of [-1,1]){
        edge(face+side*.088,1.93,cz+k*paneWidth/2,.19,1.67,.031,'#6a747a');
        edge(face-side*.017,1.93,cz+k*pitch/2,.068,1.72,.046,'#cbd1d1');
      }
      edge(face+side*.078,1.133,cz,.18,.042,paneWidth,'#9b9d9a');
      edge(face+side*.064,2.745,cz,.16,.037,paneWidth,'#d7dcda');
      // Polished transfer tray, lip and customer-facing payment terminal.
      edge(face-side*.135,1.122,cz-.13,.315,.019,.54,'#a8b0af');
      edge(face-side*.135,1.135,cz-.13,.245,.010,.42,'#53605e',sm.panel);
      edge(face-side*.169,1.162,cz+.57,.16,.080,.15,'#2d3235',sm.panel);
      edge(face-side*.135,1.24,cz+.57,.15,.13,.16,'#424a50',sm.panel);
      sideQuad(b,sm.finish,side,face-side*.215,cz+.57,f+1.228,.105,.063,'#a4cacd');
    }
    // Return facing arriving passengers: veined marble, a hanging flag and a yellow validator.
    for(let row=0;row<3;row++){
      endPanel(near+.002,centerX,.16+row*.89,depth-.025,.875,marble,row===1?'#e7d9c8':'#f3eadc');
    }
    endPanel(near+.015,centerX,1.76,.81,.355,region(896,512,384,180));
    edge(centerX+.22,1.33,near+.092,.35,.52,.17,'#e4b51d',sm.panel);
    edge(centerX+.22,1.37,near+.187,.23,.195,.025,'#374347',sm.panel);
    edge(centerX+.22,1.38,near+.203,.19,.15,.009,'#b8cbac',sm.finish);
    edge(centerX-.31,1.38,near+.035,.29,.45,.045,'#9e9a93');
    endPanel(near+.061,centerX-.31,1.18,.24,.397,region(768,700,128,256));
    frontSign(b,m,centerX,near+.055,f+2.35,'Кассы',1.31,.45,'#fbfaf5','#a22d36','Ticket office');
    edge(face+side*.05,2.95,z+half-1.36,.1,.325,1.01,'#41494b',sm.panel);
    facePanel(face-side*.012,z+half-1.36,2.815,.91,.26,region(512,512,384,144));
    // Shallow grid canopy casts a readable stripe above the windows at game distance.
    edge(face-side*.43,3.105,z,1.42,.09,half*2+.14,'#b9babc',sm.panel);
    for(let i=0;i<12;i++){
      const cz=z-half+(i+.5)*half/6;
      edge(face-side*.44,3.048,cz,1.32,.024,half/6-.035,'#d7c8b3',sm.finish);
      for(const k of [-.26,0,.26])edge(face-side*.44,3.029,cz+k,1.32,.014,.014,'#737d7b',sm.steel);
    }
    for(const offset of [.17,.46,.74])edge(face-side*offset,3.022,z,.018,.018,half*2+.02,'#798280');
    stationShade(b,sm,face-side*.25,z,1.30,half*2);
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
  function heritageBlocks(b,m,sm,s){
    const base=-metro.depth,d=stationDimensions(s+9),x=d.right-.015,random=rng(796);
    // Five courses of uneven limestone project into the south exit, with a splayed end towards the stairs.
    const lengths=[.81,1.03,.96,1.15,.88,1.11],heights=[.53,.61,.49,.61,.63,.61];
    let by=base;
    for(let row=0;row<heights.length;row++){
      const height=heights[row],start=-2.9-(row%2)*.19;
      let zz=start;
      for(let j=0;j<lengths.length;j++){
        const len=lengths[(j+row)%lengths.length],y=by+.006,top=by+height-.009;
        const front=x-(.81+.087*Math.sin(row*1.3+j)-.105*Math.abs(j-2.7));
        const zz0=zz-.008,zz1=zz-len+.008,yy0=y+random()*.041,yy1=top-random()*.027;
        const tint=['#ddd5c5','#d9d4c2','#e1d9c4','#d1c9b8','#d8cdb5'][(j+row)%5];
        const back=front+.087;
        b.box(sm.limestone,(x+back)/2,(y+top)/2,(zz0+zz1)/2,x-back,height-.024,len-.015,tint);
        const crest=[];
        for(let v=0;v<=2;v++){
          const strip=[];
          for(let u=0;u<=4;u++){
            const edge=u===0||u===4||v===0||v===2;
            const chip=edge?.018+random()*.038:-.015-random()*.035;
            strip.push([front+chip,yy0+(yy1-yy0)*v/2+(edge?random()*.029:0),zz1+(zz0-zz1)*u/4+(edge?random()*.021:0)]);
          }
          crest.push(strip);
        }
        for(let v=0;v<2;v++)for(let u=0;u<4;u++)
          b.quad(sm.limestone,[...crest[v][u],...crest[v][u+1],...crest[v+1][u+1],...crest[v+1][u]],tint,[u*.19,v*.25,(u+1)*.19,v*.25,(u+1)*.19,(v+1)*.25,u*.19,(v+1)*.25]);
        zz-=len;
      }
      by+=height;
    }
    sideQuad(b,m.label('ВАРВАРСКАЯ БАШНЯ','#afa996','#494b40','Основание    ·    1534–1538'),1,x-.84,-5.35,base+2.35,.93,.27,'#ede7d2');
    stationShade(b,sm,x-.64,-5.87,1.62,6.69);
  }
  function subway(b,m,s,index,add,outside,group,above) {
    const sm=stationMaterials(m);
    if(s<metro.lower||s>=metro.upper) {
      global.KGEntrance.dress({T,b,m,station:sm,s,index,group,ground,metro});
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
    }
    if(s===368)wayoutLightbox(b,m,sm,s);
    if(s===352||s===480||s===624)stationPoster(b,m,sm,s,side,-7.6,index%3);
    if(s===384)stationSign(b,m,sm,s,1.31,-8,'navMetro');
    if(s===496||s===528)pressStand(b,m,sm,s,s===496?-1:1,-8.7);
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

    }
    if(turnstileStation>=s&&turnstileStation<s+block){
      fareBank(b,m,sm,s-turnstileStation);

    }
    if(s===592||s===608)platformStairs(b,m,sm,s);
    if(s===608)stationSign(b,m,sm,s,.88,-4.8,'navExit');
    if(s===640)doorSet(b,m,sm,s,-1,-4.3,1);
    if(s===656)heritageBlocks(b,m,sm,s);
    // Station roles use the same metre-scale foot plane for walking and waiting.
    if(s===496||s===528){
      const k=s===496?-1:1,x=k*(k<0?d.left-1.54:d.right-1.54);
      add('stationShopper',x,7.55,-k*1.5,'idle',.14);
      add('stationPassenger',x-k*.41,9.32,-k*1.4,'look',.38);
      add('walkingShopper',-k*4.02,6.45,0,'stroll',.52);
    }else if(s===576||s===592){
      add('stationWorker',-4.52,10.64,-1.19,'look',.21);
      add('stationShopper',5.31,7.80,-1.34,'idle',.34);
      add('stationPassenger',4.98,9.39,-1.19,'look',.59);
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
  function makeBlock(index,m,actors) {
    const s=index*block,id=zone(s+.1).id,group=new T.Group(), b=new Batch(), slots=[];
    let resident=null, beacon=null, above=null, parkedBus=null;
    const forecourt=s===metro.entry-block;
    if(!forecourt&&id!=='metro')makeTerrain(b,m,s);
    const add=(role,x,pos,angle,action='look',rank=.3,footOffset=role.startsWith('station')?.008:.16)=>{
      slots.push({role,x,z:-pos,at:s+pos,angle,y:ground(s+pos,x)+footOffset,footOffset,action,rank,variant:(index+slots.length)%3,node:null});
    };
    // A continuous procession on the shoulders of the three playable lanes.
    const shopperSide=index%2===0?1:-1;
    const shopperX=shopperSide*(3.52+(index%3)*.26);
    add('walkingShopper',shopperX,7+(index%3)*1.3,0,'stroll',-1,id==='metro'?.01:.035);
    if(id==='metro') {
      const exterior=new Batch(),streetScene=new T.Group();
      subway(b,m,s,index,add,exterior,group,streetScene);
      if(exterior.bins.size||streetScene.children.length){above=streetScene;exterior.finish(above);group.add(above);}
    } else if(forecourt){
      global.KGStationSquare.dress({T,b,m,s,index,ground,group,outer:false});
      add('stationPassenger',-6.46,8.5,-1.35,'stroll',.26);
    } else {
      if(id==='park'){
        parkSection(b,m,s,index);
        if(index===9){
          add('crowdFilm',-5.31,7.63,-1.09,'film',.12);add('shopper',-10.14,9.33,-2.36,'look',.42);
        }else{
          add('crowd',-5.78,5.75,-.65,'stroll',.22);add('shopper',6.06,12.85,1.43,'look',.46);
          if(index===11)add('crowdFilm',-6.69,9.94,-1.53,'film',.31);
        }
      } else {
        const venue=id==='shayba'||id==='club';
        if(venue){
          global.KGVenues.dress({T,b,m,index,bench,lamp,addAt:add});
          global.KGStreetLife.pokrovka({T,b,m,index,s,group,ground});
          if(index===7)add('worker',7.9,12.25,1.48,'exit',.18);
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
        if(index===8 || index===firstReturnBlock+1 || index===3) {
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
      const litSide=id==='park'||id==='wall'?(index%2?-1:1):(index%3===1?1:-1);
      const poolAt=id==='park'||id==='wall'?(litSide<0?3.15:11.2):8.6;
      streetReflection(b,m,s,litSide,poolAt,index===6?'#eb8c9f':'#eaa46e');
      if(index===2)garland(b,m,-10.9,5.2,-9.24,9.95);
      if(index===4)garland(b,m,-8.1,5.6,-9.93,9.76);
      if(index===7)garland(b,m,-11.2,5.25,-12.72,9.63);
      if(index===firstReturnBlock+1)garland(b,m,-10.9,5.55);
      if(index===0 && actors){
        parkedBus=actors.obstacle('bus');
        parkedBus.position.set(6.76,.15,-parkedBusDistance);parkedBus.rotation.y=.035;group.add(parkedBus);
        const light=new T.Mesh(new T.SphereGeometry(.11,7,5),new T.MeshBasicMaterial({color:'#78afff',toneMapped:false}));
        light.position.set(6.7,3.05,-9.8);group.add(light);beacon=light;
      }
      if(s>=144&&id!=='park')global.KGStreetLife?.dress({T,b,m,s,index,id,group,add,ground,facade,tree,bench,fence,lamp,shopSign,frontSign,sideQuad});
    }
    if(id!=='metro')for(const child of group.children){
      child.position.x+=roadLine(s-child.position.z)-roadLine(s);
      child.rotation.y-=Math.atan(roadSlope(s-child.position.z));
    }
    b.finish(group,id==='metro'?undefined:s);
    group.matrixAutoUpdate=false;
    if(id!=='metro')group.traverse(node=>{
      if(node.isMesh&&(node.material?.isMeshLambertMaterial||node.material?.isMeshStandardMaterial)){
        node.castShadow=!node.material.transparent;node.receiveShadow=true;
      }
    });
    return {s,index,group,slots,resident,beacon,above,parkedBus,turn:NaN};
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
    slot.node.position.set(x+roadLine(at)-roadLine(chunkStart),ground(at,x)+slot.footOffset,z);
    slot.node.rotation.y=Math.atan2(-dx,-dz)-Math.atan(roadSlope(at));
    actors.pose(slot.node,distance,'walk',1);
  }
  function create(scene,callbacks={}) {
    const m=makeMaterials(), actors=global.KGActors || null;
    m.posters=new T.MeshLambertMaterial({map:posterTexture(),side:T.DoubleSide,vertexColors:true});
    const sky=makeSky(scene),blocks=Array.from({length:period/block},(_,i)=>makeBlock(i,m,actors));
    const distantTunnel=stationVista();
    scene.add(distantTunnel);
    const pool=new Map(),occupied=new Set(),settings={events:.65,npcs:.7};
    const actorAhead=48,actorBehind=9;
    const lines=['Опять вы здесь!','Да сколько можно?!','Домой идите!','Я сейчас полицию вызову!','Люди спать хотят!'];
    let lastEvent=-Infinity,previous=-Infinity,runSeed=Math.random()*100000|0;
    function attachActor(slot,parent){
      const stock=pool.get(slot.role+slot.variant);
      slot.node=stock?.length?stock.pop():actors.person(slot.role,slot.variant);
      parent.add(slot.node);
      occupied.add(slot);
    }
    function releaseActor(slot){
      const key=slot.role+slot.variant;
      if(!pool.has(key))pool.set(key,[]);
      slot.node.removeFromParent();
      slot.node.visible=true;
      pool.get(key).push(slot.node);
      slot.node=null;
      occupied.delete(slot);
    }
    // Reserve by peak overlap along the circular course, rather than making a character for every marker.
    async function prepare(visit){
      const markers=new Map();
      function record(slot){
        const key=slot.role+slot.variant;
        if(!markers.has(key))markers.set(key,{role:slot.role,variant:slot.variant,at:[],active:0});
        const marker=markers.get(key);
        marker.at.push(slot.at);
        if(slot.node)marker.active++;
      }
      if(actors)for(const chunk of blocks){
        for(const slot of chunk.slots)record(slot);
        if(chunk.resident)record(chunk.resident);
      }
      const total=blocks.length+2+markers.size;
      let done=0;
      await visit(sky,++done/total);
      await visit(distantTunnel,++done/total);
      for(const chunk of blocks)await visit(chunk.group,++done/total);
      for(const [key,marker] of markers){
        const span=marker.role==='resident'?32:actorAhead+actorBehind;
        let peak=0;
        for(const start of marker.at){
          let overlapping=0;
          for(const at of marker.at)if(phase(at-start)<span)overlapping++;
          peak=Math.max(peak,overlapping);
        }
        if(!pool.has(key))pool.set(key,[]);
        const stock=pool.get(key);
        while(stock.length+marker.active<peak)stock.push(actors.person(marker.role,marker.variant));
        const samples=new T.Group();
        for(const node of stock)samples.add(node);
        try{await visit(samples,++done/total);}
        finally{samples.clear();}
      }
    }
    function update(distance,dt,time){
      const p=phase(distance),origin=roadLine(p),slope=roadSlope(p);
      sky.userData.skyPlane.rotation.y=sky.userData.bearing+Math.atan(slope);
      sky.userData.skyline.position.x=-115*slope;
      const surfaceVisible=!(p>metro.lower+26&&p<metro.upper-26);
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
      for(const chunk of blocks){
        // Pick the closest occurrence to the centre of the visible window.
        const turn=Math.round((distance+43-chunk.s)/period);
        const delta=distance-(chunk.s+turn*period);
        const visible=delta>=-124 && delta<32;
        if(visible && !chunk.group.parent)scene.add(chunk.group);
        if(!visible && chunk.group.parent)scene.remove(chunk.group);
        if(visible){
          const g=chunk.group;
          g.position.set(roadLine(chunk.s)-origin+delta*slope,0,delta);
          g.matrix.set(1,0,slope,g.position.x, 0,1,0,0, 0,0,1,delta, 0,0,0,1);
          g.matrixWorldNeedsUpdate=true;
        }
        if(chunk.above)chunk.above.visible=surfaceVisible;
        if(chunk.turn!==turn){
          chunk.turn=turn;
          if(chunk.resident) {
            chunk.resident.fired=false;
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
          if(!slot.node)attachActor(slot,chunk.group);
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
          if(rel>-32)actors.pose(slot.node,time+slot.variant*1.7,strolling?'walk':eventStrength>0&&slot.action!=='exit'?slot.action:'idle',1);
          if(slot.action==='sit')global.KGVenues.seat(slot.node,time);
        }
        const resident=chunk.resident;if(!resident)continue;
        const rel=delta+resident.z;
        if(!resident.fired && visible && settings.events>0 && resident.next<settings.events && rel>=-24 && rel<=-16 && distance>previous && distance-lastEvent>125) {
          resident.fired=true;lastEvent=distance;
          callbacks.onEvent?.('resident',{text:lines[Math.floor((resident.next*43+chunk.index)%lines.length)]});
        }
        if(resident.fired&&rel>=-24&&rel<8&&visible){
          const open=clamp(Math.min((rel+24)/4,(8-rel)/4),0,1);
          resident.hinge.rotation.y=open*1.28;
          if(!resident.node)attachActor(resident,chunk.group);
          resident.node.position.set(resident.x-.08+open*.39+roadLine(chunk.s-resident.z)-roadLine(chunk.s),resident.y-.65,resident.z);
          resident.node.rotation.y=-1.52;actors.pose(resident.node,time,'wave',open);
        }else{
          resident.hinge.rotation.y=0;
          if(resident.node)releaseActor(resident);
        }
      }
      previous=distance;
    }
    function reset(){
      lastEvent=previous=-Infinity;runSeed=Math.random()*100000|0;
      for(const chunk of blocks)chunk.turn=NaN;
    }
    function setSettings(next){
      for(const k of ['events','npcs'])if(Number.isFinite(next?.[k]))settings[k]=clamp(next[k],0,1);
    }
    update(0,0,0);
    return {update,reset,setSettings,prepare,clubGain,parkedBus:blocks[0].parkedBus};
  }
  global.KGWorld={create,prepareSky,ground,ceiling,zone,clubGain,underground,turnstileDistance,onEntryStairs,stationNight,entranceView,period,roadLine,roadSlope};
})(window);
