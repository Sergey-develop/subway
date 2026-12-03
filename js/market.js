// Glazed retail pavilions in the public passages. Each one is baked into
// its station block, including the goods behind the front and return windows.
window.KGMarket=(()=>{
  const shops={
    bakery:['ПИРОГИ И СЛОЙКИ','ПЕКАРНЯ','#912f2c','#ffe8cb'],
    coffee:['КОФЕ С СОБОЙ','ЭСПРЕССО-БАР','#314d46','#ede8d5'],
    drinks:['НАПИТКИ','ВОДА И СОКИ','#27547a','#f0f3e8'],
    press:['ПРЕССА','ГАЗЕТЫ И ЖУРНАЛЫ','#435968','#f5eede'],
    phone:['СВЯЗЬ','АКСЕССУАРЫ','#4c4057','#f2e8db']
  };
  // Block start, wall, distance from the start of the block, tenant.
  const bays=[
    [416,-1,8.5,'coffee'],[448,-1,8.4,'phone'],
    [480,-1,11.8,'bakery'],[496,-1,3.8,'press'],[496,1,11.9,'drinks'],
    [512,-1,6.6,'phone'],[528,1,9.3,'coffee'],[544,-1,10.6,'bakery'],
    [560,1,12.5,'drinks'],[576,-1,6.1,'coffee'],[624,1,8.6,'press']
  ];

  function draw(b,m,sm,s,dims,floor,sideQuad,shade,add){
    for(const [block,side,along,kind] of bays){
      if(s!==block)continue;
      const z=-along,half=2.53;
      const wall=Math.min(...[-half,0,half].map(d=>{
        const hall=dims(s+along+d);return side<0?hall.left:hall.right;
      }));
      const depth=Math.min(1.72,wall-4.48),face=Math.min(wall-depth,5.35);
      const X=d=>side*(face+d);
      const box=(mat,d,y,u,w,h,l,col)=>b.box(mat,X(d),floor+y,z+u,w,h,l,col);
      const ring=(mat,d,y,u,profile,n,col)=>b.ring(mat,X(d),floor+y,z+u,profile,n,col);
      const sidePrint=(mat,d,y,u,w,h,uv)=>sideQuad(b,mat,side,X(d),z+u,floor+y,w,h,'#ffffff',uv);
      const endPrint=(mat,u,d,y,w,h,uv)=>{
        const x=X(d),p=z+u,lo=floor+y;
        b.quad(mat,[x-w/2,lo,p,x+w/2,lo,p,x+w/2,lo+h,p,x-w/2,lo+h,p],'#ffffff',uv);
      };
      const [name,category,accent,cream]=shops[kind];
      const label=m.label(name,accent,cream);
      const metal=sm.steel,panel=sm.panel,lit=m.light;
      if(!sm.marketGlass){
        sm.marketGlass=new THREE.MeshBasicMaterial({color:'#bbd2d1',side:THREE.DoubleSide,
          transparent:true,opacity:.055,depthWrite:false,forceSinglePass:true});
        const map=new THREE.TextureLoader().load(window.KGMarketShelves);
        map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
        sm.marketShelves=new THREE.MeshBasicMaterial({map,color:'#e4ded2',side:THREE.DoubleSide});
      }
      shade(b,sm,X(.45),z,depth+1.6,6.4);
      // Plinth, folded sheet panels, removable pelmet and glazing beads.
      box(metal,depth/2,.095,0,depth,.19,half*2,'#777971');
      box(panel,depth/2,.45,0,depth-.04,.57,half*2-.06,accent);
      box(metal,depth/2,.76,0,depth+.045,.07,half*2+.05,'#b3b5ab');
      box(panel,depth-.06,1.63,0,.10,1.77,half*2-.06,kind==='coffee'?'#9c8875':'#bcb7aa');
      const strip=Object.keys(shops).indexOf(kind);
      const top=1-(strip+.012)/5,bottom=1-(strip+.988)/5;
      sidePrint(sm.marketShelves,depth-.116,.80,0,half*2-.13,1.55,
        [.004,bottom,.996,bottom,.996,top,.004,top]);
      endPrint(sm.marketShelves,-half+.057,depth/2,.80,depth-.12,1.55,
        [.61,bottom,.61+depth/5,bottom,.61+depth/5,top,.61,top]);
      box(metal,depth/2,2.50,0,depth+.06,.26,half*2+.07,'#6a706d');
      box(panel,-.005,2.50,0,.06,.24,half*2+.03,accent);
      sidePrint(label,-.039,2.382,0,2.05,.234);
      endPrint(m.label(category,accent,cream),half+.038,depth/2,2.38,depth,.24);
      box(lit,.14,2.352,0,.052,.022,4.85,kind==='bakery'?'#ffe9b6':'#f6f1dc');
      for(const u of [-half,half]){
        for(const d of [.015,depth-.06])box(metal,d,1.56,u,.055,1.60,.064,'#acb0a9');
        box(metal,depth/2,1.57,u,depth,.035,.038,'#bac0b7');
        endPrint(sm.marketGlass,u,depth/2,.81,depth-.10,1.55);
      }
      for(const u of [-1.47,.60,1.55])box(metal,0,1.56,u,.046,1.60,.044,'#a8ada5');
      sidePrint(sm.marketGlass,-.004,.80,-.95,3.02,1.54);
      sidePrint(sm.marketGlass,-.004,.80,2.04,.89,1.54);
      for(const u of [-1.69,-.02,1.68])box(metal,-.004,.44,u,.016,.49,.012,'#8e8880');
      for(let slat=0;slat<6;slat++)box(metal,depth*.53,.31+slat*.033,half+.003,depth*.39,.013,.012,'#5a5e5b');
      // Lower sash and stainless sill frame the open sales hatch.
      box(metal,-.06,.96,1.08,.25,.04,1.07,'#c7c6ba');
      box(panel,-.012,1.96,1.08,.04,.055,.92,'#535857');
      box(panel,.15,1.02,1.12,.18,.12,.17,'#414544');
      box(metal,.28,1.11,1.26,.084,.19,.23,'#434744');
      sidePrint(m.label('ОПЛАТА','#26383c','#cee8dc'),.235,1.09,1.26,.19,.085);
      if(depth>=1.55 && (kind==='coffee'||kind==='bakery') && block!==576){
        add('stationWorker',X(1.09),along-1.10,side*Math.PI/2,'look',.22,.01);
      }
      const shelf=(y,d=.38,length=4.68)=>{
        box(metal,d,y,0,.50,.042,length,'#999d98');
        box(lit,d,y+.026,0,.45,.010,length-.04,'#cbc7b0');
      };
      const tag=(y,u,price)=>{
        sidePrint(m.label(price+' ₽','#ffe8a0','#252521'),.118,y,u,.21,.091);
      };
      if(kind==='bakery'){
        for(let row=0;row<2;row++){
          const y=.86+row*.43;shelf(y);
          for(let tray=0;tray<5;tray++){
            const u=-1.87+tray*.91;
            box(metal,.37,y+.048,u,.43,.045,.81,'#615349');
            for(const end of [-1,1])box(metal,.37,y+.078,u+end*.405,.44,.03,.014,'#a4a19a');
            for(let col=0;col<3;col++)for(let line=0;line<2;line++){
              const p=u+(col-1)*.243,d=.26+line*.19,r=.096+(tray%2)*.012;
              ring(panel,d,y+.072,p,[[r*.75,.003],[r,.025],[r*.89,.070],[r*.48,.093],[0,.098]],12,
                ['#c38743','#d99e55','#ad672f','#dab16e','#bc7b40'][(tray+row)%5]);
              box(panel,d,y+.164,p,.076,.009,.017,'#e1bf85');
            }
            tag(y-.078,u,['95','110','85','120','105'][tray]);
          }
        }
        sidePrint(m.label('СЕГОДНЯ ИЗ ПЕЧИ','#664732','#f8e6bb','Пироги   •   Ватрушки   •   Слойки'),depth-.119,1.72,-.25,2.36,.40);
      }else if(kind==='coffee'){
        box(panel,.64,1.00,-.5,.72,.43,3.36,'#675146');
        box(metal,.64,1.235,-.5,.79,.055,3.43,'#c3bab0');
        box(metal,.68,1.49,-.55,.47,.47,1.02,'#a6a8a0');
        box(panel,.409,1.64,-.55,.12,.13,1.06,'#484a44');
        for(const u of [-.84,-.45]){
          box(metal,.403,1.49,u,.13,.115,.12,'#c0c1b6');
          ring(panel,.365,1.27,u,[[.066,0],[.082,.13],[.071,.14]],12,'#e8ddd0');
        }
        ring(panel,.70,1.26,-1.47,[[.14,0],[.13,.25],[.072,.28],[.14,.42],[.125,.56],[0,.57]],12,'#655447');
        for(let stack=0;stack<3;stack++)for(let j=0;j<5-stack;j++)
          ring(panel,.44,1.26+j*.024,.35+stack*.20,[[.058,0],[.08,.12],[.084,.13]],9,'#e6d9bb');
        sidePrint(m.label('КОФЕ','#303432','#fff5dc','Эспрессо  120     Капучино  190     Латте  210'),depth-.12,1.65,-.48,2.42,.51);
      }else if(kind==='drinks'){
        // Each refrigerator has its own seals, handle, shelf lips and bottle profiles.
        for(let row=0;row<3;row++){
          const y=.83+row*.43;shelf(y);
          for(let j=0;j<20;j++){
            const u=-2.18+j*.224,group=Math.floor(j/4);
            const col=['#7b9fa4','#817756','#8f4435','#c18838','#749375'][(group+row)%5];
            ring(panel,.40,y+.029,u,[[.071,0],[.084,.03],[.084,.215],[.050,.25],[.028,.29],[.030,.312],[0,.312]],8,col);
            ring(panel,.40,y+.10,u,[[.086,0],[.086,.092]],8,['#d2d7cd','#8795b8','#d6b684','#e4c162','#b8c2ab'][group]);
            if(j%4===0)tag(y-.073,u+.18,['80','105','120','135','95'][group]);
          }
        }
        for(const u of [-1.55,-.02,1.54]){
          box(metal,.09,1.55,u,.035,1.52,.04,'#bcc2bb');
          box(panel,.035,1.39,u+.10,.045,.34,.044,'#333b3d');
        }
      }else if(kind==='press'){
        for(let tier=0;tier<3;tier++){
          const y=.83+tier*.45,d=.31+tier*.16;
          box(metal,d,y,0,.29,.05,4.68,'#abb0a8');
          for(let j=0;j<9;j++){
            const u=-2.05+j*.51,col=(j+tier)%6,row=(j+tier)%2;
            const x0=.006+col*.073,y1=top-(.08+row*.48)/5;
            box(panel,d,y+.192,u,.09,.33,.41,'#d7cdb5');
            sidePrint(sm.marketShelves,d-.046,y+.039,u,.397,.302,
              [x0,y1-.074,x0+.066,y1-.074,x0+.066,y1,x0,y1]);
          }
          box(metal,d-.09,y+.10,0,.015,.016,4.69,'#898b82');
        }
      }else{
        // Individually hung blister packs with inset cases and Euro-slot headers.
        for(let row=0;row<3;row++)for(let j=0;j<12;j++){
          const d=.67,u=-2.14+j*.385,y=1.05+row*.39;
          box(panel,d,y,u,.051,.305,.216,'#deded3');
          box(panel,d-.035,y-.024,u,.032,.205,.135,['#394348','#9b7869','#626880','#c6a9a0','#516c68'][(j+row*2)%5]);
          box(panel,d-.058,y+.044,u+.035,.012,.043,.039,'#353733');
          box(panel,d-.029,y+.118,u,.008,.015,.061,'#565b57');
          const x0=.013+((j+row*3)%14)*.070,y1=top-(row%2)*.098-.014;
          sidePrint(sm.marketShelves,d-.059,y-.135,u,.202,.253,
            [x0,y1-.075,x0+.061,y1-.075,x0+.061,y1,x0,y1]);
        }
        shelf(.82);
        sidePrint(m.label('ЧЕХЛЫ И КАБЕЛИ','#4a4150','#f2e7dd'),depth-.12,2.03,-.20,2.7,.22);
      }
    }
  }
  return {draw};
})();
