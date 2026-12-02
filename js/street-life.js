// Street furniture is baked into the existing 16 m blocks. All printed surfaces
// share an atlas. Moving people use the world's distance-limited character pool.
(() => {
  'use strict';
  const wood='#a17c59', darkWood='#624a42', iron='#43464d', steel='#86888a';
  const TAU=Math.PI*2;
  const shops={
    coffee:{sign:'coffeeSign',wood:'#37544f',cloth:'#769086',stripe:'#e4cfa4'},
    florist:{sign:'flowerSign',wood:'#515c48',cloth:'#667859',stripe:'#ddc39d'},
    records:{sign:'recordSign',wood:'#684351',cloth:'#86516b',stripe:'#dca791'},
    bakery:{sign:'breadSign',wood:'#744842',cloth:'#a35e56',stripe:'#ecd0a6'}
  };
  function printed(c,key,vertices) {
    const [l,b,r,t]=window.KGStreetAtlas.frames[key];
    c.b.quad(c.m.streetPrint,vertices,'#ffffff',[l,b,r,b,r,t,l,t]);
  }
  function front(c,key,x,y,z,w,h) {
    printed(c,key,[x-w/2,y,z,x+w/2,y,z,x+w/2,y+h,z,x-w/2,y+h,z]);
  }
  function sidePrint(c,key,side,x,y,z,w,h) {
    const a=z-side*w/2,b=z+side*w/2;
    printed(c,key,[x,y,a,x,y,b,x,y+h,b,x,y+h,a]);
  }
  function shop(c,kind,side,x,z,freestanding) {
    const {b,m}=c, p=shops[kind], w=freestanding?2.45:4.7, h=freestanding?2.34:2.66;
    const d=freestanding?2:.49, cx=side*x, floor=.16;
    const face=cx-side*d/2, end=z+w/2;
    b.box(m.solid,cx,floor+h/2,z,d,h,w,p.wood);
    sidePrint(c,kind,side,face-side*.016,floor+.12,z,w-.18,h-.34);
    b.box(m.solid,cx,floor+h+.02,z,d+.18,.17,w+.18,p.wood);
    if(freestanding) {
      front(c,kind,cx,floor+.10,end+.014,d-.16,h-.24);
      b.box(m.solid,cx,floor+h+.29,end,.95,.53,.10,p.wood);
      front(c,p.sign,cx,floor+h+.04,end+.061,.92,.50);
    } else {
      // Projecting double-faced signs are readable along the running direction.
      const sx=face-side*.54;
      b.beam(m.solid,[face,floor+h+.68,z+1.23],[face-side*1.12,floor+h+.68,z+1.23],.065,iron);
      b.box(m.solid,sx,floor+h+.31,z+1.23,1.08,.61,.104,p.wood);
      front(c,p.sign,sx,floor+h+.02,z+1.288,1.02,.57);
    }
    const inner=face-side*.02,outer=face-side*.74;
    for(let i=0;i<10;i++) {
      const near=z-w/2+i*w/10,far=near+w/10,color=i%2?p.stripe:p.cloth;
      b.quad(m.solid,[inner,floor+h,near,outer,floor+h-.22,near,outer,floor+h-.22,far,inner,floor+h,far],color);
      b.quad(m.solid,[outer,floor+h-.34,near,outer,floor+h-.34,far,outer,floor+h-.21,far,outer,floor+h-.21,near],color);
    }
    b.box(m.solid,face-side*.09,floor+.5,z,.23,.09,w+.03,darkWood);
    b.box(m.light,face-side*.035,floor+h-.09,z,.035,.045,w*.9,'#ffd595');
  }
  function flowerBox(c,x,y,z,length,seed) {
    const {b,m}=c,half=.23;
    b.box(m.solid,x,y+.23,z,half*2,.43,length,'#795d49');
    for(let i=0;i<3;i++)b.box(m.solid,x,y+.08+i*.13,z,half*2+.035,.083,length+.025,wood);
    b.box(m.solid,x,y+.45,z,half*1.86,.037,length-.06,'#473f3d');
    const count=Math.ceil(length*8);
    for(let j=0;j<count;j++) {
      const xx=x+Math.sin(j*1.94+seed)*.13,zz=z-length*.46+(length*.92)*j/Math.max(1,count-1);
      const h=.13+.072*Math.sin(seed+j*2.41),r=.064+.018*(j%3);
      b.ring(m.solid,xx,y+.44,zz,[[.045,0],[r*1.46,h*.56],[r*.3,h+.04],[0,h+.075]],5,j%3?'#5c7253':'#768358');
      if(j%3!==2)b.ring(m.solid,xx,y+.44+h,zz,[[.026,0],[r*.77,.036],[.036,.062],[0,.068]],5,['#c9979c','#ead6a9','#a86470','#c98165'][(j+seed)%4]);
    }
  }
  function parasol(c,x,y,z,r,colors) {
    const {b,m}=c;
    b.ring(m.solid,x,y,z,[[.22,0],[.22,.07],[.043,.12],[.043,2.50],[0,2.58]],8,'#80766a');
    for(let i=0;i<10;i++){
      const a=i*TAU/10,v=(i+1)*TAU/10,ax=x+r*Math.cos(a),az=z+r*Math.sin(a),bx=x+r*Math.cos(v),bz=z+r*Math.sin(v);
      b.quad(m.solid,[x,y+2.60,z,bx,y+2.13,bz,ax,y+2.13,az,x,y+2.60,z],colors[i%2]);
      b.quad(m.solid,[ax,y+2.13,az,bx,y+2.13,bz,bx,y+2.04,bz,ax,y+2.04,az],colors[i%2]);
    }
  }
  function table(c,x,y,z,chairs) {
    const {b,m}=c;
    b.ring(m.solid,x,y,z,[[.30,0],[.30,.025],[.055,.11],[.055,.69],[.41,.7],[.41,.752],[0,.752]],10,wood);
    b.ring(m.solid,x+.15,y+.754,z-.05,[[.048,0],[.059,.12],[.047,.12],[.043,.1]],8,'#e6d9c7');
    for(const angle of chairs){
      const dx=Math.cos(angle),dz=Math.sin(angle),xx=x+dx*.7,zz=z+dz*.7;
      b.ring(m.solid,xx,y+.39,zz,[[.20,0],[.20,.045],[0,.048]],8,'#9b795a');
      for(const q of [-1,1]){
        b.beam(m.solid,[xx+dz*q*.14+dx*.14,y,zz-dx*q*.14+dz*.14],[xx+dz*q*.12+dx*.13,y+.7,zz-dx*q*.12+dz*.13],.033,iron);
        b.beam(m.solid,[xx+dz*q*.14-dx*.14,y,zz-dx*q*.14-dz*.14],[xx+dz*q*.12-dx*.13,y+.41,zz-dx*q*.12-dz*.13],.033,iron);
      }
      b.beam(m.solid,[xx+dz*.16+dx*.14,y+.67,zz-dx*.16+dz*.14],[xx-dz*.16+dx*.14,y+.67,zz+dx*.16+dz*.14],.10,'#936f51');
    }
  }
  function stand(c,x,y,z,key) {
    const {b,m}=c;
    b.box(m.solid,x,y+.61,z,.66,1.00,.073,wood);
    front(c,key,x,y+.17,z+.041,.57,.88);
    for(const dx of [-.30,.30]){
      b.beam(m.solid,[x+dx,y,z+.04],[x+dx,y+1.14,z],.05,darkWood);
      b.beam(m.solid,[x+dx,y,z-.43],[x+dx,y+1.14,z-.03],.05,darkWood);
    }
  }
  function column(c,x,y,z,k) {
    const {b,m}=c, r=.45;
    b.ring(m.solid,x,y,z,[[.51,0],[.51,.10],[.46,.17],[.46,.34],[.425,.39],[.425,1.96],[.51,2.0],[.51,2.11],[.36,2.22],[.06,2.36],[0,2.4]],12,'#515453');
    const panels=['gig','show','vinyl','radio','print','park'];
    for(let i=0;i<6;i++){
      const a=(i-.5)*TAU/6,v=(i+.5)*TAU/6,ax=x+r*Math.sin(a),az=z+r*Math.cos(a),bx=x+r*Math.sin(v),bz=z+r*Math.cos(v);
      printed(c,panels[(k+i)%panels.length],[ax,y+.45,az,bx,y+.45,bz,bx,y+1.87,bz,ax,y+1.87,az]);
    }
  }
  function bicycle(c,x,y,z,angle,color) {
    const {b,m}=c;
    const dx=Math.sin(angle),dz=Math.cos(angle);
    const p=(u,v)=>[x+dx*u,y+v,z+dz*u];
    const line=(u,v,u2,v2,width,shade)=>b.beam(m.solid,p(u,v),p(u2,v2),width,shade);
    for(const center of [-.51,.51]){
      for(let j=0;j<14;j++){
        const a=j*TAU/14,v=(j+1)*TAU/14;
        const u=center+.322*Math.cos(a),h=.341+.322*Math.sin(a);
        line(u,h,center+.322*Math.cos(v),.341+.322*Math.sin(v),.039,'#393b41');
        if(j%2===0)line(center,.341,u,h,.012,steel);
      }
    }
    for(const [a,d] of [[[-.51,.34],[-.05,.34]],[[-.51,.34],[-.23,.75]],[[-.23,.75],[-.05,.34]],[[-.23,.75],[.32,.78]],[[-.05,.34],[.32,.78]],[[.32,.78],[.51,.34]]])line(...a,...d,.045,color);
    line(-.23,.75,-.26,.92,.044,steel);line(-.38,.93,-.13,.91,.075,'#453c37');line(.32,.78,.28,.99,.041,steel);
    const h=p(.28,1.0);b.beam(m.solid,[h[0]-.22*dz,h[1],h[2]+.22*dx],[h[0]+.22*dz,h[1],h[2]-.22*dx],.04,iron);
  }
  function rack(c,side,depth) {
    const {b,m}=c,x=side*5.15,y=.16,z=-depth;
    for(let k=0;k<3;k++){
      const zz=z-k*.88;
      b.beam(m.solid,[x,y,zz-.3],[x,y+.65,zz-.3],.056,steel);
      b.beam(m.solid,[x,y+.65,zz-.3],[x,y+.65,zz+.31],.056,steel);
      b.beam(m.solid,[x,y+.65,zz+.31],[x,y,zz+.31],.056,steel);
      if(k!==1)bicycle(c,x+side*(.10+k*.13),y,zz,.42*side,k?'#92705f':'#699899');
    }
  }
  function cityCar(c,side,depth){
    const car=window.KGActors.obstacle('car');car.position.set(side*4.8,.025,-depth);
    car.rotation.y=side>0?Math.PI-.04:.04;
    c.group.add(car);
  }
  function curbDetails(c) {
    const {b,m,index,s,ground}=c;
    for(const side of [-1,1]){
      const z=side<0?-1.35:-9.2,x=side*4.86,y=ground(s-z,x)+.018;
      b.box(m.solid,x,y,z,.27,.012,.78,'#555459');
      for(let j=0;j<7;j++)b.box(m.solid,x,y+.009,z-.29+j*.097,.20,.01,.047,'#33353c');
    }
    if(index%4===0){
      const x=index%8===0?-1.87:2.08,z=-5.15,y=ground(s-z,x)+.014;
      b.ring(m.solid,x,y,z,[[.37,0],[.37,.008],[.34,.012],[0,.012]],20,'#514e52');
      for(let j=-2;j<=2;j++){
        const w=Math.sqrt(.255**2-(j*.083)**2)*2;
        b.box(m.solid,x,y+.018,z+j*.083,w,.008,.017,'#686065');
      }
    }
  }
  function pokrovka(c){
    const {T,m,b,index}=c;
    curbDetails(c);
    if(index===2)rack(c,1,7.8);
    if(index===4||index===8)cityCar(c,index===4?-1:1,10.7);
    if(!m.roadPaint){
      const sheet=document.createElement('canvas');sheet.width=256;sheet.height=128;
      const g=sheet.getContext('2d');g.fillStyle='rgba(201,200,183,.76)';g.fillRect(0,0,256,128);
      let seed=80759;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      g.globalCompositeOperation='destination-out';
      for(let i=0;i<1900;i++){
        const x=rand()*256,y=rand()*128;
        g.fillStyle='rgba(0,0,0,'+(.15+rand()*.78)+')';g.fillRect(x,y,1+rand()*2.9,1+rand()*1.7);
      }
      for(let j=0;j<140;j++)g.fillRect(rand()*256,j%2?0:124,rand()*8,rand()*5);
      const t=new T.CanvasTexture(sheet);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
      m.roadPaint=new T.MeshLambertMaterial({map:t,transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
    }
    const paint=(x,z,w,d)=>b.quad(m.roadPaint,[x,.012,z,x+w,.012,z,x+w,.012,z-d,x,.012,z-d]);
    if(index===2)for(let k=0;k<11;k++)paint(-4.83+k*.91,-1.7,.44,3.8);
    if(index===3||index===4||index===7||index===8){
      const side=index<=4?-1:1,x=side<0?-3.51:3.42;
      for(const z of [-2.4,-8.5,-14.6]){
        paint(x,z,.09,1.14);
        paint(side<0?x-.68:x,z-.53,.76,.10);
      }
    }
  }
  function shade(c,x,y,z,w,d) {
    c.b.quad(c.m.streetShade,[x-w/2,y,z+d/2,x+w/2,y,z+d/2,x+w/2,y,z-d/2,x-w/2,y,z-d/2]);
  }
  function terrace(c,side,depth,kind) {
    const x=side*7.42,z=-depth,y=.16;
    table(c,x,y,z,[0,Math.PI*.78,Math.PI*1.47]);
    parasol(c,x,y,z,1.30,kind==='coffee'?['#b28b6c','#d2ba92']:['#934f55','#b97870']);
    shade(c,x,y+.004,z,3.55,3.52);
    flowerBox(c,side*5.18,y,z-.55,1.72,c.index);
    c.add('shopper',side*6.37,depth-1.42,side>0?2.63:-2.63,'look',.22);
  }
  function shopScene(c,kind,side,depth,freestanding=false) {
    const x=freestanding?7.34:8.63,z=-depth;
    shop(c,kind,side,x,z,freestanding);
    shade(c,side*(x-.35),.165,z,freestanding?3.5:2.4,freestanding?3.7:5.7);
    const face=x-(freestanding?1:.245);
    const key={coffee:'gig',bakery:'show',florist:'park',records:'vinyl'}[kind];
    stand(c,side*(face-1.24),.16,z+1.70,key);
    if(kind==='florist'){
      flowerBox(c,side*(face-.41),.16,z+.25,2.09,3);
      flowerBox(c,side*(face-.97),.16,z-.79,.95,6);
    }
    const serves=kind==='coffee'||kind==='bakery';
    c.add(serves?'barista':'worker',side*(face-.42),depth+.98,side>0?1.39:-1.39,serves?'serve':'look',.12);
    c.add('shopper',side*(face-1.24),depth+.70,side>0?-1.31:1.31,'look',.27);
  }
  function wall(c){
    const {index,add,b,m}=c;
    if(index%2===0){
      column(c,5.74,.16,-5.4,index);
      shopScene(c,index===14?'records':'coffee',1,12.45);
    }else{
      rack(c,1,7.3);
      add('walkingShopper',6.82,3.8,0,'stroll',.12);
    }
    for(const z of [-2.4,-12.1]){
      b.box(m.solid,-5.79,.24,z,.32,.24,.31,'#4e4b4d');
      b.box(m.light,-5.79,.37,z,.23,.031,.2,'#ffdbaa');
    }
    add('crowdFilm',-5.31,7.4,-1.37,'film',.30);
  }
  function dress(c) {
    const {T,m,index,id,add}=c;
    if(!m.streetPrint){
      const tex=new T.TextureLoader().load(window.KGStreetAtlas.image);
      tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      m.streetPrint=new T.MeshBasicMaterial({map:tex,vertexColors:true,side:T.DoubleSide});
      const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
      const ctx=canvas.getContext('2d'),shadow=ctx.createRadialGradient(32,32,1,32,32,31);
      shadow.addColorStop(0,'rgba(40,26,38,.44)');shadow.addColorStop(.52,'rgba(40,26,38,.24)');shadow.addColorStop(1,'rgba(40,26,38,0)');
      ctx.fillStyle=shadow;ctx.fillRect(0,0,64,64);
      m.streetShade=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,side:T.DoubleSide});
    }
    curbDetails(c);
    if(id==='wall'){wall(c);return;}
    if(index%2){shopScene(c,'bakery',-1,10.8,true);terrace(c,1,3.2,'bakery');}
    else rack(c,-1,4.2);
    const side=index%2===0?-1:1;
    add('walkingShopper',side*6.1,7.2,0,'stroll',.15);
  }
  window.KGStreetLife={dress,pokrovka};
})();
