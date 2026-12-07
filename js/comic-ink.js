// Short, camera-facing ink drawings in the runner's world space. Coordinates
// are in a 320 by 240 cell, centred horizontally on the runner.
window.KGComicInk = function (T) {
  const sheet=document.createElement('canvas');
  sheet.width=320; sheet.height=240;
  const g=sheet.getContext('2d');
  const ivory='#fff3d4', blue='#52ded9', red='#f4466a', ink='#211a27';
  const frames={lane:4,jump:5,slide:6,land:4,hit:6,streetLane:4,streetJump:5};


  // Two curved edges meet at a fine point, like a loaded brush lifting off.
  function slash(x,y,cx,cy,tipX,tipY,width,color){
    const length=Math.hypot(tipX-x,tipY-y)||1;
    const nx=(y-tipY)*width/length,ny=(tipX-x)*width/length;
    g.beginPath();g.moveTo(x,y);
    g.quadraticCurveTo(cx+nx,cy+ny,tipX,tipY);
    g.quadraticCurveTo(cx-nx*.35,cy-ny*.35,x,y);
    g.fillStyle=color;g.fill();
  }
  // Taper both ends of a stroke. The small offset leaves an uneven ink edge.
  function nib(x,y,cx,cy,tx,ty,width,color){
    slash(x,y,cx,cy,tx,ty,width,ink);
    slash(x,y-1,cx,cy-1.6,tx+(x-tx)*.055,ty+(y-ty)*.055,width*.53,color);
  }
  function exterior(kind,frame){
    const t=frame/(frames[kind]-1);
    if(kind==='streetLane'){
      // The leading side of the silhouette stays clear while the trail folds behind the elbow.
      const shift=t*21;
      nib(-35-shift,94+t*5,-76-shift,102,-125-shift,121-t*3,14,blue);
      nib(-50-shift,107+t*5,-74-shift,117,-98-shift,134-t*3,7,red);
      slash(-51-shift,88,-73-shift,90,-88-shift,96,3.8,ivory);
    }else if(kind==='streetJump'){
      // Short recoil strokes sit beside the ankles and spread as the feet rise.
      const x=27+t*15,y=161+t*12;
      nib(-x,y,-40-t*16,182,-64-t*20,211,12,red);
      nib(x+3,y+3,48+t*16,179,67+t*19,198,9,blue);
      slash(-x-11,y+3,-54-t*18,173,-76-t*16,185,4,ivory);
    }
  }
  function draw(kind,frame){
    const t=frame/(frames[kind]-1);
    g.clearRect(0,0,sheet.width,sheet.height);
    g.save();g.translate(160,0);
    if(kind==='streetLane'||kind==='streetJump'){exterior(kind,frame);}
    else if(kind==='lane'){
      const x=-43-t*29;
      slash(x,87,x-29,83,-148+t*13,91,9,red);
      slash(x+4,83,x-27,80,-145+t*13,86,6,ivory);
      slash(x-5,110,x-37,116,-133+t*14,115,5,blue);
      slash(x+6,127,x-13,137,-92-t*9,140,3,ivory);
    }else if(kind==='jump'){
      for(const side of [-1,1]){
        g.save();g.scale(side,1);
        const x=24+t*15,y=139+t*18;
        slash(x,y,47,181,64+t*6,229,9,red);
        slash(x-3,y-3,43,179,60+t*6,228,6,ivory);
        slash(x+18,y+13,61,189,78+t*3,207,4,blue);
        g.restore();
      }
    }else if(kind==='slide'||kind==='land'){
      for(const side of [-1,1]){
        g.save();g.scale(side,1);
        const x=22+t*33,y=196-(kind==='slide'?6:0);
        slash(x,y,72+t*9,y+8,137+t*10,y-9,8,kind==='slide'?blue:red);
        slash(x+2,y-2,68+t*10,y+4,127+t*12,y-11,4,ivory);
        slash(x+18,y-5,76+t*12,181,94+t*14,161-t*8,4,ivory);
        if(kind==='land')slash(64+t*12,199,82+t*13,200,103+t*12,195,5,blue);
        g.restore();
      }
    }else{
      const shift=t*20;
      slash(43+shift,109,66+shift,95,86+shift,97,9,red);
      slash(48+shift,121,68+shift,110,93+shift,110,4,ivory);
    }
    g.restore();
  }
  // Bake the drawings once, including the legacy hit, slide and landing effects.
  // Only UVs and opacity change while running. Both channels share the GPU texture source.
  const cols=6,pad=2,w=256,h=192,cellW=w+2*pad,cellH=h+2*pad;
  const first={},atlas=document.createElement('canvas');
  let count=0;
  for(const kind of Object.keys(frames)){first[kind]=count;count+=frames[kind];}
  atlas.width=cols*cellW;atlas.height=Math.ceil(count/cols)*cellH;
  const art=atlas.getContext('2d');
  for(const kind of Object.keys(frames))for(let frame=0;frame<frames[kind];frame++){
    draw(kind,frame);
    const i=first[kind]+frame;
    art.drawImage(sheet,(i%cols)*cellW+pad,Math.floor(i/cols)*cellH+pad,w,h);
  }
  const tex=new T.CanvasTexture(atlas);tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;
  function channel(texture){
    const mat=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false});
    const sprite=new T.Sprite(mat);sprite.scale.set(3.28,2.46,1);sprite.visible=false;
    return {sprite,mat,texture,kind:null,at:0,facing:1,index:-1};
  }
  const move=channel(tex);
  move.sprite.name='ActionInk';
  return {
    sprite:move.sprite,
    start(kind,time,direction=1,outside=false){
      move.kind=outside&&kind==='jump'?'streetJump':outside&&kind==='lane'?'streetLane':kind;
      move.at=time;move.facing=direction<0?-1:1;move.index=-1;
    },
    clear(){move.kind=null;move.sprite.visible=false;},
    pose(time,x,y,enabled,outside=false){
      if(!move.kind)return;
      const frame=Math.max(0,Math.floor((time-move.at)*16+1e-6));
      if(!enabled||frame>=frames[move.kind]||(!outside&&move.kind.startsWith('street'))){this.clear();return;}
      if(move.index!==frame){
        const i=first[move.kind]+frame,mirror=move.facing<0;
        tex.repeat.set(move.facing*w/atlas.width,h/atlas.height);
        tex.offset.set(((i%cols)*cellW+pad+(mirror?w:0))/atlas.width,
          1-(Math.floor(i/cols)*cellH+pad+h)/atlas.height);
        move.mat.opacity=frame===frames[move.kind]-1?.52:.98;move.index=frame;
      }
      move.sprite.visible=true;move.sprite.position.set(x,y+.83,-.44);
    }
  };
};
