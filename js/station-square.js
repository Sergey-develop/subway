/* Above the northern Kitay-gorod entrance. The eastern Northern Insurance Society
   rotunda at 23 Ilyinka is modelled bay by bay; only its glazing uses the reference photo. */
(function(global){
  'use strict';
  const PI=Math.PI, TAU=2*PI, cache=new WeakMap();
  function materials(T,m){
    if(cache.has(m))return cache.get(m);
    const stone=document.createElement('canvas');stone.width=stone.height=256;
    const ctx=stone.getContext('2d'),img=ctx.createImageData(256,256);
    let seed=38127;
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const value=219+(seed>>>28)+4*Math.cos(x*TAU/53+y*.036)+3*Math.sin(x*TAU/124)*Math.cos(y*TAU/79);
      const o=(y*256+x)*4;img.data[o]=value+3;img.data[o+1]=value;img.data[o+2]=value-4;img.data[o+3]=255;
    }
    ctx.putImageData(img,0,0);
    const mineral=new T.CanvasTexture(stone);mineral.colorSpace=T.SRGBColorSpace;mineral.wrapS=mineral.wrapT=T.RepeatWrapping;
    const surface=new T.MeshLambertMaterial({map:mineral,vertexColors:true,side:T.DoubleSide});
    const cv=document.createElement('canvas');cv.width=256;cv.height=128;
    const g=cv.getContext('2d');
    for(let n=0;n<8;n++){
      const x=n%4*64,y=(n>>2)*64,colors=['#e1aa62','#edbd7e','#c38e5a','#343842','#34343c','#403e43','#35343a','#454048'];
      g.fillStyle=colors[n];g.fillRect(x,y,64,64);g.fillStyle=n<3?'#765339':'#29282d';
      for(const q of [4,17,48,60])g.fillRect(x+q,y,2,64);g.fillRect(x,y+21,64,3);
    }
    const fallback=new T.CanvasTexture(cv);fallback.colorSpace=T.SRGBColorSpace;
    const glass=new T.MeshBasicMaterial({map:fallback,vertexColors:true,side:T.DoubleSide});
    if(global.KGStationGlass)new T.TextureLoader().load(global.KGStationGlass,map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;glass.map=map;glass.needsUpdate=true;fallback.dispose();
    });
    const set={...m,surface,glass};cache.set(m,set);return set;
  }
  // A local face coordinate has its origin at the middle of its chord. Depth is
  // positive out of the building, so projecting pilasters cast a real silhouette.
  function face(ax,az,bx,bz){
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
    return {x:(ax+bx)/2,z:(az+bz)/2,tx:dx/len,tz:dz/len,nx:-dz/len,nz:dx/len,len};
  }
  function p(f,u,y,d){return [f.x+f.tx*u+f.nx*d,y,f.z+f.tz*u+f.nz*d];}
  function q(b,mat,f,u0,u1,y0,y1,d,color,uv){
    b.quad(mat,[...p(f,u0,y0,d),...p(f,u1,y0,d),...p(f,u1,y1,d),...p(f,u0,y1,d)],color,uv);
  }
  function trim(b,mat,f,u,y,w,h,near,far,col){
    const l=u-w/2,r=u+w/2,lo=y-h/2,hi=y+h/2;
    q(b,mat,f,l,r,lo,hi,near,col);
    b.quad(mat,[...p(f,l,lo,far),...p(f,l,lo,near),...p(f,l,hi,near),...p(f,l,hi,far)],col);
    b.quad(mat,[...p(f,r,lo,near),...p(f,r,lo,far),...p(f,r,hi,far),...p(f,r,hi,near)],col);
    b.quad(mat,[...p(f,l,hi,near),...p(f,r,hi,near),...p(f,r,hi,far),...p(f,l,hi,far)],col);
    b.quad(mat,[...p(f,l,lo,far),...p(f,r,lo,far),...p(f,r,lo,near),...p(f,l,lo,near)],col);
  }
  function windowAt(b,m,f,u,y,w,h,cell,tint='#eee4dc',frame='#655950',depth=0){
    const l=u-w/2,r=u+w/2,lo=y-h/2,hi=y+h/2;
    trim(b,m.solid,f,u,y,w+.12,h+.12,.021+depth,-.11+depth,frame);
    const x=(cell%4)/4+.002, v=1-(cell>>2)/2-.004;
    q(b,m.glass,f,l,r,lo,hi,.032+depth,tint,[x,v-.492,x+.246,v-.492,x+.246,v,x,v]);
    trim(b,m.surface,f,u,lo-.045,w+.19,.10,.16+depth,-.05+depth,'#b4a694');
  }
  function radialFace(cx,cz,r,a0,a1){return face(cx+r*Math.cos(a1),cz+r*Math.sin(a1),cx+r*Math.cos(a0),cz+r*Math.sin(a0));}
  function arch(b,m,f,u,y,rx,ry,col,ring,depth=.05){
    // Both the inset and surround follow the curve, including the shadowed soffit.
    for(let j=0;j<9;j++){
      const a=j*PI/9,z=(j+1)*PI/9;
      const mid=p(f,u,y,depth-.04),a1=p(f,u+rx*Math.cos(a),y+ry*Math.sin(a),depth-.04),a2=p(f,u+rx*Math.cos(z),y+ry*Math.sin(z),depth-.04);
      b.quad(m.solid,[...mid,...a1,...a2,...mid],col);
      b.quad(m.surface,[...p(f,u+rx*Math.cos(a),y+ry*Math.sin(a),depth),...p(f,u+(rx+.13)*Math.cos(a),y+(ry+.13)*Math.sin(a),depth),...p(f,u+(rx+.13)*Math.cos(z),y+(ry+.13)*Math.sin(z),depth),...p(f,u+rx*Math.cos(z),y+ry*Math.sin(z),depth)],ring);
    }
  }
  function insuranceBay(b,m,f,seq,attic=true){
    const w=f.len;
    // The four office storeys share continuous, rounded pilasters. Most of the
    // occupied floor is lit; other floors show individual rooms.
    q(b,m.surface,f,-w/2,w/2,.12,16.75,-.10,'#b1a08a');
    const pilaster=-w/2+.14;
    for(let i=0;i<6;i++){
      const a=i*PI/6,c=(i+1)*PI/6;
      const foot=t=>p(f,pilaster+.225*Math.cos(t),.27,.022+.239*Math.sin(t));
      const head=t=>p(f,pilaster+.203*Math.cos(t),14.17,.022+.220*Math.sin(t));
      b.quad(m.surface,[...foot(c),...foot(a),...head(a),...head(c)],'#bdac94');
    }
    for(let j=0;j<4;j++){
      const y=1.89+j*3.48,lit=j===2?seq%6!==3:(Math.abs(seq*7+j*3)%13===2);
      windowAt(b,m,f,.07,y,w-.64,2.38,lit?Math.abs(seq+j)%3:3+Math.abs(seq+j)%3,lit?'#fff5dc':'#c3c0c6');
      if(j>0)trim(b,m.surface,f,.05,y+1.40,w-.48,.15,.035,-.09,'#aa9984');
    }
    trim(b,m.surface,f,-w/2+.12,14.15,.42,.33,.31,.10,'#beae98');
    trim(b,m.surface,f,0,14.38,w+.04,.29,.26,-.12,'#bfb19c');
    trim(b,m.surface,f,0,14.61,w+.06,.13,.35,-.10,'#cfc0aa');
    if(attic)windowAt(b,m,f,0,15.72,w*.48,1.42,6+Math.abs(seq)%2,'#d7c6bb','#847661');
    trim(b,m.surface,f,0,16.73,w+.02,.20,.12,-.12,'#a69a87');
  }
  function insuranceBuilding(b,m,z){
    const cx=-16.01,cz=z,r=7.10,n=16;
    // Actual footprint: rounded junction of the two perpendicular wings, followed by
    // straight runs with the same bay spacing, rather than a detached cylindrical tower.
    b.box(m.surface,cx-7.03,8.35,cz-10.0,14.20,16.70,20+2*(r-.06),'#ad9e89');
    b.box(m.surface,cx+.01,8.35,cz-13.30,2*r-.36,16.7,26.62,'#b3a38f');
    const roadside=face(cx+r-.08,cz,cx+r-.08,cz-27.0);
    for(let i=0;i<8;i++){
      const a=p(roadside,(i/8-.5)*roadside.len,0,0),d=p(roadside,((i+1)/8-.5)*roadside.len,0,0);
      insuranceBay(b,m,face(a[0],a[2],d[0],d[2]),10+i);
    }
    const transverse=face(cx-18.36,cz+r-.065,cx,cz+r-.065);
    for(let i=0;i<6;i++){
      const a=p(transverse,(i/6-.5)*transverse.len,0,0),d=p(transverse,((i+1)/6-.5)*transverse.len,0,0);
      insuranceBay(b,m,face(a[0],a[2],d[0],d[2]),29+i);
    }
    b.ring(m.surface,cx,0,cz,[[r-.28,.12],[r-.28,16.75]],n,'#b4a590');
    for(let i=0;i<n;i++){
      const f=radialFace(cx,cz,r,i*TAU/n,(i+1)*TAU/n);
      if(i<Math.ceil(n/3)||i>n-3)insuranceBay(b,m,f,i);
      else q(b,m.surface,f,-f.len/2,f.len/2,16.70,17.1,-.04,'#baaa93');
      if(i===2)q(b,m.label('23','#304c64','#f0eadc'),f,-f.len/2-.055,-f.len/2+.31,2.52,2.82,.30,'#f1e7d8');
    }
    b.ring(m.surface,cx,0,cz,[[r-.09,16.72],[r+.05,16.85],[r+.06,17.00],[r-.065,17.09],[r-.065,18.75],[r+.04,18.81],[r+.04,18.98]],28,'#b7a78e');
    for(let i=0;i<12;i++){
      const f=radialFace(cx,cz,r-.005,i*TAU/12,(i+1)*TAU/12);
      arch(b,m,f,0,17.59,.48,.48,'#393636','#a9967b',.31);
      trim(b,m.surface,f,0,17.54,1.09,.09,.32,.13,'#a79680');
    }
    // The survey in Moscow Heritage No. 49 gives a 14.2 m span and 5 m rise.
    const cap=[[r-.015,18.98],[r*.975,19.65],[r*.90,20.73],[r*.76,21.78],[r*.57,22.72],[r*.35,23.41],[r*.10,23.88],[.04,23.98]];
    b.ring(m.solid,cx,0,cz,cap,36,'#61615e');
    for(let i=0;i<18;i++)for(let j=1;j<cap.length;j++){
      const a=i*TAU/18, [r0,y0]=cap[j-1],[r1,y1]=cap[j];
      b.beam(m.solid,[cx+r0*Math.cos(a),y0+.02,cz+r0*Math.sin(a)],[cx+r1*Math.cos(a),y1+.02,cz+r1*Math.sin(a)],.035,'#75746d');
    }
  }
  function townhouse(b,m,side,x,z,w,storeys,theme,seed){
    const palette=[['#ac9586','#d0b8a1','#81776e'],['#bdb09b','#dbccb5','#847b70'],['#9b9e99','#c8c9bc','#777d79'],['#b2987d','#d5c1a6','#7f6f60']][theme%4];
    const depth=6.2,h=3.12+storeys*2.88,front=side*x;
    const f=face(front,z+side*-w/2,front,z+side*w/2);
    b.box(m.surface,front+side*depth/2,h/2,z,depth,h,w,palette[0]);
    // Front is just ahead of the solid return, allowing the pilasters, sills and parapet
    // to show in silhouette as the player moves along the square.
    trim(b,m.surface,f,0,1.58,w-.06,3.04,.063,-.045,palette[2]);
    for(let j=0;j<5;j++)trim(b,m.surface,f,0,.37+.54*j,w,.042,.12,.05,palette[1]);
    const windows=Math.round(w/2.54),bay=w/windows;
    for(let k=0;k<windows;k++){
      const u=(k+.5)*bay-w/2,i=seed+k;
      const shop=i%3!==0;windowAt(b,m,f,u,1.58,shop?bay*.74:bay*.53,shop?2.12:2.55,shop&&i%2?i%3:3+i%3,shop?'#d8c6b3':'#9b9596','#675d57',.108);
      for(let j=0;j<storeys;j++){
        const cy=4.46+2.88*j,ww=bay*(theme%2?.54:.49),hh=j===storeys-1?1.54:1.75;
        for(const k of [-1,1])trim(b,m.surface,f,u+k*(ww+.15)/2,cy,.13,hh+.27,.14,.012,palette[1]);
        trim(b,m.surface,f,u,cy+(hh+.13)/2,ww+.27,.14,.14,.018,palette[1]);
        const lit=(i*3+j*5)%9===2||(i+2*j)%12===1;
        windowAt(b,m,f,u,cy,ww,hh,lit?(i+j)%3:3+(i+j)%3,lit?'#ddc6a9':'#ada7a6','#675d57',.045);
        if(j===0&&theme%2===0)arch(b,m,f,u,cy+hh/2+.02,ww*.49,.29,palette[2],palette[1],.17);
      }
      if(k%3===0)trim(b,m.surface,f,u-bay*.44,h*.56,.18,h*.76,.20,.02,palette[1]);
    }
    for(const y of [3.09,h-.4,h-.09])trim(b,m.surface,f,0,y,w+.12,y===h-.4?.18:.12,.26,.02,palette[1]);
    const near=front-side*.21,back=front+side*(depth+.05), ridge=front+side*depth*.63;
    b.quad(m.solid,[near,h+.11,z+w/2,ridge,h+1.46,z+w/2,ridge,h+1.46,z-w/2,near,h+.11,z-w/2],'#66686d');
    b.quad(m.solid,[ridge,h+1.46,z+w/2,back,h+.1,z+w/2,back,h+.1,z-w/2,ridge,h+1.46,z-w/2],'#62636a');
    b.box(m.surface,ridge,h+1.41,z+w*.24,.44,1.52,.62,palette[2]);
    b.box(m.solid,ridge,h+2.17,z+w*.24,.58,.13,.74,'#696967');
  }
  function disk(b,mat,x,y,z,rx,ry,col,n=10){
    for(let i=0;i<n;i++){
      const a=i*TAU/n,c=(i+1)*TAU/n;
      b.quad(mat,[x,y,z,x+rx*Math.cos(a),y+ry*Math.sin(a),z,x+rx*Math.cos(c),y+ry*Math.sin(c),z,x,y,z],col);
    }
  }
  function glow(b,m,x,y,z,w,h,col){
    b.quad(m.glow,[x-w/2,y-h/2,z,x+w/2,y-h/2,z,x+w/2,y+h/2,z,x-w/2,y+h/2,z],col);
  }
  function streetLamp(b,m,x,z,y,side){
    const lampX=x-side*1.65;
    b.ring(m.solid,x,0,z,[[.17,.165],[.16,.33],[.107,.49],[.088,y-.9],[.064,y]],8,'#676767');
    b.beam(m.solid,[x,y-.71,z],[x-side*.29,y-.31,z],.081,'#777675');
    b.beam(m.solid,[x-side*.29,y-.31,z],[lampX,y-.05,z],.070,'#82807b');
    b.box(m.solid,lampX,y-.054,z,.50,.13,.25,'#776f61');
    b.box(m.light,lampX,y-.120,z,.41,.035,.20,'#ffdea4');
    glow(b,m,lampX,y-.10,z+.13,1.38,1.38,'#ffd7a1');
  }
  function lights(b,m,side,x,z,y,overhang,red){
    const a=side*x,head=a-side*overhang;
    b.ring(m.solid,a,0,z,[[.102,.15],[.096,.36],[.065,y+.32]],8,'#757575');
    if(overhang>.3){
      b.beam(m.solid,[a,y-.30,z],[a-side*.47,y+.27,z],.068,'#787979');
      b.beam(m.solid,[a-side*.47,y+.27,z],[head,y+.33,z],.067,'#81807e');
    }
    b.box(m.solid,head,y-.20,z,.44,1.18,.27,'#393d3d');
    for(let k=0;k<3;k++){
      const yy=y+.15-k*.33,active=red?k===0:k===2,col=active?(red?'#ff3e27':'#2ec7a0'):['#513832','#574a32','#344b42'][k];
      disk(b,active?m.light:m.solid,head,yy,z+.142,.139,.138,col);
      b.box(m.solid,head,yy+.138,z+.199,.30,.043,.125,'#393a39');
      if(active)glow(b,m,head,yy,z+.25,1.15,1.15,red?'#ff513c':'#42d39c');
    }
  }
  function roadCenter(at){
    if(at>=415)return 0; // the other end of the underground passage
    const bend=Math.max(0,Math.min(20,at-332));
    return bend*bend*.020+Math.max(0,at-352)*.80;
  }
  function groundPatch(b,mat,s,a,c,left,right,y,col,uv){
    const x0=roadCenter(a),x1=roadCenter(c);
    b.quad(mat,[x0+left,y,s-a,x0+right,y,s-a,x1+right,y,s-c,x1+left,y,s-c],col,uv);
  }
  function roadStrip(b,m,s,a,c){
    for(let d=a;d<c;d+=2){
      const end=Math.min(d+2,c);
      groundPatch(b,m.surface,s,d,end,-7.75,7.75,.213,'#77777a',[0,d/3,5,d/3,5,end/3,0,end/3]);
      for(const side of [-1,1]){
        const inner=side*7.78,outer=side*17.8;
        groundPatch(b,m.tile,s,d,end,Math.min(inner,outer),Math.max(inner,outer),.298,'#ac9f94');
        b.beam(m.surface,[roadCenter(d)+inner,.267,s-d],[roadCenter(end)+inner,.267,s-end],.112,'#c0b3a5');
        if(Math.floor((d-320)/3)%3===0)groundPatch(b,m.solid,s,d,end,side*2.68-.041,side*2.68+.041,.221,'#a79c8d');
      }
    }
  }
  function upperRoad(b,m,s){
    roadStrip(b,m,s,s,s+16);
    if(s===320||s===656)for(let k=-6;k<=6;k++)b.box(m.solid,k*1.10,.221,-11.5,.51,.010,2.72,'#bfb4a1');
    const side=s%32===0?1:-1;
    groundPatch(b,m.sheen,s,s+.35,s+10.5,side*4.8-2.1,side*4.8+2.1,.224,'#c0aaa4');
  }
  function farCar(b,m,group,x,z){
    // Distant traffic is visible above the buried part of the route from the stairs.
    const sedan=global.KGActors.obstacle('car');
    sedan.position.set(x,.216,z);group.add(sedan);
    for(const k of [-1,1]){
      b.quad(m.sheen,[x+k*.67-.30,.227,z+3.45,x+k*.67+.30,.227,z+3.45,x+k*.67+.18,.227,z+2,x+k*.67-.18,.227,z+2],'#a1988f');
    }
  }
  function sidewalkPerson(b,m,x,z,scale,coat,pose,base=.15){
    const at=(dx,dy,dz)=>[x+dx*scale,base+dy*scale,z+dz*scale];
    for(const k of [-1,1]){
      const step=k*(pose%2?.13:.052);
      b.beam(m.solid,at(k*.085,.81,0),at(k*.1,.46,step*.42),.125*scale,'#44444a');
      b.beam(m.solid,at(k*.1,.46,step*.42),at(k*.111,.10,step),.100*scale,'#424347');
      b.box(m.solid,x+k*.11*scale,base+.062*scale,z+(step+.034)*scale,.120*scale,.098*scale,.20*scale,'#363538');
    }
    b.ring(m.solid,x,base,z,[[.15*scale,.64*scale],[.20*scale,.80*scale],[.206*scale,1.21*scale],[.152*scale,1.37*scale]],8,coat);
    b.ring(m.solid,x,base,z,[[.068*scale,1.34*scale],[.116*scale,1.42*scale],[.119*scale,1.56*scale],[.085*scale,1.62*scale]],8,'#ad8b75');
    b.ring(m.solid,x,base,z,[[.121*scale,1.51*scale],[.126*scale,1.59*scale],[.079*scale,1.66*scale],[.011*scale,1.67*scale]],8,pose%2?'#544944':'#393b42');
    for(const k of [-1,1]){
      const hand=pose%3===0&&k>0?at(.17,1.20,.17):at(k*.235,.775,k*.052);
      const elbow=at(k*.240,1.02,0);
      b.beam(m.solid,at(k*.147,1.26,0),elbow,.123*scale,coat);
      b.beam(m.solid,elbow,hand,.103*scale,coat);
      b.box(m.solid,hand[0],hand[1]-.018,hand[2],.062*scale,.085*scale,.062*scale,'#ac8c75');
    }
  }
  function cityTree(b,m,x,z,size,seed){
    const branch=(a,c,r)=>b.beam(m.solid,[x+a[0]*size,.26+a[1]*size,z+a[2]*size],[x+c[0]*size,.26+c[1]*size,z+c[2]*size],r*size,'#57504a');
    branch([0,0,0],[.04,3.92,.1],.22);
    for(let i=0;i<7;i++){
      const a=i*2.40+seed,dx=Math.cos(a),dz=Math.sin(a);
      const end=[dx*(1.16+i%3*.26),3.7+(i%3)*.51,dz*1.37];
      branch([0,2.05+i*.13,0],end,.114-i*.007);
      branch(end,[end[0]+dx*.55,end[1]+.81,end[2]+dz*.62],.061);
      const xx=x+end[0]*size,zz=z+end[2]*size,y=(end[1]+.75)*size+.26,ww=(1.74+.23*(i%3))*size,hh=(1.35+.21*((i+1)%3))*size;
      b.quad(m.leaf,[xx-ww,y-hh,zz+.28,xx+ww,y-hh,zz-.28,xx+ww,y+hh,zz-.28,xx-ww,y+hh,zz+.28],i%2?'#807d66':'#737868');
    }
  }
  function endFacade(b,m,ax,az,bx,bz,h,color,seed){
    const f=face(ax,az,bx,bz),w=f.len,d=5.1;
    const points=[p(f,-w/2,.27,0),p(f,w/2,.27,0),p(f,w/2,h,0),p(f,-w/2,h,0)];
    b.quad(m.surface,points.flat(),color);
    for(const k of [-1,1])b.quad(m.surface,[...p(f,k*w/2,.27,0),...p(f,k*w/2,.27,-d),...p(f,k*w/2,h,-d),...p(f,k*w/2,h,0)],color);
    for(const y of [2.78,h-.29,h-.08])trim(b,m.surface,f,0,y,w+.08,.14,.23,.015,'#b3a699');
    const cols=Math.floor(w/2.5),spacing=w/cols,levels=h>8?3:2;
    for(let i=0;i<cols;i++){
      const u=(i+.5)*spacing-w/2;
      for(let j=0;j<levels;j++){
        const y=j===0?1.50:3.98+(j-1)*2.46;
        const lit=(seed+i*3+j)%7<2 || j===0&&i%3===1;
        windowAt(b,m,f,u,y,spacing*(j===0?.68:.49),j===0?1.78:1.55,lit?(seed+i)%3:3+(i+j)%3,lit?'#e7c79d':'#aaa1a0');
      }
    }
    const a=p(f,-w/2,h+.03,.17),c=p(f,w/2,h+.03,.17),a2=p(f,-w/2,h+1.13,-2.62),c2=p(f,w/2,h+1.13,-2.62);
    b.quad(m.solid,[...a,...c,...c2,...a2],'#5d5c62');
    const stack=p(f,-w*.23,h+1.11,-2.30);b.box(m.solid,stack[0],stack[1],stack[2],.62,.92,.55,'#726963');
  }
  function distantHouse(b,m,side,x,z,w,storeys,theme,seed){
    const col=['#9c8d82','#a69b88','#93968e','#af9782'][theme],front=x*side,h=3*storeys+2.42;
    b.box(m.surface,front+side*2.7,h/2,z,5.4,h,w,col);
    const f=face(front,z-side*w/2,front,z+side*w/2);
    for(let j=0;j<=storeys;j++)for(let i=0;i<6;i++){
      const u=(i-2.5)*w/6,y=1.3+j*2.86,cell=(seed+j+i)%8===0?(seed+i)%3:3+(i+j)%3;
      const tx=(cell%4)/4+.002,ty=1-(cell>>2)/2-.004;
      q(b,m.glass,f,u-.64,u+.64,y-.70,y+.70,.025,'#c4b8aa',[tx,ty-.492,tx+.246,ty-.492,tx+.246,ty,tx,ty]);
    }
    trim(b,m.surface,f,0,h-.09,w+.05,.18,.21,-.03,'#bcb09d');
    b.box(m.solid,front+side*2.7,h+.13,z,5.59,.23,w+.17,'#67676e');
  }
  function avenueBeyond(b,m){
    roadStrip(b,m,352,368,388);
    // At the bend the near end walls, stepped roofline and return wing screen
    // the end of the ground mesh at eye level, even on the descending flight.
    endFacade(b,m,-13.9,-2.4,-5.4,-4.7,8.82,'#a99a88',2);
    endFacade(b,m,-5.48,-4.70,5.75,-10.05,7.12,'#b6a48b',7);
    endFacade(b,m,5.66,-10.04,12.88,-18.80,9.20,'#a48e7c',9);
    cityTree(b,m,-4.26,-1.23,1.10,7);cityTree(b,m,4.22,-7.85,.89,2);
    for(let i=0;i<2;i++){
      const z=-23.7-i*15.1;
      const x=roadCenter(352-z);
      distantHouse(b,m,1,x+15.35,z,16.9,3,(i+1)%4,116+i*6);
      streetLamp(b,m,x+8.78,z+1,7.40,1);
    }
    lights(b,m,1,roadCenter(366)+7.75,-14,4.3,1.20,true);
    streetLamp(b,m,2.31,-8.12,6.4,-1);
  }
  function approachPaving(b,m){
    // The central slabs meet the first tread at floor level; the sidewalk edge
    // rises gently beyond the outside lanes to meet the raised square paving.
    const height=(x,z)=>{
      const shoulder=5+2*Math.min(1,Math.max(0,Math.min(-z,16+z)/2.5));
      return .004+.136*Math.min(1,Math.max(0,(Math.abs(x)-shoulder)/.9));
    };
    const stone=['#abaaab','#a8a6a4','#b1aeaa','#a3a2a3','#b2b0ac','#aaa9a8'];
    const strips=[-25,-7.90,-7,-5.90,-5,5,5.90,7,7.90,25];
    b.quad(m.solid,[-25,-.028,0,25,-.028,0,25,-.028,-16,-25,-.028,-16],'#807c78');
    for(let i=1;i<strips.length;i++){
      const lo=strips[i-1],hi=strips[i];
      for(let row=0;row<16;row++){
        const offset=row%2*.91;
        for(let tile=-15;tile<15;tile++){
          const x1=Math.max(lo,tile*1.82+offset+.009),x2=Math.min(hi,(tile+1)*1.82+offset-.009);
          if(x1>=x2)continue;
          const near=-row-.009,far=-row-.991, col=stone[Math.abs(tile*7+row*3)%stone.length];
          b.quad(m.surface,[x1,height(x1,near),near,x2,height(x2,near),near,x2,height(x2,far),far,x1,height(x1,far),far],col,[x1/2,row/2,x2/2,row/2,x2/2,(row+1)/2,x1/2,(row+1)/2]);
        }
      }
    }
  }
  function approachFrontage(b,m){
    // The limestone bay at the near left of the reference has horizontal
    // mouldings wrapping a curved corner. Its straight wing joins the next block.
    townhouse(b,m,-1,12.55,-8,16,3,1,6);
    const bow=[[-12.52,-8.95],[-11.91,-9.61],[-11.56,-10.65],[-11.48,-12.06],[-11.56,-13.45],[-11.91,-14.53],[-12.52,-15.19]];
    for(let i=1;i<bow.length;i++){
      const f=face(...bow[i-1],...bow[i]);
      q(b,m.surface,f,-f.len/2,f.len/2,.14,8.48,0,'#c2b299');
      for(const y of [.24,.46,2.97,3.10,5.78,8.31,8.51])
        trim(b,m.surface,f,0,y,f.len+.035,y===3.10?.18:.10,.15,-.03,'#d0c3ac');
      for(let j=0;j<3;j++){
        const y=1.65+j*2.71,lit=(i+j)%5===0;
        windowAt(b,m,f,0,y,f.len*.67,j===0?1.84:1.55,lit?1:3+(i+j)%3,lit?'#e7cda5':'#b8b0ad','#776f64',.045);
      }
    }
    townhouse(b,m,1,15.75,-8,16,2,1,22);
    streetLamp(b,m,-8.13,-5.55,6.60,-1);
  }
  function dress({T,b,m,s,group}){
    const mat=materials(T,m);
    if(s===272){approachPaving(b,mat);approachFrontage(b,mat);return;}
    if(s===320){insuranceBuilding(b,mat,-6.8);lights(b,mat,1,7.96,-9.6,4.90,1.45,true);}
    if(s===288){
      townhouse(b,mat,-1,12.55,-4.65,9.2,3,1,11);
      townhouse(b,mat,1,15.75,-8.2,16.35,2,1,27);
      streetLamp(b,mat,8.30,-11.86,7.46,1);
      sidewalkPerson(b,mat,-8.44,-13.02,1.03,'#63544f',1);
      sidewalkPerson(b,mat,9.31,-9.62,1.04,'#545d60',0);
    }else if(s===304){
      townhouse(b,mat,1,15.92,-8.12,15.75,2,0,37);
      streetLamp(b,mat,-7.57,-13.1,6.78,-1);
      lights(b,mat,-1,7.60,-10.0,3.77,.16,true);
      b.quad(mat.tile,[-5.65,.208,0,5.8,.208,0,5.8,.208,-16,-5.65,.208,-16],'#bcb0a0',[-1.2,0,1.2,0,1.2,3.3,-1.2,3.3]);
      sidewalkPerson(b,mat,-4.52,-12.9,1.02,'#625963',4,.208);
      sidewalkPerson(b,mat,-4.05,-13.78,.91,'#82725e',5,.208);
      sidewalkPerson(b,mat,5.96,-11.31,1.01,'#485259',3);
    }else if(s===320||s===336||s===352){
      upperRoad(b,mat,s);
      townhouse(b,mat,1,17.51+roadCenter(s+9),-8.0,15.98,s===336?3:2,s===320?1:s===336?3:2,40+s/16);
      streetLamp(b,mat,roadCenter(s+5)+(s===336?-8.49:8.78),-4.9,7.60,s===336?-1:1);
      if(s===320){
        farCar(b,mat,group,5.31,-13.15);
        sidewalkPerson(b,mat,8.91,-8.8,.96,'#695f55',5,.298);
      }
      if(s===336){
        farCar(b,mat,group,-3.23,-4.4);
        cityTree(b,mat,12.96,-9.60,.91,4);
      }
      if(s===352){townhouse(b,mat,-1,11.1,-9.6,12.65,3,0,56);avenueBeyond(b,mat);}
    }else if(s===640||s===656){
      upperRoad(b,mat,s);
      townhouse(b,mat,-1,15.33,-8.1,15.9,s===640?3:2,s===640?0:1,73+s/16);
      townhouse(b,mat,1,17.63,-8.05,15.95,s===640?2:3,s===640?1:2,71+s/16);
      streetLamp(b,mat,s===640?-8.6:8.4,-5.7,7.28,s===640?-1:1);
    }else if(s===672||s===688){
      townhouse(b,mat,-1,s===672?14.84:13.12,-8.0,15.94,s===672?2:3,s===672?2:3,81+s/16);
      townhouse(b,mat,1,s===672?16.44:13.2,-8.0,15.96,2,s===672?1:0,80+s/16);
      streetLamp(b,mat,s===672?-7.66:8.29,-6.3,7.56,s===672?-1:1);
      if(s===688)lights(b,mat,-1,7.58,-13.82,3.88,.18,false);
    }
  }
  global.KGStationSquare={dress};
})(window);
