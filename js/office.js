// A small studio entrance on the chamfered corner after the metro exit.
(function(global){
  'use strict';
  function face(ax,az,bx,bz){
    const length=Math.hypot(bx-ax,bz-az),u=(bx-ax)/length,v=(bz-az)/length;
    return {length,point:(a,y,depth)=>[ax+u*a+v*depth,y,az+v*a-u*depth]};
  }
  function rect(b,material,f,l,r,lo,hi,d,color='#ffffff',uv){
    if(!uv&&material.userData.tiled)uv=[r/2,lo/2,l/2,lo/2,l/2,hi/2,r/2,hi/2];
    b.quad(material,[...f.point(r,lo,d),...f.point(l,lo,d),...f.point(l,hi,d),...f.point(r,hi,d)],color,uv);
  }
  function relief(b,m,f,l,r,lo,hi,back,front,color){
    rect(b,m,f,l,r,lo,hi,front,color);
    for(const a of [l,r])b.quad(m,[...f.point(a,lo,back),...f.point(a,lo,front),...f.point(a,hi,front),...f.point(a,hi,back)],color);
    for(const y of [lo,hi])b.quad(m,[...f.point(l,y,back),...f.point(r,y,back),...f.point(r,y,front),...f.point(l,y,front)],color);
  }
  function materials(T,m){
    if(m.office)return m.office;
    const photo=key=>{
      const t=new T.TextureLoader().load(global.KGStreetSurfaces[key]);
      t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
      return new T.MeshBasicMaterial({map:t,side:T.DoubleSide,transparent:key==='wordmark',alphaTest:key==='wordmark'?.05:0});
    };
    const windowMap=new T.TextureLoader().load(global.KGStationGlass);
    windowMap.colorSpace=T.SRGBColorSpace;windowMap.anisotropy=4;
    const render=new T.TextureLoader().load(global.KGVenuePhotos.plaster);
    render.colorSpace=T.SRGBColorSpace;render.wrapS=render.wrapT=T.RepeatWrapping;render.anisotropy=6;
    const plaster=new T.MeshLambertMaterial({map:render,vertexColors:true,side:T.DoubleSide});
    plaster.userData.tiled=true;
    return m.office={plaster,mark:photo('wordmark'),sticker:photo('sticker'),
      glass:new T.MeshBasicMaterial({map:windowMap,vertexColors:true,side:T.DoubleSide}),
      pane:new T.MeshBasicMaterial({color:'#8eabb6',transparent:true,opacity:.10,depthWrite:false,side:T.DoubleSide})};
  }
  function upperWindow(b,m,o,f,u,y,cell){
    const w=1.03,h=1.70,x=(cell%4)/4+.004,v=1-(cell>>2)/2-.005;
    relief(b,m.solid,f,u-w/2-.095,u+w/2+.095,y-.05,y+h+.13,0,.065,'#918b7c');
    rect(b,o.glass,f,u-w/2,u+w/2,y,y+h,.072,'#b3b0a7',[x,v-.49,x+.242,v-.49,x+.242,v,x,v]);
    relief(b,m.solid,f,u-.034,u+.034,y,y+h,.075,.112,'#625f55');
    rect(b,m.solid,f,u-w/2,u+w/2,y+h*.68,y+h*.68+.055,.118,'#656154');
    relief(b,m.solid,f,u-.69,u+.69,y-.09,y+.015,0,.23,'#b7b0a0');
    relief(b,m.solid,f,u-.67,u+.67,y+h+.095,y+h+.20,.016,.16,'#bbb4a2');
  }
  function room(b,m,o,f,l,r,door){
    const lo=door?.18:.65,hi=2.86,mid=(l+r)/2;
    const dark='#373a37', frame='#42433b';
    const well=(a,c,color)=>relief(b,m.solid,f,a,c,lo,hi,-1.7,-.018,color);
    well(l-.085,l+.01,'#8e8d80');well(r-.01,r+.085,'#969288');
    rect(b,m.solid,f,l,r,lo,hi,-1.68,'#92897b');
    for(const y of [lo,hi])b.quad(m.solid,[...f.point(l,y,-1.68),...f.point(r,y,-1.68),...f.point(r,y,-.02),...f.point(l,y,-.02)],y===hi?'#b9b4a2':'#737268');
    if(!door){
      for(const d of [-1.12,-.84])relief(b,m.solid,f,mid-.61,mid+.69,.88,.94,d-.068,d+.068,'#958a73');
      relief(b,m.solid,f,mid-.54,mid+.46,1.08,1.71,-1.09,-1.02,'#272e31');
      rect(b,m.light,f,mid-.49,mid+.41,1.13,1.65,-1.012,'#657a82');
      // A workstation with an installation mock-up and a timeline on the display.
      rect(b,m.light,f,mid-.40,mid+.02,1.28,1.53,-1.004,'#7c9397');
      rect(b,m.light,f,mid-.42,mid+.28,1.18,1.205,-1.001,'#a4a39a');
      for(let j=0;j<4;j++)rect(b,m.light,f,mid+.08,mid+.29,1.46-j*.055,1.48-j*.055,-1.002,'#99a5a2');
      relief(b,m.solid,f,mid-.08,mid+.04,.93,1.10,-1.10,-1.00,dark);
      rect(b,m.light,f,l+.18,r-.14,2.52,2.56,-1.61,'#ebdcc3');
    }
    for(const u of [l,r])relief(b,m.solid,f,u-.038,u+.038,lo-.04,hi+.04,-.09,.025,frame);
    for(const y of [lo,hi,2.29])relief(b,m.solid,f,l,r,y-.04,y+.04,-.06,.045,frame);
    rect(b,o.pane,f,l+.02,r-.02,lo+.02,hi-.02,-.04);
    if(door){
      relief(b,m.solid,f,r-.22,r-.194,.91,1.41,.054,.14,'#b4b6ab');
      for(const y of [.95,1.37])relief(b,m.solid,f,r-.22,r-.194,y,y+.026,.018,.14,'#969e99');
      rect(b,o.sticker,f,l+.095,l+.29,1.72,1.915,.050);
      relief(b,m.solid,f,l-.02,r+.02,.13,.20,-.01,.22,'#93938a');
    }else{
      relief(b,m.solid,f,mid-.025,mid+.025,lo,hi,-.025,.062,frame);
      relief(b,m.solid,f,l-.075,r+.075,lo-.085,lo+.015,-.015,.15,'#afad9e');
    }
  }
  function side(b,m,o,f,isCorner){
    const len=f.length,base=.16, plaster='#c4b8a1',cut='#b1a895',stone='#888880';
    const openings=isCorner?[[.44,2.08,false],[2.5,3.54,true]]:[[.7,3.05,false],[3.85,5.48,false],[6.62,9.17,false]];
    let end=0;
    for(const [l,r,door] of openings){
      const lo=door?.18:.65;
      rect(b,o.plaster,f,end,l,base,3.1,0,plaster);
      rect(b,o.plaster,f,l,r,base,lo,0,stone);
      rect(b,o.plaster,f,l,r,2.86,3.1,0,cut);
      room(b,m,o,f,l,r,door);end=r;
    }
    rect(b,o.plaster,f,end,len,base,3.1,0,plaster);
    for(const [y,h,d,c] of [[3.09,.17,.13,cut],[3.26,.085,.20,'#c7c2b5'],[6.28,.09,.11,cut],[9.10,.18,.20,cut],[9.31,.10,.27,'#c5bfac']]){
      relief(b,m.solid,f,0,len,y,y+h,0,d,c);
    }
    rect(b,o.plaster,f,0,len,3.33,9.14,0,plaster);
    for(let i=0;i<(isCorner?2:4);i++){
      const u=(i+.5)*len/(isCorner?2:4);
      upperWindow(b,m,o,f,u,3.79,(i+2)%8);upperWindow(b,m,o,f,u,6.74,(i+4)%8);
    }
    for(const u of [.11,len-.12])relief(b,m.solid,f,u-.095,u+.095,base,9.13,-.023,.085,cut);
    if(!isCorner){
      for(const [u,extent] of [[.06,.61],[3.10,3.80],[5.53,6.57],[9.24,len-.06]]){
        relief(b,o.plaster,f,u,extent,.15,.46,0,.033,'#8e887c');
        relief(b,m.solid,f,u,extent,.46,.49,.015,.045,'#aaa291');
      }
      const joint=f.point(.33,.51,.19),mouth=f.point(.33,.29,.31);
      b.beam(m.solid,f.point(.33,9.03,.19),joint,.116,'#6e706d');
      b.beam(m.solid,joint,mouth,.116,'#6e706d');
      for(const y of [.98,3.02,5.69,8.51])
        relief(b,m.solid,f,.258,.402,y,y+.040,.128,.267,'#585b58');
    }
    if(isCorner){
      const l=3.75,r=5.0;
      relief(b,m.solid,f,l,r,1.78,2.26,.004,.050,'#30332f');
      rect(b,o.mark,f,l+.13,r-.13,1.976,2.215,.053);
      rect(b,m.officeDetail,f,l+.14,r-.14,1.80,1.962,.055);
      relief(b,m.solid,f,l+.08,l+.18,1.26,1.49,.018,.065,'#4e534e');
    }
  }
  function build(T,b,m){
    const o=materials(T,m);
    if(!m.officeDetail){
      const c=document.createElement('canvas');c.width=480;c.height=80;const g=c.getContext('2d');
      g.fillStyle='#30332f';g.fillRect(0,0,480,80);g.fillStyle='#e2e0d2';g.font='600 42px Arial';
      g.textAlign='center';g.fillText('WAY OUT  /  wayout.team',240,54,444);
      const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
      m.officeDetail=new T.MeshBasicMaterial({map:t,side:T.DoubleSide});
    }
    const d=face(11.15,0,11.15,-10.0),a=face(11.15,-10.0,6.45,-16);
    side(b,m,o,a,true);side(b,m,o,d,false);
    // Closed infill and pitched standing-seam roof behind the public frontage.
    b.box(m.patched,16.88,4.78,-8.0,6.02,9.26,16.0,'#aca391');
    for(const f of [a,d]){
      const p=f.point;
      b.quad(m.sheet,[...p(0,9.43,.30),...p(f.length,9.43,.30),...p(f.length,10.48,-3.3),...p(0,10.48,-3.3)],'#68655c');
      for(let x=.5;x<f.length;x+=.64)b.beam(m.solid,p(x,9.44,.27),p(x,10.50,-3.30),.024,'#716f67');
    }
    b.quad(m.brick,[6.45,.16,-16,16,.16,-16,16,9.32,-16,6.45,9.32,-16],'#a79c88');
  }
  global.KGOffice={build};
})(window);
