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
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144;
    const g=canvas.getContext('2d');g.fillStyle='#242627';g.fillRect(0,0,768,144);
    g.fillStyle='#e7e5d8';g.textAlign='center';g.textBaseline='middle';g.font='72px Georgia, serif';
    g.fillText('К Л У Б',188,76);g.save();g.translate(768,0);g.scale(-1,1);g.fillText('К Л У Б',188,76);g.restore();
    g.beginPath();g.arc(384,75,3,0,tau);g.fill();
    const ink=new T.CanvasTexture(canvas);ink.colorSpace=T.SRGBColorSpace;ink.anisotropy=6;
    const sign=new T.MeshBasicMaterial({map:ink,vertexColors:true,side:T.DoubleSide});
    const bannerCanvas=document.createElement('canvas');bannerCanvas.width=144;bannerCanvas.height=512;
    const bannerInk=bannerCanvas.getContext('2d');bannerInk.fillStyle='#dedbd0';bannerInk.fillRect(0,0,144,512);
    bannerInk.fillStyle='#292f2f';bannerInk.textAlign='center';bannerInk.font='bold 100px Arial';
    for(let i=0;i<4;i++)bannerInk.fillText('КЛУБ'[i],72,104+i*101);
    const bannerMap=new T.CanvasTexture(bannerCanvas);bannerMap.colorSpace=T.SRGBColorSpace;
    const banner=new T.MeshLambertMaterial({map:bannerMap,side:T.DoubleSide,vertexColors:true});
    function scan(src,repeat=false,options={}){
      const map=new T.TextureLoader().load(src);map.colorSpace=T.SRGBColorSpace;map.anisotropy=6;
      if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
      return new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true,...options});
    }
    const art=global.KGVenuePhotos;
    const result={...m,photo,sign,banner,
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
  function club(c){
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
    panel(b,m.sign,f,1.01,3.48,2.85,3.24,.039,'#fff9e8');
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
      panel(b,m.banner,f,.014,.664,.28,2.47,.044,'#dedace');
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
    if(index===6)club(c);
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
  global.KGVenues={dress,seat};
})(window);
