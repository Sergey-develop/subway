/* Pokrovka / Potapovsky Lane and the historical entrance at 6/20 Pokrovsky
   Boulevard. Photo credits and the license of the adapted facade map are
   embedded in KGVenuePhotos. The two locations share a compressed game route. */
(function(global){
  'use strict';
  const tau=Math.PI*2, materials=new WeakMap();
  function prepare(c){
    if(materials.has(c.m))return materials.get(c.m);
    const {T,m}=c, image=new T.TextureLoader().load(global.KGVenuePhotos.image);
    image.colorSpace=T.SRGBColorSpace;image.anisotropy=8;
    const photo=new T.MeshLambertMaterial({map:image,side:T.DoubleSide,vertexColors:true});
    function scan(src,repeat=false,options={}){
      const map=new T.TextureLoader().load(src);map.colorSpace=T.SRGBColorSpace;map.anisotropy=6;
      if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
      return new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true,...options});
    }
    const art=global.KGVenuePhotos;
    const result={...m,photo,
      turf:c.turf||scan(art.grass,true),stucco:scan(art.plaster,true),wood:scan(art.bark,true),
      sprig:scan(art.sprig,false,{alphaTest:.40,emissive:'#303527'}),
      glazing:scan(global.KGStationGlass)};
    materials.set(m,result);return result;
  }
  function face(ax,az,bx,bz){
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
    return {ax,az,dx:dx/len,dz:dz/len,nx:-dz/len,nz:dx/len,len};
  }
  function point(f,u,y,out=0){return [f.ax+f.dx*u+f.nx*out,y,f.az+f.dz*u+f.nz*out];}
  function panel(b,mat,f,a,bx,lo,hi,out,color,uv){
    b.quad(mat,[...point(f,a,lo,out),...point(f,bx,lo,out),...point(f,bx,hi,out),...point(f,a,hi,out)],color,uv);
  }
  function ledge(b,m,f,a,bx,y,height,out,back,color){
    panel(b,m.solid,f,a,bx,y,y+height,out,color);
    for(const level of [y,y+height])b.quad(m.solid,[...point(f,a,level,back),...point(f,bx,level,back),...point(f,bx,level,out),...point(f,a,level,out)],color);
    for(const u of [a,bx])b.quad(m.solid,[...point(f,u,y,out),...point(f,u,y,back),...point(f,u,y+height,back),...point(f,u,y+height,out)],color);
  }
  const rows=[[5,204],[254,418],[424,525],[534,725],[735,934],[945,1018]];
  function photos(b,m,f,row,y,h,u0,u1,from=0,to=f.len,tint='#ebe4da'){
    const [top,bottom]=rows[row],v0=1-bottom/1024,v1=1-top/1024;
    panel(b,m.photo,f,from,to,y,y+h,.022,tint,[u0,v0,u1,v0,u1,v1,u0,v1]);
  }
  // The actual facade bands are rectified from oblique photographs. The
  // returns, roofs, mouldings, shop recesses and gutters all have their own depth.
  function wing(c,side,at,near,far,kind,stories=2,variant=0){
    const {b}=c,m=c.mat, z=(near+far)/2,len=near-far, depth=kind==='clubhouse'?6.6:5.8;
    const wall=side*at, back=wall+side*depth;
    const f=side<0?face(wall,near,wall,far):face(wall,far,wall,near);
    const paint=['#d3c3a9','#c9aea2','#c4b598','#d4c7b1','#c4c0af'][variant%5];
    const formal=kind==='clubhouse',h=formal?8.05:kind==='tenement'?3.1+stories*2.88:7.08;
    const base=kind==='tenement'?'#77756d':formal?'#909095':'#a3988b';
    b.box(m.stucco,(wall+back)/2,h/2,z,depth,h,len,paint);
    const end=side<0?face(back,near,wall,near):face(wall,near,back,near);
    const paintSide=formal?'#cfc4b7':paint;
    panel(b,m.stucco,end,0,end.len,.23,h-.14,.012,paintSide,[0,0,end.len/2.1,0,end.len/2.1,h/2.1,0,h/2.1]);
    const style=variant%3;
    if(formal){
      for(const [row,y,hh] of [[5,.15,1.22],[4,1.37,3.54],[3,4.91,3.14]])photos(b,m,f,row,y,hh,.003,.49,0,len,'#f1e7d8');
      for(let k=0;k<4;k++){
        const u=(k+.94)*len/4;
        if(u>len-.15)continue;
        ledge(b,m,f,u-.075,u+.075,1.42,3.42,.09,.015,'#c4b8aa');
        ledge(b,m,f,u-.10,u+.10,4.98,2.88,.075,.015,'#d7cdbf');
      }
    }else{
      const topRow=kind==='tenement'?1:style===0?0:1;
      const storefront=kind==='shops';
      if(storefront){
        const n=Math.max(2,Math.round(len/3.6)),spacing=len/n;
        panel(b,m.solid,f,0,len,.16,3.15,.011,'#a69b88');
        for(let i=0;i<n;i++){
          const a=i*spacing+.34,wide=spacing-.68;
          ledge(b,m,f,a-.09,a+wide+.09,.27,2.43,.05,.01,'#766d60');
          panel(b,m.solid,f,a,a+wide,.34,2.64,.065,i%3===0?'#344247':'#595a55');
          const light=(variant+i)%4===0, cell=light?(i+variant)%3:3+(i+variant)%4;
          const gx=cell%4*.25,gy=Math.floor(cell/4)*.50;
          for(let k=0;k<2;k++){
            const start=a+(k===0?.054:wide*.52),end=a+(k===0?wide*.49:wide-.06);
            panel(b,m.glazing,f,start,end,.40,2.17,.071,light?'#d8c6a9':'#b7bcb8',[gx+.009,1-gy-.485,gx+.24,1-gy-.485,gx+.24,1-gy-.04,gx+.009,1-gy-.04]);
          }
          ledge(b,m,f,a-.045,a+wide+.045,2.17,.055,.091,.045,'#4e4e46');
          ledge(b,m,f,a-.11,a+wide+.11,.20,.095,.15,-.04,'#928b80');
          if(i%3===1)for(let k=0;k<6;k++)panel(b,m.solid,f,a+.115+k*.11,a+.17+k*.11,.48,.78+(k%2)*.14,.074,['#8d7863','#b2a288','#6a6e63'][k%3]);
        }
      }else photos(b,m,f,2,.48,2.56,.026,.970);
      ledge(b,m,f,0,len,.10,.35,.078,.0,base);
      const levels=kind==='tenement'?stories:1,height=(h-3.13)/levels;
      for(let k=0;k<levels;k++){
        const left=topRow===0?.016:.024, right=topRow===0?.966:.973;
        photos(b,m,f,topRow,3.14+k*height,height-.027,left,right,0,len,k%2?'#e4ded2':'#ede7dd');
        ledge(b,m,f,-.02,len+.02,3.08+k*height,.11,.13,0,'#a99d8d');
      }
      if(kind==='tenement')for(let k=0;k<2;k++){
        const fx=1.46+k*(end.len-2.9);
        for(let level=0;level<stories;level++){
          ledge(b,m,end,fx-.47,fx+.47,3.98+level*2.86,1.44,.032,.0,'#84796e');
          const v=(level+k)%2?.68:.39;
          panel(b,m.photo,end,fx-.40,fx+.40,4.05+level*2.86,5.34+level*2.86,.047,'#dad8cd',[.17,v,.22,v,.22,v+.088,.17,v+.088]);
          ledge(b,m,end,fx-.54,fx+.54,3.98+level*2.86,.085,.14,.01,'#b8b4a4');
        }
      }
    }
    if(kind!=='tenement'){
      const u=end.len*.53;
      for(let k=0;k<2;k++){
        const x=u+(k-.5)*2.12, y=4.05;
        ledge(b,m,end,x-.44,x+.44,y,1.51,.045,.0,'#8a8172');
        panel(b,m.glazing,end,x-.37,x+.37,y+.075,y+1.43,.052,'#bdc1bb',[.016,.03,.225,.03,.225,.47,.016,.47]);
        ledge(b,m,end,x-.51,x+.51,y-.07,.095,.135,.02,'#bcafa0');
      }
      const u0=variant%2?.54:3.37;
      ledge(b,m,end,u0,u0+1.21,.16,2.41,.039,0,'#958b7e');
      panel(b,m.stucco,end,u0+.08,u0+1.13,.21,2.47,.051,'#5f605b');
      for(let k=0;k<3;k++)panel(b,m.solid,end,u0+.17,u0+1.04,.37+k*.62,.84+k*.62,.057,'#565851');
      ledge(b,m,end,u0+.93,u0+1.0,1.20,.12,.08,.04,'#b3a995');
      ledge(b,m,end,.0,end.len,.19,.28,.08,0,base);
    }
    for(const ff of [f,end]){
      ledge(b,m,ff,-.02,ff.len+.02,h-.16,.16,.17,-.07,'#b7a99a');
      ledge(b,m,ff,-.035,ff.len+.035,h,.12,.27,-.11,'#d4c8b7');
      ledge(b,m,ff,-.035,ff.len+.04,h+.12,.085,.29,-.10,'#7c7d76');
    }
    const ridge=wall+side*depth*.54;
    b.quad(m.sheet,[wall-side*.23,h+.20,near,wall-side*.23,h+.20,far,ridge,h+1.12,far+.7,ridge,h+1.12,near-.7],'#747a74');
    b.quad(m.sheet,[ridge,h+1.12,near-.7,ridge,h+1.12,far+.7,back,h+.20,far,back,h+.20,near],'#777b72');
    for(let i=1;i<Math.floor(len/1.49);i++){
      const zz=near-i*1.49;b.beam(m.solid,[wall-side*.23,h+.214,zz],[ridge,h+1.13,zz],.025,'#90928a');
    }
    b.ring(m.solid,wall-side*.16,.18,near-.44,[[.064,0],[.064,h-.18]],8,'#92948c');
    b.box(m.solid,ridge,h+1.28,z+(variant%3-1)*2,.41,.88,.62,'#9b8b7d');
  }
  function deck(b,m,x0,x1,z0,z1,y){
    b.quad(m.streetPavers||m.tile,[x0,y,z0,x1,y,z0,x1,y,z1,x0,y,z1],'#d9d4c9',[x0/3,z0/3,x1/3,z0/3,x1/3,z1/3,x0/3,z1/3]);
  }
  function turf(b,m,x,z,w,d,y){
    b.box(m.stucco,x,(y+.14)/2,z,w,y-.14,d,'#a9a08c');
    const x0=x-w/2+.065,x1=x+w/2-.065,z0=z-d/2+.06,z1=z+d/2-.06;
    b.quad(m.turf,[x0,y+.016,z1,x1,y+.016,z1,x1,y+.016,z0,x0,y+.016,z0],'#c7c7a6',[x0/2,z1/2,x1/2,z1/2,x1/2,z0/2,x0/2,z0/2]);
  }
  function sapling(c,x,y,z,size,seed){
    if(c.tree){
      if(y<.2 && Math.abs(x)<8){
        const iron=c.mat.solid;
        c.b.box(iron,x,y+.002,z,1.10,.018,1.10,'#4e4b45');
        for(let i=-4;i<=4;i++){
          const dx=i*.108,hole=Math.abs(i)<2?.17:.012;
          for(const direction of [-1,1]){
            const length=.51-hole;
            c.b.box(iron,x+dx,y+.016,z+direction*(hole+length/2),.034,.012,length,'#77746b');
          }
        }
      }
      c.tree(c.b,c.m,x,y,z,size,seed);
      return;
    }
    const {b}=c,m=c.mat,k=size;
    const trunk='#c6beae',wood='#a9a18f';
    const root=[x,y,z], fork=[x+.14*k,y+2.42*k,z-.08*k];
    b.ring(m.wood,x,y,z,[[.135*k,0],[.089*k,.59*k],[.071*k,1.9*k],[.050*k,2.48*k]],8,trunk);
    for(let i=0;i<14;i++){
      const a=i*2.396+seed, spread=(i===0?.18:.61+((i*3+seed)%9)*.145)*k;
      const mid=[x+Math.sin(a)*spread*.46,y+(2.97+(i%4)*.19)*k,z+Math.cos(a)*spread*.46];
      const tip=[x+Math.sin(a+.09)*spread,y+(3.50+(i%3)*.43)*k,z+Math.cos(a+.09)*spread];
      b.beam(m.wood,i%3?fork:[x,root[1]+1.89*k,z],mid,(.074-(i%3)*.013)*k,wood);
      b.beam(m.wood,mid,tip,.034*k,wood);
      const w=(.88+((i*3+seed)%5)*.12)*k, h=w*(.98+(i%3)*.13);
      for(let n=0;n<3;n++){
        const yaw=a+n*1.571,dx=Math.cos(yaw)*w,dz=Math.sin(yaw)*w,yy=tip[1]+.27*k;
        const shift=.22*k*(n-1), xx=tip[0]+shift*Math.cos(a+.72),zz=tip[2]+shift*Math.sin(a+.72),lift=yy+shift*.9;
        b.quad(m.sprig,[xx-dx,lift-h,zz-dz,xx+dx,lift-h,zz+dz,xx+dx,lift+h,zz+dz,xx-dx,lift+h,zz-dz],i%3?'#c3c4a0':'#ded4ac');
      }
    }
  }
  function ironFence(c,x,zA,zB,y,height,step=.21){
    const {b}=c,m=c.mat,len=zA-zB,col='#535953';
    for(const v of [.17,height-.17])b.box(m.solid,x,y+v,(zA+zB)/2,.05,.042,len,col);
    const count=Math.ceil(len/step);
    for(let i=0;i<=count;i++){
      const p=zA-len*i/count,post=i%(step>.4?3:12)===0,w=post?.078:.030;
      b.box(m.solid,x,y+height*.5,p,w,height,w,post?'#585a51':col);
      if(post)b.ring(m.solid,x,y+height,p,[[.051,0],[.052,.045],[.021,.067],[.001,.089]],6,col);
    }
  }
  function basin(c){
    const {b}=c,m=c.mat,x=-9.45,z=-7.65,y=.69,r=2.28,n=56;
    const pos=(rad,a,h)=>[x+rad*Math.cos(a),y+h,z+rad*Math.sin(a)];
    for(let row=0;row<5;row++)for(let i=0;i<n;i++){
      const a=(i+(row%2)/2)*tau/n,bx=a+tau/n-.007,lo=row*.094,hi=lo+.089;
      const bottom=r-row*.018,top=r-(row+1)*.018;
      b.quad(m.solid,[...pos(bottom,bx,lo),...pos(bottom,a,lo),...pos(top,a,hi),...pos(top,bx,hi)],['#93786b','#a08876','#806e65','#957b6e','#ab8c73'][(i*3+row*7+Math.floor(i/6))%5]);
    }
    b.ring(m.solid,x,y,z,[[r-.023,0],[r-.105,.48]],56,'#5e5853');
    for(let i=0;i<32;i++){
      const a=i*tau/32,zz=(i+1)*tau/32-.006,col=['#c5b9aa','#bdb2a4','#d4c7b4','#bfb4a6'][i%4];
      b.quad(m.solid,[...pos(2.07,a,.54),...pos(2.31,a,.54),...pos(2.31,zz,.54),...pos(2.07,zz,.54)],col);
      b.quad(m.solid,[...pos(2.31,zz,.465),...pos(2.31,a,.465),...pos(2.31,a,.54),...pos(2.31,zz,.54)],col);
    }
    b.ring(m.solid,x,y,z,[[2.07,.444],[0,.444]],40,'#6d6653');
    for(let k=0;k<75;k++){
      const a=k*2.399,r0=2.0*Math.sqrt((k+.22)/75),xx=x+r0*Math.cos(a),zz=z+r0*Math.sin(a), h=.12+(k%4)*.025;
      b.ring(m.solid,xx,y+.444,zz,[[.02,0],[.13,h*.54],[.055,h],[0,h*1.02]],5,['#73805d','#748058','#8b8b5d','#687653'][k%4]);
      if(k%3===0)b.ring(m.solid,xx+.019,y+.434+h,zz,[[.036,0],[.060,.033],[0,.045]],5,['#d5a649','#cc855e','#b99769'][(k/3)%3]);
    }
  }
  function shayba(c){
    const {b,addAt}=c,m=c.mat;
    // The longitudinal pavement stays level; the small park itself is four steps higher.
    b.box(m.solid,-12.32,.42,-8,11.46,.54,15.95,'#938c7d');
    deck(b,m,-18.05,-6.59,.0,-16,.694);
    for(const [z,d] of [[-2.20,4.40],[-13.20,5.60]]){
      turf(b,m,-6.98,z,3.38,d,.695);
      ironFence(c,-5.51,z+d/2-.14,z-d/2+.16,.69,.32,1.2);
    }
    for(let i=0;i<4;i++){
      const x=-5.0-(i+.5)*.395,top=.15+(i+1)*.136;
      b.box(m.solid,x,top/2,-7.38,.402,top,4.82,'#a19e92');
      deck(b,m,x-.196,x+.196,-4.98,-9.78,top+.001);
    }
    // The stone retaining wall stops at the opening for the stairs.
    for(const [z,depth] of [[-2.49,4.92],[-12.90,6.12]])b.box(m.solid,-5.36,.41,z,.13,.54,depth,'#aca494');
    basin(c);
    c.bench(b,m,-11.27,.69,-3.04);c.bench(b,m,-12.1,.69,-11.67);
    c.lamp(b,m,-7.25,.69,-13.75);c.lamp(b,m,-12.74,.69,-2.36);
    sapling(c,-7.23,.71,-2.13,.91,4);sapling(c,-13.91,.7,-13.3,1.12,12);
    const rear=face(-17.15,-3.3,-17.15,-13.0);
    b.box(m.stucco,-18.41,2.43,-8.15,2.6,3.5,9.7,'#d7cdbb');
    for(const [a,lo,hi,w] of [[0,2.16,4.18,2.7],[2.65,2.55,4.59,2.1],[4.72,2.78,4.90,4.97]])ledge(b,m,rear,a,a+w,lo,hi-lo,.035,0,'#d1c9b9');
    ledge(b,m,rear,5.80,7.20,.69,2.17,.066,0,'#5d574b');
    panel(b,m.solid,rear,5.91,7.1,.76,2.69,.079,'#514c42');
    ledge(b,m,rear,0,rear.len,.69,.38,.07,.00,'#8b7f70');
    panel(b,m.stucco,rear,.29,5.32,1.50,2.03,.076,'#c0c3bc');
    panel(b,m.stucco,rear,7.6,9.21,1.42,2.03,.076,'#c0c3bc');
    for(const x of [1.32,3.72])ledge(b,m,rear,x,x+.14,1.10,2.42,.09,.0,'#c9c4b8');
    // Feet are located on the upper pavement; seated characters bend at the hips and knees.
    addAt('stationPhone',-7.9,5.00,-.84,'look',.11,.696);
    addAt('clubber',-8.65,4.54,.48,'look',.24,.696);
    addAt('stationPassenger',-7.66,8.94,-.97,'sit',.03,.79);
    addAt('stationPhone',-9.83,5.42,2.99,'sit',.26,.79);
    addAt('crowdFilm',-7.18,10.05,-1.05,'film',.33,.696);
    addAt('clubber',-12.1,7.14,.93,'look',.59,.696);
    addAt('stationPassenger',-11.19,3.10,-1.55,'sit',.34,.69);
  }
  // The plaque is the supplied photograph. The UV rectangle excludes the wall
  // and foliage, which are separate surfaces in the scene.
  function clubPhotographicPlaque(c) {
    const m=c.mat;
    if(!m.clubPlaque){
      const T=c.T, map=new T.TextureLoader().load('assets/media/e7b555b8a070dffad1e7dd7f.webp');
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=4;
      m.clubPlaque=new T.MeshBasicMaterial({map,side:T.DoubleSide,vertexColors:true});
    }
    return m.clubPlaque;
  }

  function clubExterior(c) {
    if(c.index!==5 && c.index!==8)return;
    const b=c.b, m=c.mat, front=c.index===5;
    const z=c.index*16-(front?88:140);
    // Both facades stand on the external face of the threshold. In particular
    // the interior elevations have their own finish when seen from the room.
    const side=front?1:-1, thick=front?.82:.55;
    const yLintel=front?4.48:4.43, wallWidth=front?17.1:12.9;
    const opening=3.56, crown=front?9.13:6.48, baseColor=front?'#cfbdab':'#b8a593';
    const surface=z+side*thick/2, zRear=z-side*thick/2;
    const f=face(-wallWidth,z+thick/2,wallWidth,z+thick/2);
    const fYard=face(wallWidth,z-thick/2,-wallWidth,z-thick/2);
    const outside=front?f:fYard;

    // End returns give the street a cross-wing instead of a thin arch in space.
    const wingWidth=wallWidth-opening;
    if(!m.clubRender){
      m.clubRender=m.stucco.clone();
      m.clubRender.userData.tileMetres=2.7;
    }
    const render=m.clubRender;
    // Build the masonry around each opening. Glass sits 22 cm behind the
    // elevation, with a projecting sill catching the light below the sash.
    function windowBay(x,bayWidth,wallLow,wallHigh,low,high,wide,cell,above){
      const gap=(bayWidth-wide)/2, margin=(wide+gap)/2;
      for(const sign of [-1,1]){
        b.box(render,x+sign*margin,(wallLow+wallHigh)/2,z,gap,wallHigh-wallLow,thick,baseColor);
      }
      b.box(render,x,(low+wallLow)/2,z,wide,low-wallLow,thick,baseColor);
      b.box(render,x,(high+wallHigh)/2,z,wide,wallHigh-high,thick,baseColor);
      const center=wallWidth+x,level=(low+high)/2, frame=above?'#ada698':'#4a4840';
      const glassZ=surface-.22;
      b.box(m.solid,x,level,glassZ-.055,wide,high-low,.095,'#454640');
      const u=(cell%4)/4+.012,v=cell<4?.525:.025;
      panel(b,m.glazing,outside,center-wide/2+.065,center+wide/2-.065,low+.065,high-.065,-.208,'#c7c9bd',
        [u,v,u+.226,v,u+.226,v+.45,u,v+.45]);
      for(const sign of [-1,1]){
        b.box(m.solid,x+sign*(wide/2-.036),level,glassZ+.025,.072,high-low,.088,frame);
        b.box(m.solid,x+sign*(wide/2+.056),level,surface+.010,.10,high-low+.15,.085,'#dbcebb');
      }
      const transom=high-(high-low)*.26;
      for(const y of [low+.032,transom,high-.029])b.box(m.solid,x,y,glassZ+.028,wide,.06,.10,frame);
      b.box(m.solid,x,(transom+low)/2,glassZ+.028,.056,transom-low,.089,frame);
      b.box(m.solid,x,low-.052,surface+.005,wide+.33,.102,.41,'#b8b09d');
      b.box(m.solid,x,high+.075,surface+.055,wide+.25,.13,.16,'#d7c8b3');
    }
    for(const dir of [-1,1]){
      const x=dir*(opening+wingWidth/2);
      if(front){
        const bay=wingWidth/4,cells=dir<0?[3,0,6,4]:[5,3,1,7];
        for(let i=0;i<4;i++)windowBay(dir*(opening+(i+.5)*bay),bay,0,yLintel,.88,3.54,1.56,cells[i],false);
      }else b.box(render,x,yLintel/2,z,wingWidth,yLintel,thick,baseColor);
      b.box(m.solid,x,.23,surface+side*.025,wingWidth,.46,.085,'#79766d');
      b.box(m.solid,x,.52,surface+side*.042,wingWidth,.09,.11,'#aa9f90');
    }
    const upperBase=front?6.44:crown;
    b.box(render,0,(yLintel+upperBase)/2,z,wallWidth*2,upperBase-yLintel,thick,baseColor);
    if(front){
      const bay=wallWidth*2/10,cells=[5,4,0,3,5,6,4,2,7,5];
      for(let i=0;i<10;i++)windowBay(-wallWidth+(i+.5)*bay,bay,upperBase,crown,6.69,8.64,1.26,cells[i],true);
    }
    b.box(m.solid,0,crown+.04,z,wallWidth*2+.32,.16,thick+.45,'#978f82');
    const depth=front?4.7:2.9;
    for(const dir of [-1,1]){
      b.box(render,dir*(wallWidth-.13),crown/2,z-side*depth/2,.27,crown,depth,baseColor);
    }
    b.box(m.sheet,0,crown+.14,z-side*depth/2,wallWidth*2+.47,.14,depth+.69,'#737771');

    // Door leaves folded into the embrasures; each includes a recessed glazed
    // light, lower kick plate, closer rail and a brushed brass pull.
    for(const dir of [-1,1]){
      const x=dir*(opening+.03), doorZ=surface-side*.80;
      const metal=front?'#343534':'#4a4941';
      b.box(m.solid,x,1.58,doorZ,.09,3.16,1.54,metal);
      const leaf=dir<0?face(x+.051,doorZ+.72,x+.051,doorZ-.72):
        face(x-.051,doorZ-.72,x-.051,doorZ+.72);
      panel(b,m.glazing,leaf,.08,1.36,.74,2.95,.002,'#777c79',
        [.515,.52,.73,.52,.73,.94,.515,.94]);
      panel(b,m.solid,leaf,.05,1.39,.14,.48,.005,'#85827a');
      ledge(b,m,leaf,.20,.235,1.06,.40,.085,.012,'#aa9781');
      for(const h of [.72,2.52])b.box(m.solid,x-dir*.06,h,surface-side*.13,.09,.11,.08,'#a49d90');
      // Narrow recessed jambs read in oblique views when crossing the threshold.
      b.box(m.solid,dir*(opening+.095),yLintel/2,surface,.18,yLintel,.19,'#777065');
      b.box(m.solid,dir*(opening+.27),yLintel/2,surface+side*.025,.18,yLintel,.23,'#d7c7b1');
    }
    b.box(m.solid,0,yLintel+.065,surface,7.37,.13,.22,'#8e8475');

    if(front){
      // Separate belt courses stop at the portal instead of crossing the sign.
      for(const dir of [-1,1]){
        const x=dir<0?0:wallWidth+opening+.40, end=dir<0?wallWidth-opening-.40:wallWidth*2;
        ledge(b,m,outside,x,end,4.15,.12,.16,-.02,'#c7b7a3');
        ledge(b,m,outside,x,end,4.27,.09,.23,-.03,'#e1d4be');
      }
      ledge(b,m,outside,-.04,2*wallWidth+.04,6.13,.14,.17,-.05,'#b3a896');
      ledge(b,m,outside,-.07,2*wallWidth+.07,6.27,.15,.24,-.05,'#d5c7b5');
      ledge(b,m,outside,-.10,2*wallWidth+.10,8.94,.18,.28,-.05,'#cdbfaa');
      // The luminous cabinet is narrow like the reference, with a folded
      // metal lip visible under the sign and short mounting brackets behind.
      const signW=4.88, signH=1.48, signY=5.28;
      for(const x of [-1.76,1.76])b.box(m.solid,x,signY,surface+.085,.14,.64,.19,'#484749');
      b.box(m.solid,0,signY,surface+.22,signW+.06,signH+.07,.18,'#25292b');
      panel(b,clubPhotographicPlaque(c),outside,wallWidth-signW/2,wallWidth+signW/2,
        signY-signH/2,signY+signH/2,.315,'#ffffff',
        [.009,.052,.992,.058,.992,.345,.009,.337]);
      // Blue metal enamel house number, a call box and aged zinc rainwater pipe.
      panel(b,m.label('6/20','#19384c','#eee8da'),outside,wallWidth+4.18,wallWidth+4.83,2.78,3.19,.075,'#e8e4d7');
      b.box(m.solid,4.16,1.44,surface+.09,.15,.27,.11,'#484747');
      b.box(m.light,4.16,1.50,surface+.15,.04,.025,.014,'#dfba8d');
      b.ring(m.solid,-7.12,.13,surface+.12,[[.079,0],[.079,8.77]],10,'#8f9289');
      for(const y of [.94,3.66,6.92])b.ring(m.solid,-7.12,y,surface+.12,[[.086,0],[.086,.060]],10,'#7b8078');
      if(c.tree){
        sapling(c,-7.42,.15,z+3.45,1.23,31);
        sapling(c,8.86,.15,z+1.85,1.03,34);
      }
      if(c.addAt)c.addAt('guard',4.42,6.77,-.80,'look',.16,.025);
      return;
    }
    // Service-yard elevation: a smoother working facade than the entrance.
    for(const dir of [-1,1]){
      const x=dir*6.15, a=wallWidth-x;
      photos(b,m,fYard,1,3.18,2.61,.14,.41,a-2.27,a+2.27,'#cbc1b4');
      const base=dir<0?.64:.84;
      b.box(m.solid,x,1.53,surface+side*.055,1.38,2.86,.13,'#6c685e');
      b.box(m.solid,x,1.44,surface+side*.126,1.20,2.63,.036,'#65695e');
      for(let j=0;j<4;j++)b.box(m.solid,x,base+j*.11,surface+side*.155,.76,.035,.045,'#454940');
    }
    b.box(m.solid,0,5.98,surface+side*.045,wallWidth*2,.13,.21,'#b3a595');
    // Exit lamp faces the runner from the room; light is visible in the jambs.
    const exitFace=face(-1,zRear+.03,1,zRear+.03);
    b.box(m.solid,0,4.72,zRear+.043,1.23,.37,.09,'#43483f');
    panel(b,m.label('ВЫХОД','#24533d','#e4f0dc'),exitFace,.41,1.59,4.57,4.87,.064,'#ffffff');
    for(const dir of [-1,1]){
      b.box(m.solid,dir*4.08,3.05,zRear+.11,.23,.27,.18,'#655f55');
      b.box(m.light,dir*4.08,3.03,zRear+.22,.15,.17,.062,'#f2d6ad');
    }
  }

  const clubRoomMaterials = new WeakMap();
  function clubFinishes(T, base) {
    if (clubRoomMaterials.has(base)) return clubRoomMaterials.get(base);
    // Both floor patterns repeat in physical metres. Grain and wear stay fixed when the course loops.
    let seed = 19371;
    const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
    function map(width, height, paint, repeat = false) {
      const sheet = document.createElement('canvas');
      sheet.width=width; sheet.height=height;
      paint(sheet.getContext('2d'));
      const t = new T.CanvasTexture(sheet);
      t.colorSpace=T.SRGBColorSpace; t.anisotropy=6;
      if (repeat) t.wrapS=t.wrapT=T.RepeatWrapping;
      return t;
    }
    // Photographs are sRGB; measured roughness and OpenGL normals are linear data.
    const assets=global.KGClubSurfaces,loader=new T.TextureLoader();
    const lighting=global.KGClubLighting;
    const rgbe=atob(lighting.rgbe),pixels=new Uint16Array(lighting.width*lighting.height*4);
    for(let i=0;i<rgbe.length;i+=4){
      const factor=Math.pow(2,rgbe.charCodeAt(i+3)-136);
      for(let k=0;k<3;k++)pixels[i+k]=T.DataUtils.toHalfFloat(rgbe.charCodeAt(i+k)*factor);
      pixels[i+3]=0x3c00;
    }
    const environment=new T.DataTexture(pixels,lighting.width,lighting.height,T.RGBAFormat,T.HalfFloatType);
    environment.mapping=T.EquirectangularReflectionMapping;
    environment.colorSpace=T.LinearSRGBColorSpace;
    environment.minFilter=environment.magFilter=T.LinearFilter;
    environment.needsUpdate=true;
    function standard(opts) {
      return new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
        envMap:environment,envMapIntensity:.85,...opts});
    }
    function texture(url,colour){
      const t=loader.load(url);t.anisotropy=6;
      t.wrapS=t.wrapT=T.RepeatWrapping;
      if(colour)t.colorSpace=T.SRGBColorSpace;
      return t;
    }
    function scanned(name,normalStrength,opts={}){
      const src=assets[name];
      const material=standard({map:texture(src.map,true),normalMap:texture(src.normal,false),
        roughnessMap:texture(src.roughness,false),roughness:1,
        normalScale:new T.Vector2(normalStrength,normalStrength),...opts});
      material.name='Club / '+name;
      material.userData.tileMetres=src.metres;
      return material;
    }
    const parquet=scanned('floor',.64,{envMapIntensity:.5}),tile=scanned('tile',.55);
    const wood=scanned('oak',.5,{roughness:.83});
    const walnut=wood;walnut.userData.woodTintLift=.33;
    const hide=scanned('leather',.58,{roughness:.84,envMapIntensity:1.15});
    const masonry=scanned('brick',.82);
    const brass=scanned('metal',.34,{metalness:.68,roughness:.64,envMapIntensity:1.15});
    const enamel=standard({roughness:.33,metalness:.15,envMapIntensity:1.15});
    const mirror=standard({color:0xc9bbab,roughness:.16,metalness:.9,envMapIntensity:1.6});
    const shadow=loader.load(global.KGClubFloorAO);shadow.channel=1;
    for(const surface of [parquet,tile]){
      surface.aoMap=shadow;surface.aoMapIntensity=.98;surface.userData.clubFloor=true;
    }
    const print=map(1024,512,g => {
      for(let i=0;i<4;i++) {
        g.save();g.translate(i*256,0);g.beginPath();g.rect(0,0,256,512);g.clip();
        g.fillStyle=['#e4d7ba','#943f37','#d0cdc1','#292827'][i];g.fillRect(0,0,256,512);
        const ink=['#252c29','#e6ceaa','#353d4c','#e7d6ac'][i];
        g.fillStyle=ink; g.font='bold 17px Arial';g.fillText(i===3?'ПОКРОВСКИЙ БУЛЬВАР':'КЛУБ / МУЗЫКА',17,39);
        g.fillRect(17,54,221,2);g.fillStyle=ink;
        if(i===3) {
          g.font='bold 49px Georgia';g.fillText('У БАРА',15,120);
          const lines=[['Фильтр','250'],['Тоник','300'],['Лимонад','350'],['Морс','250'],['Минеральная','200']];
          lines.forEach(([s,n],j)=>{const y=178+j*54;g.font='23px Georgia';g.fillText(s,17,y);g.fillText(n,193,y);g.fillRect(17,y+14,221,1);});
        }else{
          g.font='bold 51px Georgia';g.fillText(['СДВИГ','РИТМ','СРЕДА'][i],14,126);
          g.save();g.translate(133,271);g.rotate(-.16+i*.18);
          for(let j=0;j<21;j++) {
            g.strokeStyle=ink;g.lineWidth=2+(j%4)*.5;g.beginPath();
            if(i===0)g.ellipse(j*.65,j*.75,18+j*4,88-j*2,-.48,0,Math.PI*2);
            if(i===1){g.moveTo(-145,j*7-76);g.bezierCurveTo(-45,40+j*.8,38,-110+j*2,145,35+j*6);}
            if(i===2){g.moveTo(-110+j*7,-84);g.lineTo(91-j*4,94);g.lineTo(118-j*8,89);}
            g.stroke();
          }g.restore();
          g.fillRect(17,411,222,2);g.font='bold 21px Arial';g.fillText(['ЖИВОЙ ЗВУК','НОЧНОЙ СЕТ','ВИНИЛОВЫЙ ВЕЧЕР'][i],17,448);
          g.font='16px Arial';g.fillText(['ДВЕРИ 20:00','ПОСЛЕ ПОЛУНОЧИ','НАЧАЛО В 21:00'][i],17,475);
        }
        for(let j=0;j<1600;j++){g.fillStyle='rgba(77,69,55,.10)';g.fillRect(random()*256,random()*512,1,random()*3);}
        g.restore();
      }
    });
    const poster=new T.MeshLambertMaterial({map:print,side:T.DoubleSide,vertexColors:true});
    const fade=map(128,128,g=>{
      const spot=g.createRadialGradient(64,64,0,64,64,64);
      spot.addColorStop(0,'rgba(255,255,255,.52)');spot.addColorStop(.38,'rgba(255,255,255,.25)');
      spot.addColorStop(.75,'rgba(255,255,255,.06)');spot.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=spot;g.fillRect(0,0,128,128);
    });
    const wash=new T.MeshBasicMaterial({map:fade,side:T.DoubleSide,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,forceSinglePass:true});
    // Two small cells serve all the lenses, haze ribbons and floor footprints.
    // The upper end of a shaft is denser where it leaves the optics.
    const optics=map(128,64,g=>{
      const pixels=g.createImageData(128,64);
      for(let y=0;y<64;y++)for(let x=0;x<128;x++){
        const u=(x%64+.5)/32-1,v=(y+.5)/64,i=(y*128+x)*4;
        const radial=Math.max(0,1-u*u-(2*v-1)**2);
        const density=x<64?Math.max(0,1-u*u)**2.4*(.30-.16*v):radial**1.65;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=255;
        pixels.data[i+3]=Math.round(255*density);
      }
      g.putImageData(pixels,0,0);
    });
    const strobe=()=>new T.MeshBasicMaterial({map:optics,side:T.DoubleSide,vertexColors:true,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:0,forceSinglePass:true});
    const result={parquet,tile,brass,enamel,poster,wash,walnut,hide,mirror,masonry,
      strobeLeft:strobe(),strobeRight:strobe()};
    result.strobeLeft.name='Club strobe / left';
    result.strobeRight.name='Club strobe / right';
    clubRoomMaterials.set(base,result);return result;
  }

  // William P. Gottlieb, Three Deuces, August 1947. Public domain dedication.
  // Library of Congress, Music Division. https://hdl.loc.gov/loc.music/gottlieb.06851
  const gottliebPrint=new WeakMap();
  function listeningRoomPrint(T,materials) {
    if(!gottliebPrint.has(materials)){
      const map=new T.TextureLoader().load('assets/media/6bc915fa527c69aa9f9be84a.webp');
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      gottliebPrint.set(materials,new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true}));
    }
    return gottliebPrint.get(materials);
  }
  function setClubStrobes(baseMaterials,leftPulse,rightPulse) {
    const prepared=materials.get(baseMaterials);
    const finishes=prepared&&clubRoomMaterials.get(prepared);
    if(!finishes)return;
    finishes.strobeLeft.opacity=leftPulse;
    finishes.strobeRight.opacity=rightPulse;
    finishes.strobeLeft.visible=leftPulse>0;
    finishes.strobeRight.visible=rightPulse>0;
  }
  const strobePositions=[91.6,94.1,99.3,104.7,109.9,114.0,119.4,124.3,129.0,133.6,137.9];
  const beamUV=[.004,.992,.496,.992,.496,.008,.004,.008];
  const lensUV=[.504,.008,.996,.008,.996,.992,.504,.992];
  function clubStrobe(c,f,at,side,ceiling) {
    const {T,b}=c;
    const z=c.index*16-at;
    const material=side<0?f.strobeLeft:f.strobeRight;
    const tint=side<0?'#87caff':'#ffdec6',lens=side<0?'#d9f3ff':'#fff3e1';
    const mouth=new T.Vector3(side*(ceiling<4.7?3.65:4.08),ceiling-.68,z);
    const footprint=new T.Vector3(side*1.90,.016,z+1.95);
    const axis=footprint.clone().sub(mouth).normalize();
    const right=new T.Vector3(axis.z,0,-axis.x).normalize();
    const up=new T.Vector3().crossVectors(axis,right).normalize();
    const point=(centre,u,v,axial=0)=>centre.clone().addScaledVector(right,u).addScaledVector(up,v).addScaledVector(axis,axial);
    const quad=(mat,a,bx,d,e,color,uv)=>b.quad(mat,[...a.toArray(),...bx.toArray(),...d.toArray(),...e.toArray()],color,uv);

    // A clamped U-yoke, short finned barrel and dark bezel keep the instrument
    // recognisable between pulses. The LED cluster faces the same spot as the beam.
    const pivot=point(mouth,0,0,-.19);
    const hanger=pivot.clone();hanger.y=ceiling-.11;
    b.box(c.mat.solid,hanger.x,ceiling-.055,hanger.z,.43,.105,.23,'#35383a');
    for(const dir of [-1,1]){
      b.beam(c.mat.solid,point(hanger,dir*.21,0).toArray(),point(pivot,dir*.21,0).toArray(),.049,'#62666a');
    }
    const barrel=[[-.36,.128],[-.32,.158],[-.19,.162],[-.18,.18],[-.135,.18],[-.124,.159],[-.062,.159],[-.058,.18],[0,.18],[0,.143]];
    const rim=(angle,r,a)=>point(mouth,Math.cos(angle)*r,Math.sin(angle)*r,a);
    for(let i=0;i<8;i++){
      const a=i*tau/8,d=(i+1)*tau/8;
      for(let k=1;k<barrel.length;k++){
        const [back,r0]=barrel[k-1],[front,r1]=barrel[k];
        quad(c.mat.solid,rim(a,r0,back),rim(d,r0,back),rim(d,r1,front),rim(a,r1,front),
          k===3||k===7?'#68696a':i%4===0?'#353b40':'#25292b');
      }
      quad(c.mat.solid,rim(d,.143,-.003),rim(a,.143,-.003),mouth,mouth,'#333d43');
    }
    for(let j=0;j<7;j++){
      const a=j*tau/6,u=j===6?0:.079*Math.cos(a),v=j===6?0:.079*Math.sin(a),r=.043;
      quad(material,point(mouth,u-r,v-r,.002),point(mouth,u+r,v-r,.002),
        point(mouth,u+r,v+r,.002),point(mouth,u-r,v+r,.002),lens,lensUV);
    }
    const halo=.52, x=mouth.x, y=mouth.y;
    b.quad(material,[x-halo,y-halo,z+.09,x+halo,y-halo,z+.09,x+halo,y+halo,z+.09,x-halo,y+halo,z+.09],tint,lensUV);

    // Crossed soft profiles have volume from the three playable lanes. Project
    // the end of each profile onto the floor so it meets the elliptical footprint.
    function floorPoint(u,v) {
      const p=point(footprint,u,v);
      return p.addScaledVector(axis,(footprint.y-p.y)/axis.y);
    }
    const radius=.65;
    for(let i=0;i<3;i++){
      const a=(i+.17)*Math.PI/3,u=Math.cos(a),v=Math.sin(a);
      quad(material,point(mouth,-.131*u,-.131*v,.005),point(mouth,.131*u,.131*v,.005),
        floorPoint(radius*u,radius*v),floorPoint(-radius*u,-radius*v),tint,beamUV);
    }
    const pool=radius*1.38;
    quad(material,floorPoint(-pool,-pool),floorPoint(pool,-pool),floorPoint(pool,pool),floorPoint(-pool,pool),tint,lensUV);
  }
  function clubInterior(c) {
    const {T,b,index,addAt}=c,m=c.mat,s=index*16;
    if(s>=140||s+16<=88)return;
    const f=clubFinishes(T,m), plaster=m.plaster||m.stucco, masonry=f.masonry;
    const z=at=>s-at, hosts=at=>at>=s&&at<s+16;
    const pine=f.walnut;
    function box(mat,x,y,at,w,h,d,color){b.box(mat,x,y,z(at),w,h,d,color);}
    function ring(mat,x,y,at,profile,sides,color){b.ring(mat,x,y,z(at),profile,sides,color);}
    function beam(mat,x1,y1,p1,x2,y2,p2,w,col){b.beam(mat,[x1,y1,z(p1)],[x2,y2,z(p2)],w,col);}
    function floorWash(x,at,r,d,col) {
      b.quad(f.wash,[x-r,.009,z(at-d),x+r,.009,z(at-d),x+r,.009,z(at+d),x-r,.009,z(at+d)],col);
    }
    function poster(x,at,side,kind,w,h,bottom) {
      const wall=face(x,z(at+side*w/2),x,z(at-side*w/2));
      const u=(kind*256+1)/1024,v=(kind*256+255)/1024;
      panel(b,f.poster,wall,0,w,bottom,bottom+h,0,'#ffffff',[u,.004,v,.004,v,.996,u,.996]);
    }
    function framed(x,at,kind,w,h,base) {
      const side=Math.sign(x),edge=.035;
      box(pine,x-side*.05,base+h/2,at,.115,h+edge*2,w+edge*2,'#48392e');
      box(m.solid,x-side*.113,base+h/2,at,.014,h,w,'#ccbda5');
      poster(x-side*.125,at,side,kind,w-.09,h-.09,base+.045);
    }
    function sconce(x,at,height) {
      const side=Math.sign(x),wall=face(x-side*.013,z(at+side*1.25),x-side*.013,z(at-side*1.25));
      panel(b,f.wash,wall,0,2.50,height-.80,height+1.05,0,'#ebb07c');
      box(f.brass,x-side*.07,height-.08,at,.13,.29,.135,'#99764c');
      beam(f.brass,x-side*.13,height-.14,at,x-side*.28,height-.14,at,.045,'#9b7954');
      ring(f.brass,x-side*.28,height-.15,at,[[.09,0],[.09,.075]],12,'#b99364');
      ring(m.light,x-side*.28,height-.085,at,[[.08,0],[.106,.12],[.095,.27],[.066,.3],[0,.3]],16,'#ffe2ac');
    }
    function pipe(x,y,start,end,radius,mat,color) {
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8,d=(i+1)*Math.PI/8;
        const x1=x+radius*Math.cos(a),y1=y+radius*Math.sin(a),x2=x+radius*Math.cos(d),y2=y+radius*Math.sin(d);
        b.quad(mat,[x1,y1,z(start),x2,y2,z(start),x2,y2,z(end),x1,y1,z(end)],color);
      }
    }
    function pendant(x,at,ceiling,y,radius,shade) {
      beam(m.solid,x,ceiling,at,x,y+.31,at,.018,'#292824');
      ring(f.enamel,x,y,at,[[radius,.025],[radius,.08],[radius*.76,.19],[.075,.28],[.046,.34]],20,shade);
      ring(m.light,x,y,at,[[0,.026],[radius*.92,.026]],20,'#ffdb9d');
      ring(m.light,x,y-.02,at,[[0,0],[.055,.03],[.058,.09]],10,'#ffe7b5');
      floorWash(x,at,1.75,2.4,'#af7644');
    }
    function endReturn(at,left,right,y,col) {
      if(right-left>.01)box(plaster,(left+right)/2,y/2,at,right-left,y,.17,col);
    }
    // Side rooms open up independently. Returns and lintels give the rooms depth in the running direction.
    const rooms=[
      {from:88,to:95,l:-4.90,r:5.25,h:4.57,wall:'#a09b89',floor:f.tile},
      {from:95,to:112,l:-6.45,r:7.15,h:4.98,wall:'#afa28c',floor:f.parquet},
      {from:112,to:130,l:-8.05,r:6.25,h:5.30,wall:'#948678',floor:f.parquet},
      {from:130,to:140,l:-5.40,r:5.28,h:4.63,wall:'#a7a394',floor:f.tile}
    ];
    strobePositions.forEach((at,i)=>{
      if(hosts(at))clubStrobe(c,f,at,i%2?1:-1,rooms.find(room=>at>=room.from&&at<room.to).h);
    });
    rooms.forEach((room,i)=>{
      const start=Math.max(room.from,s),end=Math.min(room.to,s+16);
      if(end<=start)return;
      const {l,r,h,wall,floor}=room,mid=(start+end)/2,len=end-start;
      box(floor,(l+r)/2,-.045,mid,r-l+.28,.09,len,i===2?'#bfb3a7':i===1?'#e1cfb9':'#d4d0c4');
      box(plaster,(l+r)/2,h+.09,mid,r-l+.34,.18,len,i===2?'#444342':i===1?'#716451':'#918371');
      for(const x of [l,r]){
        const side=Math.sign(x),mat=(i===2&&x===l)||(i===1&&x===r)?masonry:plaster;
        box(mat,x+side*.095,h/2,mid,.19,h,len,wall);
        box(pine,x-side*.045,.51,mid,.09,1.02,len,i===2?'#42433f':'#556057');
        box(pine,x-side*.085,.12,mid,.13,.24,len,'#373832');
        box(f.brass,x-side*.084,1.04,mid,.086,.055,len,'#a18e6d');
        box(plaster,x-side*.09,h-.14,mid,.19,.16,len,i===2?'#716d64':'#c5b9a2');
      }
      if(i===1||i===2){
        const dx=i===1?r-.62:l+.61;
        pipe(dx,h-.37,start,end,.185,f.enamel,'#818079');
        for(let p=Math.ceil(start/2.5)*2.5;p<end;p+=2.5){
          pipe(dx,h-.37,p-.025,p+.025,.194,m.solid,'#60615e');
          beam(m.solid,dx,h-.37,p,dx,h,p,.027,'#575751');
        }
      }
      if(i&&hosts(room.from)){
        const prev=rooms[i-1];
        endReturn(room.from,Math.min(prev.l,l),Math.max(prev.l,l),Math.max(h,prev.h),wall);
        endReturn(room.from,Math.min(prev.r,r),Math.max(prev.r,r),Math.max(h,prev.h),wall);
        const hi=Math.max(prev.h,h),low=Math.min(prev.h,h);
        box(plaster,(l+r)/2,(hi+low)/2,room.from,r-l+.28,hi-low+.07,.20,wall);
      }
    });

    // At the openings the ribs and reveals are deeper than the plaster trim on the walls.
    // The soffit over the runner is clear to 4.26 m; the lower side vaults belong to the booths.
    for(const pos of [95.15,112.3,130.3])if(hosts(pos)){
      box(pine,0,4.46,pos,10.48,.37,.48,'#49362c');
      box(pine,0,4.279,pos,10.48,.035,.51,'#826249');
      for(const side of [-1,1]){
        const x=side*4.77;
        box(pine,x,2.1,pos,.37,4.20,.50,'#48382e');
        box(pine,x,1.05,pos,.43,2.09,.55,'#664c3d');
        for(const y of [.13,1.99,3.98,4.15]){
          box(pine,x,y,pos,.50,.078,.60,'#86694c');
        }
        beam(pine,side*4.59,3.73,pos,side*4.03,4.29,pos,.18,'#614a36');
      }
    }
    // Old prints, a silvered wall mirror and shaded lamps above the wall benches.
    for(const [x,at,kind,w,h,base] of [[-6.45,97.6,0,1.04,1.48,1.37],[-6.45,98.82,2,.82,1.22,1.46],
      [-6.45,107.7,1,1.13,1.49,1.36],[-6.45,109.0,0,.93,1.21,1.5],[6.25,115.5,2,.91,1.33,1.51],
      [6.25,116.7,1,1.05,1.54,1.39],[6.25,124.3,0,1.16,1.51,1.40],[6.25,125.7,2,.90,1.29,1.49],
      [-5.4,136.2,0,.71,1.05,1.51]])if(hosts(at))framed(x,at,kind,w,h,base);
    for(const [x,at] of [[-6.45,96.4],[-6.45,104.7],[-6.45,110.8],[6.25,113.8],[6.25,121.8],[6.25,128.8]])if(hosts(at))sconce(x,at,2.32);
    for(const [x,at,w,h] of [[-6.45,102.2,3.05,1.39],[6.25,119.54,2.88,1.42]])if(hosts(at)){
      const side=Math.sign(x);
      box(pine,x-side*.06,2.22,at,.14,h+.14,w+.14,'#483931');
      box(f.mirror,x-side*.14,2.22,at,.032,h,w,'#eee4c9');
      for(const q of [-1,1])box(f.brass,x-side*.163,2.22,at+q*w/6,.017,h,.022,'#b8a47f');
    }
    if(hosts(94.0)){
      // Drawn wool curtains bunch at a waist-high tie. Their free hems widen just above the floor.
      for(const side of [-1,1]){
        const edge=side<0?-4.87:5.22,dir=-side;
        const ys=[.06,.32,1.20,1.53,2.14,3.14,4.27],width=[.90,.89,.67,.40,.73,1.02,1.23];
        const verts=(j,t)=>[edge+dir*width[j]*t,ys[j],z(94.0)+.10*Math.sin(t*46+ys[j]*.4)+.034*Math.cos(t*16)];
        for(let k=0;k<34;k++){
          const a=k/34,d=(k+1)/34,n=Math.round(71+18*Math.sin(a*46+.72));
          const col='#'+n.toString(16).padStart(2,'0')+'3038';
          for(let j=1;j<ys.length;j++)b.quad(m.solid,[...verts(j-1,a),...verts(j-1,d),...verts(j,d),...verts(j,a)],col);
        }
        beam(f.brass,edge,1.55,93.89,edge+dir*.39,1.53,93.87,.041,'#a18c64');
      }
      beam(f.brass,-4.88,4.33,94,5.22,4.33,94,.065,'#786952');
    }

    // Cloakroom hatch with a brass rail, numbered hooks and a few hanging coats.
    if(hosts(92)) {
      box(pine,4.52,.51,92.2,1.05,1.02,3.8,'#605043');
      box(f.enamel,4.47,1.055,92.2,1.17,.085,3.95,'#98836b');
      beam(f.brass,4.94,1.95,90.72,4.94,1.95,93.93,.035,'#c0a57b');
      for(let i=0;i<5;i++){
        const at=91.06+.41*i;
        box(plaster,4.96,1.36,at,.16,.89,.28,['#403f40','#6d6154','#4e5961'][i%3]);
        beam(f.brass,4.96,1.83,at-.14,4.96,1.96,at,.018,'#b3a68a');
      }
      poster(-4.88,90.1,-1,0,.62,1.02,1.25);
      poster(-4.88,90.85,-1,1,.70,1.10,1.22);
      poster(-4.88,91.68,-1,2,.63,.94,1.31);
      addAt('stationPassenger',-3.98,93.3-s,-.7,'look',.16,.01);
      pendant(4.21,92,4.54,2.9,.26,'#40544c');
    }
    // The photographed labels fit the curvature of each glass body. One atlas and
    // one material cover all shelves and foreground bottles, including their necks.
    // Wilfredor, São Paulo, 2016, CC0. Individual bottles cropped from:
    // https://commons.wikimedia.org/wiki/File:Bottles_of_cacha%C3%A7a_and_spirits_on_the_shelves_of_a_bar,_S%C3%A3o_Paulo.jpg
    function liquor(x,y,at,i,h,heading=0) {
      if(!f.spirits) {
        const map=new T.TextureLoader().load('assets/media/9ac7accea6d2ad265a73ec81.webp');
        map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
        f.spirits=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.36,metalness:.015});
      }
      const aspect=[0.2865, 0.2938, 0.2743, 0.2697, 0.2866, 0.2841, 0.2616, 0.2384, 0.2047, 0.2422, 0.2733, 0.2384, 0.3005, 0.2541, 0.2179, 0.1804][i],rad=h*aspect*.5;
      const square=[2,3,7,10].includes(i),shoulder=square?.64:.63,neck=square?.705:.77;
      const form=[[0,.84],[.03,.96],[shoulder,.96],[neck,.58],[.82,.31],[.92,.31],[.935,.37],[.993,.37],[1,.31]];
      const seg=10,cos=Math.cos,sin=Math.sin,ct=cos(heading),st=sin(heading);
      function point(t,R,Y) {
        const vx=sin(t),vz=cos(t);
        const squircle=n=>square?Math.sign(n)*Math.sqrt(Math.abs(n)):n;
        const xx=squircle(vx),zz=squircle(vz);
        return [x+rad*R*(xx*ct+zz*st),y+h*Y,z(at)+rad*R*(zz*ct-xx*st)];
      }
      function uv(t,R,Y) {
        const u=(i%8+.5+.45*R*sin(t))/8;
        const v=1-(Math.floor(i/8)+.997-.994*Y)/2;
        return [u,v];
      }
      for(let k=1;k<form.length;k++) {
        const [y0,r0]=form[k-1],[y1,r1]=form[k];
        for(let j=0;j<seg;j++){
          const a=j*2*Math.PI/seg,d=(j+1)*2*Math.PI/seg;
          b.quad(f.spirits,[...point(a,r0,y0),...point(d,r0,y0),...point(d,r1,y1),...point(a,r1,y1)],
            '#fff7ed',[...uv(a,r0,y0),...uv(d,r0,y0),...uv(d,r1,y1),...uv(a,r1,y1)]);
        }
      }
    }
    function goblet(x,y,at) {
      ring(f.enamel,x,y,at,[[.032,0],[.041,.008],[.011,.016],[.011,.083],[.028,.095],[.052,.128],[.055,.186],[.05,.186]],
        14,'#afb6a9');
    }
    // A public return faces the foyer; the opening behind the other end serves staff.
    if(hosts(103.8)) {
      const bronze='#b99462',bronzeLight='#d3b88a',iron='#363b38';
      function worktop(x,y,at,w,d) {
        box(pine,x,y-.046,at,w-.045,.105,d-.045,'#473728');
        box(pine,x,y+.015,at,w,.066,d,'#e1c49e');
      }
      // Finished timber faces and a recessed black kickboard leave a shadow at the floor.
      box(m.solid,4.82,.102,102.7,.78,.20,9.82,iron);
      box(pine,4.83,.613,102.7,.91,.94,9.98,'#aa8a6e');
      box(pine,5.79,.613,97.98,2.77,.94,.55,'#ac8c71');
      box(m.solid,5.83,.102,98.00,2.55,.20,.43,iron);
      worktop(4.79,1.083,102.69,1.14,10.17);
      worktop(6.145,1.083,97.958,1.57,.707);
      for(const at of [98.26,100.10,102.31,104.67,107.2])box(pine,4.353,.65,at,.072,.77,.07,'#bba38a');
      box(pine,4.345,.957,102.73,.085,.075,9.93,'#c7aa83');
      box(pine,4.359,.277,102.74,.06,.085,9.93,'#a9967c');
      for(const x of [4.57,5.53,6.51])box(pine,x,.63,97.685,.044,.76,.048,'#bba78e');
      // Foot rail on the guest side and a rounded edge to the portion facing the entrance.
      beam(f.brass,4.11,.255,98.0,4.11,.255,107.45,.053,bronze);
      beam(f.brass,4.42,.25,97.52,6.92,.25,97.52,.052,bronze);
      for(const pos of [98.52,101.40,104.35,107.02])beam(f.brass,4.11,.255,pos,4.4,.235,pos,.038,bronzeLight);
      // Two built-in cabinets, one across the end of the bar. From the entrance
      // the end cabinet presents its bottles face-on and the longer one recedes.
      function crossCabinet() {
        const cx=5.64,at=109.6,w=2.75;
        box(pine,cx,1.67,at,w,3.34,.40,'#8e7962');
        box(f.mirror,cx,2.11,at-.22,w-.16,2.10,.024,'#b6b3a5');
        box(pine,cx,3.35,at-.02,w+.18,.115,.61,'#b39a79');
        for(const x of [4.28,7.00])box(pine,x,2.11,at-.165,.095,2.42,.44,'#91785e');
        // Actual bottle widths and spacings. Open gaps reveal the mirror and rear stock.
        const rows=[
          {y:1.04,stock:[1,6,9,10,14,0,3,8,7,2,12],shift:.10},
          {y:1.65,stock:[4,0,13,9,1,2,6,10,11,15,12,8,3],shift:.03},
          {y:2.27,stock:[2,12,6,0,11,8,7,9,3,4],shift:.25}
        ];
        for(const [rowIndex,row] of rows.entries()){
          box(pine,cx,row.y,at-.155,w-.075,.073,.58,'#b29a79');
          box(f.brass,cx,row.y+.012,at-.451,w-.075,.033,.021,bronze);
          box(m.light,cx,row.y+.057,at-.192,w-.22,.026,.025,'#f1bc72');
          let xx=4.49+row.shift;
          row.stock.forEach((v,k)=>{
            const back=k%5===3?.085:0,turn=(k%4-1.6)*.148,H=.28+(v%5)*.021;
            liquor(xx,row.y+.041,at-.33+back,v,H,turn);
            xx+=(k%4===2?.23:.153)+rowIndex*.013;
          });
        }
        // The down-light is shielded from guest eyes by the cabinet cornice.
        box(m.light,cx,3.22,at-.30,w-.15,.025,.17,'#ffd7a3');
        floorWash(cx,at-.48,1.60,1.25,'#b57e44');
      }
      crossCabinet();
      const sideBack=7.035;
      box(pine,sideBack,1.01,103.37,.34,1.98,7.95,'#776e5c');
      for(const [pos,w] of [[100.36,2.44],[103.2,2.56],[106.20,2.67]]){
        box(f.mirror,7.025,2.10,pos,.052,2.02,w-.10,'#9b9e8d');
        for(const y of [1.32,2.00,2.63]){
          box(pine,6.815,y,pos,.47,.060,w,'#a18c75');
          box(m.light,6.626,y-.042,pos,.03,.021,w-.14,'#ecb175');
        }
      }
      const bays=[
        [100.36,1.35,[2,14,5,0,8,4,7]],[103.2,1.35,[11,13,0,3,6,7,14,8]],
        [106.20,2.03,[10,6,1,14,9,15,4,3]],[100.36,2.03,[1,5,4,11,13,0]],
        [103.2,2.66,[2,3,7,13,4,10,12]],[106.20,2.66,[7,9,0,2,4,6]]
      ];
      for(const [pos,y,stock] of bays)stock.forEach((v,k)=>{
        const at=pos-.89+k*.243+(k%4===1?.06:0);
        liquor(6.80+(k%3)*.035,y,at,v,.28+.018*(v%5),-1.3+(k%3-.8)*.21);
      });
      for(const at of [102.75,102.915,103.08,103.245,103.48,103.645,103.9,104.065])goblet(6.73,2.03,at);
      // Refrigerated drinks cabinet with a glazed door and perforated compressor grille.
      const coolerX=6.47,cp=99.38,door=cp-.414;
      box(f.enamel,coolerX,.64,cp,.91,1.23,.78,'#424e4a');
      box(m.solid,coolerX,.70,door+.003,.77,.86,.025,'#303a37');
      for(const y of [.309,.652,.995]){
        box(f.brass,coolerX,y,door-.009,.70,.019,.016,'#b4b1a2');
        if(y<.90)for(let k=0;k<5;k++)liquor(6.205+k*.128,y+.01,door-.019,(k+(y<.5?11:3))%16,.278);
      }
      for(const x of [6.05,6.89])box(f.enamel,x,.69,door-.054,.055,.88,.065,iron);
      box(f.enamel,6.825,.69,door-.091,.022,.29,.027,'#c0b9a6');
      for(let k=0;k<5;k++)box(m.solid,coolerX,.11+k*.024,door-.031,.66,.012,.014,'#282e2a');
      // Work side: stainless splashback, basin, gooseneck tap and drying rack.
      box(f.brass,6.78,.913,105.0,.62,.067,2.02,'#8f9289');
      box(m.solid,6.73,.95,104.71,.42,.015,.58,'#3b4341');
      beam(f.brass,6.86,.94,104.71,6.86,1.23,104.71,.033,'#b9b9aa');
      beam(f.brass,6.86,1.23,104.71,6.70,1.25,104.71,.032,'#c6c7bb');
      beam(f.brass,6.70,1.25,104.71,6.68,1.17,104.71,.031,'#b7b9b0');
      // A brass bridge carries the draught taps; the drip tray is set into its own rubber mat.
      const top=1.135;
      box(m.solid,4.68,top,100.05,.405,.016,.92,'#373833');
      box(f.brass,4.67,top+.012,100.05,.365,.015,.78,'#b1aa91');
      for(let k=0;k<14;k++)box(m.solid,4.68,top+.022,99.70+k*.053,.29,.008,.015,'#41433b');
      for(const end of [99.67,100.4])beam(f.brass,4.86,top,end,4.86,top+.43,end,.07,bronzeLight);
      beam(f.brass,4.86,top+.42,99.64,4.86,top+.42,100.43,.082,bronze);
      for(const [i,at] of [99.82,100.04,100.27].entries()){
        beam(f.brass,4.84,top+.41,at,4.68,top+.36,at,.051,bronzeLight);
        beam(f.enamel,4.75,top+.40,at,4.78,top+.56,at,.038,['#332d29','#767764','#b18f6d'][i]);
        beam(f.brass,4.68,top+.36,at,4.68,top+.28,at,.032,bronzeLight);
      }
      // Service at the pass: Boston shaker, jiggers, citrus board, terminal and a brass lamp.
      box(m.solid,4.80,top,103.28,.47,.018,.81,'#363e38');
      ring(f.brass,4.79,top+.02,103.27,[[.048,0],[.054,.02],[.078,.19],[.068,.217],[.055,.221]],16,'#a2a699');
      ring(f.brass,4.75,top+.02,103.49,[[.040,0],[.017,.047],[.048,.108],[.042,.109]],14,'#b3a983');
      box(pine,5.21,top,102.69,.29,.025,.45,'#c8af85');
      for(const [dx,dp,r] of [[0,0,.043],[.058,.064,.035],[-.046,.102,.041]]){
        ring(f.enamel,5.20+dx,top+.014,102.62+dp,[[r*.75,.003],[r,.018],[r*.67,.038],[0,.041]],12,'#8d994a');
      }
      box(m.solid,5.79,top+.034,97.93,.285,.068,.20,'#363b39');
      box(f.enamel,5.79,top+.112,97.95,.238,.115,.045,'#414b47');
      box(f.brass,6.41,top+.012,97.98,.24,.029,.25,bronze);
      beam(f.brass,6.41,top,97.98,6.41,top+.42,97.98,.026,bronzeLight);
      ring(f.enamel,6.41,top+.36,97.98,[[.202,0],[.185,.071],[.094,.20],[.070,.21]],16,'#52695a');
      ring(m.light,6.41,top+.34,97.98,[[0,.013],[.189,.013]],16,'#ffe7b5');
      // The glass rack is a real fixture: slotted rails, upside-down bowls, stems and feet.
      for(const x of [4.72,5.30])for(const pos of [101.9,104.58]){
        beam(f.brass,x,4.93,pos,x,2.71,pos,.024,'#8c826c');
      }
      for(const x of [4.70,5.02,5.34])beam(f.brass,x,2.71,101.79,x,2.71,104.72,.035,bronzeLight);
      for(const pos of [101.87,104.68])beam(f.brass,4.65,2.71,pos,5.39,2.71,pos,.045,bronze);
      for(const [x,pos] of [[4.83,102.10],[4.83,102.30],[4.83,102.50],[4.83,102.74],[4.83,103.03],
        [5.16,102.24],[5.16,102.46],[5.16,103.44],[5.16,103.65],[5.16,103.87],[5.16,104.09]]){
        ring(f.enamel,x,2.47,pos,[[.056,.002],[.057,.059],[.042,.096],[.010,.136],[.009,.210],[.047,.22]],12,'#c0c3b4');
      }
      for(const [x,pos] of [[4.57,99.11],[4.58,103.81],[4.50,105.75],[5.60,97.86]])goblet(x,top+.018,pos);
      for(const [i,pos] of [99.04,101.47,104.79,106.24].entries()){
        const x=i===1?3.81:3.93;
        ring(f.brass,x,0,pos,[[.23,.01],[.212,.032],[.095,.063],[.053,.118],[.045,.665],[.135,.725]],16,'#6f7366');
        ring(f.hide,x,.705,pos,[[.178,0],[.226,.016],[.242,.062],[.227,.113],[.173,.129],[0,.132]],18,'#94584b');
      }
      for(const [pos,height] of [[98.23,2.48],[106.64,2.66]])pendant(4.88,pos,4.95,height,.29,'#53604c');
      poster(7.11,107.95,1,3,.75,1.14,1.53);
      addAt('barista',5.81,102.93-s,1.35,'barService',.14,.005);
      addAt('stationPassenger',3.76,102.54-s,-1.13,'look',.28,.005);
      addAt('shopper',5.88,96.95-s,-2.61,'look',.47,.005);
    }

    // Padded backs and seats have rounded hems and a small channel between sections.
    function cushion(x,y,at,w,h,d,color) {
      const signed=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p);
      function point(theta,phi) {
        return [x+w*.5*signed(Math.cos(theta),.44)*signed(Math.cos(phi),.42),
          y+h*.5*signed(Math.sin(theta),.44),z(at)+d*.5*signed(Math.cos(theta),.44)*signed(Math.sin(phi),.42)];
      }
      for(let i=0;i<6;i++)for(let j=0;j<16;j++){
        const a=-Math.PI/2+i*Math.PI/6,aa=a+Math.PI/6,p=j*Math.PI/8,pp=p+Math.PI/8;
        b.quad(f.hide,[...point(a,p),...point(aa,p),...point(aa,pp),...point(a,pp)],color);
      }
    }
    // Facing seats and high side screens make small pockets beside the circulation space.
    function boothBench(x,at,direction,width){
      box(pine,x,.20,at,width,.32,.61,'#50372b');
      box(pine,x,.74,at-.33*direction,width+.07,.99,.14,'#5d4031');
      const split=width/2;
      for(const q of [-1,1]){
        cushion(x+q*split*.5,.414,at+.025*direction,split-.018,.17,.67,'#9b6150');
        cushion(x+q*split*.5,.824,at-.267*direction,split-.014,.66,.18,'#986452');
        for(const h of [.73,.91]){
          box(f.brass,x+q*split*.5,h,at-.178*direction,.022,.021,.014,'#604335');
        }
      }
      box(pine,x,1.25,at-.33*direction,width+.10,.062,.17,'#87674e');
    }
    function cafeTable(x,pos,w,d){
      for(const q of [-1,1]){
        const tx=x+q*w*.30;
        ring(f.enamel,tx,.015,pos,[[.19,0],[.19,.025],[.088,.065],[.046,.10],[.046,.67]],16,'#48433a');
      }
      box(pine,x,.723,pos,w,.075,d,'#ab8563');
      box(f.brass,x,.689,pos,w+.008,.017,d+.006,'#9b7856');
      for(const j of [-1,1]){
        const gx=x+j*w*.29,gp=pos+j*d*.17;
        box(m.solid,gx,.765,gp,.13,.005,.13,'#c9bb9e');
        ring(f.enamel,gx,.77,gp,[[.043,0],[.046,.018],[.038,.059],[.050,.091],[.048,.13],[.040,.13]],12,'#918071');
      }
      const lx=x+.16,lp=pos-.05;
      ring(f.brass,lx,.76,lp,[[.085,0],[.079,.023],[.023,.041],[.018,.235],[.085,.25]],16,'#ba9b69');
      ring(m.light,lx,1.005,lp,[[.105,0],[.119,.022],[.093,.092],[.047,.139],[0,.144]],20,'#ffe0ab');
      ring(f.enamel,lx,1.015,lp,[[.125,0],[.126,.015],[.104,.094],[.051,.15],[0,.153]],20,'#52695b');
    }
    function photoScreen(pos){
      const x=-5.18,front=z(pos)+.11;
      box(pine,x,1.32,pos,2.44,2.64,.18,'#6c503c');
      box(pine,x,2.66,pos,2.50,.071,.23,'#9c7951');
      box(m.solid,x,1.79,pos-.109,1.57,1.25,.04,'#3a342c');
      box(m.solid,x,1.79,pos-.133,1.47,1.14,.017,'#d4c8ae');
      b.quad(listeningRoomPrint(T,m),[x-.64,1.32,front+.037,x+.64,1.32,front+.037,x+.64,2.28,front+.037,x-.64,2.28,front+.037],'#efeada');
      for(const gx of [x-.41,x+.41]){
        beam(f.brass,gx,2.47,pos-.13,gx,2.57,pos-.29,.028,'#b59a6b');
      }
      box(f.brass,x,2.58,pos-.30,1.03,.08,.105,'#b5996a');
      box(m.light,x,2.535,pos-.30,.89,.013,.067,'#ffdea4');
    }
    function diningBay(x,pos,kind){
      const w=kind===1?1.93:1.75;
      boothBench(x,pos-.93,1,w);boothBench(x,pos+.93,-1,w);
      cafeTable(x,pos,w-.37,.69);
      pendant(x,pos,x<0?4.95:5.25,2.05,.23,kind===1?'#6a5441':'#4e5e50');
      if(kind!==2){
        // The seating rig bends its knees at 48 cm; these seats compress at about 47 cm.
        addAt(kind===1?'stationPhone':'stationPassenger',x-.19,pos-.97-s,-.12,'sit',.24,.088);
        addAt('stationPassenger',x+.31,pos+.94-s,Math.PI-.17,'sit',.42,.084);
      }
    }
    if(hosts(100.65))diningBay(-5.12,100.65,0);
    if(hosts(106.96))diningBay(-5.18,106.96,2);
    if(hosts(109.1))photoScreen(109.1);
    function cone(x,y,at,r) {
      const zz=z(at);
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8,d=(i+1)*Math.PI/8,cs=Math.cos,sn=Math.sin;
        b.quad(f.enamel,[x+r*cs(a),y+r*sn(a),zz,x+r*cs(d),y+r*sn(d),zz,
          x+r*.81*cs(d),y+r*.81*sn(d),zz+.009,x+r*.81*cs(a),y+r*.81*sn(a),zz+.009],'#555553');
        b.quad(m.solid,[x+r*.82*cs(a),y+r*.82*sn(a),zz+.009,x+r*.82*cs(d),y+r*.82*sn(d),zz+.009,x,y,zz-.025,x,y,zz-.025],'#292b2c');
      }
    }
    // The booth stands across the end of the left alcove, visible head-on from the entrance.
    if(hosts(123)){
      box(pine,-5.70,.17,123.3,4.25,.34,6.45,'#4a403a');
      box(m.solid,-5.70,.34,123.3,4.27,.045,6.48,'#5d5148');
      for(let i=0;i<46;i++){
        const x=-7.90+i*.096,tone=Math.round(84+24*Math.sin(i*1.67));
        const col='#'+tone.toString(16).padStart(2,'0')+'383d';
        box(plaster,x,2.54,126.38+.084*Math.sin(i*1.67),.112,4.38,.096,col);
      }
      const stageLeft=-7.70,stageRight=-3.76;
      for(const x of [stageLeft,stageRight]){
        box(pine,x,2.38,125.90,.23,4.12,.33,'#564135');
        box(f.brass,x,1.95,125.71,.053,3.04,.034,'#9c794e');
      }
      box(pine,-5.73,4.42,125.90,4.21,.26,.33,'#664b3b');
      // Stage apron, recessed footlights and a wired monitor in front of the booth.
      box(pine,-5.70,.215,120.056,4.26,.235,.102,'#75533c');
      for(const x of [-7.16,-5.74,-4.31]){
        box(m.solid,x,.23,119.993,.29,.092,.032,'#372e26');
        box(m.light,x,.237,119.975,.218,.019,.011,'#e1a468');
      }
      box(m.solid,-7.14,.514,120.64,.61,.255,.39,'#2c3030');
      const grille=[-7.45,.65,z(120.80),-6.83,.65,z(120.80),-6.83,.53,z(120.42),-7.45,.53,z(120.42)];
      b.quad(f.enamel,grille,'#454746');
      for(let j=0;j<10;j++)beam(m.solid,-7.41+j*.060,.659,120.79,-7.41+j*.060,.537,120.427,.012,'#282b2b');
      const mx=-6.66,mp=121.55;
      for(let k=0;k<3;k++){
        const a=k*Math.PI*2/3;beam(m.solid,mx,.444,mp,mx+.29*Math.cos(a),.37,mp+.29*Math.sin(a),.022,'#3b3e40');
      }
      beam(f.enamel,mx,.414,mp,mx,1.64,mp,.026,'#676760');
      beam(f.enamel,mx+.24,1.56,mp+.11,mx-.28,1.79,mp-.12,.022,'#81847d');
      beam(m.solid,mx-.25,1.79,mp-.12,mx-.42,1.84,mp-.14,.035,'#282d2e');
      const lead=[[mx-.41,1.84,mp-.14],[mx-.20,1.35,mp-.14],[mx-.08,.49,mp+.06],[mx-.02,.369,mp+.46],[-6.33,.369,122.34],[-6.87,.369,122.52],[-7.17,.369,122.41]];
      for(let j=1;j<lead.length;j++)beam(m.solid,...lead[j-1],...lead[j],.014,'#282927');
      const sleeve=face(-6.34,z(126.20),-5.02,z(126.20));
      panel(b,f.poster,sleeve,0,1.32,1.91,3.98,0,'#ecdac5',[.252,.003,.498,.003,.498,.996,.252,.996]);
      for(const x of [-7.34,-3.96]){
        box(pine,x,.93,122.78,.74,1.13,.66,'#383534');
        box(m.solid,x,1.86,122.80,.61,.90,.59,'#302e30');
        cone(x,.94,122.44,.25);cone(x,1.76,122.49,.18);
        box(m.solid,x,2.08,122.49,.34,.095,.03,'#595654');
      }
      box(pine,-5.65,.85,123.5,2.28,.97,.74,'#573e37');
      box(f.enamel,-5.65,1.36,123.5,2.35,.09,.81,'#766650');
      for(const x of [-6.31,-5.05]){
        box(m.solid,x,1.43,123.45,.54,.07,.43,'#36383a');
        ring(f.enamel,x,1.47,123.44,[[.19,0],[.19,.012],[0,.012]],20,'#25272a');
        ring(m.solid,x,1.485,123.44,[[.054,0],[0,.003]],16,'#ae8b70');
      }
      box(m.solid,-5.68,1.43,123.45,.46,.085,.45,'#37393b');
      for(let i=0;i<6;i++)box(f.enamel,-5.85+.064*i,1.487,123.44,.025,.02,.09,'#bbb9a8');
      addAt('shopper',-5.62,124.15-s,Math.PI-.10,'mixRecord',.12,.364);
      addAt('stationPassenger',-4.26,117.45-s,.28,'listenSet',.38,.01);
      addAt('stationPhone',-5.93,118.98-s,.36,'filmSet',.31,.01);
      floorWash(-5.45,120.8,3.25,3.3,'#c17d79');
      floorWash(-3.74,116.3,2.40,4.6,'#626483');
      beam(m.solid,-7.65,4.78,122.2,-3.62,4.78,122.2,.095,'#454648');
      for(const x of [-6.91,-4.76]){
        box(m.solid,x,4.52,122.2,.21,.33,.32,'#38393b');
        box(m.light,x,4.36,122.21,.16,.02,.17,x<-6?'#ebad8e':'#c794ae');
      }
    }
    // Slotted acoustic baffles hang above the floor; stage power and suspension are visible beneath them.
    for(const pos of [114.7,118.6,122.5,126.4])if(hosts(pos)){
      for(const x of [-3.32,1.86]){
        box(m.solid,x,4.99,pos,3.24,.13,1.30,'#444344');
        for(let i=0;i<11;i++)box(pine,x-1.50+i*.30,4.90,pos,.105,.076,1.24,'#73675d');
        for(const q of [-1,1])beam(m.solid,x+q,5.04,pos,x+q,5.29,pos,.023,'#4b4c49');
      }
    }
    if(hosts(117.18)){
      // A low-backed vinyl cabinet makes a distinct silhouette in the side of the dance room.
      box(pine,-7.76,.66,115.9,.45,1.32,4.00,'#74604b');
      for(let i=0;i<23;i++){
        const pos=114.08+i*.161;
        box(m.solid,-7.52,.83,pos,.073,.55,.069,['#d0bfa5','#8c695a','#8e998a','#bf9a75'][i%4]);
      }
      framed(-8.04,115.4,1,1.07,1.60,1.78);
      framed(-8.04,116.8,0,.98,1.38,1.91);
    }
    if(hosts(116.8))diningBay(5.03,116.8,1);
    if(hosts(126.9)){
      // Freestanding bentwood chairs face the stage from the other side of a two-top.
      cafeTable(5.02,126.9,1.14,.64);
      for(const direction of [-1,1]){
        const x=5.02+direction*.10,pos=126.9+direction*.77;
        ring(f.hide,x,.415,pos,[[.238,0],[.25,.045],[.235,.073],[0,.073]],18,'#85513b');
        for(const q of [-1,1])for(const j of [-1,1]){
          beam(pine,x+q*.17,.424,pos+j*.16,x+q*.22,.025,pos+j*.205,.038,'#886344');
        }
        for(const q of [-1,1])beam(pine,x+q*.183,.436,pos+direction*.15,x+q*.208,.87,pos+direction*.21,.034,'#8e6949');
        let last=null;
        for(let i=0;i<=12;i++){
          const a=i*Math.PI/12,node=[x+.207*Math.cos(a),.868+.155*Math.sin(a),pos+direction*(.211+.026*Math.sin(a))];
          if(last)beam(pine,...last,...node,.037,'#8e6949');last=node;
        }
      }
      addAt('stationPassenger',5.13,127.71-s,Math.PI+.04,'sit',.38,.085);
      pendant(5.02,126.9,5.27,2.20,.19,'#9d7050');
    }
    if(hosts(134)){
      const wall=face(-5.32,z(132.18),-5.32,z(133.18));
      panel(b,m.solid,wall,0,1.0,.03,2.16,.01,'#575c55');
      panel(b,m.solid,wall,.075,.925,.055,2.09,.028,'#72786d');
      box(f.brass,-5.27,1.03,132.39,.14,.035,.15,'#c1af8f');
      poster(5.26,133.7,1,2,.71,1.08,1.31);
      poster(5.26,134.58,1,0,.59,.92,1.40);
      pendant(4.43,135.2,4.61,3.1,.22,'#627268');
      addAt('stationPhone',4.38,136.4-s,-1.83,'look',.44,.01);
    }
  }

  function clubExitDoors(c,group,newBatch) {
    const {T,mat:m}=c, f=clubFinishes(T,m),leaves=[];
    const pane=new T.MeshStandardMaterial({color:0xbcb8ae,
      map:new T.TextureLoader().load(global.KGClubLighting.reededGlass),
      roughness:.40,metalness:.12,envMap:f.enamel.envMap,envMapIntensity:.65,
      vertexColors:true,side:T.DoubleSide});
    pane.map.colorSpace=T.SRGBColorSpace;
    for(const side of [-1,1])for(let track=0;track<2;track++){
      const leaf=new T.Group(),b=newBatch(),edge=1.81;
      const fixed=side*(.91+track*1.79);
      leaf.position.set(fixed,0,-11.67-track*.12);
      const stile='#656d66';
      for(const x of [-edge/2,edge/2])b.box(m.solid,x,2.185,0,.055,4.37,.084,stile);
      for(const y of [.045,1.04,2.82,4.33])b.box(m.solid,0,y,0,edge,.077,.087,stile);
      // Flush painted steel leaves with narrow wired-glass vision panels and a kick plate.
      b.box(m.plaster,0,2.18,0,edge-.04,4.27,.064,'#58635e');
      b.box(f.brass,0,.20,.045,edge-.10,.30,.015,'#acaeaa');
      for(const x of [-.69,.69])b.box(m.solid,x,2.16,.038,.023,3.58,.018,'#69746c');
      b.box(m.solid,side*.48,1.76,.051,.435,.80,.045,'#343c39');
      b.box(pane,side*.48,1.76,.08,.374,.733,.018,'#cbd2c8');
      if(track===0){
        b.box(f.brass,0,1.04,.074,1.04,.088,.09,'#bdbbb0');
        b.box(m.solid,side*.53,3.26,.044,.27,.12,.02,'#717972');
      }
      b.finish(leaf);group.add(leaf);leaves.push({leaf,fixed,travel:side*(track?1.95:3.74)});
    }
    // The full opening clears the outer lane before the leading runner reaches the sill.
    return function updateDoors(p) {
      const open=Math.max(0,Math.min(1,(p-122)/12,(159-p)/7));
      const eased=open*open*(3-2*open);
      for(const {leaf,fixed,travel} of leaves)leaf.position.x=fixed+travel*eased;
    };
  }
  function clubRoute(c,group,newBatch) {
    c.mat=prepare(c);
    clubExterior(c);
    clubInterior(c);
    if(c.index===8)return clubExitDoors(c,group,newBatch);
  }
  function seat(g,t){
    const j=g.userData.joints,v=g.userData.variant||0;
    if(!j.legL||!j.hips)return;
    j.hips.position.y=.48;
    j.body.rotation.x=.14+.025*Math.sin(t*.72+v);
    j.head.rotation.y=.27*Math.sin(t*.82+v);
    for(const [i,s] of ['L','R'].entries()){
      const shift=(i===0?-.04:.09)+v*.018;
      j['leg'+s].rotation.set(1.43+shift,0,i===0?-.09:.09);
      j['knee'+s].rotation.set(-1.51-shift,0,0);
      j['ankle'+s].rotation.set(.08,0,0);
      j['arm'+s].rotation.x=.29+i*.11;
      j['elbow'+s].rotation.x=.73+.18*Math.sin(t*.66+v)*i;
    }
  }
  function lane(c){
    const {b}=c,m=c.mat, z0=-.32,z1=-7.19,ends=-45.7;
    b.quad(m.streetAsphalt,[-4.98,.166,z0,ends,.166,z0,ends,.166,z1,-4.98,.166,z1],'#ededeb',
      [-4.98/3,z0/3,ends/3,z0/3,ends/3,z1/3,-4.98/3,z1/3]);
    for(const z of [z0,z1]){
      const walk=z===z0?1:-1; 
      b.box(m.stucco,-25.5,.20,z+walk*.064,40.86,.19,.128,'#b7b0a0');
      deck(b,m,ends,-5.18,z+walk*.14,z+walk*1.52,.299);
      for(const [xa,xb,yy] of [[-13.25,-20.4,6.12],[-21.45,-33.16,7.40],[-34.02,-43.1,5.87]]){
        if(z===z0&&xa===-13.25)continue;
        const f=z===z0?face(xb,z+walk*1.58,xa,z+walk*1.58):face(xa,z+walk*1.58,xb,z+walk*1.58);
        const w=Math.abs(xb-xa), zz=z+walk*3.53;
        b.box(m.stucco,(xa+xb)/2,yy/2,zz,w,yy,3.98,z===z0?'#b8b2a1':'#c5bca4');
        photos(b,m,f,1,3.10,yy-3.10,.05,.80);
        photos(b,m,f,2,.55,2.52,.05,.80);
        ledge(b,m,f,0,w,.14,.40,.043,0,'#938c7f');
        ledge(b,m,f,-.04,w+.04,yy-.05,.14,.13,-.04,'#c7c0b0');
        b.box(m.solid,(xa+xb)/2,yy+.15,zz,w+.17,.20,4.07,'#777c74');
      }
    }
    // At the end of the visible straight, the far kerb bends away from the runner.
    b.box(m.stucco,-45.42,3.12,-4.24,2.08,6.0,12.81,'#b9b29d');
    const end=face(-44.34,1.30,-44.34,-10.51);
    photos(b,m,end,0,2.91,3.16,.09,.74);
    ledge(b,m,end,2.2,5.52,.18,2.51,.045,0,'#6d6c60');
    sapling(c,-31.85,.30,-8.13,1.18,13);
    const f=face(-9.24,-7.33,-12.1,-7.33);
    panel(b,m.label('ПОТАПОВСКИЙ','#253f57','#ede9dd','переулок'),f,.24,1.48,2.54,2.93,.035,'#e5e3d5');
  }
  function wallLantern(b,m,side,wall,z) {
    const y=4.05,x=wall-side*.89,iron='#51444d';
    b.box(m.solid,wall-side*.09,y+.20,z,.16,.51,.19,iron);
    b.beam(m.solid,[wall-side*.14,y+.32,z],[x,y+.39,z],.075,iron);
    b.beam(m.solid,[wall-side*.16,y+.02,z],[x+side*.28,y+.35,z],.048,iron);
    b.beam(m.solid,[x,y+.39,z],[x,y+.24,z],.045,iron);
    b.ring(m.solid,x,y,z,[[.25,.18],[.16,.22],[.04,.26]],4,iron);
    b.ring(m.light,x,y,z,[[.125,-.24],[.231,.16]],4,'#ffdea4');
    b.ring(m.solid,x,y,z,[[.055,-.33],[.145,-.25],[.13,-.22]],4,iron);
    for(let k=0;k<4;k++){
      const ax=Math.cos(k*Math.PI/2),az=Math.sin(k*Math.PI/2);
      b.beam(m.solid,[x+ax*.125,y-.24,z+az*.125],[x+ax*.232,y+.16,z+az*.232],.026,iron);
    }
    const wx=wall-side*.22;
    b.quad(m.glow,[wx,y-2.28,z-2.16,wx,y-2.28,z+2.16,wx,y+1.85,z+2.16,wx,y+1.85,z-2.16],'#edab82');
    const r=1.38;
    b.quad(m.glow,[x-r,y-r,z+.16,x+r,y-r,z+.16,x+r,y+r,z+.16,x-r,y+r,z+.16],'#ffdfa1');
  }
  function courtyard(c){
    const {b,addAt}=c,m=c.mat,gateX=6.52,mid=-6.93,span=2.25;
    // A real opening with iron gate leaves and a view into the tree-shaded yard.
    const f=face(gateX,mid-span,gateX,mid+span);
    for(const [a,end] of [[0,1.05],[3.46,4.5]]){
      ledge(b,m,f,a,end,.15,2.70,0,-.55,'#c5a48a');
      ledge(b,m,f,a,end,.15,.57,.022,-.55,'#8b8d89');
    }
    ledge(b,m,f,0,4.5,2.83,.51,.015,-.55,'#c4a48b');
    ledge(b,m,f,-.04,4.54,3.34,.105,.10,-.62,'#d5c6ae');
    ledge(b,m,f,-.083,4.583,3.445,.090,.145,-.63,'#928d7c');
    panel(b,m.label('ЛЕТНИЙ ДВОР','#385148','#e8e4d7'),f,1.01,3.48,2.85,3.24,.039,'#fff9e8');
    for(const [a,end] of [[.017,1.027],[3.48,4.487]])panel(b,m.stucco,f,a,end,.73,3.33,.028,'#c6a58d',[0,0,1,0,1,2.56,0,2.56]);
    ledge(b,m,f,.20,.27,.15,3.37,.062,.015,'#a7a9a1');
    const bin=point(f,4.22,.15,.23);
    b.ring(m.solid,bin[0],bin[1]+.13,bin[2],[[.13,0],[.161,.33],[.169,.37],[.135,.37]],10,'#4e6f5c');
    b.box(m.solid,bin[0],.42,bin[2]+.12,.06,.47,.045,'#4f554d');
    const cam=point(f,.47,3.17,.18);b.box(m.solid,cam[0],cam[1],cam[2],.22,.105,.075,'#adafa8');
    for(const u of [1.035,3.445]){
      const edge=point(f,u,.15,.04),o=u<2?-1:1;
      const tip=[edge[0]+.77,edge[1],edge[2]+o*.37];
      for(let i=0;i<7;i++){
        const n=i/6,xx=edge[0]*(1-n)+tip[0]*n,zz=edge[2]*(1-n)+tip[2]*n;
        b.box(m.solid,xx,1.49,zz,.030,2.68,.030,'#41483f');
      }
      for(const y of [.23,2.39,2.75])b.beam(m.solid,[edge[0],y,edge[2]],[tip[0],y,tip[2]],.047,'#454940');
    }
    b.box(m.solid,7.12,.226,mid,1.05,.15,2.36,'#898b80');
    ironFence(c,6.59,-.06,mid+span,.18,2.18);
    ironFence(c,6.59,mid-span,-15.99,.18,2.18);
    for(const z of [-2.5,-12.10]){
      const f=face(6.53,z-.34,6.53,z+.34);
      for(const u of [0,.68])ledge(b,m,f,u-.025,u+.025,.25,2.22,.025,0,'#aaa799');
      panel(b,m.posters,f,.014,.664,.28,2.47,.044,'#dedace');
    }
    sapling(c,8.23,.16,-2.5,1.40,13);sapling(c,10.84,.16,-11.52,1.46,18);
    const deckX=9.54;
    b.box(m.solid,deckX,.24,-7.96,4.82,.18,12.1,'#655347');
    for(let i=0;i<27;i++)b.box(m.solid,deckX-2.29+i*.173,.338,-7.96,.167,.018,12.03,['#887665','#8e7b66','#796d5d'][i%3]);
    for(const [x,z] of [[9.45,-4.18],[10.49,-11.3]]){
      b.ring(m.solid,x,.35,z,[[.042,0],[.04,2.32]],7,'#6e6556');
      b.ring(m.solid,x,.35,z,[[.04,2.54],[1.49,2.11],[1.49,2.04]],8,'#975747');
      for(const dir of [-1,1]){
        b.box(m.solid,x+dir*.60,.625,z,.30,.055,.82,'#79614d');
        b.box(m.solid,x+dir*.60,.50,z,.16,.30,.51,'#555348');
      }
      b.box(m.solid,x,.94,z,.70,.065,.97,'#9b826b');
      b.box(m.solid,x,.63,z,.11,.55,.31,'#645a4b');
    }
    const back=face(12.62,-14.5,12.62,-.72);
    ledge(b,m,back,0,13.78,.13,2.75,.02,-1.28,'#b5a68e');
    for(let k=0;k<4;k++)panel(b,m.solid,back,.45+k*3.23,2.76+k*3.23,.31,2.36,.034,k%2?'#676653':'#675a4e');
    addAt('guard',7.05,7.78,1.40,'look',.05,.30);
    addAt('clubber',5.87,5.19,-1.52,'look',.10,.15);
    addAt('stationPhone',5.73,5.99,-.48,'look',.22,.15);
    addAt('clubber',5.96,9.53,-2.87,'look',.38,.15);
    addAt('crowdFilm',6.15,10.47,-.74,'film',.35,.15);
    addAt('stationPassenger',8.62,8.70,2.48,'look',.42,.34);
    addAt('clubber',7.95,9.28,-.48,'look',.56,.34);
  }

  function dress(c){
    const {index,b}=c,m=c.mat=prepare(c);
    // Each group owns a contiguous part of the street, including its returns.
    const left=[
      [10.25,'shops',2,0],[19.65,'shops',2,0],[9.24,'houses',2,1],
      [9.18,'tenement',3,2],[9.93,'shops',2,1],[9.57,'shops',2,0],
      [11.62,'houses',2,4],[12.72,'tenement',3,3],[10.22,'shops',2,2]
    ][index];
    const right=[
      [10.5,'houses',2,2],[10.48,'shops',2,1],[9.95,'tenement',2,4],
      [10.95,'shops',2,0],[9.76,'houses',2,1],[6.58,'clubhouse',2,0],
      [16.36,'houses',2,3],[9.63,'clubhouse',2,1],[9.65,'tenement',3,0]
    ][index];
    wing(c,-1,left[0],index===2?-7.34:-.045,-15.955,left[1],left[2],left[3]);
    wing(c,1,right[0],-.045,-15.955,right[1],right[2],right[3]);
    const lampSide=index%3===1?1:-1;
    const wall=lampSide*(lampSide<0?left[0]:right[0]);
    wallLantern(b,m,lampSide,wall,-8.6);
    if(index===1)shayba(c);
    if(index===2)lane(c);
    if(c.courtyard&&index===6)courtyard(c);

    if(index===5){
      const address=face(6.54,-15.86,6.54,-14.05);
      ledge(b,m,address,.10,1.61,2.73,.46,.075,.015,'#35424a');
      panel(b,m.label('ПОКРОВСКИЙ БУЛЬВАР','#243b56','#f3eee1','6/20'),address,.135,1.575,2.77,3.15,.083,'#ede7d6');
    }
    if(index===5||index===7||index===8){
      const z=index===7?-5.34:-11.89;
      sapling(c,-6.56,.16,z,index===7?1.32:1.15,index+21);
      c.bench(b,m,-7.35,.15,z+2.4);
    }
    if(index===0||index===2||index===4)sapling(c, index===2?-6.65:7.64,.16,-13.38,1.0,index+12);
    if(index===0||index===3||index===7){
      const side=index===3?-1:1,xx=side*5.48,zz=index===0?-3.3:-10.72;
      b.ring(m.solid,xx,.15,zz,[[.135,0],[.135,.19],[.093,.23],[.066,6.45]],12,'#858983');
      const elbow=[xx-side*.68,6.99,zz];
      b.beam(m.solid,[xx,6.4,zz],elbow,.083,'#868a82');
      b.beam(m.solid,elbow,[xx-side*1.83,7.13,zz],.068,'#868a82');
      b.box(m.solid,xx-side*1.91,7.09,zz,.52,.085,.20,'#686d68');
      b.box(m.light,xx-side*1.94,7.04,zz,.39,.017,.155,'#ffdc9b');
      const x=xx-side*1.94,y=7.04,r=1.32;
      b.quad(m.glow,[x-r,y-r,zz+.11,x+r,y-r,zz+.11,x+r,y+r,zz+.11,x-r,y+r,zz+.11],'#ffe2aa');
    }
    if(index!==1&&index!==6){
      const side=index%2?1:-1;
      c.addAt(index%3?'shopper':'stationPassenger',side*6.02,5.30,-.45,'stroll',.26,.15);
      if(index===4||index===7)c.addAt('crowdFilm',-6.49,10.04,-.54,'film',.45,.15);
    }
  }

  // Local joint overrides for the people working the bar, mixing, or watching a set.
  // Ordinary street and station animations still set the lower-body base pose.
  const performances={
    barService(j,t){
      const wipe=Math.sin(t*2.35), glance=Math.sin(t*.56);
      // The service side of the counter is at elbow height. The right hand moves
      // across the rail, and the left arm rests beside the mixing station.
      j.body.rotation.set(-.115,.10+.07*wipe,.023*wipe);
      j.head.rotation.set(-.14+.047*glance,-.09+.18*glance,-.025);
      j.armR.rotation.set(.85+.12*wipe,-.20+.22*wipe,.04);
      j.elbowR.rotation.set(.55-.11*wipe,-.07,-.04);
      j.armL.rotation.set(.47+.04*glance,.12,-.07);
      j.elbowL.rotation.set(.75,0,-.05);
    },
    mixRecord(j,t){
      const fader=Math.sin(t*1.12),cue=Math.sin(t*.71+.8);
      j.body.rotation.set(-.16,-.05+.07*fader,-.027);
      j.head.rotation.set(-.18+.04*cue,-.23+.16*cue,0);
      j.armR.rotation.set(.98+.08*cue,-.12,.15);
      j.elbowR.rotation.set(.38-.06*cue,-.14*fader,0);
      j.armL.rotation.set(.85,.18+.12*fader,-.13);
      j.elbowL.rotation.set(.48+.09*fader,.07,0);
    },
    listenSet(j,t){
      const shift=Math.sin(2.94*t),pulse=Math.cos(5.88*t+.4);
      j.hips.position.x=.047*shift;
      j.body.rotation.set(-.04+.04*pulse,.12*shift,.07*shift);
      j.head.rotation.set(.062*pulse,.09*shift,-.04*shift);
      j.armL.rotation.set(.24+.08*shift,.12,-.09);
      j.elbowL.rotation.x=.72+.12*pulse;
    },
    filmSet(j,t){
      const pan=Math.sin(t*.63);
      j.body.rotation.set(-.03,.095*pan,.025);
      j.head.rotation.set(-.075,.07*pan,0);
      j.armR.rotation.set(.89+.029*pan,-.18,.065);
      j.elbowR.rotation.set(1.34,.04,.16);
      if(j.phone)j.phone.rotation.set(-.42,0,-.06);
    }
  };
  function workAccessory(j,action){
    if(action==='mixRecord')return j?.paperBag;
    if(action==='barService')return j?.takeawayCup;
    return null;
  }
  global.KGVenues={dress,seat,clubRoute,setClubStrobes,performances,workAccessory};
})(window);
