// The three flights connect street level to the pedestrian gallery.
(function(global){
  'use strict';
  const flights=[.64,7.68,14.72], tread=.32, run=5.12;
  const left=-5.68, right=4.62, lintel=14.08;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const soffit=r=>Math.max(-3.10,-.62-.37*Math.max(0,r-lintel));
  function ceiling(s,metro){
    const r=Math.min(s-metro.entry,metro.exit-s);
    return r<lintel ? Infinity : soffit(r);
  }
  function height(s,metro){
    const r=Math.min(s-metro.entry,metro.exit-s);
    return -metro.depth/3*flights.reduce((drops,start)=>drops+clamp((r-start)/run,0,1),0);
  }
  function display(T,kind){
    const cv=document.createElement('canvas');cv.width=640;cv.height=388;
    const g=cv.getContext('2d'),colors=[['#39275c','#a968bc'],['#126276','#48a9c1'],['#ecebe5','#b6c1bd']][kind];
    const grad=g.createLinearGradient(0,0,640,390);
    grad.addColorStop(0,colors[0]);grad.addColorStop(1,colors[1]);g.fillStyle=grad;g.fillRect(0,0,640,388);
    g.fillStyle=kind===2?'#293b39':'#fbfcf1';
    g.font='600 17px Arial';g.fillText('МОСКОВСКИЙ ТРАНСПОРТ',28,40);
    if(kind===2){
      for(let j=0;j<5;j++){
        g.strokeStyle=['#b65f65','#6e9364','#c89a5e','#7978a4','#83a3b8'][j];g.lineWidth=7;
        g.beginPath();g.moveTo(20,100+j*50);g.lineTo(132+j*36,100+j*50);
        g.lineTo(222+j*38,50+j*50);g.lineTo(619,50+j*50);g.stroke();
        for(let x=360;x<600;x+=55){g.fillStyle='#edeee8';g.beginPath();g.arc(x,50+j*50,5,0,Math.PI*2);g.fill();g.stroke();}
      }
      g.fillStyle='#344742';g.font='600 24px Arial';g.fillText('Линии метро',27,353);
    }else{
      g.save();g.globalAlpha=.52;g.strokeStyle='#e7e6dc';g.lineWidth=4;
      for(let j=0;j<8;j++){
        g.beginPath();g.moveTo(378,410+j*14);g.bezierCurveTo(615,280+j*13,287,100+j*11,708,75+j*13);g.stroke();
      }
      g.restore();
      g.font='600 64px Arial';g.fillText(kind?'Тройка':'В ритме',27,153);g.fillText(kind?'в телефоне':'Москвы',27,220);
      g.fillStyle='#f0eee3';g.font='23px Arial';g.fillText(kind?'Карта для поездок по городу':'Город рядом с метро',30,320);
    }
    const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
    return new T.MeshBasicMaterial({map:t,side:T.DoubleSide,toneMapped:false});
  }
  function palette(T,m){
    if(m.entrance)return m.entrance;
    const loader=new T.TextureLoader(),art=global.KGEntranceArt;
    function texture(src,color,wrap){
      const t=loader.load(src);
      if(color)t.colorSpace=T.SRGBColorSpace;
      if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping;
      t.anisotropy=4;return t;
    }
    const stoneMap=texture(art.granite,true,true), bump=texture(art.height,false,true);
    const surface=props=>new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,...props});
    // Broad white strips and amber window highlights in the steel's environment.
    const faces=Array.from({length:6},(_,i)=>{
      const c=document.createElement('canvas');c.width=c.height=64;
      const g=c.getContext('2d'),grad=g.createLinearGradient(0,0,0,64);
      grad.addColorStop(0,'#908375');grad.addColorStop(.31,'#454346');grad.addColorStop(.5,'#dad8cd');
      grad.addColorStop(.54,'#2d3233');grad.addColorStop(1,'#73716c');g.fillStyle=grad;g.fillRect(0,0,64,64);
      g.fillStyle='#ffedcd';g.fillRect(4+i*4,11,4,23);g.fillStyle='#fffef4';g.fillRect(0,16,64,3);return c;
    });
    const env=new T.CubeTexture(faces);env.colorSpace=T.SRGBColorSpace;env.needsUpdate=true;
    const stone=surface({map:stoneMap,bumpMap:bump,bumpScale:.006,roughness:.58,envMap:env,envMapIntensity:.12});
    const black=surface({roughness:.22,metalness:.27,envMap:env,envMapIntensity:.30});
    const steel=surface({roughness:.18,metalness:.73,envMap:env,envMapIntensity:1.62});
    const panel=new T.MeshBasicMaterial({map:texture(art.plate,true,false),side:T.DoubleSide,toneMapped:false});
    const stairLight=[0,.16,.29,.45,.59].map(level=>{
      if(!level)return stone;
      const tile=stone.clone();tile.emissive.set(0xaab7ac);tile.emissiveMap=stoneMap;tile.emissiveIntensity=level;return tile;
    });
    const ceiling=surface({roughness:.72,emissive:0x575a53,emissiveIntensity:.75});
    const displays=[0,1,2].map(n=>display(T,n));
    const led=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,toneMapped:false});
    return m.entrance={nameplate:entranceNameplate(T),stone,stairLight,ceiling,black,steel,panel,env,displays,led};
  }
  // Circular cross sections stay aligned through the elbows of a handrail.
  function tube(b,mat,path,r){
    const count=8;
    const chrome=['#d0d5d4','#a2aab0','#697475','#e4e6df','#aab3b4','#505d60','#879294','#c5ccca'];
    const rings=path.map(([x,y,z],i)=>{
      const a=path[Math.max(0,i-1)],c=path[Math.min(path.length-1,i+1)];
      const dy=c[1]-a[1],dz=c[2]-a[2],len=Math.hypot(dy,dz)||1;
      return Array.from({length:count},(_,j)=>{
        const k=2*Math.PI*j/count, side=r*Math.sin(k);
        return [x+r*Math.cos(k),y+dz/len*side,z-dy/len*side];
      });
    });
    for(let i=1;i<rings.length;i++)for(let j=0;j<count;j++){
      const n=(j+1)%count;
      b.quad(mat,[...rings[i-1][n],...rings[i-1][j],...rings[i][j],...rings[i][n]],chrome[j]);
    }
  }
  function plaque(T,b,m,mat,group,z,dir){
    const x=(left+right)/2;
    b.box(m.solid,x,.23,z,(right-left)+.05,1.58,.65,'#d7c5a6');
    b.box(m.solid,x,1.05,z,(right-left)+.16,.11,.73,'#aca49a');
    b.box(m.solid,x,-.49,z,(right-left)+.07,.15,.65,'#c7ae8c');
    const front=z+dir*.347,w=7.65,y=.18,h=1.09;
    b.box(m.solid,x,y,front,w+.10,h+.09,.048,'#9b8169');
    const planeZ=front+dir*.033,positions=[x-dir*w/2,y-h/2,planeZ,x+dir*w/2,y-h/2,planeZ,x+dir*w/2,y+h/2,planeZ,x-dir*w/2,y+h/2,planeZ];
    b.quad(mat.panel,positions);
    // The upper inscription retains the metal relief photographed at the actual entrance.
    // Raised letters in front of the photograph catch moving highlights at an oblique angle.
    const text='КИТАЙ-ГОРОД',paths=[],glyphs=global.KGEntranceArt.letters;
    let pen=0;
    for(const letter of text){
      const [advance,commands]=glyphs[letter],path=new T.ShapePath();
      for(const [op,...p] of commands){
        if(op==='Z'){path.currentPath.closePath();continue;}
        for(let i=0;i<p.length;i+=2)p[i]+=pen;
        const method={M:'moveTo',L:'lineTo',Q:'quadraticCurveTo',C:'bezierCurveTo'}[op];
        path[method](...p);
      }
      paths.push(...path.toShapes(false));pen+=advance+.10;
    }
    // The crop places the baseline 15% above its bottom, and the lettering across 80% of its width.
    const geo=new T.ExtrudeGeometry(paths,{depth:.038,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:1,curveSegments:4});
    geo.computeBoundingBox();const bounds=geo.boundingBox, sx=w*.80/(bounds.max.x-bounds.min.x),sy=h*.33/.72;
    const metal=new T.MeshStandardMaterial({color:0xf5f2e7,roughness:.24,metalness:.66,envMap:mat.env,envMapIntensity:1.45});
    metal.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 vRelief;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vRelief=position.xy;');
      shader.fragmentShader='varying vec2 vRelief;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float glint=smoothstep(.13,.75,.53+.46*sin(vRelief.y*9.4+vRelief.x*.49));
        totalEmissiveRadiance+=vec3(.78,.79,.78)*(.075+.79*glint);`);
    };
    const letters=new T.Mesh(geo,metal);
    letters.scale.set(sx,sy,1);letters.rotation.y=dir<0?Math.PI:0;
    letters.position.set(x-dir*(bounds.min.x+bounds.max.x)*sx/2,y-h/2+h*.16,planeZ+dir*.013);
    const shadow=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x57524c}));
    shadow.position.copy(letters.position);shadow.position.x+=dir*.014;shadow.position.y-=.021;shadow.position.z-=dir*.027;
    shadow.rotation.copy(letters.rotation);shadow.scale.copy(letters.scale);
    group.add(shadow,letters);
  }
  function entranceNameplate(T) {
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=128;
    const g=canvas.getContext('2d');
    g.fillStyle='#19282d';g.fillRect(0,0,1024,128);
    g.fillStyle='#fffef5';g.font='600 70px Arial';
    g.textBaseline='middle';g.fillText('Китай-город',34,64);
    g.textAlign='center';g.font='bold 49px Arial';
    for(const [x,line,color] of [[818,'6','#df7828'],[918,'7','#975493']]){
      g.fillStyle=color;g.beginPath();g.arc(x,64,39,0,2*Math.PI);g.fill();
      g.fillStyle='#fff';g.fillText(line,x,66);
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    return new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
  }
  function streetPortal(T,b,m,mat,station,zAt,dir) {
    const center=(left+right)/2;
    const half=(right-left)/2+.36;
    const front=-.63,back=12.65;
    const top=x=>5.28-1.42*((x-center)/half)**2;
    const outer=mat.steel, frame=mat.black;
    const bays=[front,2.69,6.01,9.33,back];
    // Laminated panes on a shallow barrel vault. Each dark rib lies under a glass joint.
    for(let i=0;i<8;i++){
      const x0=center-half+2*half*i/8,x1=x0+2*half/8;
      const h0=top(x0),h1=top(x1);
      const roof=(r0,r1,matl,y,color)=>b.quad(matl,[x0,h0+y,zAt(r0),x1,h1+y,zAt(r0),
        x1,h1+y,zAt(r1),x0,h0+y,zAt(r1)],color);
      for(let j=1;j<bays.length;j++)roof(bays[j-1]+.045,bays[j]-.045,station.glass,0,'#e1edeb');
      b.beam(frame,[x0,h0-.048,zAt(front)],[x0,h0-.048,zAt(back)],.064,'#516568');
      for(const r of bays){
        const edge=r===front||r===back, lip=edge?.23:.12;
        roof(r-.062,r+.062,outer,0,'#a4b2b1');
        roof(r-.062,r+.062,frame,-lip,'#3b5055');
        for(const dr of [-.062,.062])b.quad(outer,[x0,h0,zAt(r+dr),x1,h1,zAt(r+dr),
          x1,h1-lip,zAt(r+dr),x0,h0-lip,zAt(r+dr)],edge?'#829598':'#707f83');
      }
    }
    for(const side of [-1,1]){
      const x=center+side*half,eave=top(x),wall=x-side*.09;
      b.box(frame,x,eave-.07,zAt((front+back)/2),.19,.25,back-front+.15,'#405255');
      for(const r of bays){
        b.box(mat.stone,x,.57,zAt(r),.46,.92,.52,'#b3b0a7');
        b.box(outer,x,2.42,zAt(r),.16,2.87,.17,'#8a9a9b');
        b.box(frame,x+side*.082,2.42,zAt(r),.028,2.85,.068,'#405256');
        b.box(outer,x,1.04,zAt(r),.38,.048,.43,'#a5b1b1');
      }
      for(let j=1;j<bays.length;j++){
        const a=bays[j-1]+.10,c=bays[j]-.10,z=zAt((a+c)/2);
        b.box(mat.stone,x,.58,z,.43,.83,c-a,'#aaa79d');
        b.box(outer,x,1.02,z,.45,.065,c-a,'#879796');
        b.quad(station.glass,[wall,1.06,zAt(a),wall,1.06,zAt(c),wall,eave-.19,zAt(c),wall,eave-.19,zAt(a)]);
        const len=c-a;
        for(const h of [1.37,1.43])b.box(outer,wall-side*.012,h,z,.015,.022,len,'#a1aaa5');
        b.box(frame,x-side*.21,eave-.20,z,.14,.12,len-.10,'#4c5451');
        b.box(mat.led,x-side*.21,eave-.269,z,.083,.012,len-.15,'#fff9e8');
      }
    }
    // Suspended lightbox spans the entry above the runner and chase camera.
    const z=zAt(front-.075),mid=4.33,w=6.45,h=.81;
    b.box(frame,center,mid,z,w+.14,h+.13,.22,'#253537');
    for(const x of [center-2.50,center+2.50]){
      const y=top(x)-.19;
      b.box(outer,x,(y+mid+h/2)/2,z,.06,y-mid-h/2,.07,'#b4bab6');
    }
    const face=z+dir*.118;
    b.quad(mat.nameplate,[center-dir*w/2,mid-h/2,face,center+dir*w/2,mid-h/2,face,
      center+dir*w/2,mid+h/2,face,center-dir*w/2,mid+h/2,face]);
    const reverse=z-dir*.118;
    mat.streetExit ||= m.label('Выход в город  ↑','#243238','#fff3ce','Way out');
    b.quad(mat.streetExit,[center+dir*w/2,mid-h/2,reverse,center-dir*w/2,mid-h/2,reverse,
      center-dir*w/2,mid+h/2,reverse,center+dir*w/2,mid+h/2,reverse]);
    // The red, freestanding metro emblem is visible before the stairwell itself.
    const pole=right+1.05,post=zAt(-1.75);
    b.box(mat.stone,pole,.22,post,.76,.21,.65,'#aeb1a6');
    b.box(frame,pole,2.16,post,.24,3.8,.22,'#455457');
    b.box(outer,pole-.085,2.16,post+dir*.115,.035,3.66,.018,'#a5b2b0');
    const outline=[[-.83,-.35],[-.65,-.35],[-.41,.63],[0,-.01],[.41,.63],[.65,-.35],[.83,-.35],
      [.83,-.47],[.23,-.47],[.23,-.35],[.35,-.35],[.25,.04],[0,-.39],[-.25,.04],[-.35,-.35],[-.23,-.35],[-.23,-.47],[-.83,-.47]];
    // Decompose the silhouette once per entrance into triangles, sharing the batched face material.
    const points=outline.map(([u,v])=>new T.Vector2(u,v));
    const triangles=T.ShapeUtils.triangulateShape(points,[]);
    const mark=(i,offset)=>[pole+outline[i][0],4.40+outline[i][1],post+dir*offset];
    for(const [a,c,d] of triangles){
      b.quad(m.light,[...mark(a,.12),...mark(c,.12),...mark(d,.12),...mark(d,.12)],'#ec2923');
      b.quad(m.light,[...mark(a,-.12),...mark(d,-.12),...mark(c,-.12),...mark(c,-.12)],'#db241f');
    }
    for(let i=0;i<outline.length;i++){const j=(i+1)%outline.length;
      b.quad(frame,[...mark(i,.12),...mark(i,-.12),...mark(j,-.12),...mark(j,.12)],'#a62c2c');
    }
  }
  function dress({T,b,m,station,s,group,ground,metro}){
    const mat=palette(T,m), north=s<metro.lower, dir=north?1:-1;
    const relative=at=>north?at-metro.entry:metro.exit-at;
    const zAt=r=>north?s-metro.entry-r:s-metro.exit+r;
    if(s===metro.entry||s===metro.exit-16)streetPortal(T,b,m,mat,station,zAt,dir);
    const width=r=>right+(5.68-right)*clamp((r-20)/12,0,1);
    for(let i=0;i<50;i++){
      const a=s+i*tread,c=a+tread,z=-i*tread,hh=ground(a+tread/2);
      const r=relative(a+tread/2),rx=width(r),y=hh+.004;
      const floorMat=mat.stairLight[clamp(Math.floor((r-10)/2),0,4)];
      const floor=(x1,x2,color,off=0)=>b.quad(floorMat,[x1,y+off,z,x2,y+off,z,x2,y+off,z-tread,x1,y+off,z-tread],color,
        [x1/2,a/2,x2/2,a/2,x2/2,c/2,x1/2,c/2]);
      const step=Math.round(r/tread),seams=[left];
      for(let xx=left+1.50+(Math.floor(step/4)%2)*.94;xx<rx-.28;xx+=1.88)seams.push(xx);
      seams.push(rx);
      const tones=['#dcddd8','#d0d0c8','#d5d4cb','#d0d1cb','#d7d6d2'];
      if(r>=20.48){
        const x1=width(relative(a)),x2=width(relative(c));
        b.quad(station.floor,[left,y,z,x1,y,z,x2,y,z-tread,left,y,z-tread],'#e3e3da',[left/5,a/5,x1/5,a/5,x2/5,c/5,left/5,c/5]);
      }else for(let k=1;k<seams.length;k++){
        floor(seams[k-1],seams[k],tones[(Math.floor(step/4)+k*3+100)%5]);
        if(k>1)floor(seams[k-1],seams[k-1]+.014,'#96968f',.004);
      }
      const next=ground(c+tread/2)+.004;
      if(Math.abs(next-y)>.03){
        b.quad(mat.stone,[left,y,z-tread,rx,y,z-tread,rx,next,z-tread,left,next,z-tread],'#aaa79e',[0,0,5,0,5,.08,0,.08]);
        const nose=z-(north?tread-.015:.015);
        b.box(mat.stone,(left+rx)/2,y+.002,nose,rx-left,.009,.028,'#e6e5dc');
      }
      if(flights.some(start=>Math.abs(r-(start+tread*.50))<.035||Math.abs(r-(start+run-tread*.50))<.035)){
        for(const offset of [.075,.145])b.box(m.solid,(left+rx)/2,y+.006,z-offset,rx-left-.10,.009,.038,'#e4b54d');
      }
      if(Math.abs(r-.16)<.02||Math.abs(r-20.32)<.02){
        b.box(m.solid,(left+rx)/2,y+.006,z-.16,rx-left-.18,.011,.31,'#928d80');
        for(let xx=left+.15;xx<rx-.1;xx+=.155)for(const dz of [.069,.202])b.ring(mat.steel,xx,y+.009,z-dz,[[.031,0],[.021,.014]],6,'#a8a397');
      }
      for(const side of [-1,1]){
        const x=side<0?left:width(relative(a)),xx=side<0?left:width(relative(c)),outside=side*25,top=r<lintel?.90:1;
        b.quad(mat.black,[x,hh-.03,z,xx,hh-.03,z-tread,xx,top,z-tread,x,top,z],r<lintel?'#233537':'#344846');
        if(r>lintel+.32){
          const skin=x-side*.043,end=xx-side*.043,baseA=ground(a),baseC=ground(c);
          const ca=soffit(relative(a)),cc=soffit(relative(c)),plinth=.19;
          b.quad(station.marble,[skin,baseA+plinth,z,end,baseC+plinth,z-tread,end,cc+.02,z-tread,skin,ca+.02,z],north?'#d5cfc4':'#e3e1d8',[a/5,0,c/5,0,c/5,(cc-baseC)/3.2,a/5,(ca-baseA)/3.2]);
          const band=north?1.24:1.30,h=north?.36:.13;
          b.quad(station.marble,[skin-side*.018,baseA+band,z,end-side*.018,baseC+band,z-tread,end-side*.018,baseC+band+h,z-tread,skin-side*.018,baseA+band+h,z],north?'#8f8272':'#c9c4b5');
        }
        b.quad(m.tile,[x,.14,z,outside,.14,z,outside,.14,z-tread,xx,.14,z-tread],'#a39787',[x/6,a/6,outside/6,a/6,outside/6,c/6,xx/6,c/6]);
        if(i%5===0&&r<lintel+.32)b.box(m.solid,x-side*.032,(top+hh)/2,z,.020,top-hh,.015,'#414849');
      }
    }
    for(const side of [-1,1]){
      for(let j=0;j<16;j++){
        const r=relative(s+j+.5),x=side<0?left:width(r),z=-j-.5;
        b.box(mat.stone,x+side*.13,.87,z,.43,.20,1.002,'#b1aa9c');
        if(r<lintel-.3){
          b.box(mat.black,x+side*.24,.49,z,.13,.64,1.001,'#303a3a');
          b.box(m.solid,x-side*.058,.74,z,.10,.118,.98,'#a7a5a0');
          b.box(mat.led,x-side*.114,.74,z,.036,.078,.97,'#fff9e9');
        }
      }
    }
    for(const rail of [left+.23,-3.62,-3.43,right-.23]){
      for(const h of [.72,.98]){
        const path=[];
        for(let i=0;i<=50;i++){
          const a=s+i*tread,r=relative(a);
          if(r<.0||r>20.81)continue;
          path.push([rail,ground(a)+h,-i*tread]);
        }
        if(path.length>1)tube(b,mat.steel,path,h>.8?.041:.031);
      }
      for(let j=0;j<16;j+=.32){
        const a=s+j,r=relative(a),near=flights.some(t=>Math.abs(r-t)<.03||Math.abs(r-t-2.56)<.03||Math.abs(r-t-run)<.03);
        if(!near)continue;
        const floor=ground(a+.01);
        b.ring(mat.steel,rail,floor,-j,[[.092,.014],[.092,.047],[.038,.052],[.038,.98]],10,'#c8cbc5');
      }
    }
    // A flat soffit separates the open well from the pedestrian underpass.
    for(let j=0;j<50;j++){
      const a=s+j*tread,r=relative(a+tread*.5);
      if(r<lintel)continue;
      const z=-j*tread,lo=soffit(relative(a)),hi=soffit(relative(a+tread));
      const under=(mat,lft,rgt,color,drop)=>b.quad(mat,[lft,lo-drop,z,lft,hi-drop,z-tread,rgt,hi-drop,z-tread,rgt,lo-drop,z],color);
      under(mat.ceiling,-5.84,5.84,j%5===0?'#aaa89f':'#b0aea5',0);
      for(const x of [-3.61,3.55]){
        under(m.solid,x-.17,x+.17,'#858983',.019);
        if(j%8!==0)under(mat.led,x-.075,x+.075,'#fff8e6',.029);
      }
      if(j%5===0)b.box(m.solid,0,lo-.012,z,11.6,.02,.018,'#807e78');
      b.quad(m.tile,[-5.85,.163,z,5.85,.163,z,5.85,.163,z-tread,-5.85,.163,z-tread],'#928879',[-1,a/6,1,a/6,1,(a+tread)/6,-1,(a+tread)/6]);
    }
    const signZ=zAt(lintel);
    if(signZ<=0&&signZ>-16)plaque(T,b,m,mat,group,signZ,dir);
    for(const r of [17.6,24.5,29.3]){
      const z=zAt(r);if(z>0||z<=-16)continue;
      for(const side of [-1,1]){
        const x=side<0?left:width(r),y=ground(s-z)+1.63,w=2.03;
        b.box(m.solid,x-side*.07,y,z,.16,1.28,w+.12,'#9fa7a7');
        const sequence=r>25?2:r>20?1:0;
        const face=mat.displays[(sequence+(side>0?1:0))%mat.displays.length];
        const at=x-side*.16;
        b.quad(face,[at,y-.57,z-side*w/2,at,y-.57,z+side*w/2,at,y+.57,z+side*w/2,at,y+.57,z-side*w/2]);
      }
    }
  }
  global.KGEntrance={dress,height,ceiling};
})(window);
