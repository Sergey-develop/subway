// Short, camera-facing ink drawings in the runner's world space. Coordinates
// are in a 320 by 240 cell, centred horizontally on the runner.
window.KGComicInk = function (T) {
  const sheet=document.createElement('canvas');
  sheet.width=320; sheet.height=240;
  const g=sheet.getContext('2d');
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false; map.minFilter=T.LinearFilter;
  const material=new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const sprite=new T.Sprite(material);
  sprite.scale.set(3.28,2.46,1);
  sprite.name='ActionInk'; sprite.visible=false;
  const ivory='#fff3d4', blue='#52ded9', red='#f4466a', ink='#211a27';
  const frames={lane:4,jump:5,slide:6,land:4,hit:6};
  let action=null, start=0, facing=1, lastFrame=-1;

  // Two curved edges meet at a fine point, like a loaded brush lifting off.
  function slash(x,y,cx,cy,tipX,tipY,width,color){
    const length=Math.hypot(tipX-x,tipY-y)||1;
    const nx=(y-tipY)*width/length,ny=(tipX-x)*width/length;
    g.beginPath();g.moveTo(x,y);
    g.quadraticCurveTo(cx+nx,cy+ny,tipX,tipY);
    g.quadraticCurveTo(cx-nx*.35,cy-ny*.35,x,y);
    g.fillStyle=color;g.fill();
  }
  function stipple(x,y,spread){
    g.fillStyle=ink;
    for(let row=0;row<4;row++)for(let col=0;col<6;col++){
      const r=(1-col/6)*(1-row/5)*2.5;
      g.beginPath();g.arc(x+(col+row*.5)*spread,y+row*spread,r,0,Math.PI*2);g.fill();
    }
  }
  function draw(kind,frame){
    const t=frame/(frames[kind]-1);
    g.clearRect(0,0,sheet.width,sheet.height);
    g.save();g.translate(160,0);g.scale(facing,1);
    if(kind==='lane'){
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
        if(kind==='land')stipple(64+t*12,196,4);
        g.restore();
      }
    }else{
      // Broken corona, with the largest wedges on opposing diagonals.
      g.translate(0,116);
      for(let i=0;i<11;i++){
        g.save();g.rotate(i*.571+.11);
        const inner=49+t*24,outer=(i%3===0?123:94)+t*15;
        slash(inner,0,inner+20,4,outer,-9,12,ink);
        slash(inner+1,-2,inner+21,0,outer-2,-12,8,i%3===0?red:ivory);
        if(i%3===1)slash(inner+14,11,outer-5,13,outer+7,10,3,blue);
        g.restore();
      }
    }
    g.restore();
  }
  return {
    sprite,
    start(kind,time,direction=1){
      action=kind;start=time;facing=direction;lastFrame=-1;
    },
    clear(){action=null;sprite.visible=false;},
    pose(time,x,y,enabled){
      if(!action)return;
      const frame=Math.max(0,Math.floor((time-start)*16));
      sprite.visible=enabled && frame<frames[action];
      if(!sprite.visible){action=null;return;}
      if(frame!==lastFrame){draw(action,frame);map.needsUpdate=true;lastFrame=frame;}
      material.opacity=frame===frames[action]-1?.48:.98;
      sprite.position.set(x,y+.83,-.44);
    }
  };
};
